import { notify } from '../../components/ui/Toaster'
import { TeamStructureTab } from './tabs/TeamStructureTab'

/** The team structure from the Leads menu; the same as in the settings. */
export function TeamStructurePage() {
  return (
    <div className="p-3 sm:p-4">
      <TeamStructureTab wide onNotify={(message, type) => (type === 'error' ? notify.error(message) : notify.success(message))} />
    </div>
  )
}
