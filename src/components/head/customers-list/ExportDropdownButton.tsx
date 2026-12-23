import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, FileJson, FileSpreadsheet, FileText } from 'lucide-react'
import {
  exportCustomerRows,
  type ExportFormat,
  type ExportRow,
} from '../../../utils/exportCustomerList'

export interface ExportDropdownButtonProps {
  /** Only the currently visible / filtered rows to export. */
  getRows: () => ExportRow[]
  /** Number of currently visible rows (used to disable button when empty). */
  rowCount: number
  /** Base filename without extension or date. */
  filename?: string
  /** Document title shown in XLS / PDF exports. */
  title?: string
}

const FORMAT_OPTIONS: {
  format: ExportFormat
  label: string
  hint: string
  icon: typeof FileSpreadsheet
}[] = [
  { format: 'csv', label: 'CSV', hint: '.csv spreadsheet', icon: FileSpreadsheet },
  { format: 'xls', label: 'XLS', hint: '.xls Excel file', icon: FileSpreadsheet },
  { format: 'pdf', label: 'PDF', hint: 'Save / print PDF', icon: FileText },
  { format: 'json', label: 'JSON', hint: '.json data file', icon: FileJson },
]

export function ExportDropdownButton({
  getRows,
  rowCount,
  filename = 'customers',
  title = 'Customer List',
}: ExportDropdownButtonProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  const disabled = rowCount === 0

  function handleSelect(format: ExportFormat) {
    setOpen(false)
    const rows = getRows()
    exportCustomerRows(rows, format, { filename, title })
  }

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        className={`cl-filter-btn${open ? ' is-open' : ''}`}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="menu"
        title={disabled ? 'No visible rows to download' : `Download ${rowCount} visible row${rowCount === 1 ? '' : 's'}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Download size={15} strokeWidth={2.2} aria-hidden="true" />
        <span>Download</span>
        <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Download format"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            minWidth: 190,
            padding: 6,
            borderRadius: 11,
            border: '1px solid #d5dceb',
            background: '#ffffff',
            boxShadow: '0 14px 30px -10px rgb(15 27 45 / 22%), 0 4px 10px -4px rgb(15 27 45 / 10%)',
            zIndex: 80,
          }}
        >
          {FORMAT_OPTIONS.map(({ format, label, hint, icon: FormatIcon }) => (
            <button
              key={format}
              type="button"
              role="menuitem"
              onClick={() => handleSelect(format)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 10px',
                border: 0,
                borderRadius: 8,
                background: 'transparent',
                color: '#0f1b2d',
                fontFamily: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
              }}
              onMouseEnter={(event) => {
                event.currentTarget.style.background = '#eff4ff'
              }}
              onMouseLeave={(event) => {
                event.currentTarget.style.background = 'transparent'
              }}
            >
              <FormatIcon size={15} style={{ color: '#2563eb', flexShrink: 0 }} aria-hidden="true" />
              <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#5f6f84' }}>{hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
