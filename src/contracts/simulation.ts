import { z } from 'zod'
import { ticker, money } from './contracts'

export const outcomes = [
  'Continuation',
  'Failure',
  'Incomplete',
  'Invalidated',
  'False confirmation',
  'Delayed',
  'Reversal',
  'Flat',
  'Random',
] as const
export const stages = ['Beginner', 'Intermediate', 'Advanced'] as const
export const lesson = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,80}$/),
    outcome: z.enum(outcomes).default('Random'),
    bars: z.int().min(24).max(360).default(60),
    frame: z
      .int()
      .refine((n) => [5, 15, 30, 60, 180, 300].includes(n))
      .default(5),
    noise: z.number().min(0).max(3).default(1),
    difficulty: z.enum(stages).default('Intermediate'),
    tolerance: z.number().min(0.01).max(0.25).default(0.08),
    initial: money.optional(),
    reaction: z.enum(['Expected', 'Opposite', 'Recover', 'Reverse', 'Random']).default('Expected'),
  })
  .strict()
export const sequence = z.array(lesson).min(1).max(12)
export type Lesson = z.infer<typeof lesson>
export type Definition = {
  id: string
  name: string
  category: string
  direction: 'Bullish' | 'Bearish' | 'Neutral'
  difficulty: (typeof stages)[number]
  description: string
  context: string
  formation: string
  confirmation: string
  invalidation: string
  volume: string
  risk: string
  mistake: string
  duration: number
  volatility: number
  version: number
  markets: string[]
  outcomes: readonly string[]
}
export const scanRequest = z.object({
  window: z.int().min(18).max(270),
  symbol: ticker,
  frame: lesson.shape.frame,
  tolerance: lesson.shape.tolerance,
})
export type Match = {
  id: string
  confidence: number
  time: number
  status: 'Developing' | 'Formed' | 'Confirmed' | 'Invalidated' | 'Failed'
  zone?: number[]
}
