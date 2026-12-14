# Formal verification with Lean

Unsafe Math uses Lean 4 to check properties of a mathematical model for all inputs satisfying each theorem's hypotheses. The model represents a Solidity word as `BitVec 256`. The same 256 bits have an unsigned interpretation (`toNat`) and a two's-complement interpretation (`toInt`).

For example, the word with every bit set represents both the largest `uint256` and the signed value `-1`. Adding one produces zero in either interpretation. The arithmetic proofs establish the corresponding rule for every pair of words.

## Run the proofs

Use Node.js 24 and [Elan](https://github.com/leanprover/elan), the Lean toolchain manager. The [toolchain file](../verification/lean/lean-toolchain) selects Lean 4.36.0. Elan can download it on first use. The proofs use Lean's standard library and require no Lake packages, Solidity compiler or chain access.

From the repository root, run the following command.

```sh
pnpm proof:lean
```

From a project with the npm package installed, run the same checker directly.

```sh
node node_modules/@0xdoublesharp/unsafe-math/verification/lean/check.cjs
```

On a workstation using the shared compute broker, run `compute run --class heavy --where local --workload unsafe-math-lean --require-tool lean -- pnpm proof:lean` from the checkout. The checker uses the assigned thread count with a default of two. It passes the sources to Lean in memory. The proof run is opt-in and independent of the Foundry tests, CI and publication.

## What the theorems establish

| Module | Public theorems | Properties |
| :--- | ---: | :--- |
| [Arithmetic](../verification/lean/Arithmetic.lean) | 19 | Addition, subtraction, multiplication, increment and decrement wrap modulo 2^256. Signed results are the unique congruent integers in the signed range. Unsigned exponentiation agrees with modular powers and an independent square-and-multiply model, including zero to the zeroth power. |
| [Division](../verification/lean/Division.lean) | 10 | Both division and remainder return zero on a zero divisor. For nonzero divisors the remainder magnitude is smaller than the divisor magnitude. The quotient and remainder reconstruct the dividend. Signed results use truncation toward zero and the signed overflow case wraps. |
| [Conversions](../verification/lean/Conversions.lean) | 8 | Changing signedness at 256 bits preserves the word. Narrowing retains the low bits and signed conversion interprets the new sign bit. Widening then narrowing preserves the input. Logical shifts use the full count and yield zero at 256 or above. |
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
