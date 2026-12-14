import Std

/-!
Unchecked arithmetic on EVM words. The same bit-vector operations implement
both APIs. Only the interpretation of their arguments and results changes.
-/

namespace UnsafeMath

theorem unsigned_add (x y : BitVec 256) :
    (x + y).toNat = (x.toNat + y.toNat) % 2 ^ 256 :=
  BitVec.toNat_add x y

-- Add a full modulus first so Nat subtraction never saturates at zero.
theorem unsigned_sub (x y : BitVec 256) :
    (x - y).toNat = (x.toNat + 2 ^ 256 - y.toNat) % 2 ^ 256 := by
  rw [Nat.add_sub_assoc (Nat.le_of_lt y.isLt), BitVec.toNat_sub']

theorem unsigned_mul (x y : BitVec 256) :
    (x * y).toNat = (x.toNat * y.toNat) % 2 ^ 256 :=
  BitVec.toNat_mul x y

theorem unsigned_inc (x : BitVec 256) :
    (x + 1#256).toNat = (x.toNat + 1) % 2 ^ 256 := by
  rw [unsigned_add, BitVec.toNat_one (by decide)]

theorem unsigned_dec (x : BitVec 256) :
    (x - 1#256).toNat = (x.toNat + 2 ^ 256 - 1) % 2 ^ 256 := by
  rw [unsigned_sub, BitVec.toNat_one (by decide)]

theorem unsigned_inc_max (x : BitVec 256) (h : x.toNat = 2 ^ 256 - 1) :
    (x + 1#256).toNat = 0 := by
  rw [unsigned_inc, h]

theorem unsigned_dec_zero : (0#256 - 1#256).toNat = 2 ^ 256 - 1 := by
  rw [unsigned_dec, BitVec.toNat_zero]

/-- Decode the low 256 bits as a two's-complement integer. -/
def signedWrap (z : Int) : Int :=
  let low := z % 2 ^ 256
  if low < 2 ^ 255 then low else low - 2 ^ 256

/-- The result is the unique in-range integer congruent to the exact result. -/
theorem signedWrap_spec (z r : Int) :
    signedWrap z = r ↔ -(2 ^ 255) ≤ r ∧ r < 2 ^ 255 ∧ (2 : Int) ^ 256 ∣ r - z :=
  Int.bmod_eq_iff (a := z) (c := r) (by decide : 0 < (2 : Nat) ^ 256)

theorem signed_add (x y : BitVec 256) :
    (x + y).toInt = signedWrap (x.toInt + y.toInt) :=
  BitVec.toInt_add x y

theorem signed_sub (x y : BitVec 256) :
    (x - y).toInt = signedWrap (x.toInt - y.toInt) :=
  BitVec.toInt_sub

theorem signed_mul (x y : BitVec 256) :
    (x * y).toInt = signedWrap (x.toInt * y.toInt) :=
  BitVec.toInt_mul x y

theorem signed_inc (x : BitVec 256) :
    (x + 1#256).toInt = signedWrap (x.toInt + 1) := by
  rw [signed_add, BitVec.toInt_one (by decide)]

theorem signed_dec (x : BitVec 256) :
    (x - 1#256).toInt = signedWrap (x.toInt - 1) := by
  rw [signed_sub, BitVec.toInt_one (by decide)]

theorem signed_inc_max (x : BitVec 256) (h : x.toInt = 2 ^ 255 - 1) :
    (x + 1#256).toInt = -(2 ^ 255) := by
  rw [signed_inc, h]
  decide

theorem signed_dec_min (x : BitVec 256) (h : x.toInt = -(2 ^ 255)) :
    (x - 1#256).toInt = 2 ^ 255 - 1 := by
  rw [signed_dec, h]
  decide

/-- EXP interprets both arguments as unsigned, including all 256 exponent bits. -/
theorem unsigned_exp (base exponent : BitVec 256) :
    (base ^ exponent.toNat).toNat = base.toNat ^ exponent.toNat % 2 ^ 256 :=
  BitVec.toNat_pow base exponent.toNat

theorem zero_exp_zero : 0#256 ^ (0#256).toNat = 1#256 := rfl

/-- Model the independent square-and-multiply reference in TestBase.pow. -/
def powLoop (acc base : BitVec 256) (e : Nat) : BitVec 256 :=
  if e = 0 then acc
  else powLoop (if e % 2 = 1 then acc * base else acc) (base * base) (e / 2)
termination_by e
decreasing_by omega

private theorem square_pow (base : BitVec 256) (n : Nat) :
    (base * base) ^ n = base ^ (n + n) := by
  induction n with
  | zero => rfl
  | succ n ih =>
    rw [BitVec.pow_succ, ih, ← BitVec.mul_assoc, ← BitVec.pow_succ, ← BitVec.pow_succ]
    rw [show n + n + 1 + 1 = n.succ + n.succ by omega]

theorem powLoop_invariant (acc base : BitVec 256) (e : Nat) :
    powLoop acc base e = acc * base ^ e := by
  induction e using Nat.strongRecOn generalizing acc base with
  | ind e ih =>
    rw [powLoop]
    split
    · subst e
      rw [BitVec.pow_zero, BitVec.mul_one]
    · rw [ih (e / 2) (by omega), square_pow]
      split
      · rw [BitVec.mul_assoc, BitVec.mul_comm base, ← BitVec.pow_succ]
        rw [show e / 2 + e / 2 + 1 = e by omega]
      · rw [show e / 2 + e / 2 = e by omega]

theorem exp_reference (base exponent : BitVec 256) :
    (powLoop 1#256 base exponent.toNat).toNat = base.toNat ^ exponent.toNat % 2 ^ 256 := by
  rw [powLoop_invariant, BitVec.one_mul, unsigned_exp]

end UnsafeMath
