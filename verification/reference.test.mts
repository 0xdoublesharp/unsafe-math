import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, reference, vectors } from './reference.mts';

const sign = 1n << 255n;
const max = (1n << 256n) - 1n;

test('deterministic vectors cover word boundaries, signs and shift limits', () => {
  const pairs = vectors();
  assert.equal(pairs.length, 256);
  assert.equal(new Set(pairs.map(String)).size, pairs.length);
  assert.deepEqual(vectors(), pairs);
  const operands = new Set(pairs.map(([x]) => x));
  for (let w = 8n; w <= 256n; w += 8n) {
    const bit = 1n << (w - 1n);
    assert.ok(operands.has(bit) && operands.has(bit - 1n));
  }
  for (const count of [0n, 1n, 255n, 256n, 257n, max]) {
    assert.ok(pairs.some(([x, y]) => x === sign && y === count));
  }
});

test('BigInt handles exceptional EVM results and sign extension', () => {
  const zero = reference([max, 0n]);
  assert.deepEqual([zero.div, zero.mod, zero.sdiv, zero.smod, zero.inc], [0n, 0n, 0n, 0n, 0n]);
  const overflow = reference([sign, max]);
  assert.deepEqual([overflow.sdiv, overflow.smod, overflow.lshift, overflow.rshift], [-sign, 0n, 0n, 0n]);
  const negative = reference([max - 4n, 2n]);
  assert.deepEqual([negative.sdiv, negative.smod], [-2n, -1n]);
  const cast = reference([128n, 1n]);
  assert.deepEqual([cast.int8, cast.uint8, cast.int16], [-128n, 128n, 128n]);
  assert.equal(reference([0n, 0n]).exp, 1n);
  assert.equal(reference([max, max]).exp, max);
  assert.equal(reference([2n, 256n]).exp, 0n);
});

test('both comparisons reject missing, reordered, malformed and incorrect results', () => {
  const pairs = vectors().slice(0, 2);
  for (const backend of ['lean', 'solidity'] as const) {
    const encode = (fields: bigint[]) =>
      backend === 'lean'
        ? fields.join(' ')
        : '0x' + fields.map((v) => BigInt.asUintN(256, v).toString(16).padStart(64, '0')).join('');
    const rows = pairs.map((pair) => encode(Object.values(reference(pair))));
    assert.equal(compare(backend, pairs, rows), 190);
    for (const invalid of [
      rows.slice(1),
      [...rows, rows[0]],
      [...rows].reverse(),
      [rows[0], rows[0]],
      [rows[0], ''],
      [rows[0], encode([1n])],
    ]) {
      assert.throws(() => compare(backend, pairs, invalid));
    }
    const wrong = { ...reference(pairs[1]), smod: 1n };
    assert.throws(() => compare(backend, pairs, [rows[0], encode(Object.values(wrong))]), /row 1 .*smod/);
  }
});
