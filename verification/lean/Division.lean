import Std

namespace UnsafeMath

/- Model the four EVM instructions on 256-bit words. Lean's division already
returns zero for a zero divisor, but both Lean remainders return the dividend.
EVM SMOD uses the truncating remainder (srem), not the floored one (smod). -/
def evmDiv (x y : BitVec 256) : BitVec 256 := x / y
def evmSdiv (x y : BitVec 256) : BitVec 256 := x.sdiv y
def evmMod (x y : BitVec 256) : BitVec 256 := if y = 0 then 0 else x % y
def evmSmod (x y : BitVec 256) : BitVec 256 := if y = 0 then 0 else x.srem y

theorem zero_divisor (x : BitVec 256) :
    evmDiv x 0 = 0 ∧ evmMod x 0 = 0 ∧ evmSdiv x 0 = 0 ∧ evmSmod x 0 = 0 := by
  simp [evmDiv, evmMod, evmSdiv, evmSmod]

theorem unsigned_div_mod (x y : BitVec 256) (hy : y ≠ 0) :
    (evmDiv x y).toNat = x.toNat / y.toNat ∧
    (evmMod x y).toNat = x.toNat % y.toNat := by
  rw [evmDiv, evmMod, ite_eq_right hy, BitVec.toNat_udiv, BitVec.toNat_umod]
  exact ⟨rfl, rfl⟩

theorem unsigned_recompose (x y : BitVec 256) (hy : y ≠ 0) :
    (evmDiv x y).toNat * y.toNat + (evmMod x y).toNat = x.toNat ∧
    (evmMod x y).toNat < y.toNat := by
  obtain ⟨hq, hr⟩ := unsigned_div_mod x y hy
  rw [hq, hr]
  exact ⟨Nat.div_add_mod' _ _, Nat.mod_lt _ (BitVec.toNat_pos_of_ne_zero hy)⟩

-- Truncate toward zero in ℤ, then keep the low 256 bits, even on overflow.
theorem signed_quotient_word (x y : BitVec 256) :
    evmSdiv x y = BitVec.ofInt 256 (x.toInt.tdiv y.toInt) := by
  apply BitVec.eq_of_toInt_eq
  rw [evmSdiv, BitVec.toInt_sdiv, BitVec.toInt_ofInt]

theorem signed_quotient_exact (x y : BitVec 256) (h : x ≠ BitVec.intMin 256 ∨ y ≠ -1) :
    (evmSdiv x y).toInt = x.toInt.tdiv y.toInt :=
  BitVec.toInt_sdiv_of_ne_or_ne x y h

theorem signed_remainder (x y : BitVec 256) (hy : y ≠ 0) :
    (evmSmod x y).toInt = x.toInt.tmod y.toInt := by
  rw [evmSmod, ite_eq_right hy, BitVec.toInt_srem]

theorem signed_overflow :
    evmSdiv (BitVec.intMin 256) (-1) = BitVec.intMin 256 ∧
    evmSmod (BitVec.intMin 256) (-1) = 0 := by
  refine ⟨BitVec.intMin_sdiv_neg_one, ?_⟩
  apply BitVec.eq_of_toInt_eq
  rw [signed_remainder (BitVec.intMin 256) (-1) (by decide), show (0 : BitVec 256).toInt = 0 by rfl,
    show (-1 : BitVec 256).toInt = -1 by decide, Int.tmod_neg, Int.tmod_one]

theorem signed_remainder_sign (x y : BitVec 256) (hr : evmSmod x y ≠ 0) :
    (evmSmod x y).toInt.sign = x.toInt.sign := by
  have hy : y ≠ 0 := by
    intro h
    exact hr (by simp [evmSmod, h])
  have hnd : ¬ y.toInt ∣ x.toInt := by
    intro hd
    apply hr
    rw [evmSmod, ite_eq_right hy]
    exact BitVec.srem_zero_of_dvd hd
  rw [signed_remainder x y hy, Int.sign_tmod, ite_eq_right hnd]

theorem signed_remainder_bound (x y : BitVec 256) (hy : y ≠ 0) :
    (evmSmod x y).toInt.natAbs < y.toInt.natAbs := by
  rw [signed_remainder x y hy, Int.natAbs_tmod]
  apply Nat.mod_lt
  apply Int.natAbs_pos.mpr
  exact fun h => hy (BitVec.eq_of_toInt_eq h)

-- The identity holds in word arithmetic even when MIN / -1 wraps.
theorem signed_recompose (x y : BitVec 256) (hy : y ≠ 0) :
    evmSdiv x y * y + evmSmod x y = x := by
  have h := congrArg (BitVec.ofInt 256) (Int.tdiv_mul_add_tmod x.toInt y.toInt)
  rw [BitVec.ofInt_add, BitVec.ofInt_mul, ← signed_quotient_word,
    ← signed_remainder x y hy, BitVec.ofInt_toInt, BitVec.ofInt_toInt, BitVec.ofInt_toInt] at h
  exact h

end UnsafeMath
