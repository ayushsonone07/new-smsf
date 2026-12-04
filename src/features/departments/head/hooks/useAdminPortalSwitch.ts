import { useEffect, useState } from 'react'
import { generateDepartmentSession } from '../../../../api/auth.api'
import { getDepartments } from '../../../../api/departments.api'
import {
  getAdminBackup,
  getSession,
  saveAdminBackup,
  setSession,
} from '../../../../app/auth/session'
import { parsePortalSegment } from '../utils/routeUtils'

export type AdminPortalSwitchState =
  | { status: 'idle' }
  | { status: 'switching'; department: string }
  | { status: 'failed'; department: string; message: string }

function deptSlug(departmentType: string): string {
  return departmentType
    .trim()
    .toLowerCase()
    .replace(/_department$/i, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
}

/** The department slug of a `/{dept}-head|user/...` URL. */
function portalDeptFromPath(pathname: string): string | null {
  const first = pathname.replace(/^\/+/, '').split('/')[0] || ''
  return parsePortalSegment(first.toLowerCase())?.dept ?? null
}

/**
 * Bug fix: an admin who opened a department page (/{dept}-head/...) with their own login sent
 * the admin token and admin email in the `username` header, so department APIs failed.
 * Here the admin is switched to that department head's session in this tab (the admin session
 * is parked, and "Exit" in the strip brings it back), then the page reloads as that head.
 */
export function useAdminPortalSwitch(pathname: string): AdminPortalSwitchState {
  const session = getSession()
  const dept = portalDeptFromPath(pathname)
  const needsSwitch = Boolean(
    dept && session?.user.role === 'ADMIN' && getAdminBackup() === null,
  )

  // Only a failure is stored (per department), so opening another department retries cleanly.
  const [failure, setFailure] = useState<{ department: string; message: string } | null>(null)

  useEffect(() => {
    if (!needsSwitch || !dept) return
    let cancelled = false
    const adminSession = getSession()

    void (async () => {
      try {
        const departments = await getDepartments()
        const match = departments.find(
          (d) => d.email && d.type && deptSlug(String(d.type)) === dept,
        )
        if (!match) {
          throw new Error(`No department head account found for "${dept}".`)
        }
        const deptSession = await generateDepartmentSession(match.email)
        if (cancelled || !adminSession) return
        saveAdminBackup(adminSession)
        // The admin's phone number must not carry over into the department session.
        sessionStorage.removeItem('phoneNumber')
        setSession(deptSession)
        window.location.reload()
      } catch (err) {
        if (cancelled) return
        setFailure({
          department: dept,
          message: err instanceof Error ? err.message : 'Unable to open this department.',
        })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [dept, needsSwitch])

  if (!needsSwitch || !dept) return { status: 'idle' }
  if (failure?.department === dept) return { status: 'failed', ...failure }
  return { status: 'switching', department: dept }
}
