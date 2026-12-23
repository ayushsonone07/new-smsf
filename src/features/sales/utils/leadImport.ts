type Cell = string | number | null | undefined

/** Excel runs a cell that starts with one of these as a formula, so such text gets a leading quote. */
const cell = (value: Cell) => {
  const text = value == null ? '' : String(value)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

export const toCsv = (rows: Cell[][]) => rows.map((row) => row.map(cell).join(',')).join('\r\n')

export function downloadCsv(fileName: string, rows: Cell[][]) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const SAMPLE_LEADS: Cell[][] = [
  ['Owner Name', 'Contact', 'Email', 'Business Name', 'City', 'Lead Type', 'Funnel Type', 'Lead Price', 'Lead Group', 'Category', 'Lead Status', 'Assigned User', 'Remarks'],
  ['Asha Verma', '9000000001', 'asha@example.com', 'Asha Boutique', 'Indore', 'Paid Webinar', 'Webinar 20 Dec', 999, '999', 'Retail', 'Fresh', '', 'Wants a website'],
]

/** "₹999", or nothing when the price is not known. */
export const formatLeadPrice = (price?: number | null) =>
  price == null ? '' : `₹${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export function webinarText(lead: {
  webinarAttended?: boolean | null
  webinarMinutes?: number | null
  webinarWatchPct?: number | null
}): string {
  if (lead.webinarAttended == null) return ''
  if (!lead.webinarAttended) return 'Did not attend'
  if (lead.webinarWatchPct != null) return `Attended ${lead.webinarWatchPct}%`
  return lead.webinarMinutes != null ? `Attended ${lead.webinarMinutes} min` : 'Attended'
}

export const splitList = (text: string) =>
  text.split(',').map((part) => part.trim()).filter(Boolean)

export const plural = (count: number, word: string) => `${count.toLocaleString('en-IN')} ${word}${count === 1 ? '' : 's'}`
