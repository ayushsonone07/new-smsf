import { describe, expect, it } from 'vitest'
import {
  buildMapUrl,
  extractUploads,
  formatKm,
  formatMinutes,
  noteText,
  safeHttpUrl,
  toLocalYmd,
} from './fieldSalesUtils'

describe('toLocalYmd', () => {
  it('uses the local calendar date', () => {
    // 23:30 local on 1 Dec must stay 1 Dec regardless of the UTC offset.
    expect(toLocalYmd(new Date(2026, 11, 1, 23, 30))).toBe('2026-12-01')
    expect(toLocalYmd(new Date(2026, 0, 5, 0, 5))).toBe('2026-01-05')
  })
})

describe('buildMapUrl', () => {
  it('builds a Google Maps link for valid coordinates', () => {
    expect(buildMapUrl(12.97, '77.59')).toBe('https://www.google.com/maps?q=12.97,77.59')
  })

  it('returns null for missing or zero coordinates', () => {
    expect(buildMapUrl(null, 77)).toBeNull()
    expect(buildMapUrl('abc', 77)).toBeNull()
    expect(buildMapUrl(0, 0)).toBeNull()
  })
})

describe('safeHttpUrl', () => {
  it('only allows http(s) links', () => {
    expect(safeHttpUrl('https://x.test/a.png')).toBe('https://x.test/a.png')
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl(42)).toBeNull()
  })
})

describe('formatters', () => {
  it('formats minutes and km', () => {
    expect(formatMinutes(125)).toBe('2h 05m')
    expect(formatMinutes(45)).toBe('45m')
    expect(formatMinutes(null)).toBe('—')
    expect(formatKm(12.345)).toBe('12.3 km')
    expect(formatKm(null)).toBe('—')
  })
})

describe('meeting notes', () => {
  it('extracts uploads from nested value objects', () => {
    const uploads = extractUploads([
      { value: { file_name: 'a.jpg', file_url: 'https://x.test/a.jpg' } },
      { value: [{ file_name: 'b.pdf', file_url: 'https://x.test/b.pdf' }] },
    ])
    expect(uploads.map((u) => u.file_name)).toEqual(['a.jpg', 'b.pdf'])
  })

  it('renders primitive note values as text', () => {
    expect(noteText({ field_name: 'Remarks', field_value: 'Interested' })).toBe('Interested')
    expect(noteText({ field_name: 'Tags', field_value: ['a', 'b'] })).toBe('a, b')
    expect(noteText({ field_name: 'Photo', field_value: { file_url: 'x' } })).toBe('')
  })
})
