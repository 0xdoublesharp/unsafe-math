const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { verifyCoverage, files, functionCounts } = require('./check-coverage.cjs');
const { parseGas } = require('./gas-report.cjs');
const { verifyForge, outputArgs } = require('./forge.cjs');
const { outputDir } = require('./paths.cjs');

test('build paths default to the checkout and accept only absolute overrides', () => {
  const root = path.resolve(__dirname, '..');
  const readPath = (value) =>
    spawnSync(process.execPath, ['-p', "require('./scripts/paths.cjs').outputDir"], {
      cwd: root,
      env: { ...process.env, UNSAFE_MATH_BUILD_DIR: value },
      encoding: 'utf8',
    });
  assert.equal(readPath(undefined).stdout.trim(), path.join(root, '.unsafe-math'));
  const custom = path.join(root, 'custom build');
  assert.equal(readPath(custom).stdout.trim(), custom);
  assert.match(readPath('relative').stderr, /must be an absolute path/);
});

function completeCoverage() {
  const rows = files.map(
    (file) =>
      `| ${file} | 100.00% (1/1) | 100.00% (1/1) | N/A (0/0) | 100.00% (${functionCounts[file]}/${functionCounts[file]}) |`
  );
  const records = files.map((file) => {
    const count = functionCounts[file];
    const functions = Array.from({ length: count }, (_, i) => `FN:1,f${i}\nFNDA:1,f${i}`).join('\n');
    return `TN:\nSF:${file}\nDA:1,1\n${functions}\nLF:1\nLH:1\nFNF:${count}\nFNH:${count}\nBRF:0\nBRH:0\nend_of_record\n`;
  });
  return {
    summary: '| File | % Lines | % Statements | % Branches | % Funcs |\n' + rows.join('\n'),
    lcov: records.join(''),
  };
}

test('complete production reports pass the coverage gate', () => {
  const { summary, lcov } = completeCoverage();
  assert.doesNotThrow(() => verifyCoverage(summary, lcov));
});

test('missing, duplicate, and empty production coverage fail closed', () => {
  const { summary, lcov } = completeCoverage();
  assert.throws(() =>
    verifyCoverage(
      summary
        .split('\n')
        .filter((line) => !line.includes(files[0]))
        .join('\n'),
      lcov
    )
  );
  assert.throws(() => verifyCoverage(summary, lcov.replace(files[2], files[1])));
  assert.throws(() => verifyCoverage(summary, ''));
});

test('uncovered lines, statements, functions, and branches fail coverage', () => {
  const { summary, lcov } = completeCoverage();
  assert.throws(() => verifyCoverage(summary.replace('100.00% (1/1)', '0.00% (0/1)'), lcov));
  const cells = summary.split('\n')[1].split('|');
  cells[3] = ' 0.00% (0/1) ';
  assert.throws(() => verifyCoverage(cells.join('|') + '\n' + summary.split('\n').slice(2).join('\n'), lcov));
  assert.throws(() => verifyCoverage(summary.replace(/100.00% \(186\/186\)/, '99.46% (185/186)'), lcov));
  assert.throws(() => verifyCoverage(summary.replace('N/A (0/0)', '0.00% (0/1)'), lcov));
});

test('raw LCOV misses cannot hide behind a complete summary', () => {
  const { summary, lcov } = completeCoverage();
  assert.throws(() => verifyCoverage(summary, lcov.replace('DA:1,1', 'DA:1,0')));
  assert.throws(() => verifyCoverage(summary, lcov.replace('FNDA:1,f0', 'FNDA:0,f0')));
  assert.throws(() => verifyCoverage(summary, lcov.replace('LH:1', 'LH:0')));
});

test('LCOV requires one definition and one hit record per overloaded function', () => {
  const { summary, lcov } = completeCoverage();
  const report = lcov
    .replace('FN:1,f0\nFNDA:1,f0', 'FN:15,UnsafeMath.add.0\nFNDA:1,UnsafeMath.add.0')
    .replace('FN:1,f1\nFNDA:1,f1', 'FN:25,UnsafeMath.add.1\nFNDA:2,UnsafeMath.add.1');
  assert.doesNotThrow(() => verifyCoverage(summary, report));
  for (const bad of [
    report.replace('FN:25,UnsafeMath.add.1\n', ''),
    report.replace('FNDA:2,UnsafeMath.add.1\n', ''),
    report.replace('FN:25,UnsafeMath.add.1', 'FN:25,UnsafeMath.add.0'),
    report.replace('FNDA:2,UnsafeMath.add.1', 'FNDA:2,UnsafeMath.add.0'),
    report.replace('FNDA:2,UnsafeMath.add.1', 'FNDA:2,UnsafeMath.add.2'),
  ]) {
    assert.throws(() => verifyCoverage(summary, bad));
  }
});

test('duplicate LCOV lines and branch paths cannot replace missing ones', () => {
  const { summary, lcov } = completeCoverage();
  const totals = summary.replace('100.00% (1/1)', '100.00% (2/2)').replace('N/A (0/0)', '100.00% (2/2)');
  const report = lcov
    .replace('LF:1\nLH:1', 'DA:2,3\nLF:2\nLH:2')
    .replace('BRF:0\nBRH:0', 'BRDA:2,0,0,1\nBRDA:2,0,1,3\nBRF:2\nBRH:2');
  assert.doesNotThrow(() => verifyCoverage(totals, report));
  assert.throws(() => verifyCoverage(totals, report.replace('DA:2,3', 'DA:1,3')));
  assert.throws(() => verifyCoverage(totals, report.replace('BRDA:2,0,1,3', 'BRDA:2,0,0,3')));
  assert.throws(() => verifyCoverage(totals, report.replace('BRDA:2,0,1,3', 'BRDA:2,0,1,-')));
});

test('rounded percentages and omitted function denominators are rejected', () => {
  const { summary, lcov } = completeCoverage();
  assert.throws(() => verifyCoverage(summary.replace('100.00% (1/1)', '100.00% (99999/100000)'), lcov));
  assert.throws(() =>
    verifyCoverage(
      summary.replaceAll('(186/186)', '(185/185)'),
      lcov.replace('FNF:186', 'FNF:185').replace('FNH:186', 'FNH:185')
    )
  );
});

function gasFixture() {
  const source = fs.readFileSync(path.join(__dirname, '../test/Gas.t.sol'), 'utf8');
  const labels = [...source.matchAll(/compare\(\s*\d+,\s*'([^']+)'/g)].map((match) => match[1]);
  return {
    suite: {
      test_results: Object.fromEntries(
        labels.map((label) => [
          label,
          {
            status: 'Success',
            decoded_logs: [`${label}.checked: 100`, `${label}.unchecked: 50`],
          },
        ])
      ),
    },
  };
}

test('gas report accepts exactly the independently declared native comparisons', () => {
  assert.equal(parseGas(gasFixture()).length, 97);
});

test('gas report rejects skipped tests and missing measurements', () => {
  const fixture = gasFixture();
  Object.values(fixture.suite.test_results)[0].status = 'Skipped';
  assert.throws(() => parseGas(fixture));
  const missing = gasFixture();
  Object.values(missing.suite.test_results)[0].decoded_logs.pop();
  assert.throws(() => parseGas(missing));
});

test('gas report rejects duplicates and unexpected comparisons', () => {
  const fixture = gasFixture();
  const values = Object.values(fixture.suite.test_results);
  values[1].decoded_logs = values[0].decoded_logs;
  assert.throws(() => parseGas(fixture));
  const extra = gasFixture();
  extra.suite.test_results.unexpected = { status: 'Success', decoded_logs: [] };
  assert.throws(() => parseGas(extra));
});

test('builds use explicit Foundry paths without overriding consumer outputs', () => {
  for (const command of ['build', 'test', 'coverage']) {
    assert.deepEqual(outputArgs([command]), [
      command,
      '--out',
      path.join(outputDir, '0.8.38', 'out'),
      '--cache-path',
      path.join(outputDir, '0.8.38', 'cache'),
    ]);
  }
  assert.deepEqual(outputArgs(['test'], '0.8.19'), [
    'test',
    '--out',
    path.join(outputDir, '0.8.19', 'out'),
    '--cache-path',
    path.join(outputDir, '0.8.19', 'cache'),
  ]);
  for (const args of [
    ['fmt'],
    ['test', '--out', 'artifacts', '--cache-path', 'data'],
    ['build', '-o', 'out', '--cache-path=cache'],
  ]) {
    assert.deepEqual(outputArgs(args), args);
  }
});

test('launcher accepts the pinned fork under either executable name and the supported upstream release', () => {
  const commit = '4ca15fcba25aa61a1b436d28b428e30b459f3d56';
  for (const name of ['forge', 'forgeds']) {
    assert.equal(verifyForge(`${name} Version: 1.9.1-dev\nCommit SHA: ${commit}\n`), true);
  }
  assert.equal(verifyForge('forge Version: 1.9.0\nCommit SHA: upstream\n'), false);
});

test('launcher rejects an unpinned fork and other upstream versions', () => {
  for (const info of [
    'forge Version: 1.9.1-dev\nCommit SHA: ' + 'a'.repeat(40) + '\n',
    'forge Version: 1.8.5\n',
    'unrelated forge Version: 1.9.0\n',
  ]) {
    assert.throws(() => verifyForge(info), /Install forgeds commit/);
  }
});
