import { useState, type FormEvent } from 'react'
import { FileSpreadsheet, FileText, Loader2, Upload } from 'lucide-react'
import { Modal } from '../../ui/Modal'
import { authedApiRequest } from '../../../api/client'

interface UploadSummary {
  savedCount: number
  skippedDuplicates: number
  errorCount: number
  errors?: string[]
  totalRows: number
}

interface UploadResponse {
  status?: string
  message?: string
  data?: UploadSummary | null
  success?: boolean
}

export interface OnboardingCustomerUploadModalProps {
  open: boolean
  onClose: () => void
  onUploaded: (message: string) => void
}

type UploadFormat = 'excel' | 'csv'

export function OnboardingCustomerUploadModal({
  open,
  onClose,
  onUploaded,
}: OnboardingCustomerUploadModalProps) {
  const [format, setFormat] = useState<UploadFormat>('excel')
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<UploadSummary | null>(null)

  const accept = format === 'excel' ? '.xlsx,.xls' : '.csv'

  const handleClose = () => {
    if (uploading) return
    setFile(null)
    setError(null)
    setSummary(null)
    onClose()
  }

  const handleDownloadSample = () => {
    const csv = [
      'Owner Name,Business Name,Email,Phone,Address,Zip Code,GST Number,Remark',
      'Rahul Sharma,Sharma Enterprises,rahul@example.com,9876543210,Indore MP,452001,23ABCDE1234F1Z5,Sample note',
    ].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'onboarding-customers-sample.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!file) {
      setError(`Please select a ${format === 'excel' ? 'Excel (.xlsx / .xls)' : 'CSV (.csv)'} file.`)
      return
    }
    setUploading(true)
    setError(null)
    setSummary(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await authedApiRequest<UploadResponse>(
        '/api/auth/onboarding/upload-customers-only',
        {
          method: 'POST',
          body: formData,
        },
      )
      if (res?.success === false) {
        throw new Error(res.message || 'Upload failed')
      }
      if (res?.data) {
        setSummary(res.data)
      }
      onUploaded(res?.message || 'Customers uploaded successfully')
      setFile(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to upload customers')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Upload Customers (Onboarding)">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-600">
          Upload customer details only (name, business, phone, email, address, GST).{' '}
          <span className="font-semibold text-slate-800">No service or department assignment</span> is created.
        </p>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-slate-700">Choose File Format</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setFormat('excel')
                setFile(null)
                setError(null)
              }}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                format === 'excel'
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              <span>Excel (.xlsx, .xls)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFormat('csv')
                setFile(null)
                setError(null)
              }}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                format === 'csv'
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span>CSV (.csv)</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">Supported columns:</span>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="cursor-pointer font-semibold text-blue-600 hover:underline"
            >
              Download Sample CSV
            </button>
          </div>
          <p className="mt-1">
            Owner Name, Business Name, Email, Phone, Address, Zip Code, GST Number, Remark
          </p>
        </div>

        <label className="block text-xs font-semibold text-slate-700">
          Select {format === 'excel' ? 'Excel' : 'CSV'} File
          <input
            type="file"
            accept={accept}
            onChange={(e) => {
              setError(null)
              setFile(e.target.files?.[0] ?? null)
            }}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-blue-700"
          />
        </label>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {summary && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
            <div className="font-semibold">
              Uploaded {summary.savedCount} of {summary.totalRows} row(s)
            </div>
            <div className="mt-0.5 text-[11px] text-emerald-800">
              Duplicates skipped: {summary.skippedDuplicates} · Errors: {summary.errorCount}
            </div>
            {summary.errors && summary.errors.length > 0 && (
              <ul className="mt-1.5 list-disc pl-4 text-[11px] text-rose-700">
                {summary.errors.map((errLine, idx) => (
                  <li key={idx}>{errLine}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleClose}
            disabled={uploading}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="submit"
            disabled={uploading || !file}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {uploading ? 'Uploading...' : 'Upload Customers'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
