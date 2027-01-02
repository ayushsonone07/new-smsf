import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Settings,
  CreditCard,
  PhoneCall,
  Video,
  Mail,
  Server,
  FileText,
  MessageSquare,
  Camera,
  Users,
  Building2,
  GraduationCap,
  Webhook as WebhookIcon,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  X,
  ClipboardList,
  ListChecks,
  Bot,
  Network,
  AlarmClock,
  MailWarning,
  Archive,
  Search,
  ChevronDown,
  ChevronRight,
  Plug,
  Tag,
} from 'lucide-react'
import { SmtpSettingsTab } from './tabs/SmtpSettingsTab'
import { HrmSmtpTab } from './tabs/HrmSmtpTab'
import { TemplatesTab } from './tabs/TemplatesTab'
import { WhatsAppTab } from './tabs/WhatsAppTab'
import { FaceRecognitionTab } from './tabs/FaceRecognitionTab'
import { CustomerManagementTab } from './tabs/CustomerManagementTab'
import { DepartmentManagementTab } from './tabs/DepartmentManagementTab'
import { TutorialsTab } from './tabs/TutorialsTab'
import { WebhooksTab } from './tabs/WebhooksTab'
import { SecurityTab } from './tabs/SecurityTab'
import { PaymentGatewaysTab } from './tabs/PaymentGatewaysTab'
import { CallNumberTab } from './tabs/CallNumberTab'
import { CrmListsTab } from './tabs/CrmListsTab'
import { LeadStatusesTab } from './tabs/LeadStatusesTab'
import { LeadTimeTab } from './tabs/LeadTimeTab'
import { WorkTimeTab } from './tabs/WorkTimeTab'
import { SendProblemsTab } from './tabs/SendProblemsTab'
import { DailyReportTab } from './tabs/DailyReportTab'
import { OldLeadsTab } from './tabs/OldLeadsTab'
import { TeamStructureTab } from './tabs/TeamStructureTab'
import { SalesAuditMemoryPanel } from '../sales/components/SalesAuditMemoryPanel'

type ConfigTabKey =
  | 'smtp'
  | 'hrm-smtp'
  | 'templates'
  | 'whatsapp'
  | 'face-recognition'
  | 'customer-management'
  | 'department-management'
  | 'tutorials'
  | 'webhooks'
  | 'security'
  | 'payment-gateways'
  | 'call-keys'
  | 'call-number'
  | 'zoho-meeting'
  | 'crm-lists'
  | 'team-structure'
  | 'lead-time'
  | 'work-time'
  | 'send-problems'
  | 'daily-report'
  | 'old-leads'
  | 'lead-statuses'
  | 'ai-memory'

interface TabOption {
  key: ConfigTabKey
  label: string
  icon: typeof Settings
}

interface TabGroup {
  id: string
  label: string
  icon: typeof Settings
  items: TabOption[]
}

const TAB_GROUPS: TabGroup[] = [
  {
    id: 'communication',
    label: 'Communication',
    icon: MessageSquare,
    items: [
      { key: 'hrm-smtp', label: 'HRM SMTP', icon: Server },
      { key: 'smtp', label: 'SMTP Settings', icon: Mail },
      { key: 'templates', label: 'Templates', icon: FileText },
      { key: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
      { key: 'call-number', label: 'Click-to-Call Number', icon: PhoneCall },
      { key: 'daily-report', label: 'Daily Report', icon: ClipboardList },
      { key: 'send-problems', label: 'Messages not sent', icon: MailWarning },
      { key: 'webhooks', label: 'Webhooks', icon: WebhookIcon },
    ],
  },
  {
    id: 'people-and-teams',
    label: 'People and Teams',
    icon: Users,
    items: [
      { key: 'customer-management', label: 'Customer Management', icon: Users },
      { key: 'department-management', label: 'Department Management', icon: Building2 },
      { key: 'team-structure', label: 'Team Structure', icon: Network },
      { key: 'face-recognition', label: 'Face Recognition', icon: Camera },
    ],
  },
  {
    id: 'leads-and-crm',
    label: 'Leads And CRM',
    icon: Tag,
    items: [
      { key: 'crm-lists', label: 'CRM Setting', icon: ListChecks },
      { key: 'lead-statuses', label: 'Lead Statuses', icon: ListChecks },
      { key: 'lead-time', label: 'Lead Time Limits', icon: AlarmClock },
      { key: 'work-time', label: 'Work Time limits', icon: AlarmClock },
      { key: 'old-leads', label: 'Old Leads', icon: Archive },
    ],
  },
  {
    id: 'integration',
    label: 'Integration',
    icon: Plug,
    items: [
      { key: 'payment-gateways', label: 'Payment Gateways', icon: CreditCard },
      { key: 'call-keys', label: 'Call Recording', icon: PhoneCall },
      { key: 'zoho-meeting', label: 'Zoho Meeting', icon: Video },
      { key: 'ai-memory', label: 'AI Memory', icon: Bot },
    ],
  },
  {
    id: 'security-and-help',
    label: 'Security And Help',
    icon: ShieldAlert,
    items: [
      { key: 'security', label: 'Security Settings', icon: ShieldAlert },
      { key: 'tutorials', label: 'Tutorials', icon: GraduationCap },
    ],
  },
]

export function ConfigPage() {
  const [activeTab, setActiveTab] = useState<ConfigTabKey>('smtp')
  const [search, setSearch] = useState('')
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    communication: true,
    'people-and-teams': true,
    'leads-and-crm': false,
    integration: false,
    'security-and-help': false,
  })
  const searchRef = useRef<HTMLInputElement>(null)
  const [notification, setNotification] = useState<{
    msg: string
    type: 'success' | 'error'
  } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return TAB_GROUPS
    return TAB_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (item) => item.label.toLowerCase().includes(q) || g.label.toLowerCase().includes(q),
      ),
    })).filter((g) => g.items.length > 0)
  }, [search])

  const activeMeta = useMemo(() => {
    for (const g of TAB_GROUPS) {
      const found = g.items.find((i) => i.key === activeTab)
      if (found) return { group: g.label, tab: found.label }
    }
    return { group: 'Configuration', tab: '' }
  }, [activeTab])

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const showNotification = (msg: string, type: 'success' | 'error' = 'success') => {
    setNotification({ msg, type })
    setTimeout(() => {
      setNotification((curr) => (curr?.msg === msg ? null : curr))
    }, 4000)
  }

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 md:p-6 lg:p-8 space-y-6">
      {/* Toast banner */}
      {notification && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-xs font-semibold border transition-all animate-in fade-in slide-in-from-top-3 ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          )}
          <span>{notification.msg}</span>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="ml-2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Configuration Center</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage system mailers, notification blueprints, webhooks, and customer assignment rules
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
            Superadmin Access
          </span>
        </div>
      </div>

      {/* Left Sidebar + Right Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 items-start">
        <aside className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm lg:sticky lg:top-6 space-y-3">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search settings"
              aria-label="Search settings"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-8 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="absolute right-2.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                /
              </kbd>
            )}
          </div>

          <nav className="space-y-1.5" aria-label="Configuration sections">
            {filteredGroups.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">No matching settings.</p>
            ) : (
              filteredGroups.map((group) => {
                const GroupIcon = group.icon
                const isOpen = search.trim() ? true : (openGroups[group.id] ?? false)
                return (
                  <div key={group.id} className="pt-1">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <GroupIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{group.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {!isOpen && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                            {group.items.length}
                          </span>
                        )}
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="mt-1 space-y-0.5">
                        {group.items.map((item) => {
                          const isActive = activeTab === item.key
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => {
                                setActiveTab(item.key)
                                setOpenGroups((prev) => ({ ...prev, [group.id]: true }))
                              }}
                              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-all text-left cursor-pointer ${
                                isActive
                                  ? 'bg-blue-50 text-blue-700 font-semibold shadow-2xs'
                                  : 'text-slate-700 hover:bg-slate-100/70 font-medium'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </nav>
        </aside>

        {/* Active Tab View */}
        <div className="min-w-0 space-y-4 transition-all duration-200">
          <div className="text-xs font-medium text-slate-500 px-1">
            <span>{activeMeta.group}</span>
            <span className="mx-1.5 text-slate-300">&gt;</span>
            <span className="font-semibold text-slate-800">{activeMeta.tab}</span>
          </div>
        {activeTab === 'smtp' && <SmtpSettingsTab onNotify={showNotification} />}
        {activeTab === 'hrm-smtp' && <HrmSmtpTab onNotify={showNotification} />}
        {activeTab === 'templates' && <TemplatesTab onNotify={showNotification} />}
        {activeTab === 'whatsapp' && <WhatsAppTab onNotify={showNotification} />}
        {activeTab === 'face-recognition' && <FaceRecognitionTab />}
        {activeTab === 'customer-management' && <CustomerManagementTab onNotify={showNotification} />}
        {activeTab === 'department-management' && <DepartmentManagementTab onNotify={showNotification} />}
        {activeTab === 'tutorials' && <TutorialsTab onNotify={showNotification} />}
        {activeTab === 'webhooks' && <WebhooksTab onNotify={showNotification} />}
        {activeTab === 'payment-gateways' && <PaymentGatewaysTab onNotify={showNotification} />}
        {activeTab === 'call-keys' && <PaymentGatewaysTab key="calls" group="calls" onNotify={showNotification} />}
        {activeTab === 'call-number' && <CallNumberTab onNotify={showNotification} />}
        {activeTab === 'zoho-meeting' && <PaymentGatewaysTab key="meetings" group="meetings" onNotify={showNotification} />}
        {activeTab === 'team-structure' && <TeamStructureTab onNotify={showNotification} />}
        {activeTab === 'lead-time' && <LeadTimeTab onNotify={showNotification} />}
        {activeTab === 'work-time' && <WorkTimeTab onNotify={showNotification} />}
        {activeTab === 'old-leads' && <OldLeadsTab onNotify={showNotification} />}
        {activeTab === 'daily-report' && <DailyReportTab onNotify={showNotification} />}
        {activeTab === 'send-problems' && <SendProblemsTab onNotify={showNotification} />}
        {activeTab === 'crm-lists' && <CrmListsTab onNotify={showNotification} />}
        {activeTab === 'lead-statuses' && <LeadStatusesTab onNotify={showNotification} />}
        {activeTab === 'ai-memory' && <SalesAuditMemoryPanel />}
        {activeTab === 'security' && <SecurityTab onNotify={showNotification} />}
        </div>
      </div>
    </div>
  )
}

