module Main where

import Data.Array.Unboxed (UArray, accumArray, (!))
import Data.Bits (setBit, testBit, (.|.))
import Data.List (elemIndex, intercalate, nub)
import Data.Word (Word64)
import System.Environment (getArgs)

data Beacon = Crow | Moon | Sun | Cloud
  deriving (Bounded, Enum, Eq, Show)

type Order = (Beacon, Beacon, Beacon, Beacon)

beacons :: [Beacon]
beacons = [minBound .. maxBound]

orders :: [Order]
orders = [(a, b, c, d) | a <- beacons, b <- beacons, c <- beacons, d <- beacons]

followsClues :: Order -> Bool
followsClues (a, b, c, d) =
  case (elemIndex Moon order, elemIndex Crow order, elemIndex Sun order, elemIndex Cloud order) of
    (Just moon, Just crow, Just sun, Just cloud) ->
      moon > 0 && moon < 3 && cloud == sun + 1 && crow < moon
    _ -> False
  where order = [a, b, c, d]

-- Four base-4 digits address the 256 possible orders without collisions.
index :: Order -> Int
index (a, b, c, d) = fromEnum a * 64 + fromEnum b * 16 + fromEnum c * 4 + fromEnum d

-- Four unboxed words hold the truth table in 32 bytes of payload.
truthTable :: UArray Int Word64
truthTable = accumArray (.|.) 0 (0, 3)
  [ (word, setBit 0 bit)
  | order <- orders
  , followsClues order
  , let (word, bit) = index order `divMod` 64
  ]

lookupOrder :: Order -> Bool
lookupOrder order = testBit (truthTable ! word) bit
  where (word, bit) = index order `divMod` 64

main :: IO ()
main = do
  args <- getArgs
  let answers = map lookupOrder orders
  if length (nub (map index orders)) /= 256 || answers /= map followsClues orders
    then fail "CAMO truth table disagrees with the clues"
    else case (args, filter lookupOrder orders) of
      (["--table"], [_]) -> putStrLn [if accepted then '1' else '0' | accepted <- answers]
      ([], [(a, b, c, d)]) -> putStrLn (intercalate "," (map atom [a, b, c, d]))
      _ -> fail "Usage: Eclipse [--table]. CAMO must have exactly one solution."
  where
    atom Crow = "crow"
    atom Moon = "moon"
    atom Sun = "sun"
    atom Cloud = "cloud"
