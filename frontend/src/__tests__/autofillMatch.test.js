// The extension's option matcher: a wrong pick here is a wrong answer on a real application.
import { describe, it, expect, beforeAll, vi } from 'vitest'
import '../../../extension/lib/autofill_match.js'

const SYN = {
  gender: { male: ['male', 'man'], female: ['female', 'woman'] },
  hispanic: { yes: ['hispanic or latino', 'yes, i am', 'yes'], no: ['not hispanic or latino', 'no, i am not', 'no'] },
  race: { hispanic_latino: ['hispanic', 'latino', 'latinx'], asian: ['asian'], white: ['white'] },
  bool: { true: ['yes', 'true'], false: ['no', 'false'] },
}
const pick = (value, options, syn) => window.__autofillMatch.matchOption(value, options, syn)?.text

describe('matchOption', () => {
  it.each([
    ['male', ['Female', 'Male'], SYN.gender, 'Male'],
    ['male', ['Woman', 'Transgender man', 'Man'], SYN.gender, 'Man'],
    ['asian', ['White / Caucasian', 'Asian'], SYN.race, 'Asian'],
    ['hispanic_latino', ['White (Not Hispanic or Latino)', 'Hispanic or Latino'], SYN.race, 'Hispanic or Latino'],
    ['yes', ['No, not Hispanic or Latino', 'Yes, Hispanic or Latino'], SYN.hispanic, 'Yes, Hispanic or Latino'],
    ['no', ['Hispanic or Latino', 'Not Hispanic or Latino'], SYN.hispanic, 'Not Hispanic or Latino'],
    ['white', ['Asian (Not Hispanic or Latino)', 'White (Not Hispanic or Latino)'], SYN.race, 'White (Not Hispanic or Latino)'],
    ['false', ['Yes, now or in the future', 'No'], SYN.bool, 'No'],
    ['false', ['I do not know', 'No, I do not'], SYN.bool, 'No, I do not'],
  ])('%s in %j', (value, options, syn, want) => { expect(pick(value, options, syn)).toBe(want) })
  it('picks nothing rather than a near miss', () => { expect(pick('male', ['Female', 'Other'], SYN.gender)).toBeUndefined() })
})

describe('a searchable dropdown', () => {
  beforeAll(async () => {
    vi.stubGlobal('chrome', { storage: { sync: { get: () => {} }, onChanged: { addListener: () => {} } } })
    await import('../../../extension/content_autofill_fill.js')
  })
  it.each([
    ['India', ['British Indian Ocean Territory', 'India'], 1],
    ['United States', ['United States Minor Outlying Islands', 'United States'], 1],
    ['Houston', ['Houston, TX, USA', 'Houston, MN, USA'], 0],
    ['Niger', ['Nigeria'], null],
  ])('%s', (answer, options, want) => {
    const [item] = window.__autofillFill.buildPlan([{ el: {}, kind: 'customDropdown', signature: 'Country' }],
      { field_patterns: { country: ['country'] }, schema: { country: { kind: 'text' } }, answers: { country: answer } })
    expect(item.pick(options)).toBe(want)
  })
})
