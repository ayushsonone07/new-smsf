export type ServiceTaskStatus = 'Completed' | 'In progress' | 'Pending'
export type TicketStatus = 'Pending' | 'Completed' | 'In progress'
export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Urgent'

export interface ServiceTask {
  id: string
  name: string
  status: ServiceTaskStatus
}

export interface ServiceCredentials {
  loginId?: string
  password?: string
  url?: string
  blogLink?: string
  gmbLink?: string
  qrLink?: string
  reviewUsUsername?: string
  performanceDashboard?: string
  creativeBundle?: string
  aiVideo?: string
  invoice?: {
    url?: string
    invoiceNo?: string
    date?: string
    status?: string
  }
}

export interface CustomerServiceItem {
  id: string
  categoryName: string
  dotColor?: 'blue' | 'green' | 'purple' | 'amber'
  status: 'In progress' | 'Completed' | 'Pending'
  completedCount?: number
  totalCount?: number
  tasks: ServiceTask[]
  credentials?: ServiceCredentials
}

export interface ExecutiveInfo {
  name: string
  roleTitle: string
  initial: string
  phone?: string
  whatsapp?: string
}

export interface CustomerProfile {
  id: string
  clientName: string
  companyName: string
  status: 'Pending' | 'Active' | 'Completed'
  packageName: string
  packageDuration: string
  onboardingStepText?: string
  onboardingProgressPercent?: number
  executive: ExecutiveInfo
  amountPaid?: string | number
  amountPending?: string | number
}

export interface UpcomingMeeting {
  id: string
  dateMonth: string
  dateDay: string
  title: string
  dateTimeText: string
  executiveText: string
}

export interface RecentUpdate {
  id: string
  title: string
  category: string
  timestamp?: string
  iconType: 'help' | 'check' | 'pulse'
}

export interface SupportTicket {
  id: string
  ticketNumber: string
  status: TicketStatus
  priority: TicketPriority
  timestamp: string
  title: string
  message: string
  senderName: string
}

export interface CreateTicketInput {
  subject: string
  serviceCategory: string
  priority: TicketPriority
  description: string
}

export interface CustomerDashboardData {
  profile: CustomerProfile
  billUrl?: string
  bill?: {
    invoiceNo: string
    date?: string
    amount?: string
    status: string
  }
  deliveryLinks?: {
    invoice?: string | null
    googleBusinessProfileLink?: string | null
    googlePerformanceDashboard?: string | null
    creativeBundle?: string | null
    aiVideo?: string | null
    website?: string | null
    automationDashboard?: string | null
    automationLoginId?: string | null
    monthlyBlogPromotion?: string | null
    positiveReviewQr?: string | null
    reviewUsUsername?: string | null
  } | null
  meeting?: UpcomingMeeting
  services: CustomerServiceItem[]
  updates: RecentUpdate[]
  tickets: SupportTicket[]
}
