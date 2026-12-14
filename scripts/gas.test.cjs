const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { gasEnv, parseGas, verifyGasArtifacts } = require('./gas-report.cjs');
const { outputDir } = require('./paths.cjs');

const source = fs.readFileSync(path.join(__dirname, '../test/Gas.t.sol'), 'utf8');

function artifact(name, settings = {}, version = '0.8.19+commit.7dd6d404') {
  return JSON.stringify({
    rawMetadata: JSON.stringify({
      compiler: { version },
      settings: {
        compilationTarget: { [`contracts/test/${name}.sol`]: name },
        evmVersion: 'paris',
        optimizer: { enabled: false, runs: 0 },
        ...settings,
      },
    }),
  });
}

test('gas runs pin the compiler settings and verify both references and every measured contract', () => {
  assert.deepEqual(gasEnv, {
    FOUNDRY_EVM_VERSION: 'paris',
    FOUNDRY_OPTIMIZER: 'false',
    FOUNDRY_OPTIMIZER_RUNS: '0',
    FOUNDRY_VIA_IR: 'false',
  });
  const checked = [];
  const settings = verifyGasArtifacts((file) => {
    assert.equal(path.dirname(path.dirname(file)), path.join(outputDir, '0.8.19', 'out'));
    const name = path.basename(file, '.json');
    checked.push(name);
    return artifact(name);
  });
  assert.deepEqual(settings, { evm: 'paris', optimizer: false, optimizerRuns: 0, viaIR: false });
  const deployed = [...source.matchAll(/deploy\('(\w+)\.sol:\1'\)/g)].map((match) => match[1]);
  assert.deepEqual(checked.sort(), deployed.sort());
});

test('one mismatched compiler, target or setting invalidates the entire gas report', () => {
  for (const [settings, version] of [
    [{}, '0.8.38+commit.1835d247'],
    [{ compilationTarget: {} }],
    [{ evmVersion: 'london' }],
    [{ optimizer: { enabled: true, runs: 0 } }],
    [{ optimizer: { enabled: false, runs: 200 } }],
    [{ viaIR: true }],
  ]) {
    assert.throws(() => {
      verifyGasArtifacts((file) => {
        const name = path.basename(file, '.json');
        return name === 'TestPrimitiveInt256' ? artifact(name, settings, version) : artifact(name);
      });
    }, /Unexpected .*TestPrimitiveInt256/);
  }
});

test('zero gas on either side fails even when every comparison passed', () => {
  const labels = [...source.matchAll(/compare\(\s*\d+,\s*'([^']+)'/g)].map((match) => match[1]);
  for (const side of ['checked', 'unchecked']) {
    const results = Object.fromEntries(
      labels.map((label) => [
        label,
        { status: 'Success', decoded_logs: [`${label}.checked: 100`, `${label}.unchecked: 50`] },
      ])
    );
    const label = labels[0];
    results[label].decoded_logs[side === 'checked' ? 0 : 1] = `${label}.${side}: 0`;
    assert.throws(() => parseGas({ suite: { test_results: results } }), /Invalid gas measurement/);
  }
});
