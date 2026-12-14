const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// A source change requires another review of the correspondence with the model.
const reviewed = {
  'PrimitiveUnsafeMath.sol': '87d3b12bb3981eac09f595577a8fc31c920921fcc2e68788d16b0bcaa79d7916',
  'UnsafeMath.sol': 'a8b895160480c63701d5cee197d058bcccdf84453831aa1b7846615fd11209ba',
  'types/I256.sol': 'afdab64ec3ba52fb9d7ff0dc52bd583c707e838eadb5e930e0ead6d7d9cf2536',
  'types/U256.sol': '21181e1f4aefc6db6d89cf48366cbd0e88d1816e3e4af896e4352ed6f6adcafc',
};

function checkSources() {
  const contracts = path.resolve(__dirname, '../../contracts');
  const sources = fs
    .readdirSync(contracts, { recursive: true })
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => name.endsWith('.sol') && !name.startsWith('test/'));
  assert.deepEqual(sources.sort(), Object.keys(reviewed).sort(), 'Production source list changed');
  for (const name of sources) {
    const digest = createHash('sha256')
      .update(fs.readFileSync(path.join(contracts, name)))
      .digest('hex');
    assert.equal(digest, reviewed[name], `Review the Lean model against changed source: ${name}`);
  }
}

function lean(args, input) {
  const result = spawnSync('lean', args, { cwd: __dirname, input, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stdout + result.stderr || 'Lean failed');
  return result.stdout.trim();
}

const allowed = new Set(['propext', 'Classical.choice', 'Quot.sound']);
function checkModule(name, count) {
  const source = fs.readFileSync(path.join(__dirname, name + '.lean'), 'utf8');
  const theorems = [...source.matchAll(/^theorem (\w+)\b/gm)].map((match) => 'UnsafeMath.' + match[1]);
  assert.equal(theorems.length, count, `Unexpected theorem count in ${name}`);
  const queries = theorems.map((theorem) => '#print axioms ' + theorem).join('\n');
  const args = ['-j', process.env.COMPUTE_JOBS || '2', '-DwarningAsError=true', '--stdin'];
  const report = lean(args, source + '\n' + queries + '\n');
  for (const theorem of theorems) {
    const line = report
      .split(/\n(?=')/)
      .find((line) => line.startsWith(`'${theorem}' `))
      ?.replace(/\s+/g, ' ');
    if (line === `'${theorem}' does not depend on any axioms`) continue;
    const match = line?.match(/ depends on axioms: \[([^\]]+)\]$/);
    assert.ok(match, `Missing axiom report for ${theorem}: ${report}`);
    for (const axiom of match[1].split(', ')) assert.ok(allowed.has(axiom), `${theorem} depends on ${axiom}`);
  }
  console.log(`${name}: ${count} theorems checked`);
}

try {
  checkSources();
  const toolchain = fs.readFileSync(path.join(__dirname, 'lean-toolchain'), 'utf8').trim();
  assert.equal('leanprover/lean4:v' + lean(['--short-version']), toolchain, 'Use the pinned Lean toolchain');
  for (const [name, count] of Object.entries({ Arithmetic: 19, Division: 10, Conversions: 8, Bitwise: 6 })) {
    checkModule(name, count);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
