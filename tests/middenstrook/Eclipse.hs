module Main where

import Data.List (elemIndex, intercalate, permutations)

beacons :: [String]
beacons = ["crow", "moon", "sun", "cloud"]

followsClues :: [String] -> Bool
followsClues order =
  case (elemIndex "moon" order, elemIndex "crow" order, elemIndex "sun" order, elemIndex "cloud" order) of
    (Just moon, Just crow, Just sun, Just cloud) ->
      moon > 0 && moon < length order - 1 && cloud == sun + 1 && crow < moon
    _ -> False

main :: IO ()
main =
  case filter followsClues (permutations beacons) of
    [solution] -> putStrLn (intercalate "," solution)
    _ -> fail "CAMO must have exactly one solution"
