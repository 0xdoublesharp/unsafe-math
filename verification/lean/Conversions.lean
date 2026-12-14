import Std

namespace UnsafeMath

-- U256 and I256 interpret the same word. Changing signedness preserves every bit.
theorem reinterpret256 (x : BitVec 256) :
    BitVec.ofInt 256 (x.toNat : Int) = x ∧
    BitVec.ofNat 256 (x.toInt % 2 ^ 256).toNat = x := by
  rw [BitVec.toInt_emod_two_pow, Int.toNat_natCast, BitVec.ofInt_natCast,
      BitVec.ofNat_toNat, BitVec.setWidth_eq]
  exact ⟨rfl, rfl⟩

-- Every width up to 256 is covered, including all 32 Solidity byte widths.
-- A negative I256 yields the same low bits as its unsigned representation.
theorem narrowUnsigned (x : BitVec 256) {w : Nat} (hw : w ≤ 256) :
    (x.setWidth w).toNat = x.toNat % 2 ^ w ∧
    ((x.setWidth w).toNat : Int) = x.toInt % 2 ^ w := by
  refine ⟨BitVec.toNat_setWidth w x, ?_⟩
  have dvd : (2 : Int) ^ w ∣ 2 ^ 256 := Int.ofNat_dvd.mpr (Nat.pow_dvd_pow 2 hw)
  rw [← Int.emod_emod_of_dvd x.toInt dvd, BitVec.toInt_emod_two_pow, BitVec.toNat_setWidth]
  exact Int.natCast_emod x.toNat (2 ^ w)

-- Signed narrowing keeps those bits, then uses the new high bit as the sign.
theorem narrowSigned (x : BitVec 256) {w : Nat} (hw : w ≤ 256) :
    x.signExtend w = x.setWidth w ∧
    (x.signExtend w).toInt =
      let low := x.toNat % 2 ^ w
      if 2 ^ (w - 1) ≤ low then (low : Int) - 2 ^ w else (low : Int) := by
  rw [BitVec.signExtend_eq_setWidth_of_le x hw, BitVec.toInt_eq_msb_cond,
      BitVec.msb_eq_decide, BitVec.toNat_setWidth]
  simp

-- Widening preserves the interpreted value. Narrowing back recovers the word.
theorem signExtendRoundTrip {w : Nat} (x : BitVec w) (hw : w ≤ 256) :
    (x.signExtend 256).toInt = x.toInt ∧ (x.signExtend 256).setWidth w = x := by
  refine ⟨BitVec.toInt_signExtend_of_le hw, ?_⟩
  ext i hi
  rw [BitVec.getElem_setWidth, BitVec.getLsbD_eq_getElem (Nat.lt_of_lt_of_le hi hw),
      BitVec.getElem_signExtend, dite_eq_left hi]

theorem zeroExtendRoundTrip {w : Nat} (x : BitVec w) (hw : w ≤ 256) :
    (x.setWidth 256).toNat = x.toNat ∧ (x.setWidth 256).setWidth w = x := by
  refine ⟨BitVec.toNat_setWidth_of_le hw, ?_⟩
  rw [BitVec.setWidth_setWidth_of_le x hw, BitVec.setWidth_eq]

-- Both count overloads supply a full 256-bit word. Counts are never masked.
theorem shifts_ge_256 (x count : BitVec 256) (h : 256 ≤ count.toNat) :
    x <<< count = 0#256 ∧ x >>> count = 0#256 := by
  rw [BitVec.shiftLeft_eq', BitVec.ushiftRight_eq']
  exact ⟨BitVec.shiftLeft_eq_zero h, BitVec.ushiftRight_eq_zero h⟩

-- Avoid materializing an enormous intermediate Nat for a full-word left shift.
def boundedShifts (x count : BitVec 256) : BitVec 256 × BitVec 256 :=
  if count.toNat < 256 then (x <<< count, x >>> count) else (0#256, 0#256)

theorem boundedShifts_spec (x count : BitVec 256) :
    boundedShifts x count = (x <<< count, x >>> count) := by
  unfold boundedShifts
  split
  · rfl
  next h =>
    obtain ⟨hl, hr⟩ := shifts_ge_256 x count (Nat.le_of_not_lt h)
    rw [hl, hr]

theorem lshift_spec (x count : BitVec 256) :
    (x <<< count).toNat =
      if count.toNat < 256 then (x.toNat * 2 ^ count.toNat) % 2 ^ 256 else 0 := by
  split
  · rw [BitVec.shiftLeft_eq', BitVec.toNat_shiftLeft, Nat.shiftLeft_eq]
  next h => rw [(shifts_ge_256 x count (Nat.le_of_not_lt h)).1, BitVec.toNat_zero]

theorem rshift_spec (x count : BitVec 256) :
    (x >>> count).toNat =
      if count.toNat < 256 then x.toNat / 2 ^ count.toNat else 0 := by
  split
  · rw [BitVec.ushiftRight_eq', BitVec.toNat_ushiftRight, Nat.shiftRight_eq_div_pow]
  next h => rw [(shifts_ge_256 x count (Nat.le_of_not_lt h)).2, BitVec.toNat_zero]

end UnsafeMath
