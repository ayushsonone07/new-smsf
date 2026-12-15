import { useState } from 'react'
import { AirtelSettingsTab } from './AirtelSettingsTab'
import { AirtelObdResponses } from './AirtelObdResponses'

interface AirtelCampaignTabProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void
  hideConfigBanner?: boolean
  externalRefreshSignal?: number
}

export function AirtelCampaignTab({
  onNotify,
  hideConfigBanner = false,
  externalRefreshSignal = 0,
}: AirtelCampaignTabProps) {
  const [subView, setSubView] = useState<'campaigns' | 'settings'>('campaigns')

  return (
    <div className="space-y-6">
      {!hideConfigBanner && (
        <div className="flex items-center gap-2 bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm w-fit">
          <button
            type="button"
            onClick={() => setSubView('campaigns')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subView === 'campaigns'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Airtel Campaign
          </button>
          <button
            type="button"
            onClick={() => setSubView('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subView === 'settings'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Airtel OBD Settings
          </button>
        </div>
      )}

      {!hideConfigBanner && subView === 'settings' ? (
        <AirtelSettingsTab onBack={() => setSubView('campaigns')} onNotify={onNotify} />
      ) : (
        <AirtelObdResponses refreshSignal={externalRefreshSignal} />
      )}
    </div>
  )
}
