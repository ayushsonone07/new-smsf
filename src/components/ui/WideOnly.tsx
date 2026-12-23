import { useState, type ReactNode } from 'react'
import { MonitorSmartphone } from 'lucide-react'
import { BREAKPOINTS, maxWidthQuery } from '../../constants/breakpoints'
import { useMediaQuery } from '../../hooks/useMediaQuery'

/** For a wide table or form: on a phone it is blurred behind a message to open it on a bigger screen. */
export function WideOnly({ what = 'This table is', wide = true, children }: {
  /** Start of the message, for example "These settings are". */
  what?: string
  /** False when the content is small enough for a phone. */
  wide?: boolean
  children: ReactNode
}) {
  const phone = useMediaQuery(maxWidthQuery(BREAKPOINTS.md - 1))
  const [anyway, setAnyway] = useState(false)
  if (!wide || !phone || anyway) return <>{children}</>
  return (
    <div className="relative max-h-[70vh] min-h-72 overflow-hidden rounded-xl">
      <div inert aria-hidden="true" className="pointer-events-none select-none opacity-60 blur-[6px]">{children}</div>
      <div className="absolute inset-0 grid place-items-center p-4">
        <div role="note" className="w-full max-w-xs rounded-xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-600 shadow-lg">
          <MonitorSmartphone className="mx-auto mb-2 h-7 w-7 text-blue-600" aria-hidden="true" />
          <p className="font-semibold text-slate-900">Open this on a laptop or desktop</p>
          <p className="mt-1">{what} too wide for this screen.</p>
          <button type="button" className="mt-3 cursor-pointer text-sm font-semibold text-blue-600 hover:underline" onClick={() => setAnyway(true)}>
            Show it here anyway
          </button>
        </div>
      </div>
    </div>
  )
}
