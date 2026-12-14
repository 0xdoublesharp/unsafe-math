import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compileConsumer } from '../scripts/consumer.cjs';
import { outputDir } from '../scripts/paths.cjs';
import { checkProofs, lean } from './lean/check.cjs';
import { compare, vectors } from './reference.mts';

const pairs = vectors();

function runLean(dir: string): string[] {
  checkProofs(dir);
  const input = pairs.map(([x, y]) => x + ' ' + y + '\n').join('');
  const output = lean(['--run', path.join(import.meta.dirname, 'Compare.lean')], input, {
    ...process.env,
    LEAN_PATH: dir,
  });
  return output.split(/\r?\n/);
}

async function runSolidity(dir: string): Promise<string[]> {
  // ABI encoding of uint256[2][]: offset, length, then the fixed-size pairs.
  const data = [32n, BigInt(pairs.length), ...pairs.flat()].map((x) => x.toString(16).padStart(64, '0')).join('');
  const sources = {
    'Inputs.sol': `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;
function inputs() pure returns (uint256[2][] memory) {
    return abi.decode(hex"${data}", (uint256[2][]));
}`,
    'Reference.t.sol': fs.readFileSync(path.join(import.meta.dirname, 'Reference.t.sol'), 'utf8'),
  };
  const output = await compileConsumer(dir, sources, path.resolve(import.meta.dirname, '..'), {
    test: true,
    capture: true,
  });
  const suites = JSON.parse(output);
  const results = suites['src/Reference.t.sol:ReferenceTest'].test_results;
  assert.deepEqual(Object.keys(results), ['test_Reference()']);
  const test = results['test_Reference()'];
  assert.equal(test.status, 'Success');
  return test.decoded_logs;
}

const backend = process.argv[2];
assert.ok(backend === 'lean' || backend === 'solidity');
fs.mkdirSync(outputDir, { recursive: true });
const dir = fs.mkdtempSync(path.join(outputDir, backend + '-'));
try {
  const rows = backend === 'lean' ? runLean(dir) : await runSolidity(dir);
  const checks = compare(backend, pairs, rows);
  console.log(`${backend}: ${checks} results across ${pairs.length} input pairs match TypeScript BigInt.`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
