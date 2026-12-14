# Formal verification with Lean

Unsafe Math uses Lean 4 to check properties of a mathematical model for all inputs satisfying each theorem's hypotheses. The model represents a Solidity word as `BitVec 256`. The same 256 bits have an unsigned interpretation (`toNat`) and a two's-complement interpretation (`toInt`).

For example, the word with every bit set represents both the largest `uint256` and the signed value `-1`. Adding one produces zero in either interpretation. The arithmetic proofs establish the corresponding rule for every pair of words.

## Run the proofs

Use Node.js 24 and [Elan](https://github.com/leanprover/elan), the Lean toolchain manager. The [toolchain file](../verification/lean/lean-toolchain) selects Lean 4.36.0. Elan can download it on first use. The proofs use Lean's standard library and require no Lake packages, Solidity compiler or chain access.

From a source checkout, run the proof and TypeScript comparison together.

```sh
pnpm proof:lean
```

With the npm package installed, run the standalone checker to verify the 44 public theorems, their axioms, and the reviewed Solidity source hashes.

```sh
node node_modules/@0xdoublesharp/unsafe-math/verification/lean/check.cjs
```

## Comparing Lean, TypeScript, and Solidity

The [TypeScript reference](https://github.com/0xdoublesharp/unsafe-math/blob/v0.0.20/verification/reference.mts) uses native BigInt arithmetic. It interprets the same word with `BigInt.asUintN` and `BigInt.asIntN`, handles zero divisors explicitly, and reduces intermediate powers modulo 2^256.

Both comparisons run from a source checkout. The npm archive omits the test harnesses.

| Command | What runs |
| :--- | :--- |
| `pnpm proof:lean` | Lean checks the proofs, then the evaluator imports those checked modules and returns signed and unsigned decimal results. CI runs this job separately. |
| `pnpm test:reference` | Foundry compiles a Solidity 0.8.19 test contract that calls the library. TypeScript checks the returned ABI words. This runs as part of `pnpm validate`. |

Each evaluator receives the same 256 input pairs. They include 144 combinations of edge values, 62 cases around narrower sign boundaries, and 50 pairs generated from a fixed seed. Examples include `0 ** 0`, `int256.min / -1`, `-5 % 2`, and shifts by 255, 256, 257, and the largest unsigned word.

For every pair, the runner checks both input words and 95 results, including signed and unsigned casts at all 32 integer widths. Each evaluator must match 24,320 results. Missing or reordered rows, malformed values, and incorrect results fail the check. A result mismatch identifies the input pair, operation, and both values.

The comparisons exercise selected calls and inputs. Only the Lean theorems establish properties for all inputs covered by their hypotheses. The separate Foundry tests exercise the API overloads and run seeded fuzz tests.

## What the theorems establish

| Module | Public theorems | Properties |
| :--- | ---: | :--- |
| [Arithmetic](../verification/lean/Arithmetic.lean) | 19 | Addition, subtraction, multiplication, increment and decrement wrap modulo 2^256. Signed results are the unique congruent integers in the signed range. Unsigned exponentiation agrees with modular powers and an independent square-and-multiply model, including zero to the zeroth power. |
| [Division](../verification/lean/Division.lean) | 10 | Both division and remainder return zero on a zero divisor. For nonzero divisors the remainder magnitude is smaller than the divisor magnitude. The quotient and remainder reconstruct the dividend. Signed results use truncation toward zero and the signed overflow case wraps. |
| [Conversions](../verification/lean/Conversions.lean) | 9 | Changing signedness at 256 bits preserves the word. Narrowing retains the low bits and signed conversion interprets the new sign bit. Widening then narrowing preserves the input. The bounded evaluator agrees with logical shifts for every count, including counts of 256 or more, which give zero. |
| [Bitwise](../verification/lean/Bitwise.lean) | 6 | Direct helpers agree with the wrapped operator model. Each result bit follows the corresponding Boolean operation. Complementary masks partition a word. Equality preserves bits and ordering respects the signed or unsigned interpretation. |

### Division and remainder

The EVM instructions `DIV`, `SDIV`, `MOD` and `SMOD` return zero when the divisor is zero. Lean's default remainder at zero would return the dividend. The definitions `evmMod` and `evmSmod` handle this case explicitly. For a nonzero divisor, `evmSmod` uses Lean's `srem` so a nonzero result has the dividend's sign.

For example, `-5 / 2` gives `-2` and `-5 % 2` gives `-1`. For `int256.min / -1`, the mathematical quotient is too large for an `int256`. The stored quotient wraps to `int256.min` and the remainder is zero. The theorem `signed_recompose` proves that multiplying the quotient by the divisor and adding the remainder recovers the original word, including in this overflow case. It requires a nonzero divisor.

### Bitwise helpers in 0.0.19

For a mask `m` and wrapped value `x`, the previous `and` helper wrapped `m` and called the overloaded `&` operator. The current helper unwraps `x`, applies `&` to the two integers and wraps the result. The theorem `helper_equivalence` covers this change for `and`, `or`, `xor` and `not`. The separate `bitwise_spec` theorem checks the Boolean result at every bit position. The [gas report](../GAS_REPORT.md) measures the compiled cost separately.

## How the proofs relate to Solidity

The [checker](../verification/lean/check.cjs) compares the production file list and SHA-256 digests against the reviewed sources. It checks the expected theorem count in each module, treats Lean warnings as errors and queries the transitive axioms of every public theorem. Only Lean's standard `propext`, `Classical.choice` and `Quot.sound` are allowed. A missing proof, an unexpected axiom or a source mismatch fails the command.

The source checks detect changes, including comments and formatting. The mapping from Solidity expressions and assembly instructions to the model is manual. Lean does not compile Solidity, prove the compiler correct, verify deployed bytecode or establish gas costs. Callers still choose whether wrapping, truncation and zero-divisor results suit their application.

When the Solidity sources change, review the affected definitions and theorem statements against the implementation before updating the digests. Check the direct methods in [PrimitiveUnsafeMath](../contracts/PrimitiveUnsafeMath.sol) and [UnsafeMath](../contracts/UnsafeMath.sol), including assembly, then follow the helper and operator calls in [U256](../contracts/types/U256.sol) and [I256](../contracts/types/I256.sol). Extend the proofs and Solidity regression tests for changed behavior. Run both `pnpm proof:lean` and `pnpm validate`.
