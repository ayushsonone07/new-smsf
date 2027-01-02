import { motion, type Variants } from 'framer-motion'
import { Loader2, CircleAlert } from 'lucide-react'
import { ROLE_META } from './roleMeta'
import type { DepartmentUser } from '../../../features/departments/head/types/head.types'

export interface UserDetailsProps {
  user: DepartmentUser
  onAttendanceToggle?: (user: DepartmentUser, checked: boolean) => void | Promise<void>
  onSeniorUserToggle?: (user: DepartmentUser, checked: boolean) => void | Promise<void>
  onHelpTicketsToggle?: (user: DepartmentUser, checked: boolean) => void | Promise<void>
  onRoundRobinToggle?: (user: DepartmentUser, checked: boolean) => void | Promise<void>
  onEmployeeStatusChange?: (user: DepartmentUser, isEmployeeActive: boolean) => void | Promise<void>
  onReviewOffboarding?: (user: DepartmentUser) => void | Promise<void>
  isUpdatingAttendance?: boolean
  isUpdatingSenior?: boolean
  isUpdatingHelpTickets?: boolean
  isUpdatingEmployment?: boolean
  isUpdatingRoundRobin?: boolean
  canManage?: boolean
}

const detailVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.03 } },
}

const detailItemVariants: Variants = {
  hidden: { opacity: 0, y: 4 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.18 } },
}

/** Key/value summary and interactive toggle controls shown when a user row is expanded. */
export function UserDetails({
  user,
  onAttendanceToggle,
  onSeniorUserToggle,
  onHelpTicketsToggle,
  onRoundRobinToggle,
  onEmployeeStatusChange,
  onReviewOffboarding,
  isUpdatingAttendance = false,
  isUpdatingSenior = false,
  isUpdatingHelpTickets = false,
  isUpdatingEmployment = false,
  isUpdatingRoundRobin = false,
  canManage = true,
}: UserDetailsProps) {
  const rows: { label: string; value: string }[] = [
    { label: 'Role', value: user.level ? [user.level.name, user.level.office].filter(Boolean).join(', ') : ROLE_META[user.role]?.label || user.role },
    { label: 'Joined', value: user.joinedLabel },
    { label: 'Monthly target', value: String(user.target) },
    { label: 'Achieved', value: `${user.achievedPercent}%` },
    {
      label: 'Attendance',
      value: `${user.presentDays} present · ${user.absentDays} absent`,
    },
  ]

  const isPresent = Boolean(user.isPresentToday)
  const isSenior = Boolean(user.isSeniorUser)
  const isHelpTickets = Boolean(user.isAddUserDb)
  const isEmployeeActive = user.isEmployeeActive !== false
  const isRoundRobin = user.isRoundRobin !== false
  const incompleteCustomerCount = Number(user.uncompletedCustomerCount ?? 0)
  const cannotOffboard = isEmployeeActive && incompleteCustomerCount > 0

  return (
    <motion.div
      className="user-details"
      initial="hidden"
      animate="visible"
      variants={detailVariants}
    >
      {/* Information fields */}
      {rows.map((row) => (
        <motion.div key={row.label} variants={detailItemVariants} className="user-details__item">
          <span>{row.label}</span>
          <strong>{row.value}</strong>
        </motion.div>
      ))}

      {/* PRESENT / ABSENT TOGGLE */}
      <motion.div
        variants={detailItemVariants}
        className="user-details__item user-details__item--control"
        style={{ cursor: isUpdatingAttendance ? 'wait' : canManage ? 'pointer' : 'not-allowed' }}
        onClick={() => {
          if (!isUpdatingAttendance && canManage && onAttendanceToggle) {
            onAttendanceToggle(user, !isPresent)
          }
        }}
      >
        <span>PRESENT</span>
        <div className="user-details__control-row">
          <button
            type="button"
            role="switch"
            aria-checked={isPresent}
            aria-label="Toggle present or absent"
            disabled={isUpdatingAttendance || !canManage}
            className={`toggle-switch toggle-switch--present ${isPresent ? 'on' : ''}`}
            onClick={(e) => {
              e.stopPropagation()
              if (!isUpdatingAttendance && canManage && onAttendanceToggle) {
                onAttendanceToggle(user, !isPresent)
              }
            }}
            title={!canManage ? 'Permission required' : isPresent ? 'Click to mark Absent' : 'Click to mark Present'}
          >
            <span style={{ pointerEvents: 'none' }} />
          </button>
          <div className="user-details__control-status">
            {isUpdatingAttendance ? (
              <span className="user-details__spinner-wrap">
                <Loader2 className="animate-spin" size={14} />
                <span>Updating…</span>
              </span>
            ) : (
              <span className={`user-details__badge ${isPresent ? 'user-details__badge--present' : 'user-details__badge--absent'}`}>
                {isPresent ? 'Present' : 'Absent'}
              </span>
            )}
          </div>
        </div>
      </motion.div>

      {onEmployeeStatusChange ? (
        <motion.div
          variants={detailItemVariants}
          className="user-details__item user-details__item--control"
        >
          <span>EX EMPLOYEE</span>
          <div className="user-details__control-row">
            <button
              type="button"
              role="switch"
              aria-checked={!isEmployeeActive}
              aria-label="Mark user as ex employee"
              disabled={isUpdatingEmployment || !canManage || cannotOffboard}
              className={`toggle-switch toggle-switch--employee ${!isEmployeeActive ? 'on' : ''}`}
              onClick={() => onEmployeeStatusChange(user, !isEmployeeActive)}
              title={cannotOffboard ? 'Complete all assigned customers first' : !canManage ? 'Permission required' : isEmployeeActive ? 'Mark as ex employee' : 'Restore employee access'}
            >
              <span style={{ pointerEvents: 'none' }} />
            </button>
            {isUpdatingEmployment ? (
              <span className="user-details__spinner-wrap">
                <Loader2 className="animate-spin" size={14} />
                <span>Updating…</span>
              </span>
            ) : (
              <span className={`user-details__badge ${isEmployeeActive ? 'user-details__badge--present' : 'user-details__badge--absent'}`}>
                {isEmployeeActive ? 'Active' : 'Ex employee'}
              </span>
            )}
          </div>
          {cannotOffboard ? (
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
              onClick={() => onReviewOffboarding?.(user)}
              disabled={!canManage || isUpdatingEmployment}
            >
              <CircleAlert size={14} />
              Complete {incompleteCustomerCount} customer{incompleteCustomerCount === 1 ? '' : 's'} first
            </button>
          ) : null}
        </motion.div>
      ) : null}

      {/* SENIOR USER TOGGLE */}
      <motion.div
        variants={detailItemVariants}
        className="user-details__item user-details__item--control"
        style={{ cursor: isUpdatingSenior ? 'wait' : canManage ? 'pointer' : 'not-allowed' }}
        onClick={() => {
          if (!isUpdatingSenior && canManage && onSeniorUserToggle) {
            onSeniorUserToggle(user, !isSenior)
          }
        }}
      >
        <span>SENIOR USER</span>
        <div className="user-details__control-row">
          <button
            type="button"
            role="switch"
            aria-checked={isSenior}
            aria-label="Toggle senior user status"
            disabled={isUpdatingSenior || !canManage}
            className={`toggle-switch toggle-switch--senior ${isSenior ? 'on' : ''}`}
            onClick={(e) => {
              e.stopPropagation()
              if (!isUpdatingSenior && canManage && onSeniorUserToggle) {
                onSeniorUserToggle(user, !isSenior)
              }
            }}
            title={!canManage ? 'Permission required' : isSenior ? 'Click to remove Senior User' : 'Click to set Senior User'}
          >
            <span style={{ pointerEvents: 'none' }} />
          </button>
          <div className="user-details__control-status">
            {isUpdatingSenior ? (
              <span className="user-details__spinner-wrap">
                <Loader2 className="animate-spin" size={14} />
                <span>Updating…</span>
              </span>
            ) : (
              <span className={`user-details__badge ${isSenior ? 'user-details__badge--senior' : 'user-details__badge--standard'}`}>
                {isSenior ? 'Senior' : 'Regular'}
              </span>
            )}
          </div>
        </div>
      </motion.div>

      {/* HELP TICKETS / TICKET DB TOGGLE */}
      <motion.div
        variants={detailItemVariants}
        className="user-details__item user-details__item--control"
        style={{ cursor: isUpdatingHelpTickets ? 'wait' : canManage ? 'pointer' : 'not-allowed' }}
        onClick={() => {
          if (!isUpdatingHelpTickets && canManage && onHelpTicketsToggle) {
            onHelpTicketsToggle(user, !isHelpTickets)
          }
        }}
      >
        <span>HELP TICKETS</span>
        <div className="user-details__control-row">
          <button
            type="button"
            role="switch"
            aria-checked={isHelpTickets}
            aria-label="Toggle Help Tickets database access"
            disabled={isUpdatingHelpTickets || !canManage}
            className={`toggle-switch toggle-switch--ticket ${isHelpTickets ? 'on' : ''}`}
            onClick={(e) => {
              e.stopPropagation()
              if (!isUpdatingHelpTickets && canManage && onHelpTicketsToggle) {
                onHelpTicketsToggle(user, !isHelpTickets)
              }
            }}
            title={!canManage ? 'Permission required' : isHelpTickets ? 'Click to remove from Ticket database' : 'Click to add to Ticket database'}
          >
            <span style={{ pointerEvents: 'none' }} />
          </button>
          <div className="user-details__control-status">
            {isUpdatingHelpTickets ? (
              <span className="user-details__spinner-wrap">
                <Loader2 className="animate-spin" size={14} />
                <span>Updating…</span>
              </span>
            ) : (
              <span className={`user-details__badge ${isHelpTickets ? 'user-details__badge--ticket-active' : 'user-details__badge--ticket-inactive'}`}>
                {isHelpTickets ? 'Active in DB' : 'Not Added'}
              </span>
            )}
          </div>
        </div>
      </motion.div>

      {onRoundRobinToggle ? (
        <motion.div variants={detailItemVariants} className="user-details__item user-details__item--control">
          <span>ROUND ROBIN</span>
          <div className="user-details__control-row">
            <button
              type="button"
              role="switch"
              aria-checked={isRoundRobin}
              aria-label="Give this user new customers in round robin"
              disabled={isUpdatingRoundRobin || !canManage}
              className={`toggle-switch toggle-switch--present ${isRoundRobin ? 'on' : ''}`}
              onClick={() => onRoundRobinToggle(user, !isRoundRobin)}
              title={!canManage ? 'Permission required' : isRoundRobin ? 'Click to skip this user for new customers' : 'Click to include this user for new customers'}
            >
              <span style={{ pointerEvents: 'none' }} />
            </button>
            <div className="user-details__control-status">
              {isUpdatingRoundRobin ? (
                <span className="user-details__spinner-wrap">
                  <Loader2 className="animate-spin" size={14} />
                  <span>Updating…</span>
                </span>
              ) : (
                <span className={`user-details__badge ${isRoundRobin ? 'user-details__badge--present' : 'user-details__badge--absent'}`}>
                  {isRoundRobin ? 'Included' : 'Skipped'}
                </span>
              )}
            </div>
          </div>
        </motion.div>
      ) : null}
    </motion.div>
  )
}
