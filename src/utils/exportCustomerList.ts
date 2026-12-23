export type ExportFormat = 'csv' | 'xls' | 'pdf' | 'json'

export type ExportRow = Record<string, string | number | boolean | null | undefined>

function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return cleaned || 'customers'
}

function dateStamp(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function escapeHtml(value: unknown): string {
  return (value == null ? '' : String(value))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function extractColumns(rows: ExportRow[]): string[] {
  const seen = new Set<string>()
  const columns: string[] = []
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key)
        columns.push(key)
      }
    }
  }
  return columns
}

function exportCsv(rows: ExportRow[], columns: string[], baseName: string) {
  const header = columns.map(escapeCsvCell).join(',')
  const body = rows
    .map((row) => columns.map((col) => escapeCsvCell(row[col])).join(','))
    .join('\r\n')
  // UTF-8 BOM ensures Excel opens Unicode names cleanly.
  const blob = new Blob([`\uFEFF${header}\r\n${body}`], {
    type: 'text/csv;charset=utf-8;',
  })
  triggerDownload(blob, `${baseName}.csv`)
}

function exportXls(rows: ExportRow[], columns: string[], baseName: string, title: string) {
  const thead = `<tr>${columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>`
  const tbody = rows
    .map(
      (row) =>
        `<tr>${columns.map((col) => `<td>${escapeHtml(row[col])}</td>`).join('')}</tr>`,
    )
    .join('')
  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 12px; }
    th { background: #2563eb; color: #ffffff; font-weight: 700; border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
    td { border: 1px solid #cbd5e1; padding: 5px 10px; vertical-align: top; }
  </style>
</head>
<body>
  <table>
    <thead>${thead}</thead>
    <tbody>${tbody}</tbody>
  </table>
</body>
</html>`
  const blob = new Blob([`\uFEFF${html}`], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  })
  triggerDownload(blob, `${baseName}.xls`)
}

function exportJson(rows: ExportRow[], baseName: string) {
  const blob = new Blob([JSON.stringify(rows, null, 2)], {
    type: 'application/json;charset=utf-8;',
  })
  triggerDownload(blob, `${baseName}.json`)
}

function exportPdf(rows: ExportRow[], columns: string[], title: string) {
  const thead = `<tr>${columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>`
  const tbody = rows
    .map(
      (row) =>
        `<tr>${columns.map((col) => `<td>${escapeHtml(row[col])}</td>`).join('')}</tr>`,
    )
    .join('')

  const printWindow = window.open('', '_blank', 'width=1100,height=720')
  if (!printWindow) {
    // Fallback if popups are blocked: download as HTML users can print to PDF.
    const fallback = new Blob(
      [
        `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title></head><body><h2>${escapeHtml(title)}</h2><table border="1" cellpadding="6" cellspacing="0"><thead>${thead}</thead><tbody>${tbody}</tbody></table></body></html>`,
      ],
      { type: 'text/html;charset=utf-8;' },
    )
    triggerDownload(fallback, `${sanitizeFilename(title)}-${dateStamp()}.html`)
    return
  }

  printWindow.document.open()
  printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: landscape; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #0f1b2d; margin: 0; padding: 16px; }
    h1 { font-size: 16px; margin: 0 0 4px; }
    .meta { font-size: 11px; color: #5f6f84; margin: 0 0 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; table-layout: auto; }
    th { background: #2563eb; color: #ffffff; font-weight: 700; text-align: left; padding: 6px 7px; border: 1px solid #cbd5e1; white-space: nowrap; }
    td { padding: 5px 7px; border: 1px solid #cbd5e1; vertical-align: top; word-break: break-word; }
    tr:nth-child(even) td { background: #f8fafd; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p class="meta">Exported ${rows.length} visible record${rows.length === 1 ? '' : 's'} · ${new Date().toLocaleString('en-IN')}</p>
  <table>
    <thead>${thead}</thead>
    <tbody>${tbody}</tbody>
  </table>
</body>
</html>`)
  printWindow.document.close()
  printWindow.focus()
  window.setTimeout(() => {
    printWindow.print()
  }, 250)
}

export function exportCustomerRows(
  rows: ExportRow[],
  format: ExportFormat,
  options?: { filename?: string; title?: string },
) {
  if (!rows.length) return
  const columns = extractColumns(rows)
  const title = options?.title || 'Customer List'
  const baseName = `${sanitizeFilename(options?.filename || title)}-${dateStamp()}`

  switch (format) {
    case 'csv':
      exportCsv(rows, columns, baseName)
      return
    case 'xls':
      exportXls(rows, columns, baseName, title)
      return
    case 'json':
      exportJson(rows, baseName)
      return
    case 'pdf':
      exportPdf(rows, columns, title)
      return
  }
}
