import Std

namespace UnsafeMath

-- Both Solidity wrapper types preserve all bits. Only their ordering differs.
structure Wrapped where
  bits : BitVec 256

namespace Wrapped

-- Operators in contracts/types/{U256,I256}.sol take two wrapped operands.
def opAnd (a b : Wrapped) : Wrapped := ⟨a.bits &&& b.bits⟩
def opOr  (a b : Wrapped) : Wrapped := ⟨a.bits ||| b.bits⟩
def opXor (a b : Wrapped) : Wrapped := ⟨a.bits ^^^ b.bits⟩
def opNot (a : Wrapped) : Wrapped := ⟨~~~a.bits⟩

end Wrapped

-- The new U256 helpers use a primitive mask directly, as I256 already did.
-- Each result equals the former implementation through the overloaded operator.
theorem helper_equivalence (a : Wrapped) (mask : BitVec 256) :
    Wrapped.mk (a.bits &&& mask) = a.opAnd ⟨mask⟩ ∧
    Wrapped.mk (a.bits ||| mask) = a.opOr ⟨mask⟩ ∧
    Wrapped.mk (a.bits ^^^ mask) = a.opXor ⟨mask⟩ ∧
    Wrapped.mk (~~~a.bits) = a.opNot :=
  ⟨rfl, rfl, rfl, rfl⟩

-- Independent Boolean specification at each of the 256 bit positions.
theorem bitwise_spec (a b : Wrapped) (i : Nat) (hi : i < 256) :
    (a.opAnd b).bits.getLsbD i = (a.bits.getLsbD i && b.bits.getLsbD i) ∧
    (a.opOr b).bits.getLsbD i = (a.bits.getLsbD i || b.bits.getLsbD i) ∧
    (a.opXor b).bits.getLsbD i = (a.bits.getLsbD i ^^ b.bits.getLsbD i) ∧
    a.opNot.bits.getLsbD i = (!a.bits.getLsbD i) := by
  simp [Wrapped.opAnd, Wrapped.opOr, Wrapped.opXor, Wrapped.opNot, hi]

-- A mask and its complement split a word into disjoint parts without loss.
theorem mask_partition (x mask : BitVec 256) :
    ((x &&& mask) ||| (x &&& ~~~mask)) = x ∧
    ((x &&& mask) &&& (x &&& ~~~mask)) = 0 := by
  constructor
  · rw [← BitVec.and_or_distrib_left, BitVec.or_not_self, BitVec.and_allOnes]
  · rw [← BitVec.and_assoc, BitVec.and_comm (x &&& mask) x, ← BitVec.and_assoc x x,
        BitVec.and_self, BitVec.and_assoc, BitVec.and_not_self]
    exact BitVec.and_zero

theorem equality_independent_of_sign (x y : BitVec 256) :
    (x.toNat = y.toNat ↔ x = y) ∧ (x.toInt = y.toInt ↔ x = y) := by
  exact ⟨⟨BitVec.eq_of_toNat_eq, congrArg BitVec.toNat⟩,
         ⟨BitVec.eq_of_toInt_eq, congrArg BitVec.toInt⟩⟩

-- Comparing the same two words as signed instead of unsigned reverses
-- strict order exactly when their sign bits differ.
theorem signed_order (x y : BitVec 256) :
    decide (x.toInt < y.toInt) = ((x.msb != y.msb) ^^ decide (x.toNat < y.toNat)) :=
  BitVec.slt_eq_ult

theorem comparison_spec (x y : BitVec 256) :
    (x.ult y ↔ x.toNat < y.toNat) ∧ (x.ule y ↔ x.toNat ≤ y.toNat) ∧
    (x.slt y ↔ x.toInt < y.toInt) ∧ (x.sle y ↔ x.toInt ≤ y.toInt) :=
  ⟨BitVec.ult_iff_toNat_lt, BitVec.ule_iff_toNat_le,
    BitVec.slt_iff_toInt_lt, BitVec.sle_iff_toInt_le⟩

end UnsafeMath
