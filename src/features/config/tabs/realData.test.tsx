import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { getAdminDepartments, getAdminDepartmentUserCounts } from '../../../api/admin-departments.api'
import { getHrmSmtpConfig, getOnboardingStatus, getServiceCompletionMethods, getServiceDataTemplate, getTutorials } from '../../../api/config.api'
import { getDepartmentServiceStatuses } from '../../../api/departments.api'
import { clearSession, setSession } from '../../../app/auth/session'
import { CustomerManagementTab } from './CustomerManagementTab'
import { DepartmentManagementTab } from './DepartmentManagementTab'
import { FaceRecognitionTab } from './FaceRecognitionTab'
import { HrmSmtpTab } from './HrmSmtpTab'
import { TutorialsTab } from './TutorialsTab'

vi.mock('../../../api/config.api')
vi.mock('../../../api/departments.api')
vi.mock('../../../api/admin-departments.api')

const show = (tab: ReactElement) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{tab}</QueryClientProvider>,
)
const services = (...types: string[]) => vi.mocked(getDepartmentServiceStatuses).mockResolvedValue(types.map((departmentType) => ({ departmentType, serviceType: 'X', isActive: true })))

afterEach(() => { cleanup(); clearSession(); vi.resetAllMocks() })

it('has no invented people or numbers for face recognition', () => {
  show(<FaceRecognitionTab />)
  expect(screen.getByText('Waiting for the face service')).toBeTruthy()
  expect(document.body.textContent).not.toMatch(/%|@/)
})

it('lists the departments of the database and only what was saved', async () => {
  services('SEO_DEPARTMENT', 'SMO_DEPARTMENT', 'SEO_DEPARTMENT')
  vi.mocked(getServiceCompletionMethods).mockResolvedValue({ SMO_DEPARTMENT: { iSendEmail: true } })
  show(<DepartmentManagementTab onNotify={vi.fn()} />)
  expect((await screen.findByRole('switch', { name: /SMO DEPARTMENT/ })).getAttribute('aria-checked')).toBe('true')
  expect(screen.getAllByRole('switch')).toHaveLength(2)
  expect(screen.getByText('Not set yet')).toBeTruthy()
})

it('shows the steps when no department exists', async () => {
  services()
  vi.mocked(getServiceCompletionMethods).mockResolvedValue({})
  show(<DepartmentManagementTab onNotify={vi.fn()} />)
  expect(await screen.findByText('Waiting for departments')).toBeTruthy()
})

it('does not show an empty form that could overwrite the services when they could not be loaded', async () => {
  services('SEO_DEPARTMENT')
  vi.mocked(getOnboardingStatus).mockResolvedValue(true)
  vi.mocked(getServiceDataTemplate).mockRejectedValueOnce(new Error('down')).mockResolvedValue({ OLD_DEPARTMENT: '[{"Logo":"null"}]' })
  show(<CustomerManagementTab onNotify={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByDisplayValue('Logo')).toBeTruthy()
  expect(screen.getByDisplayValue('OLD DEPARTMENT')).toBeTruthy()
})

it('leaves the HRM mail form empty until settings are saved', async () => {
  vi.mocked(getHrmSmtpConfig).mockResolvedValue(null)
  show(<HrmSmtpTab onNotify={vi.fn()} />)
  expect(await screen.findByRole('status')).toBeTruthy()
  expect(screen.queryByDisplayValue('smtp.gmail.com')).toBeNull()
  expect(screen.queryByDisplayValue('587')).toBeNull()
})

it('offers an admin the departments that have people for a tutorial', async () => {
  setSession({ token: 'a.b.c', issuedAt: new Date().toISOString(), user: { id: '1', name: 'A', email: 'a@b.c', username: 'a@b.c', role: 'ADMIN' } })
  services()
  vi.mocked(getTutorials).mockResolvedValue([])
  vi.mocked(getAdminDepartmentUserCounts).mockResolvedValue([{ departmentType: 'SALES_DEPARTMENT', userCount: 4 }, { departmentType: 'HR_DEPARTMENT', userCount: 0 }])
  vi.mocked(getAdminDepartments).mockResolvedValue({ data: [{ departmentType: 'WEBSITE_DEPARTMENT' }] } as never)
  show(<TutorialsTab onNotify={vi.fn()} />)
  expect(await screen.findByRole('option', { name: 'SALES DEPARTMENT' })).toBeTruthy()
  expect(screen.getByRole('option', { name: 'WEBSITE DEPARTMENT' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'HR DEPARTMENT' })).toBeNull()
})
