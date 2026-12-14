import Arithmetic
import Bitwise
import Conversions
import Division

open UnsafeMath

private def unsigned (word : BitVec 256) : Int := word.toNat
private def flag (value : Bool) : Int := value.toNat

-- Keep results in the order of reference.mts. Use the proved powLoop
-- implementation so evaluating a full-width exponent stays bounded.
private def evaluate (x y : BitVec 256) : List Int :=
  let a : Wrapped := ⟨x⟩
  let b : Wrapped := ⟨y⟩
  let (left, right) := boundedShifts x y
  let widths := (List.range 32).map fun i => (i + 1) * 8
  let values : List Int := [
    unsigned x, unsigned y,
    unsigned (x + y), unsigned (x - y), unsigned (x * y), unsigned (x + 1), unsigned (x - 1),
    unsigned (powLoop 1 x y.toNat),
    (x + y).toInt, (x - y).toInt, (x * y).toInt, (x + 1).toInt, (x - 1).toInt,
    unsigned (evmDiv x y), unsigned (evmMod x y), (evmSdiv x y).toInt, (evmSmod x y).toInt,
    unsigned (a.opAnd b).bits, unsigned (a.opOr b).bits, unsigned (a.opXor b).bits, unsigned a.opNot.bits,
    flag (x == y), flag (x != y),
    flag (x.ult y), flag (x.ule y), flag (y.ult x), flag (y.ule x),
    flag (x.slt y), flag (x.sle y), flag (y.slt x), flag (y.sle x),
    unsigned left, unsigned right]
  values ++ widths.map (fun w => ((x.setWidth w).toNat : Int)) ++
    widths.map (fun w => (x.signExtend w).toInt)

def main : IO Unit := do
  let stdin ← IO.getStdin
  repeat
    let line ← stdin.getLine
    if line.isEmpty then break
    let [some x, some y] := (line.trimAscii.toString.splitOn " ").map String.toNat?
      | throw (IO.userError "Expected two unsigned decimal words")
    let values := evaluate (BitVec.ofNat 256 x) (BitVec.ofNat 256 y)
    IO.println (String.intercalate " " (values.map toString))
