import { describe, expect, it } from 'vitest'
import { parseGeneratedOffers, parseMetaAdsScript } from './aiOutputParsers'

describe('parseGeneratedOffers', () => {
  it('splits numbered offers and keeps their comment line', () => {
    const raw = `1. 🎉 Festive Glow Deal – Get 30% off all facials.
   💬 Comment "GLOW" to book your slot.

2. ✨ Weekend Special – Free consultation with any package.
   💬 Comment "YES" to get your offer.`

    expect(parseGeneratedOffers(raw)).toEqual([
      '🎉 Festive Glow Deal – Get 30% off all facials.\n💬 Comment "GLOW" to book your slot.',
      '✨ Weekend Special – Free consultation with any package.\n💬 Comment "YES" to get your offer.',
    ])
  })

  it('keeps plain text as a single offer when no numbering is present', () => {
    expect(parseGeneratedOffers('Limited seats available today only.')).toEqual([
      'Limited seats available today only.',
    ])
  })

  it('returns no offers for blank text', () => {
    expect(parseGeneratedOffers('   ')).toEqual([])
  })
})

describe('parseMetaAdsScript', () => {
  it('parses script, director note and hook variants', () => {
    const raw = `### Script
Kya aap perfect salon dhoondh rahe hain? [PAUSE]
Aaj hi book karein.

### Director's Note
- Keep the tone warm
- Smile at the offer line
- Emphasise "today only"

### Hook Variants
1. Salon search khatam?
2. Perfect glow chahiye?
3. Aaj hi book karo!`

    expect(parseMetaAdsScript(raw)).toEqual({
      script: 'Kya aap perfect salon dhoondh rahe hain? [PAUSE]\nAaj hi book karein.',
      directorsNote: ['Keep the tone warm', 'Smile at the offer line', 'Emphasise "today only"'],
      hookVariants: ['Salon search khatam?', 'Perfect glow chahiye?', 'Aaj hi book karo!'],
    })
  })

  it('falls back to a plain script when headings are missing', () => {
    expect(parseMetaAdsScript('Just one line of script.')).toEqual({
      script: 'Just one line of script.',
      directorsNote: [],
      hookVariants: [],
    })
  })
})
