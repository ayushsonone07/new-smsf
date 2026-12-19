import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => vi.fn())
const fileRequest = vi.hoisted(() => vi.fn())
vi.mock('./client', () => ({ authedApiRequest: request, authedFileRequest: fileRequest }))

import { EXPORT_MAX_ROWS, clearAllAuditLogs, exportAuditLogsCsv, fetchAuditLogs } from './audit-logs.api'

const row = (id: number, extra = {}) => ({
  id, actionType: 'CREATE', status: 'SUCCESS', createdAt: '2026-12-17T10:00:00', ...extra,
})

/** Answers like the services: page and size come from the URL, at most 100 rows per page. */
function serve(total: number, shape: 'page' | 'list') {
  request.mockImplementation(async (url: string) => {
    const q = new URL(url, 'http://x').searchParams
    const page = Number(q.get('page'))
    const size = Math.min(100, Number(q.get('size')))
    const rows = Array.from({ length: Math.max(0, Math.min(size, total - page * size)) }, (_, i) => row(page * size + i))
    const totalPages = Math.ceil(total / size)
    return shape === 'page'
      ? { data: { content: rows, totalElements: total, totalPages, number: page, size } }
      : { data: rows, totalElements: total, totalPage: totalPages, pageNumber: page, elementSize: size }
  })
}

beforeEach(() => {
  request.mockReset()
  fileRequest.mockReset()
})

describe('fetchAuditLogs', () => {
  it.each(['page', 'list'] as const)('reads rows and page count from a "%s" answer', async (shape) => {
    serve(45, shape)
    const result = await fetchAuditLogs('notifications', { page: 1 })
    expect(result.content.map((l) => l.id)).toEqual(Array.from({ length: 20 }, (_, i) => 20 + i))
    expect(result).toMatchObject({ totalElements: 45, totalPages: 3, number: 1 })
  })
})

describe('exportAuditLogsCsv', () => {
  it.each(['page', 'list'] as const)('exports every page from a "%s" answer', async (shape) => {
    serve(250, shape)
    const { blob, rowCount, truncated } = await exportAuditLogsCsv('notifications', { search: 'raj' })
    expect({ rowCount, truncated, calls: request.mock.calls.length }).toEqual({ rowCount: 250, truncated: false, calls: 3 })
    expect((await blob.text()).split('\n')).toHaveLength(251)
    expect(request.mock.calls.every(([url]) => url.includes('search=raj'))).toBe(true)
  })

  it('stops at the limit and says so', async () => {
    serve(EXPORT_MAX_ROWS + 1, 'page')
    expect(await exportAuditLogsCsv('notifications', {})).toMatchObject({ rowCount: EXPORT_MAX_ROWS, truncated: true })
  })

  it('is complete when the count is exactly the limit, and when there are no logs', async () => {
    serve(EXPORT_MAX_ROWS, 'page')
    expect(await exportAuditLogsCsv('notifications', {})).toMatchObject({ rowCount: EXPORT_MAX_ROWS, truncated: false })
    serve(0, 'page')
    expect(await exportAuditLogsCsv('notifications', {})).toMatchObject({ rowCount: 0, truncated: false })
  })

  it('does not let a log entry run as an Excel formula', async () => {
    request.mockResolvedValue({ data: { content: [row(1, { summary: '=HYPERLINK("x")' })], totalElements: 1, totalPages: 1 } })
    const { blob } = await exportAuditLogsCsv('notifications', {})
    expect(await blob.text()).toContain(`"'=HYPERLINK(""x"")"`)
  })

  it('downloads the SMSB export from the server with the filters applied', async () => {
    fileRequest.mockResolvedValue({
      blob: new Blob(['Time,Actor\n1,2\n3,4']),
      fileName: 'smsb-audit-logs.csv',
    })

    const result = await exportAuditLogsCsv('smsb', {
      search: 'raj',
      status: 'FAILED',
      actionType: 'UPDATE',
      fromDate: '2026-01-01',
      toDate: '2026-01-02',
    })

    expect(fileRequest).toHaveBeenCalledWith(
      '/api/v1/admin/audit-logs/smsb/export?search=raj&status=FAILED&actionType=UPDATE&fromDate=2026-01-01&toDate=2026-01-02',
    )
    expect(request).not.toHaveBeenCalled()
    expect(result).toMatchObject({ fileName: 'smsb-audit-logs.csv', rowCount: 2, truncated: false })
  })

  it('skips empty and ALL filters for the SMSB export and uses a default file name', async () => {
    fileRequest.mockResolvedValue({ blob: new Blob(['header\nrow']), fileName: undefined })

    const result = await exportAuditLogsCsv('smsb', { search: '   ', status: 'ALL', actionType: 'ALL' })

    expect(fileRequest).toHaveBeenCalledWith('/api/v1/admin/audit-logs/smsb/export')
    expect(result).toMatchObject({ fileName: 'smsb-audit-logs.csv', rowCount: 1, truncated: false })
  })
})

describe('clearAllAuditLogs', () => {
  it('names the services that were not cleared', async () => {
    request.mockResolvedValue({ data: { smsbDeleted: 2, notificationCleared: true, helpCenterCleared: false } })
    expect(await clearAllAuditLogs()).toEqual(['Help Center'])
  })
})
