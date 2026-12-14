import assert from 'node:assert/strict';

type Pair = readonly [bigint, bigint];
const uint = (x: bigint) => BigInt.asUintN(256, x);
const int = (x: bigint) => BigInt.asIntN(256, x);
const widths = Array.from({ length: 32 }, (_, i) => 8 * (i + 1));

// Both backends receive only the inputs. Neither sees the expected results.
export function vectors(): Pair[] {
  const sign = 1n << 255n;
  const edges = [0n, 1n, 2n, 3n, 5n, 255n, 256n, 257n, sign - 1n, sign, uint(-1n), uint(-5n)];
  const pairs = edges.flatMap((x) => edges.map((y): Pair => [x, y]));
  // The edge grid already covers the 256-bit sign boundary.
  for (const width of widths.slice(0, -1)) {
    const bit = BigInt(width - 1);
    pairs.push([(1n << bit) - 1n, bit], [1n << bit, bit + 1n]);
  }
  let state = 0x7b19a2d3e4f5n;
  function sample() {
    state = uint(state * 6364136223846793005n + 1442695040888963407n);
    return state;
  }
  for (let i = 0; i < 50; ++i) pairs.push([sample(), sample()]);
  return pairs;
}

// Scan from the most significant bit, reducing after every step. Even the
// largest exponent needs only 256 steps, without constructing the exact power.
function pow(base: bigint, exponent: bigint) {
  let result = 1n;
  for (const bit of exponent.toString(2)) {
    result = uint(result * result);
    if (bit === '1') result = uint(result * base);
  }
  return result;
}

// Order matches Compare.lean and Reference.t.sol. Keep signed values signed
// until the ABI boundary so the Lean comparison also checks interpretation.
export function reference([x, y]: Pair): Record<string, bigint> {
  const a = int(x);
  const b = int(y);
  const result: Record<string, bigint> = {
    x,
    y,
    add: uint(x + y),
    sub: uint(x - y),
    mul: uint(x * y),
    inc: uint(x + 1n),
    dec: uint(x - 1n),
    exp: pow(x, y),
    sadd: int(a + b),
    ssub: int(a - b),
    smul: int(a * b),
    sinc: int(a + 1n),
    sdec: int(a - 1n),
    div: y === 0n ? 0n : x / y,
    mod: y === 0n ? 0n : x % y,
    sdiv: b === 0n ? 0n : int(a / b),
    smod: b === 0n ? 0n : a % b,
    and: x & y,
    or: x | y,
    xor: x ^ y,
    not: uint(~x),
    eq: BigInt(x === y),
    neq: BigInt(x !== y),
    lt: BigInt(x < y),
    lte: BigInt(x <= y),
    gt: BigInt(x > y),
    gte: BigInt(x >= y),
    slt: BigInt(a < b),
    sle: BigInt(a <= b),
    sgt: BigInt(a > b),
    sge: BigInt(a >= b),
    lshift: y >= 256n ? 0n : uint(x << y),
    rshift: y >= 256n ? 0n : x >> y,
  };
  for (const w of widths) result['uint' + w] = BigInt.asUintN(w, x);
  for (const w of widths) result['int' + w] = BigInt.asIntN(w, x);
  return result;
}

export function compare(backend: 'lean' | 'solidity', pairs: Pair[], rows: string[]) {
  assert.ok(pairs.length > 0, 'No reference inputs');
  assert.equal(rows.length, pairs.length, backend + ' row count');
  let checks = 0;
  for (const [i, pair] of pairs.entries()) {
    const row = rows[i];
    const expected = Object.entries(reference(pair));
    const context = backend + ' row ' + i + ' (' + pair.join(', ') + ')';
    if (backend === 'solidity') assert.match(row, /^0x(?:[0-9a-fA-F]{64})+$/, context);
    else assert.match(row, /^-?\d+(?: -?\d+)*$/, context);
    const fields =
      backend === 'solidity'
        ? row
            .slice(2)
            .match(/.{64}/g)!
            .map((s) => '0x' + s)
        : row.split(' ');
    assert.equal(fields.length, expected.length, context + ' field count');
    for (const [j, [name, value]] of expected.entries()) {
      const actual = BigInt(fields[j]);
      const target = backend === 'solidity' ? uint(value) : value;
      assert.equal(actual, target, context + ' ' + name + ': got ' + actual + ', expected ' + target);
    }
    checks += expected.length - 2; // The first two fields identify the input pair.
  }
  return checks;
}
