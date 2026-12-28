import { expect, test } from 'claude-code/testing'

import { familyOf, modelName, sharedFamily } from '../../hooks/shared/models'

test('the family of an id, an alias, a name; null for none', () => {
  expect(familyOf('claude-opus-5-6[1m]')).toBe('opus')
  expect(familyOf('sonnet')).toBe('sonnet')
  expect(familyOf('Haiku 5.5')).toBe('haiku')
  expect(familyOf('claude-fable-5-2')).toBe('fable')
  expect(familyOf('qwen4')).toBe('other')
  expect(familyOf('')).toBe(null)
  expect(familyOf(undefined)).toBe(null)
  expect(modelName('claude-haiku-4-5-20251001')).toBe('haiku 4.5')
  expect(sharedFamily(['haiku', 'claude-haiku-5-5'])).toBe('haiku')
  expect(sharedFamily(['haiku', 'sonnet'])).toBe(null)
  expect(sharedFamily([])).toBe(null)
})
