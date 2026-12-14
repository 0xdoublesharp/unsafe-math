# Changelog

## 0.0.20, 2026-12-14

- Compare Lean and compiled Solidity against the same independent TypeScript BigInt reference in CI. Each comparison checks 95 results for each of 256 input pairs.
- Prove that the bounded shift evaluator agrees with 256-bit logical shifts for every shift count. The package includes all 44 public Lean theorems and the standalone checker.
- Simplify development setup. Build outputs now default to the ignored `.unsafe-math/` directory. An absolute `UNSAFE_MATH_BUILD_DIR` still overrides it.
- Separate Foundry artifacts and caches by compiler version so repeated validation runs use the intended compiler for gas measurements.
- Clarify bitwise masks, shifts, casts, and exceptional arithmetic in Solidity comments. The public APIs and executable Solidity code are unchanged.

## 0.0.19, 2026-12-14

- Apply `U256` bitwise helpers directly to the underlying integers. With Solidity 0.8.19 and optimization disabled, `and`, `or` and `xor` each use 84 gas instead of 132, and `not` uses 61 instead of 104. Arithmetic behavior, imports and public APIs are unchanged.
- Pin the gas benchmark settings, verify compiler metadata for every measured contract and reject zero gas readings.
- Reject duplicate coverage records and mismatched function names. Include the release tests in `pnpm validate`.
- Verify an existing npm release against its original Git tag even after the package on `main` changes.
- Include optional [Lean proofs](docs/formal-verification.md) of the 256-bit model, with a pinned toolchain, source checks and an axiom check for each public theorem.

## 0.0.18, 2026-11-08

- Update Prettier to 3.9.10, pnpm to 12.18.0, Foundry to v1.9.0, and the publishing CLI to npm 12.2.2. Use Node.js 24 for development and CI.
- Run correctness and coverage checks on Solidity 0.8.38, with its pinned official compiler checksum and commit. Keep primitive compatibility at 0.8.0 and the full API and gas comparisons at 0.8.19.
- Publish stable GitHub releases through npm trusted publishing with provenance, bounded registry retries, verification-only recovery, and public tarball integrity checks.
- Point package metadata and publishing at the 0xdoublesharp GitHub organization.
- Refresh the development and release instructions.
- Preserve all arithmetic behavior, Solidity imports, and public APIs.

## 0.0.17, 2026-10-22

- Add the missing U256 conversions to uint248, uint240, and uint232.
- Correct the signed division regression and exercise every production function with boundary inputs.
- Preserve modular arithmetic, truncating conversions, and zero results for zero divisors.
- Replace Yarn and Hardhat with pnpm 11.21.0 and native Foundry v1.8.5 tests, with no parser dependency or submodule.
- Add standalone PrimitiveUnsafeMath arithmetic for Solidity 0.8.0+; keep the full wrapper and operator API at 0.8.19+.
- Test correctness with Solidity 0.8.35 and both actual minimum compiler versions. Verify pinned compiler downloads against official checksums.
- Add deterministic boundary and fuzz tests, a per-file 100% coverage gate, tooling regression tests, and CI.
- Measure 97 gas comparisons on Solidity 0.8.19 after coverage and publish arithmetic savings and wrapper overhead.
- Correct the compiler minimum, I256 signatures, and all README examples; compile examples during tests.
- Redesign the README with a compact logo, compatibility guide, working examples, and a colored gas chart.
- Include the MIT license, gas report, chart assets, and this changelog in the package. Compile the extracted full API and run primitive tests against the archive at their minimum versions.
