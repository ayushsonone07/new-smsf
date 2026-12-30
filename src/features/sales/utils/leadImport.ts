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

/** The lead sheet of the team. The last two columns are for the answer of the import and are not read. */
export const LEAD_SHEET = [
  'Lead_Name', 'Phone_Number', 'Email', 'City', 'Assign_To_Email', 'Assign_To_City', 'Lead_Type', 'Webinar_Attended',
  'Webinar_Watch_Pct', 'Token_Paid', 'Token_Amount', 'Admin_Initial_Tag', 'Lead_Group', 'Dup_Check', 'Result',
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
