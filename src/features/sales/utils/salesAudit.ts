export const formatAuditTime = (iso?: string | null) => {
  const date = iso ? new Date(iso) : null
  if (!date || Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Meeting apps write numbers and times between the lines; only what was said is needed. */
export const cleanTranscript = (text: string) =>
  text
    .replace(/^\uFEFF?WEBVTT.*$/m, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() && !/^\d+$/.test(line.trim()) && !line.includes('-->'))
    .join('\n')
