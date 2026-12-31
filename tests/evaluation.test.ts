import { expect, it } from 'vitest'
import { describeEvaluation, formatEvaluation, fromSideToMove, winChance } from '../src/lib/evaluation'
import { gradeMove, moveAccuracy } from '../src/lib/review'

it('turns the engine’s score to White’s side', () => {
  expect(fromSideToMove({ cp: 80 }, 'b')).toEqual({ cp: -80 })
  expect(fromSideToMove({ mate: 3 }, 'b')).toEqual({ mate: -3 })
  expect(Object.is(fromSideToMove({ cp: 0 }, 'b').cp, 0)).toBe(true)
})

it('gives even positions half the bar', () => {
  expect(winChance({ cp: 0 })).toBe(50)
  expect(winChance({ cp: 100 })).toBeCloseTo(59.1, 1)
  expect(winChance({ cp: 250 }) + winChance({ cp: -250 })).toBeCloseTo(100)
  expect(winChance({ mate: -2 })).toBe(0)
})

it('prints and describes evaluations', () => {
  expect([{ cp: 134 }, { cp: -60 }, { cp: -3 }].map(formatEvaluation)).toEqual(['+1.3', '−0.6', '0.0'])
  expect(formatEvaluation({ mate: -4 })).toBe('−M4')
  expect(describeEvaluation({ cp: 10 })).toBe('The position is about even')
  expect(describeEvaluation({ mate: -4 })).toBe('Black has mate in 4')
  expect(describeEvaluation({ cp: 700 })).toBe('White is winning')
})

it('grades moves by winning chance lost', () => {
  expect([0, 4.9, 5, 10, 15].map((loss) => gradeMove(loss, false))).toEqual([
    'good', 'good', 'inaccuracy', 'mistake', 'blunder',
  ])
  expect(gradeMove(0, true)).toBe('best')
  expect(moveAccuracy(0)).toBeCloseTo(100, 1)
  expect(moveAccuracy(100)).toBe(0)
})
