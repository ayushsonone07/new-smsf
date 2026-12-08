import { useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, FileSpreadsheet, LoaderCircle, Upload } from 'lucide-react'
import { getDepartments } from '../../../api/departments.api'
import { ApiError, authedApiRequest } from '../../../api/client'
import { useQuery } from '@tanstack/react-query'

type UploadResponse = {
  success?: boolean
  message?: string
  data?: unknown
}

export function AdminDepartmentImportPage() {
  const [departmentType, setDepartmentType] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [result, setResult] = useState<UploadResponse | null>(null)
  const [error, setError] = useState('')
  const departmentsQuery = useQuery({
    queryKey: ['admin', 'department-import-options'],
    queryFn: () => getDepartments({ isHead: true, size: 500 }),
  })
  const departments = useMemo(() => {
    const byType = new Map<string, { type: string; label: string }>()
    for (const department of departmentsQuery.data ?? []) {
      const type = department.type?.trim()
      if (type && !byType.has(type.toUpperCase())) {
        byType.set(type.toUpperCase(), {
          type,
          label: type.replace(/_DEPARTMENT$/i, '').replaceAll('_', ' '),
        })
      }
    }
    return [...byType.values()].sort((a, b) => a.label.localeCompare(b.label))
  }, [departmentsQuery.data])

  async function uploadFile() {
    if (!departmentType || !file) return
    setIsUploading(true)
    setError('')
    setResult(null)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('flag', departmentType)
      const response = await authedApiRequest<UploadResponse>('/api/auth/upload/customers', {
        method: 'POST',
        body: form,
      })
      setResult(response)
      if (!response.success) setError(response.message || 'Upload was not completed.')
    } catch (uploadError) {
      if (uploadError instanceof ApiError && uploadError.responseData && typeof uploadError.responseData === 'object') {
        setResult(uploadError.responseData as UploadResponse)
      }
      setError(uploadError instanceof Error ? uploadError.message : 'Could not upload this workbook.')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <header>
        <p className="text-sm font-medium text-slate-500">SuperAdmin · Department data</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-950">Excel import</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Upload customer and service rows into a selected department. The workbook is validated by the server, which reports rejected and duplicate data in the result.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-start gap-3">
          <span className="rounded-lg bg-blue-50 p-2 text-blue-700"><FileSpreadsheet size={20} /></span>
          <div>
            <h2 className="font-semibold text-slate-900">Upload department workbook</h2>
            <p className="mt-1 text-sm text-slate-600">Choose the target department before uploading. Existing customers may be skipped as duplicates.</p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <label className="space-y-2 text-sm font-medium text-slate-700">
            Target department
            <select
              value={departmentType}
              onChange={(event) => setDepartmentType(event.target.value)}
              disabled={departmentsQuery.isLoading || isUploading}
              className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900"
            >
              <option value="">Select a department</option>
              {departments.map((department) => <option key={department.type} value={department.type}>{department.label}</option>)}
            </select>
          </label>

          <label className="space-y-2 text-sm font-medium text-slate-700">
            Excel workbook
            <input
              type="file"
              accept=".xlsx,.xls"
              disabled={isUploading}
              onChange={(event) => {
                const selected = event.target.files?.[0] ?? null
                setFile(selected)
                setResult(null)
                setError(selected && !/\.xlsx?$/i.test(selected.name) ? 'Select an .xlsx or .xls workbook.' : '')
              }}
              className="block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2"
            />
          </label>
        </div>

        <div className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
          <p className="font-medium">Required columns</p>
          <p className="mt-1">TIMESTAMP, OWNER NAME, BUSINESS NAME, PHONE NUMBER, SERVICE TYPE, SALES PERSON, PAYMENT STATUS, SERVICE EXPIRATION</p>
          <p className="mt-2 text-slate-500">The first worksheet is processed. Keep the required header names in the first row. Supported formats are .xlsx and .xls.</p>
        </div>

        {departmentsQuery.isError && <p role="alert" className="mt-4 text-sm text-red-700">Could not load departments. Refresh the page and try again.</p>}
        {departmentsQuery.isSuccess && departments.length === 0 && <p role="alert" className="mt-4 text-sm text-amber-800">No departments were returned for this account.</p>}
        {error && <p role="alert" className="mt-4 flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</p>}
        {result?.success && <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><p className="flex items-center gap-2 font-medium"><CheckCircle2 size={17} />{result.message || 'Workbook processed.'}</p>{result.data != null && <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-white/70 p-3 text-xs">{typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2)}</pre>}</div>}
        {result && !result.success && result.data != null && <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-medium">Import details</p><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-white/70 p-3 text-xs">{typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2)}</pre></div>}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => void uploadFile()}
            disabled={!departmentType || !file || isUploading || !!error}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isUploading ? <LoaderCircle className="animate-spin" size={17} /> : <Upload size={17} />}
            {isUploading ? 'Uploading workbook…' : 'Upload workbook'}
          </button>
        </div>
      </section>
    </main>
  )
}
