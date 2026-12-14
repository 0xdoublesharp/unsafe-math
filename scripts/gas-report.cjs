const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { outputDir } = require('./paths.cjs');
const { runForge, compilerDir } = require('./forge.cjs');
const { ensureSolc } = require('./solc.cjs');

const gasVersion = '0.8.19';
const gasOut = path.join(compilerDir(gasVersion), 'out');
const gasSettings = { evm: 'paris', optimizer: false, optimizerRuns: 0, viaIR: false };
const gasEnv = {
  FOUNDRY_EVM_VERSION: gasSettings.evm,
  FOUNDRY_OPTIMIZER: String(gasSettings.optimizer),
  FOUNDRY_OPTIMIZER_RUNS: String(gasSettings.optimizerRuns),
  FOUNDRY_VIA_IR: String(gasSettings.viaIR),
};

function verifyGasArtifacts(readFile = fs.readFileSync) {
  for (const name of [
    'TestUint256',
    'TestInt256',
    'TestUnsafeMathUint256',
    'TestUnsafeMathU256',
    'TestU256',
    'TestUnsafeMathInt256',
    'TestUnsafeMathI256',
    'TestI256',
    'TestPrimitiveUint256',
    'TestPrimitiveInt256',
  ]) {
    const artifact = JSON.parse(readFile(path.join(gasOut, `${name}.sol`, `${name}.json`), 'utf8'));
    // Use solc's original metadata. It omits viaIR when the legacy pipeline is used.
    const { compiler, settings } = JSON.parse(artifact.rawMetadata);
    assert.equal(compiler.version, `${gasVersion}+commit.7dd6d404`, `Unexpected compiler for ${name}`);
    assert.equal(settings.compilationTarget[`contracts/test/${name}.sol`], name, `Unexpected target for ${name}`);
    const actual = {
      evm: settings.evmVersion,
      optimizer: settings.optimizer.enabled,
      optimizerRuns: settings.optimizer.runs,
      viaIR: settings.viaIR === undefined ? false : settings.viaIR,
    };
    assert.deepEqual(actual, gasSettings, `Unexpected compiler settings for ${name}`);
  }
  return gasSettings;
}

const groups = [
  'uint256',
  'U256_helper',
  'U256_operator',
  'int256',
  'I256_helper',
  'I256_operator',
  'Primitive_uint256',
  'Primitive_int256',
];
const expected = groups
  .flatMap((group, i) => {
    const operator = group.endsWith('_operator'),
      helper = group.endsWith('_helper');
    const signed = (i >= 3 && i <= 5) || group === 'Primitive_int256';
    const ops = ['add', 'sub', 'mul', 'div', 'mod'];
    if (!operator) ops.push('inc', 'dec');
    if (!signed && !operator) ops.push('exp');
    if (helper || operator) ops.push('and', 'or', 'xor', 'not', 'eq', 'neq', 'lt', 'lte', 'gt', 'gte');
    if (group === 'U256_helper') ops.push('lshift', 'rshift');
    return ops.map((op) => `${group}.${op}`);
  })
  .sort();

function parseGas(suites) {
  const tests = Object.values(suites).flatMap((suite) => Object.entries(suite.test_results));
  assert.equal(tests.length, expected.length, 'Missing or duplicated gas tests');
  const rows = new Map();
  for (const [name, test] of tests) {
    assert.equal(test.status, 'Success', `Gas test failed or skipped: ${name}`);
    assert.equal(test.decoded_logs.length, 2, `Missing measurements: ${name}`);
    let key;
    const values = {};
    for (const line of test.decoded_logs) {
      const match = /^(\w+\.\w+)\.(checked|unchecked): (\d+)$/.exec(line);
      assert.ok(match, `Unexpected measurement: ${line}`);
      if (key) assert.equal(key, match[1]);
      else key = match[1];
      assert.equal(values[match[2]], undefined, 'Duplicate gas measurement');
      values[match[2]] = Number(match[3]);
    }
    assert.ok(!rows.has(key), `Duplicate gas comparison: ${key}`);
    for (const side of ['checked', 'unchecked']) {
      assert.ok(Number.isSafeInteger(values[side]) && values[side] > 0, `Invalid gas measurement: ${key}.${side}`);
    }
    const [group, operation] = key.split('.');
    rows.set(key, {
      group,
      operation,
      ...values,
      saved: values.checked - values.unchecked,
      savedPercent: Number((((values.checked - values.unchecked) * 100) / values.checked).toFixed(2)),
    });
  }
  assert.deepEqual([...rows.keys()].sort(), expected);
  return [...rows.values()];
}

if (require.main === module) {
  (async () => {
    const folder = path.join(outputDir, 'gas');
    fs.mkdirSync(folder, { recursive: true });
    const raw = path.join(folder, 'tests.json');
    const report = path.join(folder, 'measurements.json');
    for (const file of [raw, report]) fs.rmSync(file, { force: true });
    const stdout = await runForge(['test', '--match-contract', 'GasSavingsTest', '--json', '-vv'], {
      capture: true,
      version: gasVersion,
      env: gasEnv,
    });
    fs.writeFileSync(raw, stdout);
    const rows = parseGas(JSON.parse(stdout));
    const metadata = {
      foundry: execFileSync('forge', ['--version'], { encoding: 'utf8' }).trim(),
      solc: execFileSync(await ensureSolc(gasVersion), ['--version'], { encoding: 'utf8' }).trim(),
      ...verifyGasArtifacts(),
      operands: [5, 2],
      unaryOperand: 5,
    };
    fs.writeFileSync(report, JSON.stringify({ metadata, rows }, null, 2) + '\n');
    console.table(rows);
    console.log(`${rows.length} gas comparisons passed. Raw results: ${folder}`);
  })().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { parseGas, verifyGasArtifacts, gasEnv };
