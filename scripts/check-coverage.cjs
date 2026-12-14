const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { outputDir } = require('./paths.cjs');

const root = path.resolve(__dirname, '..');
const files = [
  'contracts/UnsafeMath.sol',
  'contracts/PrimitiveUnsafeMath.sol',
  'contracts/types/I256.sol',
  'contracts/types/U256.sol',
];
const functionCounts = Object.fromEntries(
  files.map((file) => [file, [...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/^\s*function\s+/gm)].length])
);

function verifyCoverage(summary, lcov) {
  const rows = summary
    .split('\n')
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((x) => x.trim())
    )
    .filter((row) => row.length === 5 && row[0] !== 'Total' && row[0] !== 'File' && row[1].includes('%'));
  assert.deepEqual(
    rows.map((row) => row[0]).sort(),
    [...files].sort(),
    'Coverage must include every production file exactly once'
  );
  const records = lcov.split('end_of_record').filter((record) => record.includes('SF:'));
  assert.equal(records.length, files.length, 'LCOV production file count differs');
  const seen = new Set();
  for (const record of records) {
    const lines = record.trim().split('\n');
    const one = (key) => {
      const values = lines.filter((line) => line.startsWith(key + ':')).map((line) => line.slice(key.length + 1));
      assert.equal(values.length, 1, `Missing or duplicated LCOV ${key}`);
      return values[0];
    };
    const file = one('SF').replaceAll('\\', '/').replace(/^\.\//, '');
    assert.ok(files.includes(file) && !seen.has(file), `Unexpected LCOV file: ${file}`);
    seen.add(file);
    const metrics = rows
      .find((row) => row[0] === file)
      .slice(1)
      .map((cell) => {
        const match = /^(?:\d+(?:\.\d+)?%|N\/A)\s*\((\d+)\/(\d+)\)$/.exec(cell);
        assert.ok(match, `Malformed coverage metric: ${cell}`);
        const hit = Number(match[1]),
          total = Number(match[2]);
        assert.equal(hit, total, `Uncovered production code: ${file}`);
        return { hit, total };
      });
    const counters = {};
    for (const key of ['LF', 'LH', 'FNF', 'FNH', 'BRF', 'BRH']) {
      assert.match(one(key), /^\d+$/, `Invalid LCOV count ${key}`);
      counters[key] = Number(one(key));
    }
    assert.ok(counters.LF > 0 && counters.FNF > 0, `Empty production coverage: ${file}`);
    assert.equal(counters.FNF, functionCounts[file], `LCOV omitted production functions: ${file}`);
    for (const [index, total, hit] of [
      [0, 'LF', 'LH'],
      [2, 'BRF', 'BRH'],
      [3, 'FNF', 'FNH'],
    ]) {
      assert.equal(metrics[index].total, counters[total], `Summary/LCOV denominator mismatch: ${file}`);
      assert.equal(metrics[index].hit, counters[hit], `Summary/LCOV hit mismatch: ${file}`);
    }
    assert.ok(metrics[1].total > 0, 'Statement coverage is empty');
    // Capture the item identity separately from its positive hit count.
    const itemIds = (prefix, total, pattern) => {
      const ids = new Set();
      for (const line of lines) {
        if (!line.startsWith(prefix)) continue;
        const match = pattern.exec(line.slice(prefix.length));
        assert.ok(match, `Malformed or uncovered LCOV item in ${file}: ${line}`);
        const id = match[1];
        assert.ok(!ids.has(id), `Duplicate LCOV item in ${file}: ${line}`);
        ids.add(id);
      }
      assert.equal(ids.size, total, `LCOV ${prefix} item count mismatch: ${file}`);
      return ids;
    };
    itemIds('DA:', counters.LF, /^([1-9]\d*),[1-9]\d*(?:,[^,]+)?$/);
    itemIds('BRDA:', counters.BRF, /^([1-9]\d*,\d+,\d+),[1-9]\d*$/);
    const definitions = itemIds('FN:', counters.FNF, /^[1-9]\d*,(?:[1-9]\d*,)?(.+)$/);
    const hits = itemIds('FNDA:', counters.FNF, /^[1-9]\d*,(.+)$/);
    assert.deepEqual(hits, definitions, `LCOV function names differ: ${file}`);
  }
}

if (require.main === module) {
  verifyCoverage(
    fs.readFileSync(path.join(outputDir, 'coverage', 'summary.txt'), 'utf8'),
    fs.readFileSync(path.join(outputDir, 'coverage', 'lcov.info'), 'utf8')
  );
  console.log('100% of production lines, statements, and functions are covered; all branch counters are covered.');
}
module.exports = { verifyCoverage, files, functionCounts };
