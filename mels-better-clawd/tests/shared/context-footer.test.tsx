import { expect, test } from 'claude-code/testing'

import { cacheFigure } from '../../hooks/shared/cache-figure'

const cached = (minutes: number | null, ttl: '5m' | '1h' = '1h') => ({ isWarm: minutes !== null, ttl, ...(minutes === null ? {} : { expiresAt: 1_000_000 + minutes * 60_000 }) })

test('the prompt cache figure is worded and coloured as the status line', () => {
  const at = (minutes: number | null, ttl: '5m' | '1h' = '1h') => cacheFigure(cached(minutes, ttl), 1_000_000)
  expect(cacheFigure(undefined, 1_000_000)).toBe(null)
  expect(at(47.9)).toEqual({ text: '● 47m', color: 'success' })
  expect(at(10)).toEqual({ text: '● 10m', color: 'warning' })
  expect(at(1.5)).toEqual({ text: '● 1m', color: 'error' })
  expect(at(0.7)).toEqual({ text: '● 50s', color: 'error' })
  expect(at(4, '5m')).toEqual({ text: '● 4m', color: 'success' })
  expect(at(2, '5m')).toEqual({ text: '● 2m', color: 'error' })
  expect(at(0)).toEqual({ text: '○ cold' })
  expect(at(null)).toEqual({ text: '○ cold' })
})
