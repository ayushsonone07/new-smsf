import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, FileJson, FileSpreadsheet, FileText, Loader2 } from 'lucide-react'
import { showToast } from '../../ui/showToast'
import {
  exportCustomerRows,
  type ExportFormat,
  type ExportRow,
} from '../../../utils/exportCustomerList'

export interface ExportDropdownButtonProps {
  /** Fetches all matching rows for the currently applied filters / date range. */
  getRows: () => ExportRow[] | Promise<ExportRow[]>
  /** Number of matching rows (used to disable button when empty). */
  rowCount: number
  /** Base filename without extension or date. */
  filename?: string
  /** Document title shown in XLS / PDF exports. */
  title?: string
  /** Render only the Download icon (label shown on hover). */
  iconOnly?: boolean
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
  iconOnly = false,
}: ExportDropdownButtonProps) {
  const [open, setOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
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

  const disabled = rowCount === 0 || exporting

  async function handleSelect(format: ExportFormat) {
    setOpen(false)
    setExporting(true)
    try {
      const rows = await getRows()
      if (!rows.length) {
        showToast({
          type: 'error',
          title: 'Nothing to download',
          message: 'No matching rows were found for the applied filters.',
        })
        return
      }
      exportCustomerRows(rows, format, { filename, title })
      showToast({
        type: 'success',
        title: 'Download started',
        message: `Exported ${rows.length.toLocaleString('en-IN')} row${rows.length === 1 ? '' : 's'} as ${format.toUpperCase()}.`,
      })
    } catch (err: unknown) {
      showToast({
        type: 'error',
        title: 'Export failed',
        message: err instanceof Error ? err.message : 'Unable to fetch all rows for export.',
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        className={`cl-filter-btn${open ? ' is-open' : ''}`}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={iconOnly ? 'Download' : undefined}
        title={
          exporting
            ? 'Preparing download...'
            : rowCount === 0
              ? 'No matching rows to download'
              : iconOnly
                ? 'Download'
                : `Download all ${rowCount.toLocaleString('en-IN')} matching row${rowCount === 1 ? '' : 's'}`
        }
        onClick={() => setOpen((prev) => !prev)}
      >
        {exporting ? (
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        ) : (
          <Download size={16} strokeWidth={2.2} aria-hidden="true" />
        )}
        {!iconOnly && (
          <>
            <span>{exporting ? 'Exporting…' : 'Download'}</span>
            <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />
          </>
        )}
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
              onClick={() => void handleSelect(format)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 10px',
                border: 0,
                borderRadius: 8,
                background: 'transparent',
                color: 'var(--color-slate-900)',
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
              <FormatIcon size={15} style={{ color: 'var(--color-blue-600)', flexShrink: 0 }} aria-hidden="true" />
              <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-slate-500)' }}>{hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
