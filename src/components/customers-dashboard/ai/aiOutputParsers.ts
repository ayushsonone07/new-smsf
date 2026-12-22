export interface ParsedMetaAdsScript {
  script: string
  directorsNote: string[]
  hookVariants: string[]
}

export function parseGeneratedOffers(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return []

  const offers: string[] = []
  let current: string[] | null = null
  let currentHadNumber = false

  const flush = () => {
    if (!current) return
    const value = current.join('\n').replace(/\n{3,}/g, '\n\n').trim()
    if (value) offers.push(value)
    current = null
    currentHadNumber = false
  }

  for (const line of normalized.split('\n')) {
    const match = line.match(/^\s*(\d{1,2})\s*[.)]\s+(.*)$/)
    if (match) {
      flush()
      current = [match[2].trim()]
      currentHadNumber = true
      continue
    }

    if (!current) continue

    if (!line.trim()) {
      if (currentHadNumber) current.push('')
      continue
    }

    if (/^\s*[-*_]{3,}\s*$/.test(line)) continue
    current.push(line.trim())
  }
  flush()

  if (offers.length > 0) return offers
  return normalized ? [normalized] : []
}

function cleanBullet(line: string): string {
  return line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()
}

function parseListSection(lines: string[]): string[] {
  const items: string[] = []
  let current: string[] | null = null

  const flush = () => {
    if (!current) return
    const value = current.join(' ').replace(/\s+/g, ' ').trim()
    if (value) items.push(value)
    current = null
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || /^[-*_]{3,}$/.test(line)) continue

    if (/^(?:[-*•]|\d+[.)])\s+/.test(line)) {
      flush()
      current = [cleanBullet(line)]
      continue
    }

    if (current) {
      current.push(cleanBullet(line))
    } else if (line) {
      current = [cleanBullet(line)]
    }
  }
  flush()

  return items
}

export function parseMetaAdsScript(text: string): ParsedMetaAdsScript {
  const normalized = text.replace(/\r\n?/g, '\n').trim()
  const result: ParsedMetaAdsScript = { script: '', directorsNote: [], hookVariants: [] }
  if (!normalized) return result

  const sections: Record<'script' | 'directorsNote' | 'hookVariants', string[]> = {
    script: [],
    directorsNote: [],
    hookVariants: [],
  }
  let active: keyof typeof sections | null = null

  for (const line of normalized.split('\n')) {
    const heading = line.match(/^\s*(?:#{1,4}\s*)?\*{0,2}(script|director['’]?s note|hook variants)\*{0,2}\s*:?\s*$/i)
    if (heading) {
      const key = heading[1].toLowerCase()
      active = key === 'script' ? 'script' : key.startsWith('director') ? 'directorsNote' : 'hookVariants'
      continue
    }

    if (!active) continue
    if (/^\s*[-*_]{3,}\s*$/.test(line)) continue
    sections[active].push(line)
  }

  result.script = sections.script.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  result.directorsNote = parseListSection(sections.directorsNote)
  result.hookVariants = parseListSection(sections.hookVariants)

  if (!result.script && !result.directorsNote.length && !result.hookVariants.length) {
    result.script = normalized
  }

  return result
}
