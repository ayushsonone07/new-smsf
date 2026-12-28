import { describe, expect, it } from 'vitest'
import { formatApiDate, isoDateTime, formatDisplayDate, formatIfDate, isIsoDate, isIsoDateTime } from './displayDate'

describe('displayDate', () => {
  it('reads the dates the live server sends as numbers', () => {
    expect(isoDateTime([2026, 12, 26, 17, 22])).toBe('2026-12-26T17:22:00')
    expect(isoDateTime([2026, 1, 5, 9, 5, 7, 123000000])).toBe('2026-01-05T09:05:07')
    expect(isoDateTime('2026-12-26T17:22:00')).toBe('2026-12-26T17:22:00')
    expect(isoDateTime(null)).toBeNull()
    expect(formatApiDate([2026, 12, 26, 16, 5, 12, 123000000], true)).toBe(formatApiDate('2026-12-26T16:05:12', true))
    expect(formatApiDate([2026, 12, 26])).toBe('26 Dec 2026')
  })

  it('recognises ISO dates and date-times only', () => {
    expect(isIsoDateTime('2026-11-12T11:46:28')).toBe(true)
    expect(isIsoDateTime('2026-11-12 11:46')).toBe(true)
    expect(isIsoDate('2026-11-12')).toBe(true)
    expect(isIsoDateTime('PENDING')).toBe(false)
    expect(isIsoDate('9238106174')).toBe(false)
  })

  it('never shows the "T" separator', () => {
    const shown = formatIfDate('2026-11-12T11:46:28')
    expect(shown).not.toContain('T')
    expect(shown).toContain('2026')
    expect(shown).toContain('Nov')
  })

  it('formats plain dates without a time-zone shift and leaves other text alone', () => {
    expect(formatDisplayDate('2026-01-01')).toContain('1 Jan 2026')
    expect(formatIfDate('AUTOMATION_DEPARTMENT')).toBe('AUTOMATION_DEPARTMENT')
    expect(formatIfDate('ankit@example.com')).toBe('ankit@example.com')
  })
})
