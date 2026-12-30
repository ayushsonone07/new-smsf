import { useState } from 'react'
import { generateDepartmentSession } from '../../../api/auth.api'
import { getSession, homeForRole, openSessionInNewTab, prepareLoginWindow } from '../../../app/auth/session'
import { notify } from '../../../components/ui/Toaster'

/** Opens the panel of a person of the department in a new tab. The server decides who may do this. */
export function useLoginAs() {
  const [busy, setBusy] = useState<string | null>(null)

  /** `key` marks the person whose button shows that it is working. */
  async function loginAs(person: { email?: string | null }, key: string) {
    if (busy !== null) return
    const email = person.email?.trim()
    if (!email) {
      notify.error('This user does not have a valid email.')
      return
    }
    // Opened by the click itself, or the browser blocks it.
    const tab = window.open('', '_blank')
    prepareLoginWindow(tab)
    setBusy(key)
    try {
      const own = getSession()
      const session = await generateDepartmentSession(email)
      // Inherit the current departmentType if the generated user session does not include it
      if (!session.user.departmentType && own?.user.departmentType) session.user.departmentType = own.user.departmentType
      openSessionInNewTab(session, homeForRole(session.user.role as never, session.user.departmentType), tab, own)
    } catch (error: unknown) {
      tab?.close()
      notify.error('Login failed', { description: error instanceof Error ? error.message : 'Unable to log in as user' })
    } finally {
      setBusy(null)
    }
  }

  return { loginAs, busy }
}
