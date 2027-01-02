import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  fetchCustomerTicketsPage,
  fetchCustomerTicketDetails,
  createCustomerTicketWithAttachments,
  lookupBusinessName,
  TICKET_ATTACHMENT_LIMITS,
  type BusinessLookupResult,
  fetchHelpCenterDepartmentsList,
  fetchActivePriorities,
  type ActivePriorityItem,
  fetchActiveStatuses,
  type ActiveStatusItem,
  fetchCustomerStatusSummary,
  fetchCustomerTicketHistory,
  type CustomerTicketItem,
  type HelpCenterStatusSummary,
  type TicketHistoryEntry,
  type HelpCenterDepartment,
} from './api/customer-features.api'
import { RefreshButton } from '../ui/RefreshButton'
import { TicketAttachmentsView } from './TicketAttachmentsView'
import { useCustomerSession } from '../../features/customers/hooks/useCustomerSession'
import {
  Search,
  Check,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Lock,
  Hourglass,
  CircleDot,
  X,
  History,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Ticket,
  Phone,
  CalendarCheck,
  Building2,
  Eye,
  EyeOff,
  Copy,
  UserCircle2,
  Megaphone,
  Cpu,
  Globe,
  FileText,
  CheckCircle,
  Paperclip,
  Image as ImageIcon,
  Video,
  MapPin,
  Clock,
  MessageSquare,
  ArrowRight,
} from 'lucide-react'

// Optional link shown next to the Terms & Conditions checkbox
const TERMS_URL: string = String(import.meta.env.VITE_TERMS_URL || '').trim()

function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Client-side mirror of the backend checks, so the customer gets instant feedback. */
function checkAttachment(file: File): string | null {
  const name = file.name.toLowerCase()
  const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm)$/.test(name)
  const isImage = file.type.startsWith('image/') && !name.endsWith('.svg')
  const isDoc = /\.(pdf|doc|docx|xls|xlsx)$/.test(name)
  if (!isVideo && !isImage && !isDoc) {
    return `${file.name}: only images, videos (mp4, mov, webm), PDF, Word or Excel files are allowed`
  }
  const limit = isVideo ? TICKET_ATTACHMENT_LIMITS.maxVideoBytes : TICKET_ATTACHMENT_LIMITS.maxImageOrDocBytes
  if (file.size > limit) {
    return `${file.name} is too large (max ${formatFileSize(limit)})`
  }
  return null
}

// ─── Department Meta & Icon helper ────────────────────────────────────────────
function getDeptMeta(deptName?: string) {
  const d = (deptName || '').toUpperCase()
  if (d.includes('ADS') || d.includes('ADVERTISEMENT') || d.includes('MARKETING')) {
    return {
      label: deptName || 'Advertisement',
      tagClass: 'dept-tag dept-ads',
      icon: Megaphone,
      iconBg: '#eef0fd',
      iconColor: '#4338ca',
      color: '#7f84e4',
    }
  }
  if (d.includes('AUTO') || d.includes('AUTOMATION')) {
    return {
      label: deptName || 'Automation',
      tagClass: 'dept-tag dept-auto',
      icon: Cpu,
      iconBg: '#e6f4f7',
      iconColor: '#0e7490',
      color: '#3aa5bd',
    }
  }
  if (d.includes('GOOGLE') || d.includes('GMB')) {
    return {
      label: deptName || 'Google',
      tagClass: 'dept-tag dept-google',
      icon: Search,
      iconBg: '#eaf1fe',
      iconColor: '#3b82f6',
      color: '#60a5fa',
    }
  }
  if (d.includes('WEB') || d.includes('WEBSITE') || d.includes('SEO')) {
    return {
      label: deptName || 'Website',
      tagClass: 'dept-tag dept-website',
      icon: Globe,
      iconBg: '#eef2ff',
      iconColor: '#6366f1',
      color: '#818cf8',
    }
  }
  if (d.includes('BILLING') || d.includes('INVOICE') || d.includes('PAYMENT')) {
    return {
      label: deptName || 'Billing',
      tagClass: 'dept-tag dept-billing',
      icon: FileText,
      iconBg: '#eef4ff',
      iconColor: '#60a5fa',
      color: '#7fb2fb',
    }
  }
  return {
    label: deptName || 'General Support',
    tagClass: 'dept-tag dept-general',
    icon: Ticket,
    iconBg: '#f5f8fc',
    iconColor: '#5f6f84',
    color: '#8a99ae',
  }
}

// ─── Status Pill ──────────────────────────────────────────────────────────────
function StatusPill({ status }: { status?: string }) {
  const s = (status || '').toUpperCase()
  if (s === 'RESOLVED' || s === 'SOLVED') {
    return (
      <span className="pill pill-resolved">
        <Check size={10} strokeWidth={3} /> Resolved
      </span>
    )
  }
  if (s === 'WAITING_ON_CUSTOMER') {
    return (
      <span className="pill pill-waiting">
        <Hourglass size={10} /> Waiting on Customer
      </span>
    )
  }
  if (s === 'IN_PROGRESS' || s === 'ON PROCESS') {
    return (
      <span className="pill pill-progress">
        <RefreshCw size={10} className="animate-spin" /> In Progress
      </span>
    )
  }
  if (s === 'OPEN' || s === 'PENDING') {
    return (
      <span className="pill pill-open">
        <CircleDot size={10} /> Open
      </span>
    )
  }
  if (s === 'CLOSED') {
    return (
      <span className="pill pill-closed">
        <Lock size={10} /> Closed
      </span>
    )
  }
  if (s === 'ESCALATED') {
    return (
      <span className="pill pill-high">
        <AlertCircle size={10} /> Escalated
      </span>
    )
  }
  const cleanLabel = (status || 'Unknown').replace(/_/g, ' ')
  return <span className="pill pill-low">{cleanLabel}</span>
}

// ─── Priority Pill ────────────────────────────────────────────────────────────
function PriorityPill({ priority }: { priority?: string }) {
  const p = (priority || '').toUpperCase()
  if (p === 'HIGH' || p === 'CRITICAL' || p === 'URGENT') {
    return <span className="pill pill-high">{priority || 'High'}</span>
  }
  if (p === 'MEDIUM') {
    return <span className="pill pill-medium">Medium</span>
  }
  return <span className="pill pill-low">{priority || 'Low'}</span>
}

// ─── Format time helper ───────────────────────────────────────────────────────
function formatTimeAgo(dateStr?: string | null) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return ''
  const diff = Date.now() - d.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatElapsedSince(dateStr?: string | null) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return ''
  const diffMs = Math.max(0, Date.now() - d.getTime())
  const totalMins = Math.floor(diffMs / 60000)
  if (totalMins < 1) return 'Just now'
  if (totalMins < 60) return `${totalMins}m elapsed`
  const totalHours = Math.floor(totalMins / 60)
  const remMins = totalMins % 60
  if (totalHours < 24) return remMins > 0 ? `${totalHours}h ${remMins}m elapsed` : `${totalHours}h elapsed`
  const days = Math.floor(totalHours / 24)
  const remHours = totalHours % 24
  return remHours > 0 ? `${days}d ${remHours}h elapsed` : `${days}d elapsed`
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return 'Invalid Date'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return 'Invalid Date'
    return d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
  } catch {
    return 'Invalid Date'
  }
}

// ─── Active Ticket Error Parser ───────────────────────────────────────────────
export interface ActiveTicketError {
  ticketNumber: string
  status: string
  rawMessage: string
}

export function parseActiveTicketError(msg?: string): ActiveTicketError | null {
  if (!msg) return null
  const ticketMatch = msg.match(/(TICKET\d+)/i)
  if (
    ticketMatch &&
    (msg.toLowerCase().includes('active ticket') ||
      msg.toLowerCase().includes('resolved or closed') ||
      msg.toLowerCase().includes('wait for it'))
  ) {
    const statusMatch = msg.match(/status[:\s]+([A-Z_]+)/i)
    return {
      ticketNumber: ticketMatch[1],
      status: statusMatch ? statusMatch[1].toUpperCase() : 'OPEN',
      rawMessage: msg,
    }
  }
  return null
}

// ─── SVG Donut Chart ──────────────────────────────────────────────────────────
function DeptDonutChart({ data }: { data: { name: string; count: number; color: string }[] }) {
  const total = data.reduce((acc, curr) => acc + curr.count, 0)
  const size = 130
  const strokeWidth = 16
  const center = size / 2
  const radius = center - strokeWidth
  const circumference = 2 * Math.PI * radius

  let accumulatedOffset = 0

  if (total === 0) {
    return (
      <div style={{ position: 'relative', width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={center} cy={center} r={radius} stroke="var(--color-slate-200)" strokeWidth={strokeWidth} fill="transparent" />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: '11px', color: 'var(--color-slate-400)', fontWeight: 600 }}>No tickets</span>
        </div>
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={center} cy={center} r={radius} stroke="var(--color-slate-100)" strokeWidth={strokeWidth} fill="transparent" />
        {data.map((item, idx) => {
          const sliceLength = (item.count / total) * circumference
          const strokeDashoffset = -accumulatedOffset
          accumulatedOffset += sliceLength
          return (
            <circle
              key={idx}
              cx={center}
              cy={center}
              r={radius}
              stroke={item.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${sliceLength} ${circumference - sliceLength}`}
              strokeDashoffset={strokeDashoffset}
              fill="transparent"
            />
          )
        })}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
        <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--color-slate-900)', lineHeight: 1 }}>{total}</span>
        <span style={{ fontSize: '11px', color: 'var(--color-slate-400)', fontWeight: 600, marginTop: '2px' }}>Tickets</span>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

export function CustomerHelpSupportView() {
  const { session } = useCustomerSession()
  const customerEmail = session?.email || session?.username || ''
  const customerName = session?.name || session?.company || 'Customer'

  // Loading & State
  const [loading, setLoading] = useState(true)
  const [ticketsList, setTicketsList] = useState<CustomerTicketItem[]>([])
  const [summary, setSummary] = useState<HelpCenterStatusSummary | null>(null)
  const [ticketDetailsMap, setTicketDetailsMap] = useState<Record<string, CustomerTicketItem>>({})
  const [selectedDrawerTicketNumber, setSelectedDrawerTicketNumber] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<'details' | 'history'>('details')
  const [drawerHistoryEntries, setDrawerHistoryEntries] = useState<TicketHistoryEntry[]>([])
  const [drawerHistoryLoading, setDrawerHistoryLoading] = useState(false)
  const [hoveredSubjectTicket, setHoveredSubjectTicket] = useState<string | null>(null)

  // Pagination & Filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize] = useState(10)
  const [totalPages, setTotalPages] = useState(1)
  const [totalRecords, setTotalRecords] = useState(0)

  // Modals
  const [createOpen, setCreateOpen] = useState(false)
  const [departments, setDepartments] = useState<HelpCenterDepartment[]>([])
  const [selectedDeptId, setSelectedDeptId] = useState<string | number>('')
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false)
  const [deptSearch, setDeptSearch] = useState('')
  const deptDropdownRef = useRef<HTMLDivElement | null>(null)
  const [priorityDropdownOpen, setPriorityDropdownOpen] = useState(false)
  const [prioritySearch, setPrioritySearch] = useState('')
  const priorityDropdownRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!deptDropdownOpen && !priorityDropdownOpen) return
    const handleClickOutside = (event: MouseEvent) => {
      if (deptDropdownRef.current && !deptDropdownRef.current.contains(event.target as Node)) {
        setDeptDropdownOpen(false)
      }
      if (priorityDropdownRef.current && !priorityDropdownRef.current.contains(event.target as Node)) {
        setPriorityDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [deptDropdownOpen, priorityDropdownOpen])
  const [activePriorities, setActivePriorities] = useState<ActivePriorityItem[]>([])
  const [activeStatuses, setActiveStatuses] = useState<ActiveStatusItem[]>([])
  const [newPriority, setNewPriority] = useState('MEDIUM')
  const [newSubject, setNewSubject] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newPhone, setNewPhone] = useState('')

  // Pre-fill phone from session when modal opens
  useEffect(() => {
    if (createOpen && !newPhone && session?.phone) {
      setNewPhone(session.phone)
    }
  }, [createOpen, session?.phone])
  // Business name (auto-fetched by email / phone, editable fallback)
  const [businessName, setBusinessName] = useState('')
  const [smsbCustomerId, setSmsbCustomerId] = useState<number | null>(null)
  const [businessOptions, setBusinessOptions] = useState<BusinessLookupResult[]>([])
  const [businessLookupState, setBusinessLookupState] = useState<'idle' | 'loading' | 'found' | 'none'>('idle')
  // Attachments + terms
  const [attachments, setAttachments] = useState<File[]>([])
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [locationCoords, setLocationCoords] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locationAddress, setLocationAddress] = useState('')
  const [locationStatus, setLocationStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported'>('idle')
  const [locationPermissionBlocked, setLocationPermissionBlocked] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const requestCustomerLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('unsupported')
      setLocationError('Location is not supported by your browser.')
      return
    }
    setLocationStatus('requesting')
    setLocationError(null)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(6))
        const longitude = Number(pos.coords.longitude.toFixed(6))
        setLocationCoords({ latitude, longitude })
        setLocationStatus('granted')
        setLocationPermissionBlocked(false)
        setLocationError(null)
        setCreateGeneralError(null)
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
            { headers: { Accept: 'application/json' } },
          )
          if (resp.ok) {
            const data = (await resp.json()) as { display_name?: string }
            if (data?.display_name) {
              setLocationAddress(data.display_name.slice(0, 490))
            }
          }
        } catch {
          // Reverse geocoding is best-effort; coordinates are enough
        }
      },
      (err) => {
        setLocationCoords(null)
        setLocationStatus('denied')
        if (err.code === err.PERMISSION_DENIED) {
          setLocationPermissionBlocked(true)
          setLocationError('Location permission is blocked in your browser.')
        } else {
          setLocationError('Unable to detect your location. Please check GPS/location settings and try again.')
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  useEffect(() => {
    if (!createOpen) return
    let permStatus: PermissionStatus | null = null
    let cancelled = false

    const setupPermissionWatcher = async () => {
      if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
        if (!locationCoords && locationStatus === 'idle') {
          requestCustomerLocation()
        }
        return
      }
      try {
        permStatus = await navigator.permissions.query({ name: 'geolocation' as PermissionName })
        if (cancelled) return
        if (permStatus.state === 'denied') {
          setLocationCoords(null)
          setLocationStatus('denied')
          setLocationPermissionBlocked(true)
          setLocationError('Location permission is blocked in your browser.')
        } else if (!locationCoords) {
          setLocationPermissionBlocked(false)
          requestCustomerLocation()
        }

        permStatus.onchange = () => {
          if (cancelled || !permStatus) return
          if (permStatus.state === 'granted') {
            setLocationPermissionBlocked(false)
            requestCustomerLocation()
          } else if (permStatus.state === 'denied') {
            setLocationCoords(null)
            setLocationStatus('denied')
            setLocationPermissionBlocked(true)
            setLocationError('Location permission is blocked in your browser.')
          }
        }
      } catch {
        if (!locationCoords && locationStatus === 'idle') {
          requestCustomerLocation()
        }
      }
    }

    setupPermissionWatcher()
    return () => {
      cancelled = true
      if (permStatus) permStatus.onchange = null
    }
  }, [createOpen])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createGeneralError, setCreateGeneralError] = useState<string | null>(null)
  const [activeTicketAlertBanner, setActiveTicketAlertBanner] = useState<ActiveTicketError | null>(null)
  const [existingActiveTicket, setExistingActiveTicket] = useState<ActiveTicketError | null>(null)

  // Success Modal
  const [successTicketId, setSuccessTicketId] = useState<string | null>(null)

  // History Modal
  const [historyModalTicket, setHistoryModalTicket] = useState<{
    ticketNumber: string
    priority?: string
    status?: string
  } | null>(null)
  const [historyEntries, setHistoryEntries] = useState<TicketHistoryEntry[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyRefreshing, setHistoryRefreshing] = useState(false)

  // Toast
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const [copiedTicketId, setCopiedTicketId] = useState<string | null>(null)

  const ticketsRef = useRef<HTMLDivElement>(null)

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 3500)
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedTicketId(text)
    setTimeout(() => setCopiedTicketId(null), 2000)
  }

  const initialLoadDone = useRef(false)

  // Load departments & initialize session
  useEffect(() => {
    let active = true
    const init = async () => {
      if (!customerEmail) return
      try {
        const [depts, pris, sts] = await Promise.all([
          fetchHelpCenterDepartmentsList(),
          fetchActivePriorities(),
          fetchActiveStatuses(),
        ])
        if (active) {
          setDepartments(depts)
          if (depts.length > 0) setSelectedDeptId(depts[0].id)
          setActivePriorities(pris)
          setActiveStatuses(sts)
          const defaultPri = pris.find((p) => p.isDefault) || pris[0]
          if (defaultPri) setNewPriority(defaultPri.code)
        }
        if (active) {
          await loadData(0)
        }
      } catch (err) {
        console.warn('Help Center init warning:', err)
        if (active) {
          await loadData(0)
        }
      }
    }
    init()
    return () => { active = false }
  }, [customerEmail, customerName])

  // Load Status Summary & Tickets
  // refreshDetails: also re-fetch ticket details already cached (used by the Refresh button).
  const loadData = async (targetPage = page, refreshDetails = false) => {
    if (!customerEmail) return
    setLoading(true)
    try {
      const [sumRes, pageRes] = await Promise.all([
        fetchCustomerStatusSummary(customerEmail),
        fetchCustomerTicketsPage({
          email: customerEmail,
          page: targetPage,
          size: pageSize,
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          search: search || undefined,
        }),
      ])

      if (sumRes) setSummary(sumRes)

      // Normalize tickets list
      let parsedItems: CustomerTicketItem[] = []
      if (Array.isArray(pageRes.content) && pageRes.content.length > 0) {
        parsedItems = pageRes.content
      } else if (pageRes.tickets && typeof pageRes.tickets === 'object') {
        const rawMap = pageRes.tickets
        parsedItems = Object.entries(rawMap).map(([ticketNumber, subject]) => {
          const deptName = pageRes.departments?.[ticketNumber]
          return {
            ticketNumber,
            subject: typeof subject === 'string' ? subject : String((subject as any)?.subject || ticketNumber),
            departmentName: deptName,
            status: 'OPEN',
            priority: 'MEDIUM',
          }
        })
      }

      setTicketsList(parsedItems)
      setTotalRecords(pageRes.totalRecords || parsedItems.length)
      setTotalPages(pageRes.totalPages || 1)
      setPage(targetPage)

      // Eagerly pre-fetch details for visible tickets
      parsedItems.forEach((t) => {
        if (refreshDetails || !ticketDetailsMap[t.ticketNumber]) {
          fetchCustomerTicketDetails(t.ticketNumber, customerEmail).then((res) => {
            if (res) {
              setTicketDetailsMap((prev) => ({ ...prev, [t.ticketNumber]: res }))
            }
          })
        }
      })
    } catch {
      // keep fallback
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!initialLoadDone.current) {
      initialLoadDone.current = true
      return
    }
    loadData(0)
  }, [statusFilter, priorityFilter])

  // Open / Close Side Half-Page Ticket Details Drawer
  const loadDrawerHistory = async (ticketNumber: string) => {
    setDrawerHistoryLoading(true)
    try {
      const entries = await fetchCustomerTicketHistory(ticketNumber, 0, 20)
      setDrawerHistoryEntries(entries)
    } catch {
      setDrawerHistoryEntries([])
    } finally {
      setDrawerHistoryLoading(false)
    }
  }

  const openTicketDrawer = (ticketNumber: string, initialTab: 'details' | 'history' = 'details') => {
    setSelectedDrawerTicketNumber(ticketNumber)
    setDrawerTab(initialTab)
    setDrawerHistoryEntries([])
    if (!ticketDetailsMap[ticketNumber]) {
      fetchCustomerTicketDetails(ticketNumber, customerEmail).then((res) => {
        if (res) setTicketDetailsMap((m) => ({ ...m, [ticketNumber]: res }))
      })
    }
    void loadDrawerHistory(ticketNumber)
  }

  const closeTicketDrawer = () => {
    setSelectedDrawerTicketNumber(null)
  }

  // View History
  const handleOpenHistory = async (ticketNumber: string, priority?: string, status?: string) => {
    setHistoryModalTicket({ ticketNumber, priority, status })
    setHistoryLoading(true)
    try {
      const entries = await fetchCustomerTicketHistory(ticketNumber, 0, 20)
      setHistoryEntries(entries)
    } catch {
      setHistoryEntries([])
    } finally {
      setHistoryLoading(false)
    }
  }

  // Refresh icon in the history modal: re-reads only this ticket's timeline, keeping it on screen meanwhile.
  const refreshHistory = async () => {
    if (!historyModalTicket) return
    setHistoryRefreshing(true)
    try {
      const entries = await fetchCustomerTicketHistory(historyModalTicket.ticketNumber, 0, 20)
      setHistoryEntries(entries)
    } catch {
      // keep the current timeline
    } finally {
      setHistoryRefreshing(false)
    }
  }

  // ── Business name lookup: by 10-digit phone if typed, otherwise by account email ──
  useEffect(() => {
    if (!createOpen) return
    const digits = newPhone.replace(/\D/g, '')
    const phone = digits.length >= 10 ? digits.slice(-10) : ''
    const email = customerEmail && customerEmail.includes('@') ? customerEmail : ''

    let cancelled = false
    const timer = setTimeout(async () => {
      if (!phone && !email) {
        setBusinessLookupState('none')
        return
      }
      setBusinessLookupState('loading')
      const list = await lookupBusinessName(phone ? { phone } : { email })
      if (cancelled) return
      setBusinessOptions(list)
      if (list.length > 0) {
        setBusinessLookupState('found')
        // keep the current choice if it is still in the list, otherwise pick the first
        const keep = list.find((b) => b.customerId != null && b.customerId === smsbCustomerId)
        const pick = keep || list[0]
        setBusinessName(pick.businessName)
        setSmsbCustomerId(pick.customerId)
      } else {
        setBusinessLookupState('none')
        setSmsbCustomerId(null)
        // not found / lookup unavailable → editable field, prefilled from the account if empty
        setBusinessName((prev) => prev || (session?.company ? String(session.company) : ''))
      }
    }, 500)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // smsbCustomerId intentionally omitted: it is an output of this effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createOpen, newPhone, customerEmail])

  const handleFilesPicked = (picked: FileList | null) => {
    if (!picked || picked.length === 0) return
    const incoming = Array.from(picked)
    const errors: string[] = []
    const next = [...attachments]
    for (const f of incoming) {
      const err = checkAttachment(f)
      if (err) {
        errors.push(err)
        continue
      }
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue
      if (next.length >= TICKET_ATTACHMENT_LIMITS.maxFiles) {
        errors.push(`You can attach up to ${TICKET_ATTACHMENT_LIMITS.maxFiles} files`)
        break
      }
      next.push(f)
    }
    setAttachments(next)
    setAttachmentError(errors.length ? errors.join(' • ') : null)
    if (fileInputRef.current) fileInputRef.current.value = '' // allow picking the same file again
  }

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index))
    setAttachmentError(null)
  }

  const resetCreateForm = () => {
    setNewSubject('')
    setNewDescription('')
    setNewPhone(session?.phone || '')
    setBusinessName('')
    setSmsbCustomerId(null)
    setBusinessOptions([])
    setBusinessLookupState('idle')
    setAttachments([])
    setAttachmentError(null)
    setTermsAccepted(false)
  }

  // Create Ticket Submit
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSubject.trim() || !newDescription.trim()) return
    if (!selectedDeptId) {
      setCreateGeneralError('Please select a department.')
      return
    }
    if (!termsAccepted) {
      setCreateGeneralError('Please accept the Terms & Conditions to create a ticket.')
      return
    }
    if (!locationCoords) {
      setCreateGeneralError('Location access is required. Please allow location to create a ticket.')
      return
    }

    setIsSubmitting(true)
    setCreateGeneralError(null)

    try {
      const res = await createCustomerTicketWithAttachments({
        email: customerEmail,
        phoneNumber: newPhone.trim() || undefined,
        subject: newSubject.trim(),
        description: newDescription.trim(),
        departmentId: selectedDeptId,
        priority: newPriority,
        businessName: businessName.trim() || undefined,
        smsbCustomerId,
        termsAccepted,
        latitude: locationCoords.latitude,
        longitude: locationCoords.longitude,
        locationAddress: locationAddress || undefined,
        files: attachments,
      })

      setCreateOpen(false)
      setCreateGeneralError(null)
      setActiveTicketAlertBanner(null)
      resetCreateForm()
      setSuccessTicketId(res.ticketNumber)
      if (res.failedFiles.length > 0) {
        showToast(`Ticket #${res.ticketNumber} created, but ${res.failedFiles.length} file(s) could not be uploaded.`, 'error')
      } else {
        showToast(`Ticket #${res.ticketNumber} created successfully!`)
      }
      await loadData(0)
    } catch (err: any) {
      const rawMsg = err?.message || 'Failed to create ticket'
      const activeErr = parseActiveTicketError(rawMsg)
      if (activeErr) {
        setCreateOpen(false)
        setCreateGeneralError(null)
        setExistingActiveTicket(activeErr)
        setActiveTicketAlertBanner(activeErr)
      } else {
        setCreateGeneralError(rawMsg)
      }
      showToast(rawMsg, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle viewing and jumping to an active ticket
  const handleViewActiveTicket = async (ticketNumber: string) => {
    setCreateOpen(false)
    setExistingActiveTicket(null)
    setCreateGeneralError(null)

    // Clear filters if active so ticket is guaranteed visible
    if (statusFilter || priorityFilter || search) {
      setStatusFilter('')
      setPriorityFilter('')
      setSearch('')
      await loadData(0)
    }

    // Open this ticket in the side drawer
    openTicketDrawer(ticketNumber)

    setTimeout(() => {
      ticketsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 200)

    showToast(`Focused on active ticket #${ticketNumber}`)
  }

  // ─── Monthly Tickets Calculations ──────────────────────────────────────────
  const now = new Date()
  const currentMonthName = now.toLocaleDateString('en-US', { month: 'long' })
  const currentYear = now.getFullYear()
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const nextMonthShort = nextMonthDate.toLocaleDateString('en-US', { month: 'short' })
  const resetDateLabel = `${currentMonthName} ${currentYear} · resets ${nextMonthShort} 1`

  const monthlyLimit = summary?.monthlyLimit ?? 10
  const monthlyUsed = summary?.monthlyUsed ?? ticketsList.length
  const effectiveRemaining = summary?.monthlyRemaining ?? Math.max(0, monthlyLimit - monthlyUsed)

  const getZone = (remaining: number) => {
    if (remaining >= 7) return { text: '#0e7490', bg: '#0e7490' }
    if (remaining >= 4) return { text: '#60a5fa', bg: '#60a5fa' }
    return { text: '#4338ca', bg: '#4338ca' }
  }
  const zone = getZone(effectiveRemaining)

  // ─── KPI Strip Counts ──────────────────────────────────────────────────────
  const statusCounts = summary?.statusCounts || {}
  const totalCount = summary?.totalCount ?? totalRecords
  const openCount = statusCounts.OPEN ?? ticketsList.filter((t) => (t.status || '').toUpperCase() === 'OPEN').length
  const inProgressCount =
    statusCounts.IN_PROGRESS ?? ticketsList.filter((t) => (t.status || '').toUpperCase().includes('PROGRESS')).length
  const resolvedCount =
    statusCounts.RESOLVED ?? ticketsList.filter((t) => ['RESOLVED', 'CLOSED'].includes((t.status || '').toUpperCase())).length
  const closedCount = statusCounts.CLOSED ?? ticketsList.filter((t) => (t.status || '').toUpperCase() === 'CLOSED').length

  // Distinct departments
  const distinctDeptsCount = useMemo(() => {
    const s = new Set<string>()
    ticketsList.forEach((t) => {
      const d = ticketDetailsMap[t.ticketNumber]?.department?.name || t.departmentName
      if (d) s.add(d)
    })
    return Math.max(1, s.size)
  }, [ticketsList, ticketDetailsMap])

  // ─── Analytics: By Department & Priority Mix ──────────────────────────────
  const departmentChartData = useMemo(() => {
    const counts: Record<string, number> = {}
    ticketsList.forEach((t) => {
      const detail = ticketDetailsMap[t.ticketNumber]
      const rawDept = detail?.department?.name || t.departmentName || 'General Support'
      const meta = getDeptMeta(rawDept)
      counts[meta.label] = (counts[meta.label] || 0) + 1
    })

    return Object.entries(counts).map(([name, count]) => {
      const meta = getDeptMeta(name)
      return { name, count, color: meta.color }
    })
  }, [ticketsList, ticketDetailsMap])

  const priorityCounts = useMemo(() => {
    let high = 0
    let medium = 0
    let low = 0
    ticketsList.forEach((t) => {
      const pri = (ticketDetailsMap[t.ticketNumber]?.priority || t.priority || 'MEDIUM').toUpperCase()
      if (pri === 'HIGH' || pri === 'CRITICAL' || pri === 'URGENT') high++
      else if (pri === 'MEDIUM') medium++
      else low++
    })
    const total = ticketsList.length || 1
    return {
      high,
      medium,
      low,
      highPct: Math.round((high / total) * 100),
      mediumPct: Math.round((medium / total) * 100),
      lowPct: Math.round((low / total) * 100),
      total: ticketsList.length,
    }
  }, [ticketsList, ticketDetailsMap])

  return (
    <div className="cdb-view" style={{ minHeight: 'calc(100dvh - 64px)', background: 'var(--color-slate-50)', color: 'var(--color-slate-900)' }}>
      {/* Embedded CSS matching SMSF 1:1 */}
      <style>{`
        .kpi-card { transition: all .2s ease; }
        .kpi-card:hover { transform: translateY(-3px); box-shadow: 0 12px 28px -12px rgba(30,64,175,.18); }
        .chart-card { background: #fff; border-radius: 16px; border: 1px solid var(--color-slate-200); }
        .pill { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; }
        .pill-medium { background: #dbe7fd; color: #1e4fa8; }
        .pill-high { background: #e0e3fb; color: #3730a3; }
        .pill-low { background: var(--color-slate-100); color: var(--color-slate-600); }
        .pill-resolved { background: #cfe9ef; color: #155e75; }
        .pill-waiting { background: var(--color-blue-50); color: var(--color-blue-700); }
        .pill-open { background: var(--color-blue-100); color: var(--color-blue-700); }
        .pill-closed { background: var(--color-slate-100); color: var(--color-slate-600); }
        .pill-progress { background: #dbe7fd; color: #1e4fa8; }
        .dept-tag { font-size: 10px; font-weight: 700; letter-spacing: .04em; padding: 3px 9px; border-radius: 6px; }
        .dept-ads { background: #eef0fd; color: #3730a3; }
        .dept-auto { background: #e6f4f7; color: #155e75; }
        .dept-google { background: var(--color-blue-50); color: var(--color-blue-700); }
        .dept-website { background: #eef2ff; color: #4338ca; }
        .dept-billing { background: #eef4ff; color: #1e4fa8; }
        .dept-general { background: var(--color-slate-50); color: var(--color-slate-600); }
        .ticket-view { max-height: 0; overflow: hidden; transition: max-height .35s cubic-bezier(0.4, 0, 0.2, 1); }
        .ticket-view.open { max-height: 500px; }
      `}</style>

      {/* Toast */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: '8px',
            background: toastMessage.type === 'success' ? '#0e7490' : '#4338ca',
            color: '#ffffff',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            fontWeight: 500,
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {toastMessage.type === 'success' ? <Check size={18} /> : <AlertCircle size={18} />}
          {toastMessage.text}
        </div>
      )}

      {/* ══════ HERO BANNER ══════ */}
      <div
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, var(--color-blue-600) 0%, #4f46e5 50%, var(--color-blue-700) 100%)',
          padding: '24px 28px',
          boxShadow: '0 10px 25px -5px rgba(37, 99, 235, 0.25)',
          color: '#ffffff',
          marginBottom: '24px',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '-64px',
            right: '-40px',
            width: '256px',
            height: '256px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.1)',
            filter: 'blur(48px)',
            pointerEvents: 'none',
          }}
        />

        <div style={{ position: 'relative', zIndex: 10, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
          <div>
            <span
              style={{
                display: 'inline-block',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.1em',
                color: 'var(--color-blue-100)',
                background: 'rgba(255, 255, 255, 0.15)',
                padding: '4px 10px',
                borderRadius: '999px',
                marginBottom: '8px',
                textTransform: 'uppercase',
              }}
            >
              MBG CARD
            </span>
            <h2 style={{ fontSize: '24px', fontWeight: 800, margin: '0 0 2px 0' }}>Help &amp; Support</h2>
            <p style={{ fontSize: '13px', color: 'var(--color-blue-200)', margin: 0 }}>Raise tickets and manage your support requests.</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              onClick={() => {
                setCreateGeneralError(null)
                setCreateOpen(true)
              }}
              style={{
                background: '#ffffff',
                color: 'var(--color-blue-700)',
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
              }}
            >
              <Plus size={14} /> Create New Ticket
            </button>

            <button
              onClick={() => ticketsRef.current?.scrollIntoView({ behavior: 'smooth' })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(255, 255, 255, 0.15)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 600,
                padding: '8px 14px',
                borderRadius: '8px',
                cursor: 'pointer',
                backdropFilter: 'blur(4px)',
              }}
            >
              <Ticket size={14} /> View Tickets
            </button>

            <a
              href="tel:18001037"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(255, 255, 255, 0.15)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 600,
                padding: '8px 14px',
                borderRadius: '8px',
                textDecoration: 'none',
                backdropFilter: 'blur(4px)',
              }}
            >
              <Phone size={14} /> Support: 1800 1037
            </a>
          </div>
        </div>
      </div>

      {/* ══════ MONTHLY TICKETS + KPI STRIP ROW ══════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '20px', marginBottom: '24px' }}>
        {/* Monthly Tickets Widget */}
        <div
          className="chart-card"
          style={{
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div>
                <h3 style={{ margin: '0 0 2px 0', fontSize: '14px', fontWeight: 700, color: 'var(--color-slate-800)' }}>
                  Monthly Tickets
                </h3>
                <p style={{ margin: 0, fontSize: '11px', color: 'var(--color-slate-500)' }}>{resetDateLabel}</p>
              </div>
              <CalendarCheck size={18} color="#8a99ae" />
            </div>

            {/* Big Number */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '16px' }}>
              <span style={{ fontSize: '36px', fontWeight: 800, color: zone.text, lineHeight: 1 }}>
                {effectiveRemaining}
              </span>
              <span style={{ fontSize: '14px', color: 'var(--color-slate-500)', fontWeight: 500 }}>remaining</span>
            </div>

            {/* 10 Segmented Slots */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: '4px', marginBottom: '14px' }}>
              {Array.from({ length: 10 }).map((_, i) => {
                const isUsed = i < monthlyUsed
                return (
                  <div
                    key={i}
                    style={{
                      height: '32px',
                      borderRadius: '6px',
                      background: isUsed ? 'var(--color-slate-200)' : zone.bg,
                      transition: 'all 0.3s ease',
                    }}
                    title={isUsed ? `Used ticket #${i + 1}` : `Available slot #${i + 1}`}
                  />
                )
              })}
            </div>
          </div>

          {/* Zones legend */}
          <div style={{ paddingTop: '12px', borderTop: '1px solid var(--color-slate-100)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#0e7490' }} />
                <span style={{ color: 'var(--color-slate-600)', fontWeight: 500 }}>10 → 7 remaining</span>
              </div>
              <span style={{ color: 'var(--color-slate-400)', fontWeight: 600 }}>Safe</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--color-blue-400)' }} />
                <span style={{ color: 'var(--color-slate-600)', fontWeight: 500 }}>6 → 4 remaining</span>
              </div>
              <span style={{ color: 'var(--color-slate-400)', fontWeight: 600 }}>Low</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#4338ca' }} />
                <span style={{ color: 'var(--color-slate-600)', fontWeight: 500 }}>3 → 0 remaining</span>
              </div>
              <span style={{ color: 'var(--color-slate-400)', fontWeight: 600 }}>Critical</span>
            </div>
          </div>
        </div>

        {/* KPI Strip (6 Cards in 3x2 Grid) */}
        <div className="cdb-stat-row-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
          {/* Total */}
          <div className="kpi-card" style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid var(--color-slate-200)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total</span>
              <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: 'var(--color-slate-100)', color: 'var(--color-slate-500)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Ticket size={14} />
              </div>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-slate-900)' }}>{totalCount}</div>
          </div>

          {/* Open */}
          <div className="kpi-card" style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid var(--color-slate-200)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Open</span>
              <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: 'var(--color-blue-50)', color: 'var(--color-blue-500)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CircleDot size={14} />
              </div>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-slate-900)' }}>{openCount}</div>
          </div>

          {/* In Progress */}
          <div className="kpi-card" style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid var(--color-slate-200)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>In Progress</span>
              <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#eef4ff', color: 'var(--color-blue-500)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <RefreshCw size={14} />
              </div>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-slate-900)' }}>{inProgressCount}</div>
          </div>

          {/* Resolved */}
          <div className="kpi-card" style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid var(--color-slate-200)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Resolved</span>
              <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#e6f4f7', color: '#0e7490', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Check size={14} />
              </div>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-slate-900)' }}>{resolvedCount}</div>
          </div>

          {/* Closed */}
          <div className="kpi-card" style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid var(--color-slate-200)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Closed</span>
              <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: 'var(--color-slate-100)', color: 'var(--color-slate-500)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Lock size={14} />
              </div>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-slate-900)' }}>{closedCount}</div>
          </div>

          {/* Depts */}
          <div className="kpi-card" style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid var(--color-slate-200)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Depts</span>
              <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: '#eef2ff', color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Building2 size={14} />
              </div>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-slate-900)' }}>{distinctDeptsCount}</div>
          </div>
        </div>
      </div>

      {/* ══════ ANALYTICS ROW (By Department + Priority Mix) ══════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: '20px', marginBottom: '24px' }}>
        {/* By Department Card */}
        <div className="chart-card" style={{ padding: '20px' }}>
          <h3 style={{ margin: '0 0 2px 0', fontSize: '14px', fontWeight: 700, color: 'var(--color-slate-800)' }}>By Department</h3>
          <p style={{ margin: '0 0 16px 0', fontSize: '11px', color: 'var(--color-slate-500)' }}>
            Your {ticketsList.length} tickets across departments
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <DeptDonutChart data={departmentChartData} />

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '160px', overflowY: 'auto' }}>
              {departmentChartData.length === 0 ? (
                <p style={{ fontSize: '12px', color: 'var(--color-slate-400)', fontStyle: 'italic', margin: 0 }}>No department tickets to display</p>
              ) : (
                departmentChartData.map((item, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: item.color }} />
                      <span style={{ color: 'var(--color-slate-600)', fontWeight: 600 }}>{item.name}</span>
                    </div>
                    <span style={{ fontWeight: 700, color: 'var(--color-slate-900)' }}>{item.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Priority Mix Card */}
        <div className="chart-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: '0 0 2px 0', fontSize: '14px', fontWeight: 700, color: 'var(--color-slate-800)' }}>Priority Mix</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '11px', color: 'var(--color-slate-500)' }}>
              From your {ticketsList.length} tickets
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* High / Critical */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                  <span style={{ fontWeight: 600, color: '#4338ca', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#4338ca' }} />
                    High / Critical
                  </span>
                  <span style={{ color: 'var(--color-slate-500)', fontWeight: 500 }}>
                    {priorityCounts.high} {priorityCounts.high === 1 ? 'ticket' : 'tickets'} ({priorityCounts.highPct}%)
                  </span>
                </div>
                <div style={{ height: '8px', borderRadius: '999px', background: 'var(--color-slate-100)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      borderRadius: '999px',
                      background: 'linear-gradient(to right, #4338ca, #4338ca)',
                      width: `${priorityCounts.highPct}%`,
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>

              {/* Medium */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-blue-500)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--color-blue-500)' }} />
                    Medium
                  </span>
                  <span style={{ color: 'var(--color-slate-500)', fontWeight: 500 }}>
                    {priorityCounts.medium} {priorityCounts.medium === 1 ? 'ticket' : 'tickets'} ({priorityCounts.mediumPct}%)
                  </span>
                </div>
                <div style={{ height: '8px', borderRadius: '999px', background: 'var(--color-slate-100)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      borderRadius: '999px',
                      background: 'linear-gradient(to right, #7fb2fb, var(--color-blue-400))',
                      width: `${priorityCounts.mediumPct}%`,
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>

              {/* Low */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-slate-500)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--color-slate-400)' }} />
                    Low
                  </span>
                  <span style={{ color: 'var(--color-slate-500)', fontWeight: 500 }}>
                    {priorityCounts.low} {priorityCounts.low === 1 ? 'ticket' : 'tickets'} ({priorityCounts.lowPct}%)
                  </span>
                </div>
                <div style={{ height: '8px', borderRadius: '999px', background: 'var(--color-slate-100)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      borderRadius: '999px',
                      background: 'linear-gradient(to right, var(--color-slate-300), var(--color-slate-400))',
                      width: `${priorityCounts.lowPct}%`,
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Active Ticket Alert Banner (Main Page) ── */}
      {activeTicketAlertBanner && (
        <div
          style={{
            marginBottom: '16px',
            borderRadius: '14px',
            border: '1.5px solid #c7dbfd',
            background: 'linear-gradient(135deg, #eef4ff 0%, #eef4ff 100%)',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            boxShadow: '0 2px 10px -2px rgba(59, 130, 246, 0.08)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '260px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: '#dbe7fd',
                color: 'var(--color-blue-500)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AlertTriangle size={18} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-blue-900)' }}>
                  Active Support Ticket in Progress
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 700,
                    fontSize: '11px',
                    color: 'var(--color-slate-900)',
                    background: '#ffffff',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    border: '1px solid #c7dbfd',
                  }}
                >
                  #{activeTicketAlertBanner.ticketNumber}
                </span>
                <StatusPill status={activeTicketAlertBanner.status} />
              </div>
              <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: '#1e4fa8' }}>
                You already have an active ticket being processed. Please wait for it to be resolved or closed before creating a new one.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => handleViewActiveTicket(activeTicketAlertBanner.ticketNumber)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'var(--color-blue-500)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '7px 14px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 2px 4px rgba(59, 130, 246, 0.2)',
              }}
            >
              <Eye size={13} /> View Active Ticket
            </button>
            <button
              onClick={() => setActiveTicketAlertBanner(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--color-blue-900)',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                borderRadius: '4px',
              }}
              title="Dismiss"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ══════ MY TICKETS SECTION ══════ */}
      <div ref={ticketsRef} className="chart-card" style={{ overflow: 'hidden' }}>
        {/* Section Top Controls */}
        <div
          style={{
            padding: '18px 20px',
            borderBottom: '1px solid var(--color-slate-100)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <h3 style={{ margin: '0 0 2px 0', fontSize: '15px', fontWeight: 700, color: 'var(--color-slate-900)' }}>My tickets</h3>
            <p style={{ margin: 0, fontSize: '11px', color: 'var(--color-slate-500)' }}>
              {totalRecords > 0 ? `${totalRecords} tickets · ` : ''}
              {currentMonthName} {currentYear}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {/* Search Input */}
            <div style={{ position: 'relative', width: '220px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--color-slate-400)' }} />
              <input
                type="text"
                placeholder="Search tickets..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') loadData(0)
                }}
                style={{
                  width: '100%',
                  padding: '7px 10px 7px 32px',
                  borderRadius: '8px',
                  border: '1px solid var(--color-slate-300)',
                  background: 'var(--color-slate-50)',
                  fontSize: '12px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Status Dropdown */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(0)
              }}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid var(--color-slate-300)',
                background: '#ffffff',
                fontSize: '12px',
                color: 'var(--color-slate-700)',
              }}
            >
              <option value="">All Statuses</option>
              {activeStatuses.length === 0 ? (
                <>
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="WAITING_ON_CUSTOMER">Waiting on Customer</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                  <option value="ESCALATED">Escalated</option>
                </>
              ) : (
                activeStatuses.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.name}
                  </option>
                ))
              )}
            </select>

            {/* Priority Dropdown */}
            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value)
                setPage(0)
              }}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid var(--color-slate-300)',
                background: '#ffffff',
                fontSize: '12px',
                color: 'var(--color-slate-700)',
              }}
            >
              <option value="">All Priorities</option>
              {activePriorities.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Refresh Button */}
            <button
              onClick={() => loadData(page, true)}
              disabled={loading}
              title="Refresh tickets"
              style={{
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid var(--color-slate-300)',
                background: 'var(--color-slate-50)',
                cursor: 'pointer',
                color: 'var(--color-slate-600)',
              }}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Tickets Table (Row Form) */}
        {loading ? (
          <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-slate-500)' }}>
            <Loader2 size={28} className="animate-spin" style={{ margin: '0 auto 8px', display: 'block', color: '#4f46e5' }} />
            <span>Loading tickets...</span>
          </div>
        ) : ticketsList.length === 0 ? (
          <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-slate-400)' }}>
            <Ticket size={36} style={{ margin: '0 auto 10px', display: 'block' }} />
            <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', color: 'var(--color-slate-800)' }}>No tickets found</h4>
            <p style={{ margin: 0, fontSize: '13px' }}>
              {statusFilter || priorityFilter || search ? 'No tickets match your filters' : 'Create a new ticket to get started'}
            </p>
          </div>
        ) : (
          <div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: '820px', tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left' }}>
                <colgroup>
                  <col style={{ width: '145px' }} />
                  <col style={{ width: '250px' }} />
                  <col style={{ width: '210px' }} />
                  <col style={{ width: '105px' }} />
                  <col style={{ width: '165px' }} />
                  <col style={{ width: '96px' }} />
                </colgroup>
                <thead>
                  <tr style={{ background: 'var(--color-slate-50)', borderBottom: '1px solid var(--color-slate-200)' }}>
                    <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                      Ticket
                    </th>
                    <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Subject
                    </th>
                    <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                      Department &amp; Assigned To
                    </th>
                    <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                      Priority
                    </th>
                    <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                      Status &amp; Updated
                    </th>
                    <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: 700, color: 'var(--color-slate-500)', textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      View
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ticketsList.map((ticket) => {
                    const detail = ticketDetailsMap[ticket.ticketNumber]
                    const rawDept = detail?.department?.name || ticket.departmentName || 'General Support'
                    const deptMeta = getDeptMeta(rawDept)
                    const DeptIconComp = deptMeta.icon
                    const timeAgo = formatTimeAgo(detail?.updatedAt || detail?.createdAt)
                    const assignedTo = detail?.assignedToName || detail?.assignedTo || 'Unassigned'
                    const isSelected = selectedDrawerTicketNumber === ticket.ticketNumber
                    const subjectText = ticket.subject || '(no subject)'

                    return (
                      <tr
                        key={ticket.ticketNumber}
                        onClick={() => openTicketDrawer(ticket.ticketNumber, 'details')}
                        style={{
                          borderBottom: '1px solid var(--color-slate-100)',
                          background: isSelected ? '#f8faff' : '#ffffff',
                          cursor: 'pointer',
                          transition: 'background 0.15s ease',
                        }}
                      >
                        {/* Ticket */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'middle', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--color-slate-800)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {ticket.ticketNumber}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                copyToClipboard(ticket.ticketNumber)
                              }}
                              title="Copy ticket ID"
                              style={{
                                padding: '4px',
                                borderRadius: '6px',
                                border: '1px solid var(--color-slate-200)',
                                background: '#ffffff',
                                color: copiedTicketId === ticket.ticketNumber ? '#0e7490' : 'var(--color-slate-400)',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {copiedTicketId === ticket.ticketNumber ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                          </div>
                        </td>

                        {/* Subject (fixed width + full hover tooltip) */}
                        <td
                          style={{ padding: '14px 16px', verticalAlign: 'middle', position: 'relative' }}
                          onMouseEnter={() => setHoveredSubjectTicket(ticket.ticketNumber)}
                          onMouseLeave={() => setHoveredSubjectTicket((prev) => (prev === ticket.ticketNumber ? null : prev))}
                        >
                          <div
                            title={subjectText}
                            style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              color: 'var(--color-slate-900)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {subjectText}
                          </div>
                          {hoveredSubjectTicket === ticket.ticketNumber && subjectText.length > 26 && (
                            <div
                              style={{
                                position: 'absolute',
                                left: '16px',
                                top: 'calc(100% - 4px)',
                                zIndex: 40,
                                maxWidth: '340px',
                                background: '#0f172a',
                                color: '#ffffff',
                                fontSize: '12px',
                                fontWeight: 500,
                                lineHeight: 1.45,
                                padding: '8px 11px',
                                borderRadius: '8px',
                                boxShadow: '0 8px 20px rgba(15, 23, 42, 0.22)',
                                whiteSpace: 'normal',
                                wordBreak: 'break-word',
                                pointerEvents: 'none',
                              }}
                            >
                              {subjectText}
                            </div>
                          )}
                        </td>

                        {/* Department & Assigned To */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'middle', overflow: 'hidden' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            <span
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '8px',
                                background: deptMeta.iconBg,
                                color: deptMeta.iconColor,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <DeptIconComp size={14} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div title={rawDept} style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-800)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {rawDept}
                              </div>
                              <div title={assignedTo} style={{ fontSize: '11px', color: 'var(--color-slate-500)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {assignedTo}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Priority */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'middle', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                          <PriorityPill priority={detail?.priority || ticket.priority} />
                        </td>

                        {/* Status & Update Time */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'middle', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                            <StatusPill status={detail?.status || ticket.status} />
                            <span style={{ fontSize: '11px', color: 'var(--color-slate-400)' }}>
                              {timeAgo ? `Updated ${timeAgo}` : formatDate(detail?.updatedAt || detail?.createdAt)}
                            </span>
                          </div>
                        </td>

                        {/* View & History Actions */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'middle', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openTicketDrawer(ticket.ticketNumber, 'details')
                              }}
                              title="View ticket details"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '32px',
                                height: '32px',
                                borderRadius: '8px',
                                border: '1px solid var(--color-slate-300)',
                                background: isSelected && drawerTab === 'details' ? '#eef4ff' : 'var(--color-slate-50)',
                                color: isSelected && drawerTab === 'details' ? '#1d4ed8' : 'var(--color-slate-700)',
                                cursor: 'pointer',
                              }}
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openTicketDrawer(ticket.ticketNumber, 'history')
                              }}
                              title="View ticket history"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '32px',
                                height: '32px',
                                borderRadius: '8px',
                                border: '1px solid var(--color-slate-300)',
                                background: isSelected && drawerTab === 'history' ? '#eef4ff' : 'var(--color-slate-50)',
                                color: isSelected && drawerTab === 'history' ? '#1d4ed8' : 'var(--color-slate-700)',
                                cursor: 'pointer',
                              }}
                            >
                              <History size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div style={{ padding: '14px 20px', borderTop: '1px solid var(--color-slate-100)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-slate-500)' }}>
                  Showing page {page + 1} of {totalPages}
                </span>

                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    disabled={page === 0}
                    onClick={() => loadData(page - 1)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      border: '1px solid var(--color-slate-300)',
                      background: '#ffffff',
                      cursor: page === 0 ? 'not-allowed' : 'pointer',
                      opacity: page === 0 ? 0.5 : 1,
                    }}
                  >
                    <ChevronLeft size={14} />
                  </button>

                  <button
                    disabled={page >= totalPages - 1}
                    onClick={() => loadData(page + 1)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      border: '1px solid var(--color-slate-300)',
                      background: '#ffffff',
                      cursor: page >= totalPages - 1 ? 'not-allowed' : 'pointer',
                      opacity: page >= totalPages - 1 ? 0.5 : 1,
                    }}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ────────────────────────────────────────────────────────────── */}
      {/* SIDE HALF-PAGE TICKET DETAILS DRAWER */}
      {/* ────────────────────────────────────────────────────────────── */}
      {selectedDrawerTicketNumber && (() => {
        const baseTicket = ticketsList.find((t) => t.ticketNumber === selectedDrawerTicketNumber)
        const detail = ticketDetailsMap[selectedDrawerTicketNumber]
        const rawDept = detail?.department?.name || baseTicket?.departmentName || 'General Support'
        const deptMeta = getDeptMeta(rawDept)
        const DeptIconComp = deptMeta.icon
        const ticketStatus = detail?.status || baseTicket?.status || 'OPEN'
        const ticketPriority = detail?.priority || baseTicket?.priority
        const ticketSubject = detail?.subject || baseTicket?.subject || '(no subject)'
        const elapsedFromCreated = formatElapsedSince(detail?.createdAt)

        const normalizeStatusCode = (raw?: string) => {
          const s = (raw || '').trim().toUpperCase()
          if (s === 'SOLVED') return 'RESOLVED'
          if (s === 'PENDING') return 'OPEN'
          if (s === 'ON PROCESS' || s === 'IN PROGRESS') return 'IN_PROGRESS'
          return s
        }

        const normalizedCurrent = normalizeStatusCode(ticketStatus)
        const historyCodes = drawerHistoryEntries.map((e) => normalizeStatusCode(e.status)).filter(Boolean)
        const hasEscalated = normalizedCurrent === 'ESCALATED' || historyCodes.includes('ESCALATED')

        const baseSteps = [
          { code: 'OPEN', name: 'Open' },
          { code: 'IN_PROGRESS', name: 'In Progress' },
          { code: 'WAITING_ON_CUSTOMER', name: 'Waiting on Customer' },
          ...(hasEscalated ? [{ code: 'ESCALATED', name: 'Escalated' }] : []),
          { code: 'RESOLVED', name: 'Resolved' },
          { code: 'CLOSED', name: 'Closed' },
        ]
        const baseCodeSet = new Set(baseSteps.map((s) => s.code))
        const extraHistorySteps: { code: string; name: string }[] = []
        for (const code of [...historyCodes, normalizedCurrent]) {
          if (code && !baseCodeSet.has(code) && !extraHistorySteps.some((s) => s.code === code)) {
            const matched = activeStatuses.find((st) => st.code.toUpperCase() === code)
            const label = matched?.name || code.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
            extraHistorySteps.push({ code, name: label })
          }
        }
        const statusSteps = [
          ...baseSteps.slice(0, baseSteps.length - 2),
          ...extraHistorySteps,
          ...baseSteps.slice(baseSteps.length - 2),
        ]
        const currentStepIdx = statusSteps.findIndex((s) => s.code === normalizedCurrent)

        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 990,
              background: 'rgba(15, 23, 42, 0.45)',
              display: 'flex',
              justifyContent: 'flex-end',
            }}
            onClick={closeTicketDrawer}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: 'min(52vw, 680px)',
                minWidth: 'min(100vw, 380px)',
                height: '100vh',
                background: '#ffffff',
                boxShadow: '-12px 0 36px rgba(15, 23, 42, 0.16)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                animation: 'chsDrawerSlideIn 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <style>{`
                @keyframes chsDrawerSlideIn {
                  from { transform: translateX(28px); opacity: 0.6; }
                  to { transform: translateX(0); opacity: 1; }
                }
                @keyframes chsTimelineFadeUp {
                  from { transform: translateY(8px); opacity: 0; }
                  to { transform: translateY(0); opacity: 1; }
                }
                @keyframes chsStepPop {
                  0% { transform: scale(0.5); opacity: 0; }
                  70% { transform: scale(1.12); opacity: 1; }
                  100% { transform: scale(1); opacity: 1; }
                }
                @keyframes chsLineFill {
                  from { transform: scaleX(0); }
                  to { transform: scaleX(1); }
                }
                @keyframes chsVerticalLineGrow {
                  from { transform: scaleY(0); }
                  to { transform: scaleY(1); }
                }
                @keyframes chsPulseRing {
                  0%, 100% { box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.18); }
                  50% { box-shadow: 0 0 0 6px rgba(29, 78, 216, 0.06); }
                }
              `}</style>
              {/* Drawer Header: Ticket Number, Priority, Elapsed Time from Created */}
              <div
                style={{
                  padding: '18px 24px 16px',
                  borderBottom: '1px solid var(--color-slate-200)',
                  background: '#ffffff',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '10px',
                        background: deptMeta.iconBg,
                        color: deptMeta.iconColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <DeptIconComp size={18} />
                    </div>
                    <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--color-slate-900)' }}>
                        {selectedDrawerTicketNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(selectedDrawerTicketNumber)}
                        title="Copy ticket ID"
                        style={{
                          padding: '4px 6px',
                          borderRadius: '6px',
                          border: '1px solid var(--color-slate-200)',
                          background: '#ffffff',
                          color: copiedTicketId === selectedDrawerTicketNumber ? '#0e7490' : 'var(--color-slate-400)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        {copiedTicketId === selectedDrawerTicketNumber ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                      {ticketPriority && <PriorityPill priority={ticketPriority} />}
                      {elapsedFromCreated && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '4px 10px',
                            borderRadius: '999px',
                            background: '#eef4ff',
                            border: '1px solid #bfdbfe',
                            color: '#1d4ed8',
                            fontSize: '11px',
                            fontWeight: 600,
                          }}
                          title={detail?.createdAt ? `Created: ${new Date(detail.createdAt).toLocaleString()}` : undefined}
                        >
                          <Clock size={12} />
                          <span>{elapsedFromCreated}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeTicketDrawer}
                    aria-label="Close ticket details"
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      border: '1px solid var(--color-slate-200)',
                      background: 'var(--color-slate-50)',
                      color: 'var(--color-slate-600)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* All Statuses Progress Bar */}
                <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '10px', background: 'var(--color-slate-50)', border: '1px solid var(--color-slate-200)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {statusSteps.map((step, idx) => {
                      const isCompleted = currentStepIdx >= 0 && idx < currentStepIdx
                      const isCurrent = idx === currentStepIdx
                      const isResolvedStep = step.code === 'RESOLVED' || step.code === 'SOLVED'
                      const isClosedStep = step.code === 'CLOSED'
                      const isEscalatedStep = step.code === 'ESCALATED'

                      const dotBg = isCurrent
                        ? isResolvedStep
                          ? '#0e7490'
                          : isClosedStep
                            ? '#334155'
                            : isEscalatedStep
                              ? '#dc2626'
                              : '#1d4ed8'
                        : isCompleted
                          ? isEscalatedStep
                            ? '#fee2e2'
                            : '#cfe9ef'
                          : '#e2e8f0'
                      const dotColor = isCurrent
                        ? '#ffffff'
                        : isCompleted
                          ? isEscalatedStep
                            ? '#b91c1c'
                            : '#0e7490'
                          : '#64748b'
                      const lineBg = isCompleted ? '#0e7490' : '#e2e8f0'

                      return (
                        <React.Fragment key={step.code}>
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              minWidth: 0,
                              flex: '0 0 auto',
                              animation: 'chsTimelineFadeUp 260ms ease-out both',
                              animationDelay: `${idx * 70}ms`,
                            }}
                          >
                            <div
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '50%',
                                background: dotBg,
                                color: dotColor,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '11px',
                                fontWeight: 700,
                                boxShadow: isCurrent ? '0 0 0 3px rgba(29, 78, 216, 0.16)' : 'none',
                                animation: isCurrent
                                  ? `chsStepPop 320ms cubic-bezier(0.34, 1.56, 0.64, 1) ${idx * 70}ms both, chsPulseRing 2.2s ease-in-out ${idx * 70 + 320}ms infinite`
                                  : `chsStepPop 300ms cubic-bezier(0.34, 1.56, 0.64, 1) ${idx * 70}ms both`,
                              }}
                            >
                              {isCompleted ? (
                                isEscalatedStep ? <AlertCircle size={12} /> : <Check size={12} strokeWidth={3} />
                              ) : isCurrent ? (
                                isResolvedStep ? <Check size={12} strokeWidth={3} /> : isClosedStep ? <Lock size={11} /> : isEscalatedStep ? <AlertCircle size={12} /> : <CircleDot size={12} />
                              ) : (
                                idx + 1
                              )}
                            </div>
                            <span
                              style={{
                                marginTop: '4px',
                                fontSize: '10px',
                                fontWeight: isCurrent ? 700 : 500,
                                color: isCurrent ? '#111c33' : isCompleted ? '#0e7490' : '#64748b',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {step.name}
                            </span>
                          </div>
                          {idx < statusSteps.length - 1 && (
                            <div style={{ flex: 1, height: '2px', background: '#e2e8f0', marginBottom: '16px', minWidth: '12px', overflow: 'hidden', borderRadius: '999px' }}>
                              {isCompleted && (
                                <div
                                  style={{
                                    width: '100%',
                                    height: '100%',
                                    background: lineBg,
                                    transformOrigin: 'left center',
                                    animation: `chsLineFill 260ms ease-out ${idx * 70 + 60}ms both`,
                                  }}
                                />
                              )}
                            </div>
                          )}
                        </React.Fragment>
                      )
                    })}
                  </div>
                </div>

                {/* Two Tabs: Details & History */}
                <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('details')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: drawerTab === 'details' ? '1px solid #1d4ed8' : '1px solid var(--color-slate-200)',
                      background: drawerTab === 'details' ? '#eef4ff' : '#ffffff',
                      color: drawerTab === 'details' ? '#1d4ed8' : 'var(--color-slate-600)',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <FileText size={14} />
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('history')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: drawerTab === 'history' ? '1px solid #1d4ed8' : '1px solid var(--color-slate-200)',
                      background: drawerTab === 'history' ? '#eef4ff' : '#ffffff',
                      color: drawerTab === 'history' ? '#1d4ed8' : 'var(--color-slate-600)',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <History size={14} />
                    History
                    {drawerHistoryEntries.length > 0 && (
                      <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '999px', background: drawerTab === 'history' ? '#1d4ed8' : '#e2e8f0', color: drawerTab === 'history' ? '#ffffff' : '#475569' }}>
                        {drawerHistoryEntries.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Drawer Scrollable Body */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', background: 'var(--color-slate-50)', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {drawerTab === 'details' ? (
                  <>
                    {/* Description Box */}
                    <div>
                      <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        DESCRIPTION
                      </span>
                      <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid var(--color-slate-200)', padding: '14px 16px' }}>
                        <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-slate-700)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                          {detail?.description || 'Loading details...'}
                        </p>
                      </div>
                    </div>

                    {/* Business name + attachments */}
                    {detail?.businessName && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', background: '#ffffff', borderRadius: '10px', border: '1px solid var(--color-slate-200)', fontSize: '13px', color: 'var(--color-slate-700)' }}>
                        <Building2 size={15} color="#5f6f84" />
                        <span style={{ fontWeight: 700 }}>Business:</span>
                        <span>{detail.businessName}</span>
                      </div>
                    )}

                    <TicketAttachmentsView attachments={detail?.attachments} />

                    {/* Remaining Details Grid */}
                    <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid var(--color-slate-200)', padding: '16px 18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                          RAISED BY
                        </span>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
                          {detail?.userDto?.name || customerName}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--color-slate-500)' }}>
                          {detail?.userDto?.email || customerEmail}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                          DEPARTMENT
                        </span>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
                          {rawDept}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                          ASSIGNED TO
                        </span>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
                          {detail?.assignedToName || detail?.assignedTo || 'Unassigned'}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                          FULL TICKET ID
                        </span>
                        <div
                          style={{
                            display: 'inline-block',
                            background: 'var(--color-slate-50)',
                            border: '1px solid var(--color-slate-200)',
                            borderRadius: '6px',
                            padding: '4px 10px',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '12px',
                            fontWeight: 700,
                            color: 'var(--color-slate-700)',
                          }}
                        >
                          {selectedDrawerTicketNumber}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                          CREATED
                        </span>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-600)' }}>
                          {formatDate(detail?.createdAt)}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                          RESOLVED
                        </span>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#0e7490' }}>
                          {formatDate(detail?.resolvedAt)}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                          LAST UPDATED
                        </span>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-600)' }}>
                          {formatDate(detail?.updatedAt)}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  /* History Journey Tab */
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-slate-600)' }}>
                        Journey from Create to Resolve / Close
                      </span>
                      <button
                        type="button"
                        onClick={() => void loadDrawerHistory(selectedDrawerTicketNumber)}
                        disabled={drawerHistoryLoading}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid var(--color-slate-300)',
                          background: '#ffffff',
                          color: 'var(--color-slate-700)',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <RefreshCw size={12} className={drawerHistoryLoading ? 'animate-spin' : ''} />
                        Refresh
                      </button>
                    </div>

                    {drawerHistoryLoading ? (
                      <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-slate-500)' }}>
                        <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px', display: 'block', color: '#4f46e5' }} />
                        <span>Loading journey...</span>
                      </div>
                    ) : (() => {
                      const creatorName = detail?.userDto?.name || customerName
                      const assigneeName = detail?.assignedToName || detail?.assignedTo || ''
                      const hasAssignee = Boolean(assigneeName && assigneeName.toUpperCase() !== 'UNASSIGNED')
                      const hasCreatedEntry = drawerHistoryEntries.some(
                        (e) => !e.previousStatus && ['OPEN', 'PENDING'].includes((e.status || '').toUpperCase()),
                      )
                      const hasAssignEntry = drawerHistoryEntries.some(
                        (e) => Boolean(e.assignedTo) || (e.remark || '').toLowerCase().includes('assign'),
                      )

                      const timelineEntries: (TicketHistoryEntry & { _label?: string })[] = [...drawerHistoryEntries]

                      if (hasAssignee && !hasAssignEntry) {
                        timelineEntries.push({
                          id: -2,
                          ticketNumber: selectedDrawerTicketNumber,
                          status: 'IN_PROGRESS',
                          previousStatus: 'OPEN',
                          remark: `Ticket assigned to ${assigneeName} (${rawDept})`,
                          updatedBy: 'System',
                          assignedTo: assigneeName,
                          updatedAt: detail?.updatedAt || detail?.createdAt || new Date().toISOString(),
                          _label: 'Assigned',
                        })
                      }

                      if (!hasCreatedEntry && detail?.createdAt) {
                        timelineEntries.push({
                          id: -1,
                          ticketNumber: selectedDrawerTicketNumber,
                          status: 'OPEN',
                          remark: `Ticket created by ${creatorName}${ticketSubject ? ` — "${ticketSubject}"` : ''}`,
                          updatedBy: creatorName,
                          assignedTo: hasAssignee ? assigneeName : undefined,
                          updatedAt: detail.createdAt,
                          _label: 'Created',
                        })
                      }

                      if (timelineEntries.length === 0) {
                        return (
                          <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--color-slate-400)', background: '#ffffff', borderRadius: '12px', border: '1px solid var(--color-slate-200)' }}>
                            <History size={32} style={{ margin: '0 auto 8px', display: 'block' }} />
                            <p style={{ margin: 0, fontSize: '13px' }}>No status changes recorded yet.</p>
                          </div>
                        )
                      }

                      return (
                      <div style={{ position: 'relative', paddingLeft: '32px' }}>
                        <div
                          style={{
                            position: 'absolute',
                            left: '11px',
                            top: '12px',
                            bottom: '12px',
                            width: '2px',
                            background: 'var(--color-slate-200)',
                            transformOrigin: 'top center',
                            animation: 'chsVerticalLineGrow 380ms ease-out both',
                          }}
                        />

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          {timelineEntries.map((entry, idx) => {
                            const s = (entry.status || '').toUpperCase()
                            const isResolved = s === 'RESOLVED' || s === 'SOLVED'
                            const isClosed = s === 'CLOSED'
                            const isWaiting = s === 'WAITING_ON_CUSTOMER'
                            const isOpen = s === 'OPEN' || s === 'PENDING'
                            const isEscalated = s === 'ESCALATED'

                            const nodeBg = isResolved
                              ? '#cfe9ef'
                              : isClosed
                                ? '#e2e8f0'
                                : isEscalated
                                  ? '#fee2e2'
                                  : isWaiting
                                    ? '#fff3d6'
                                    : '#d3e2fd'
                            const nodeColor = isResolved
                              ? '#155e75'
                              : isClosed
                                ? '#334155'
                                : isEscalated
                                  ? '#b91c1c'
                                  : isWaiting
                                    ? '#7a4b00'
                                    : '#1d4ed8'

                            return (
                              <div
                                key={`${entry.id}-${idx}`}
                                style={{
                                  position: 'relative',
                                  animation: 'chsTimelineFadeUp 260ms ease-out both',
                                  animationDelay: `${Math.min(idx * 45, 360)}ms`,
                                }}
                              >
                                <div
                                  style={{
                                    position: 'absolute',
                                    left: '-32px',
                                    top: '4px',
                                    width: '24px',
                                    height: '24px',
                                    borderRadius: '50%',
                                    background: nodeBg,
                                    color: nodeColor,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 0 0 4px var(--color-slate-50)',
                                  }}
                                >
                                  {isResolved ? (
                                    <Check size={12} strokeWidth={3} />
                                  ) : isClosed ? (
                                    <Lock size={11} />
                                  ) : isEscalated ? (
                                    <AlertCircle size={12} />
                                  ) : isWaiting ? (
                                    <Hourglass size={12} />
                                  ) : isOpen ? (
                                    <CircleDot size={12} />
                                  ) : (
                                    <RefreshCw size={12} />
                                  )}
                                </div>

                                <div
                                  style={{
                                    background: '#ffffff',
                                    borderRadius: '12px',
                                    border: '1px solid var(--color-slate-200)',
                                    padding: '16px 18px',
                                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                                    transition: 'box-shadow 180ms ease, border-color 180ms ease',
                                  }}
                                >
                                  {/* Card Header: Status + Timestamp */}
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid var(--color-slate-100)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <StatusPill status={entry.status} />
                                      <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-400)' }}>
                                        #{timelineEntries.length - idx}
                                      </span>
                                    </div>
                                    <div
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        color: 'var(--color-slate-500)',
                                        background: 'var(--color-slate-50)',
                                        padding: '4px 8px',
                                        borderRadius: '6px',
                                        border: '1px solid var(--color-slate-200)',
                                      }}
                                    >
                                      <Clock size={11} color="#64748b" />
                                      <span>
                                        {new Date(entry.updatedAt).toLocaleString(undefined, {
                                          month: 'short',
                                          day: '2-digit',
                                          year: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Status Transition */}
                                  <div style={{ marginTop: '12px' }}>
                                    <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                                      Status Transition
                                    </span>
                                    {entry.previousStatus ? (
                                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                        <span
                                          style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '3px 9px',
                                            borderRadius: '6px',
                                            background: 'var(--color-slate-100)',
                                            color: 'var(--color-slate-700)',
                                            textTransform: 'uppercase',
                                          }}
                                        >
                                          {entry.previousStatus.replace(/_/g, ' ')}
                                        </span>
                                        <ArrowRight size={13} color="#94a3b8" />
                                        <span
                                          style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '3px 9px',
                                            borderRadius: '6px',
                                            background: nodeBg,
                                            color: nodeColor,
                                            textTransform: 'uppercase',
                                          }}
                                        >
                                          {entry.status.replace(/_/g, ' ')}
                                        </span>
                                      </div>
                                    ) : (
                                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-700)' }}>
                                        Ticket created with status <strong style={{ color: nodeColor }}>{entry.status.replace(/_/g, ' ')}</strong>
                                      </span>
                                    )}
                                  </div>

                                  {/* Remark */}
                                  <div style={{ marginTop: '12px' }}>
                                    <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--color-slate-400)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: '6px' }}>
                                      <MessageSquare size={11} />
                                      Remark
                                    </span>
                                    {entry.remark ? (
                                      <div
                                        style={{
                                          background: 'var(--color-slate-50)',
                                          borderRadius: '8px',
                                          border: '1px solid var(--color-slate-200)',
                                          padding: '10px 12px',
                                          fontSize: '13px',
                                          color: 'var(--color-slate-800)',
                                          lineHeight: 1.5,
                                          whiteSpace: 'pre-wrap',
                                        }}
                                      >
                                        {entry.remark}
                                      </div>
                                    ) : (
                                      <div style={{ fontSize: '12px', fontStyle: 'italic', color: 'var(--color-slate-400)' }}>
                                        No remark added
                                      </div>
                                    )}
                                  </div>

                                  {/* Footer: Updated By */}
                                  <div
                                    style={{
                                      marginTop: '12px',
                                      paddingTop: '10px',
                                      borderTop: '1px solid var(--color-slate-100)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      fontSize: '12px',
                                    }}
                                  >
                                    <UserCircle2 size={14} color="#2563eb" style={{ flexShrink: 0 }} />
                                    <span style={{ color: 'var(--color-slate-500)', flexShrink: 0 }}>Updated by:</span>
                                    <strong style={{ color: 'var(--color-slate-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {entry.updatedBy || 'System'}
                                    </strong>
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                      )
                    })()}
                  </div>
                )}
              </div>

              {/* Drawer Footer */}
              <div
                style={{
                  padding: '14px 24px',
                  borderTop: '1px solid var(--color-slate-200)',
                  background: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  onClick={closeTicketDrawer}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#1d4ed8',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ────────────────────────────────────────────────────────────── */}
      {/* TICKET HISTORY MODAL (Matching Image 2 1:1) */}
      {/* ────────────────────────────────────────────────────────────── */}
      {historyModalTicket && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.6)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => setHistoryModalTicket(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              maxWidth: '640px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              overflow: 'hidden',
              border: '1px solid var(--color-slate-200)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--color-slate-100)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '10px',
                    background: 'var(--color-blue-50)',
                    color: 'var(--color-blue-600)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <History size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--color-slate-900)' }}>Ticket History</h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: 'var(--color-slate-500)', fontFamily: 'var(--font-mono)' }}>
                    {historyModalTicket.ticketNumber}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {historyModalTicket.status && <StatusPill status={historyModalTicket.status} />}
                {historyModalTicket.priority && <PriorityPill priority={historyModalTicket.priority} />}
                <RefreshButton
                  onRefresh={refreshHistory}
                  isRefreshing={historyLoading || historyRefreshing}
                  label="ticket history"
                />
                <button
                  onClick={() => setHistoryModalTicket(null)}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--color-slate-400)', padding: '4px' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Timeline Body */}
            <div
              style={{
                padding: '24px',
                overflowY: 'auto',
                flex: 1,
                transition: 'opacity 150ms',
                ...(historyRefreshing ? { opacity: 0.6, pointerEvents: 'none' as const } : {}),
              }}
              aria-busy={historyRefreshing}
            >
              {historyLoading ? (
                <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-slate-500)' }}>
                  <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px', display: 'block', color: '#4f46e5' }} />
                  <span>Loading timeline...</span>
                </div>
              ) : historyEntries.length === 0 ? (
                <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--color-slate-400)' }}>
                  <History size={32} style={{ margin: '0 auto 8px', display: 'block' }} />
                  <p style={{ margin: 0, fontSize: '13px' }}>No status changes recorded yet.</p>
                </div>
              ) : (
                <div style={{ position: 'relative', paddingLeft: '32px' }}>
                  {/* Vertical connecting line */}
                  <div
                    style={{
                      position: 'absolute',
                      left: '11px',
                      top: '12px',
                      bottom: '12px',
                      width: '2px',
                      background: 'var(--color-slate-200)',
                    }}
                  />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {historyEntries.map((entry, idx) => {
                      const s = (entry.status || '').toUpperCase()
                      const isResolved = s === 'RESOLVED' || s === 'SOLVED'
                      const isWaiting = s === 'WAITING_ON_CUSTOMER'
                      const isOpen = s === 'OPEN' || s === 'PENDING'

                      const nodeBg = isResolved ? '#cfe9ef' : isWaiting ? '#d3e2fd' : isOpen ? '#d3e2fd' : '#dbe7fd'
                      const nodeColor = isResolved ? '#155e75' : isWaiting ? '#1d4ed8' : isOpen ? '#1d4ed8' : '#1e4fa8'

                      return (
                        <div key={`${entry.id}-${idx}`} style={{ position: 'relative' }}>
                          {/* Circular status node */}
                          <div
                            style={{
                              position: 'absolute',
                              left: '-32px',
                              top: '2px',
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              background: nodeBg,
                              color: nodeColor,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              boxShadow: '0 0 0 4px #ffffff',
                            }}
                          >
                            {isResolved ? (
                              <Check size={12} strokeWidth={3} />
                            ) : isWaiting ? (
                              <Hourglass size={12} />
                            ) : isOpen ? (
                              <CircleDot size={12} />
                            ) : (
                              <RefreshCw size={12} />
                            )}
                          </div>

                          {/* Entry card */}
                          <div style={{ background: 'var(--color-slate-50)', borderRadius: '12px', border: '1px solid var(--color-slate-200)', padding: '14px 16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                              <StatusPill status={entry.status} />
                              <span style={{ fontSize: '11px', color: 'var(--color-slate-400)' }}>
                                {new Date(entry.updatedAt).toLocaleString(undefined, {
                                  month: '2-digit',
                                  day: '2-digit',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>

                            {entry.previousStatus && (
                              <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: 'var(--color-slate-600)' }}>
                                Status changed from{' '}
                                <strong style={{ color: 'var(--color-slate-900)', textTransform: 'uppercase' }}>
                                  {entry.previousStatus.replace(/_/g, ' ')}
                                </strong>{' '}
                                <span style={{ color: 'var(--color-slate-400)' }}>→</span>{' '}
                                <strong style={{ color: nodeColor, textTransform: 'uppercase' }}>
                                  {entry.status.replace(/_/g, ' ')}
                                </strong>
                              </p>
                            )}

                            {entry.remark && (
                              <div
                                style={{
                                  background: '#ffffff',
                                  borderRadius: '8px',
                                  border: '1px solid var(--color-slate-300)',
                                  padding: '10px 12px',
                                  fontSize: '13px',
                                  color: 'var(--color-slate-700)',
                                  marginBottom: '10px',
                                }}
                              >
                                {entry.remark}
                              </div>
                            )}

                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-slate-500)', paddingTop: '6px', borderTop: '1px solid var(--color-slate-200)' }}>
                              <span>
                                <UserCircle2 size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px', color: 'var(--color-blue-500)' }} />
                                Updated by <strong style={{ color: 'var(--color-slate-800)' }}>{entry.updatedBy || 'System'}</strong>
                              </span>
                              {entry.assignedTo && <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-slate-400)' }}>{entry.assignedTo}</span>}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '14px 24px', borderTop: '1px solid var(--color-slate-100)', background: 'var(--color-slate-50)', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setHistoryModalTicket(null)}
                style={{
                  padding: '8px 20px',
                  borderRadius: '8px',
                  border: '1px solid var(--color-slate-300)',
                  background: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--color-slate-700)',
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────── */}
      {/* CREATE TICKET MODAL */}
      {/* ────────────────────────────────────────────────────────────── */}
      {createOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.6)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => setCreateOpen(false)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              maxWidth: '980px',
              width: '100%',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--color-slate-100)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--color-slate-900)' }}>Create New Ticket</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: 'var(--color-slate-500)' }}>
                  Fill in the details to raise a support request
                </p>
              </div>
              <button
                onClick={() => setCreateOpen(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--color-slate-400)' }}
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleCreateSubmit}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1.2fr) minmax(300px, 0.8fr)',
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
              }}
            >
              {/* ── LEFT COLUMN: FORM INPUTS ── */}
              <div style={{ background: '#f8fafc', padding: '12px 18px', borderRight: '1px solid #e2e8f0', overflowY: 'auto', minHeight: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-blue-700)' }}>
                  Ticket details
                </div>

                <div
                  style={{
                    background: '#ffffff',
                    borderRadius: '14px',
                    border: '1px solid #e2e8f0',
                    padding: '14px 16px',
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                  }}
                >
              {/* ── General Error Banner ── */}
              {createGeneralError && (
                <div
                  style={{
                    marginBottom: '16px',
                    borderRadius: '10px',
                    border: '1px solid #c7cbf6',
                    background: '#eef0fd',
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertCircle size={16} color="#4338ca" style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '12px', color: '#312e81', fontWeight: 600 }}>
                      {createGeneralError}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateGeneralError(null)}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#312e81', padding: '2px' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* Subject */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                  Subject <span style={{ color: '#4338ca' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Brief description of your issue"
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-slate-300)',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Phone Number & Business Name side-by-side */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    Phone number <span style={{ fontSize: '11px', color: 'var(--color-slate-500)', fontWeight: 400 }}>(optional)</span>
                  </label>
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="Optional contact number"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--color-slate-300)',
                      fontSize: '13px',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                {/* Business Name — auto-fetched from your email / phone */}
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    <Building2 size={14} color="#5f6f84" />
                    Business name
                    {businessLookupState === 'loading' && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--color-slate-500)', fontWeight: 400 }}>
                        <Loader2 size={12} className="animate-spin" />
                      </span>
                    )}
                  </label>

                  {businessLookupState === 'found' && businessOptions.length > 1 ? (
                    <select
                      value={smsbCustomerId != null ? String(smsbCustomerId) : ''}
                      onChange={(e) => {
                        const picked = businessOptions.find((b) => String(b.customerId) === e.target.value)
                        if (picked) {
                          setSmsbCustomerId(picked.customerId)
                          setBusinessName(picked.businessName)
                        }
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--color-slate-300)',
                        fontSize: '13px',
                        background: '#ffffff',
                        boxSizing: 'border-box',
                      }}
                    >
                      {businessOptions.map((b) => (
                        <option key={`${b.customerId}-${b.businessName}`} value={b.customerId != null ? String(b.customerId) : ''}>
                          {b.businessName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={businessName}
                      readOnly={businessLookupState === 'found'}
                      maxLength={255}
                      onChange={(e) => {
                        setBusinessName(e.target.value)
                        setSmsbCustomerId(null)
                      }}
                      placeholder={businessLookupState === 'loading' ? 'Fetching…' : 'Enter business name'}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--color-slate-300)',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                        background: businessLookupState === 'found' ? 'var(--color-slate-50)' : '#ffffff',
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Department & Priority */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
                <div ref={deptDropdownRef} style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    Department <span style={{ color: '#4338ca' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setDeptDropdownOpen((prev) => !prev)
                      setDeptSearch('')
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: deptDropdownOpen ? '1px solid var(--color-blue-600)' : '1px solid var(--color-slate-300)',
                      fontSize: '13px',
                      background: '#ffffff',
                      color: selectedDeptId ? '#0f172a' : '#64748b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      cursor: 'pointer',
                      boxShadow: deptDropdownOpen ? '0 0 0 3px rgba(37, 99, 235, 0.1)' : 'none',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {departments.find((d) => String(d.id) === String(selectedDeptId))?.name ||
                        (departments.length === 0 ? 'No departments available' : 'Select department')}
                    </span>
                    <ChevronDown
                      size={15}
                      color="#64748b"
                      style={{
                        flexShrink: 0,
                        transform: deptDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.15s ease',
                      }}
                    />
                  </button>

                  {deptDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        right: 0,
                        zIndex: 60,
                        background: '#ffffff',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        boxShadow: '0 12px 28px -6px rgba(15, 23, 42, 0.16)',
                        overflow: 'hidden',
                      }}
                    >
                      <div style={{ padding: '8px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: '6px', background: '#f8fafc' }}>
                        <Search size={14} color="#64748b" style={{ flexShrink: 0 }} />
                        <input
                          type="text"
                          autoFocus
                          value={deptSearch}
                          onChange={(e) => setDeptSearch(e.target.value)}
                          placeholder="Search department..."
                          style={{
                            width: '100%',
                            border: 'none',
                            outline: 'none',
                            background: 'transparent',
                            fontSize: '12px',
                            color: '#0f172a',
                          }}
                        />
                        {deptSearch && (
                          <button
                            type="button"
                            onClick={() => setDeptSearch('')}
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8', padding: 0, display: 'flex' }}
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>

                      <div style={{ maxHeight: '190px', overflowY: 'auto', padding: '4px' }}>
                        {(() => {
                          const filtered = departments.filter((d) =>
                            d.name.toLowerCase().includes(deptSearch.trim().toLowerCase()),
                          )
                          if (filtered.length === 0) {
                            return (
                              <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#94a3b8' }}>
                                No departments found
                              </div>
                            )
                          }
                          return filtered.map((dept) => {
                            const isSelected = String(dept.id) === String(selectedDeptId)
                            return (
                              <button
                                key={dept.id}
                                type="button"
                                onClick={() => {
                                  setSelectedDeptId(dept.id)
                                  setDeptDropdownOpen(false)
                                  setDeptSearch('')
                                }}
                                style={{
                                  width: '100%',
                                  padding: '8px 10px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: isSelected ? '#eff6ff' : 'transparent',
                                  color: isSelected ? 'var(--color-blue-700)' : '#334155',
                                  fontSize: '12.5px',
                                  fontWeight: isSelected ? 600 : 500,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '8px',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {dept.name}
                                </span>
                                {isSelected && <Check size={14} color="#2563eb" style={{ flexShrink: 0 }} />}
                              </button>
                            )
                          })
                        })()}
                      </div>
                    </div>
                  )}

                  {departments.length === 0 && (
                    <p style={{ margin: '4px 0 0', fontSize: '11px', color: '#4338ca' }}>
                      Couldn't load departments. Please refresh the page and try again.
                    </p>
                  )}
                </div>

                <div ref={priorityDropdownRef} style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    Priority <span style={{ color: '#4338ca' }}>*</span>
                  </label>
                  {(() => {
                    const priorityList =
                      activePriorities.length > 0
                        ? activePriorities
                        : [
                            { code: 'LOW', name: 'Low' },
                            { code: 'MEDIUM', name: 'Medium' },
                            { code: 'HIGH', name: 'High' },
                            { code: 'CRITICAL', name: 'Critical' },
                          ]
                    const selectedPriorityLabel =
                      priorityList.find((p) => p.code === newPriority)?.name || newPriority
                    const filteredPriorities = priorityList.filter((p) =>
                      p.name.toLowerCase().includes(prioritySearch.trim().toLowerCase()),
                    )

                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPriorityDropdownOpen((prev) => !prev)
                            setPrioritySearch('')
                          }}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            border: priorityDropdownOpen ? '1px solid var(--color-blue-600)' : '1px solid var(--color-slate-300)',
                            fontSize: '13px',
                            background: '#ffffff',
                            color: '#0f172a',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            cursor: 'pointer',
                            boxShadow: priorityDropdownOpen ? '0 0 0 3px rgba(37, 99, 235, 0.1)' : 'none',
                            textAlign: 'left',
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {selectedPriorityLabel}
                          </span>
                          <ChevronDown
                            size={15}
                            color="#64748b"
                            style={{
                              flexShrink: 0,
                              transform: priorityDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: 'transform 0.15s ease',
                            }}
                          />
                        </button>

                        {priorityDropdownOpen && (
                          <div
                            style={{
                              position: 'absolute',
                              top: 'calc(100% + 6px)',
                              left: 0,
                              right: 0,
                              zIndex: 60,
                              background: '#ffffff',
                              borderRadius: '10px',
                              border: '1px solid #cbd5e1',
                              boxShadow: '0 12px 28px -6px rgba(15, 23, 42, 0.16)',
                              overflow: 'hidden',
                            }}
                          >
                            <div style={{ padding: '8px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: '6px', background: '#f8fafc' }}>
                              <Search size={14} color="#64748b" style={{ flexShrink: 0 }} />
                              <input
                                type="text"
                                autoFocus
                                value={prioritySearch}
                                onChange={(e) => setPrioritySearch(e.target.value)}
                                placeholder="Search priority..."
                                style={{
                                  width: '100%',
                                  border: 'none',
                                  outline: 'none',
                                  background: 'transparent',
                                  fontSize: '12px',
                                  color: '#0f172a',
                                }}
                              />
                              {prioritySearch && (
                                <button
                                  type="button"
                                  onClick={() => setPrioritySearch('')}
                                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8', padding: 0, display: 'flex' }}
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>

                            <div style={{ maxHeight: '190px', overflowY: 'auto', padding: '4px' }}>
                              {filteredPriorities.length === 0 ? (
                                <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#94a3b8' }}>
                                  No priorities found
                                </div>
                              ) : (
                                filteredPriorities.map((p) => {
                                  const isSelected = newPriority === p.code
                                  return (
                                    <button
                                      key={p.code}
                                      type="button"
                                      onClick={() => {
                                        setNewPriority(p.code)
                                        setPriorityDropdownOpen(false)
                                        setPrioritySearch('')
                                      }}
                                      style={{
                                        width: '100%',
                                        padding: '8px 10px',
                                        borderRadius: '6px',
                                        border: 'none',
                                        background: isSelected ? '#eff6ff' : 'transparent',
                                        color: isSelected ? 'var(--color-blue-700)' : '#334155',
                                        fontSize: '12.5px',
                                        fontWeight: isSelected ? 600 : 500,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '8px',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                      }}
                                    >
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {p.name}
                                      </span>
                                      {isSelected && <Check size={14} color="#2563eb" style={{ flexShrink: 0 }} />}
                                    </button>
                                  )
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    )
                  })()}
                </div>
              </div>

              {/* Description */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                  Description <span style={{ color: '#4338ca' }}>*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="What happened, and what did you expect?"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-slate-300)',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                    resize: 'none',
                  }}
                />
                <div style={{ textAlign: 'right', fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                  {newDescription.length} chars
                </div>
              </div>

              {/* Attachments (optional) */}
              <div style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                  Attachments <span style={{ fontSize: '11px', color: 'var(--color-slate-500)', fontWeight: 400 }}>(Optional)</span>
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={TICKET_ATTACHMENT_LIMITS.accept}
                  onChange={(e) => handleFilesPicked(e.target.files)}
                  style={{ display: 'none' }}
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={attachments.length >= TICKET_ATTACHMENT_LIMITS.maxFiles}
                  style={{
                    width: '100%',
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1.5px dashed var(--color-slate-300)',
                    background: 'var(--color-slate-50)',
                    color: 'var(--color-slate-600)',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: attachments.length >= TICKET_ATTACHMENT_LIMITS.maxFiles ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Paperclip size={14} /> Add images, videos or documents
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: 400, color: 'var(--color-slate-400)' }}>
                    Up to {TICKET_ATTACHMENT_LIMITS.maxFiles} files · images & documents max 10 MB · videos max 50 MB
                  </span>
                </button>

                {attachmentError && (
                  <p style={{ margin: '6px 0 0', fontSize: '11px', color: '#4338ca', fontWeight: 600 }}>{attachmentError}</p>
                )}

                {attachments.length > 0 && (
                  <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {attachments.map((f, i) => {
                      const Icon = f.type.startsWith('image/') ? ImageIcon : f.type.startsWith('video/') ? Video : FileText
                      return (
                        <li
                          key={`${f.name}-${f.size}-${i}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            border: '1px solid var(--color-slate-200)',
                            background: '#ffffff',
                          }}
                        >
                          <Icon size={14} color="#5f6f84" style={{ flexShrink: 0 }} />
                          <span style={{ flex: 1, fontSize: '12px', color: 'var(--color-slate-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {f.name}
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--color-slate-400)', flexShrink: 0 }}>{formatFileSize(f.size)}</span>
                          <button
                            type="button"
                            onClick={() => removeAttachment(i)}
                            aria-label={`Remove ${f.name}`}
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--color-slate-400)', padding: '2px', display: 'flex' }}
                          >
                            <X size={14} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>

              {/* Terms & Conditions */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  marginBottom: '20px',
                  fontSize: '12px',
                  color: 'var(--color-slate-700)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked)
                    if (e.target.checked) setCreateGeneralError(null)
                  }}
                  style={{ marginTop: '2px', width: '15px', height: '15px', cursor: 'pointer', flexShrink: 0 }}
                />
                <span>
                  I agree to the{' '}
                  {TERMS_URL ? (
                    <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-blue-600)', fontWeight: 600 }}>
                      Terms &amp; Conditions
                    </a>
                  ) : (
                    <strong>Terms &amp; Conditions</strong>
                  )}{' '}
                  and confirm the details and files shared above are accurate.{' '}
                  <span style={{ color: '#4338ca' }}>*</span>
                </span>
              </label>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#64748b' }}>
                  Fields marked <span style={{ color: '#4338ca' }}>*</span> are required.
                </span>
                <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-slate-300)',
                    background: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: 'var(--color-slate-600)',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || !termsAccepted || !locationCoords}
                  title={
                    !locationCoords
                      ? 'Please allow location access to create a ticket'
                      : !termsAccepted
                        ? 'Please accept the Terms & Conditions'
                        : undefined
                  }
                  style={{
                    padding: '8px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'var(--color-blue-600)',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 700,
                    opacity: isSubmitting || !termsAccepted || !locationCoords ? 0.55 : 1,
                    cursor: isSubmitting || !termsAccepted || !locationCoords ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : null}
                  {isSubmitting ? 'Creating...' : 'Create Ticket'}
                </button>
                </div>
              </div>
                </div>
              </div>

              {/* ── RIGHT COLUMN: LIVE TICKET PREVIEW + LOCATION ACCESS ── */}
              <div style={{ background: '#f4f7fc', padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', minHeight: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-blue-700)' }}>
                  Ticket preview
                </div>

                <div
                  style={{
                    background: '#ffffff',
                    borderRadius: '14px',
                    border: '1px solid #e2e8f0',
                    padding: '14px 16px',
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 500 }}>New ticket</span>
                    <span style={{ fontSize: '11px', color: 'var(--color-blue-600)', fontWeight: 700 }}>Draft</span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: '999px',
                        background: '#e0e7ff',
                        color: '#3730a3',
                        fontSize: '11px',
                        fontWeight: 600,
                      }}
                    >
                      {departments.find((d) => String(d.id) === String(selectedDeptId))?.name || 'Department'}
                    </span>
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: '999px',
                        background: 'var(--color-amber-100)',
                        color: 'var(--color-amber-800)',
                        fontSize: '11px',
                        fontWeight: 600,
                      }}
                    >
                      {(activePriorities.find((p) => p.code === newPriority)?.name || newPriority.charAt(0) + newPriority.slice(1).toLowerCase())} priority
                    </span>
                  </div>

                  <div style={{ fontSize: '15px', fontWeight: 700, color: newSubject.trim() ? '#0f172a' : '#94a3b8', marginBottom: '6px', wordBreak: 'break-word' }}>
                    {newSubject.trim() || 'Ticket subject appears here...'}
                  </div>
                  <div style={{ fontSize: '12px', color: newDescription.trim() ? '#475569' : '#94a3b8', lineHeight: 1.5, marginBottom: '16px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {newDescription.trim() || 'Your description appears here as you type.'}
                  </div>

                  <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '12px', display: 'grid', gridTemplateColumns: '92px 1fr', rowGap: '8px', columnGap: '10px', fontSize: '12px' }}>
                    <span style={{ color: '#64748b' }}>Attachment</span>
                    <span style={{ color: '#0f172a', fontWeight: 500 }}>
                      {attachments.length > 0 ? `${attachments.length} file(s) attached` : 'None'}
                    </span>

                    <span style={{ color: '#64748b' }}>Account</span>
                    <span style={{ color: '#0f172a', fontWeight: 500, wordBreak: 'break-word' }}>{customerName || '—'}</span>

                    <span style={{ color: '#64748b' }}>Customer ID</span>
                    <span style={{ color: '#0f172a', fontWeight: 500 }}>{session?.customerId || '—'}</span>

                    <span style={{ color: '#64748b' }}>Email</span>
                    <span style={{ color: '#0f172a', fontWeight: 500, wordBreak: 'break-all' }}>{customerEmail || '—'}</span>

                    <span style={{ color: '#64748b' }}>Business</span>
                    <span style={{ color: '#0f172a', fontWeight: 500, wordBreak: 'break-word' }}>{businessName.trim() || '—'}</span>

                    <span style={{ color: '#64748b' }}>Phone</span>
                    <span style={{ color: '#0f172a', fontWeight: 500 }}>{newPhone.trim() || '—'}</span>

                    <span style={{ color: '#64748b' }}>Location</span>
                    <span style={{ color: locationCoords ? 'var(--color-green-700)' : 'var(--color-red-600)', fontWeight: 600, wordBreak: 'break-word' }}>
                      {locationCoords
                        ? locationAddress || `${locationCoords.latitude.toFixed(4)}, ${locationCoords.longitude.toFixed(4)}`
                        : 'Required'}
                    </span>
                  </div>
                </div>

                {/* Mandatory Location Access Card (Right Side) */}
                <div
                  style={{
                    background: locationCoords ? 'var(--color-green-50)' : locationPermissionBlocked ? 'var(--color-red-50)' : '#ffffff',
                    borderRadius: '14px',
                    border: locationCoords
                      ? '1px solid var(--color-green-200)'
                      : locationPermissionBlocked
                        ? '1px solid var(--color-red-200)'
                        : '1px solid #dbe4f0',
                    padding: '14px 16px',
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={15} color={locationCoords ? '#15803d' : locationPermissionBlocked ? '#dc2626' : '#2563eb'} style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                        Location Access <span style={{ color: '#4338ca' }}>*</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={requestCustomerLocation}
                      disabled={locationStatus === 'requesting'}
                      style={{
                        padding: '5px 11px',
                        borderRadius: '8px',
                        border: `1px solid ${locationCoords ? 'var(--color-green-300)' : locationPermissionBlocked ? 'var(--color-red-600)' : 'var(--color-blue-600)'}`,
                        background: locationCoords ? '#ffffff' : locationPermissionBlocked ? 'var(--color-red-600)' : 'var(--color-blue-600)',
                        color: locationCoords ? 'var(--color-green-700)' : '#ffffff',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: locationStatus === 'requesting' ? 'not-allowed' : 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {locationStatus === 'requesting'
                        ? 'Detecting...'
                        : locationCoords
                          ? 'Refresh'
                          : locationPermissionBlocked
                            ? 'Retry'
                            : 'Allow Location'}
                    </button>
                  </div>
                  <div style={{ fontSize: '11px', color: locationCoords ? 'var(--color-green-700)' : '#64748b', lineHeight: 1.45, wordBreak: 'break-word' }}>
                    {locationStatus === 'requesting'
                      ? 'Detecting your current location...'
                      : locationCoords
                        ? `${locationCoords.latitude.toFixed(4)}, ${locationCoords.longitude.toFixed(4)}`
                        : locationPermissionBlocked
                          ? 'Location is currently blocked by your browser.'
                          : 'Location permission is required to submit a ticket.'}
                  </div>
                  {locationError && (
                    <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--color-red-600)', fontWeight: 500 }}>
                      {locationError}
                    </div>
                  )}
                  {locationPermissionBlocked && (
                    <div
                      style={{
                        marginTop: '8px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: '#ffffff',
                        border: '1px solid var(--color-red-200)',
                        fontSize: '11px',
                        color: '#475569',
                        lineHeight: 1.5,
                      }}
                    >
                      <div style={{ fontWeight: 700, color: 'var(--color-red-800)', marginBottom: '3px' }}>
                        How to unblock location:
                      </div>
                      <div>1. Click the <strong>Lock / Site Settings</strong> icon at the left of the address bar.</div>
                      <div>2. Set <strong>Location</strong> to <strong>Allow</strong> (auto-detects once enabled).</div>
                    </div>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────── */}
      {/* ACTIVE TICKET ALREADY EXISTS MODAL */}
      {/* ────────────────────────────────────────────────────────────── */}
      {existingActiveTicket && (() => {
        const matchedTicket = ticketsList.find(
          (t) => t.ticketNumber?.toUpperCase() === existingActiveTicket.ticketNumber?.toUpperCase(),
        )
        const creatorName = matchedTicket?.userDto?.name?.trim() || customerName || 'Customer'
        const initials = creatorName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() || '')
          .join('') || 'CU'

        const createdDateLabel = matchedTicket?.createdAt
          ? new Date(matchedTicket.createdAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })
          : ''
        const assigneeName = matchedTicket?.assignedToName || matchedTicket?.assignedTo || ''
        const metaLine = [
          createdDateLabel,
          assigneeName ? `assigned to ${assigneeName}` : '',
        ]
          .filter(Boolean)
          .join(', ')

        const normalizedStatus = (existingActiveTicket.status || '').toUpperCase()
        const helperMessage = normalizedStatus.includes('WAITING')
          ? 'Our team is waiting for your response. You can create a new ticket once this one is resolved or closed.'
          : 'Our support team is actively working on this ticket. You can create a new ticket once this one is resolved or closed.'

        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 27, 45, 0.68)',
              backdropFilter: 'blur(6px)',
              zIndex: 10000,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              animation: 'chsActiveBackdropIn 0.22s ease-out both',
            }}
            onClick={() => setExistingActiveTicket(null)}
          >
            <style>{`
              @keyframes chsActiveBackdropIn {
                from { opacity: 0; }
                to { opacity: 1; }
              }
              @keyframes chsActiveModalPop {
                0% { opacity: 0; transform: translateY(18px) scale(0.95); }
                100% { opacity: 1; transform: translateY(0) scale(1); }
              }
              @keyframes chsTicketSlideLeft {
                0% { opacity: 0; transform: translateX(-20px) scale(0.92); }
                100% { opacity: 1; transform: translateX(0) scale(1); }
              }
              @keyframes chsTicketSlideRight {
                0% { opacity: 0; transform: translateX(20px) scale(0.92); }
                60% { opacity: 1; transform: translateX(-2px) scale(1.01); }
                75% { transform: translateX(3px); }
                88% { transform: translateX(-2px); }
                100% { opacity: 1; transform: translateX(0) scale(1); }
              }
              @keyframes chsTicketFloat {
                0%, 100% { transform: translateY(0px); }
                50% { transform: translateY(-3px); }
              }
              @keyframes chsBlockBadgePop {
                0% { opacity: 0; transform: scale(0.4) rotate(-25deg); }
                70% { opacity: 1; transform: scale(1.12) rotate(4deg); }
                100% { opacity: 1; transform: scale(1) rotate(0deg); }
              }
              @keyframes chsBlockRingPulse {
                0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.45), 0 8px 18px rgba(15, 23, 42, 0.25); }
                50% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0), 0 8px 18px rgba(15, 23, 42, 0.25); }
              }
              @keyframes chsFadeSlideUp {
                from { opacity: 0; transform: translateY(8px); }
                to { opacity: 1; transform: translateY(0); }
              }
              @media (prefers-reduced-motion: reduce) {
                .chs-active-modal, .chs-active-ticket-left, .chs-active-ticket-right, .chs-active-block-badge, .chs-active-fade {
                  animation: none !important;
                }
              }
            `}</style>

            <div
              className="chs-active-modal"
              style={{
                background: '#ffffff',
                borderRadius: '24px',
                maxWidth: '450px',
                width: '100%',
                textAlign: 'center',
                boxShadow: '0 28px 60px -14px rgba(15, 23, 42, 0.35)',
                position: 'relative',
                overflow: 'hidden',
                animation: 'chsActiveModalPop 0.32s cubic-bezier(0.22, 1, 0.36, 1) both',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Gradient Header with Ticket Comparison Illustration */}
              <div
                style={{
                  background: 'linear-gradient(135deg, #1d4ed8 0%, #4338ca 52%, #7c3aed 100%)',
                  padding: '38px 24px 32px',
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                }}
              >
                {/* Subtle background glow */}
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'radial-gradient(circle at 30% 20%, rgba(255,255,255,0.16), transparent 55%)',
                    pointerEvents: 'none',
                  }}
                />

                {/* Top Close Icon */}
                <button
                  type="button"
                  onClick={() => setExistingActiveTicket(null)}
                  style={{
                    position: 'absolute',
                    top: '14px',
                    right: '14px',
                    width: '30px',
                    height: '30px',
                    border: 'none',
                    background: 'rgba(255, 255, 255, 0.14)',
                    cursor: 'pointer',
                    color: '#e0e7ff',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'background-color 0.15s, color 0.15s',
                  }}
                  title="Close"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>

                {/* Left Ticket: Your ticket / Active now */}
                <div
                  className="chs-active-ticket-left"
                  style={{
                    position: 'relative',
                    width: '126px',
                    height: '64px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    animation: 'chsTicketSlideLeft 0.4s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both, chsTicketFloat 3.6s ease-in-out 0.6s infinite',
                  }}
                >
                  <svg
                    viewBox="0 0 126 64"
                    width="126"
                    height="64"
                    aria-hidden="true"
                    style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 8px 16px rgba(15, 23, 42, 0.2))' }}
                  >
                    <path
                      d="M4 2 C2.895 2 2 2.895 2 4 L2 23 A9 9 0 0 1 2 41 L2 60 C2 61.105 2.895 62 4 62 L122 62 C123.105 62 124 61.105 124 60 L124 41 A9 9 0 0 1 124 23 L124 4 C124 2.895 123.105 2 122 2 Z"
                      fill="#ffffff"
                    />
                  </svg>
                  <div style={{ position: 'relative', zIndex: 1, lineHeight: 1.25 }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>Your ticket</div>
                    <div style={{ fontSize: '11px', fontWeight: 500, color: '#64748b', marginTop: '2px' }}>Active now</div>
                  </div>
                </div>

                {/* Center Red X Badge */}
                <div
                  className="chs-active-block-badge"
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    width: '38px',
                    height: '38px',
                    borderRadius: '50%',
                    background: '#ef4444',
                    border: '3px solid #ffffff',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    animation: 'chsBlockBadgePop 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) 0.22s both, chsBlockRingPulse 2.4s ease-in-out 0.8s infinite',
                  }}
                >
                  <X size={18} strokeWidth={3} />
                </div>

                {/* Right Ticket: New ticket / Blocked */}
                <div
                  className="chs-active-ticket-right"
                  style={{
                    position: 'relative',
                    width: '126px',
                    height: '64px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    animation: 'chsTicketSlideRight 0.52s cubic-bezier(0.22, 1, 0.36, 1) 0.14s both',
                  }}
                >
                  <svg
                    viewBox="0 0 126 64"
                    width="126"
                    height="64"
                    aria-hidden="true"
                    style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 8px 16px rgba(15, 23, 42, 0.14))' }}
                  >
                    <path
                      d="M4 2 C2.895 2 2 2.895 2 4 L2 23 A9 9 0 0 1 2 41 L2 60 C2 61.105 2.895 62 4 62 L122 62 C123.105 62 124 61.105 124 60 L124 41 A9 9 0 0 1 124 23 L124 4 C124 2.895 123.105 2 122 2 Z"
                      fill="#dbeafe"
                      fillOpacity="0.92"
                      stroke="#f59e0b"
                      strokeWidth="2.2"
                      strokeDasharray="5 4"
                    />
                  </svg>
                  <div style={{ position: 'relative', zIndex: 1, lineHeight: 1.25 }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>New ticket</div>
                    <div style={{ fontSize: '11px', fontWeight: 500, color: '#475569', marginTop: '2px' }}>Blocked</div>
                  </div>
                </div>
              </div>

              {/* White Content Body */}
              <div style={{ padding: '26px 28px 28px' }}>
                <div className="chs-active-fade" style={{ animation: 'chsFadeSlideUp 0.28s ease-out 0.12s both' }}>
                  <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0', letterSpacing: '-0.015em' }}>
                    You already have an active ticket
                  </h3>
                  <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0' }}>
                    Only one support ticket can be active at a time.
                  </p>
                </div>

                {/* Soft Blue Ticket Number + Status Card */}
                <div
                  className="chs-active-fade"
                  style={{
                    background: '#f0f6ff',
                    border: '1px solid #dbeafe',
                    borderRadius: '14px',
                    padding: '14px 16px',
                    marginBottom: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '8px',
                    animation: 'chsFadeSlideUp 0.3s ease-out 0.18s both',
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      fontSize: '15px',
                      color: '#0f172a',
                      letterSpacing: '0.01em',
                    }}
                  >
                    #{existingActiveTicket.ticketNumber}
                  </span>
                  <StatusPill status={existingActiveTicket.status} />
                </div>

                {/* Creator & Assignment Card */}
                <div
                  className="chs-active-fade"
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '12px 14px',
                    marginBottom: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    textAlign: 'left',
                    background: '#ffffff',
                    animation: 'chsFadeSlideUp 0.3s ease-out 0.24s both',
                  }}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
                      color: '#ffffff',
                      fontSize: '14px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {initials}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 500 }}>Created by</div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 700,
                        color: '#0f172a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {creatorName}
                    </div>
                    {metaLine && (
                      <div
                        style={{
                          fontSize: '12px',
                          color: '#64748b',
                          marginTop: '1px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {metaLine}
                      </div>
                    )}
                  </div>
                </div>

                {/* Helper Text */}
                <p
                  className="chs-active-fade"
                  style={{
                    fontSize: '12.5px',
                    lineHeight: '1.55',
                    color: '#64748b',
                    margin: '0 0 22px 0',
                    animation: 'chsFadeSlideUp 0.3s ease-out 0.28s both',
                  }}
                >
                  {helperMessage}
                </p>

                {/* Action Buttons */}
                <div
                  className="chs-active-fade"
                  style={{
                    display: 'flex',
                    gap: '10px',
                    justifyContent: 'center',
                    animation: 'chsFadeSlideUp 0.3s ease-out 0.32s both',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleViewActiveTicket(existingActiveTicket.ticketNumber)}
                    style={{
                      padding: '11px 22px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#1d4ed8',
                      color: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 6px 16px -4px rgba(29, 78, 216, 0.45)',
                      transition: 'transform 0.12s, background-color 0.15s',
                    }}
                  >
                    View active ticket
                  </button>

                  <button
                    type="button"
                    onClick={() => setExistingActiveTicket(null)}
                    style={{
                      padding: '11px 20px',
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      background: '#ffffff',
                      color: '#0f172a',
                      fontSize: '13.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'background-color 0.15s',
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ────────────────────────────────────────────────────────────── */}
      {/* SUCCESS MODAL */}
      {/* ────────────────────────────────────────────────────────────── */}
      {successTicketId && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.6)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => setSuccessTicketId(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              maxWidth: '440px',
              width: '100%',
              padding: '28px',
              textAlign: 'center',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: '#cfe9ef',
                color: '#155e75',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <CheckCircle size={32} />
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-slate-900)', margin: '0 0 6px 0' }}>
              Ticket Created Successfully!
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--color-slate-500)', margin: '0 0 16px 0' }}>
              Your ticket <strong style={{ color: 'var(--color-slate-900)' }}>#{successTicketId}</strong> has been assigned to our support team.
            </p>

            <button
              onClick={() => setSuccessTicketId(null)}
              style={{
                padding: '9px 24px',
                borderRadius: '8px',
                border: 'none',
                background: 'var(--color-slate-900)',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────── */}
      {/* DIRECT CONTACT SUPPORT MODAL */}
      {/* ────────────────────────────────────────────────────────────── */}
      {/* (Accessible via the 1800 helpline button in banner) */}
    </div>
  )
}
