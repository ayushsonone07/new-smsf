import { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  ClipboardList,
  FileText,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import { env } from "@config/env";
import { useAuth } from "@features/auth";
import { useBirthdaysToday, useUpcomingBirthdays } from "@features/birthdays";
import { ErrorDisplay, StaggerContainer, StaggerItem } from "@shared/components/ui";
import { RefreshButton } from "@/components/ui/RefreshButton";

import { DashboardLayout } from "../components/DashboardLayout";
import { EMPLOYEE_DEMO_DATA } from "../data/dashboard.demo";
import { useEmployeeDashboard } from "../hooks/useDashboardData";

function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600).toString().padStart(2, "0");
  const mins = Math.floor((safe % 3600) / 60).toString().padStart(2, "0");
  const secs = (safe % 60).toString().padStart(2, "0");
  return `${hours}:${mins}:${secs}`;
}

function formatHours(minutes: number | undefined): string {
  const value = minutes ?? 0;
  return `${Math.floor(value / 60)}h ${(value % 60).toString().padStart(2, "0")}m`;
}

function getGreetingText(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 21) return "Good evening";
  return "Good night";
}

function formatCheckInDisplay(checkIn: string | null | undefined): string {
  if (!checkIn) return "";
  // Accepts "HH:mm:ss", "HH:mm", or ISO timestamp
  const timeMatch = checkIn.match(/(\d{2}):(\d{2})/);
  if (!timeMatch) return checkIn;
  const hour24 = Number(timeMatch[1]);
  const min = timeMatch[2];
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = ((hour24 % 12) || 12).toString().padStart(2, "0");
  return `${hour12}:${min} ${period}`;
}

function computeElapsedSeconds(
  checkIn: string | null | undefined,
  checkOut: string | null | undefined,
  workingMinutes: number | undefined,
  now: Date,
): number {
  if (workingMinutes && workingMinutes > 0 && checkOut) {
    return workingMinutes * 60;
  }
  if (checkIn && !checkOut) {
    const match = checkIn.match(/(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
      const start = new Date(now);
      start.setHours(Number(match[1]), Number(match[2]), Number(match[3] ?? 0), 0);
      const diff = Math.floor((now.getTime() - start.getTime()) / 1000);
      if (diff >= 0) return diff;
    }
  }
  return (workingMinutes ?? 0) * 60;
}

function CircularRing({
  value,
  max,
  color,
  subtitle,
}: {
  value: number;
  max: number;
  color: string;
  subtitle: string;
}) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const strokeDashoffset = circumference * (1 - ratio);

  return (
    <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
      <svg className="h-32 w-32 -rotate-90" viewBox="0 0 108 108">
        <circle
          cx="54"
          cy="54"
          r={radius}
          fill="none"
          className="stroke-muted"
          strokeWidth="10"
        />
        <circle
          cx="54"
          cy="54"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold tracking-tight text-card-foreground tabular-nums">
          {value}
        </span>
        <span className="text-[11px] font-medium text-muted-foreground">{subtitle}</span>
      </div>
    </div>
  );
}

export default function EmployeeDashboardPage() {
  const { role } = useAuth();
  const dashboardQuery = useEmployeeDashboard();
  const { data, isLoading, error } = dashboardQuery;
  const todayBirthdaysQuery = useBirthdaysToday();
  const upcomingBirthdaysQuery = useUpcomingBirthdays(7);

  const [liveClock, setLiveClock] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setLiveClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dashboardData = data ?? (env.enableDashboardDemo ? EMPLOYEE_DEMO_DATA : undefined);

  const calendarCells = useMemo(() => {
    const year = liveClock.getFullYear();
    const month = liveClock.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday-first offset: Sun (0) -> 6, Mon (1) -> 0, ...
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<number | null> = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [liveClock.getFullYear(), liveClock.getMonth()]);

  const refreshButton = (
    <RefreshButton
      onRefresh={() => dashboardQuery.refetch()}
      isRefreshing={dashboardQuery.isFetching}
      label="dashboard"
    />
  );

  if (!isLoading && (!dashboardData || error)) {
    return (
      <DashboardLayout>
        <StaggerContainer>
          <StaggerItem>
            <div className="flex items-center justify-between gap-3">
              <h1 className="mbg-heading">My Dashboard</h1>
              {refreshButton}
            </div>
          </StaggerItem>
          <StaggerItem variant="card">
            <ErrorDisplay message="Dashboard data could not be loaded from the server." />
          </StaggerItem>
        </StaggerContainer>
      </DashboardLayout>
    );
  }

  if (isLoading || !dashboardData) {
    return (
      <DashboardLayout>
        <div className="h-44 animate-pulse rounded-2xl bg-muted" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-20 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-64 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      </DashboardLayout>
    );
  }

  const employee = dashboardData.employee;
  const attendance = dashboardData.todayAttendance;
  const counts = dashboardData.counts;
  const balances = dashboardData.leaveBalances;
  const events = dashboardData.upcomingEvents ?? [];
  const isManager = role === "MANAGER";

  const firstName = (employee.name ?? "Employee").trim().split(/\s+/)[0] || "Employee";
  const greetingText = getGreetingText(liveClock.getHours());
  const isCheckedIn = Boolean(attendance?.checkIn);
  const isCheckedOut = Boolean(attendance?.checkOut);

  const elapsedSeconds = computeElapsedSeconds(
    attendance?.checkIn,
    attendance?.checkOut,
    attendance?.workingMinutes,
    liveClock,
  );
  // 9-hour standard shift (09:30 AM -> 06:30 PM = 540 minutes)
  const shiftProgressPct = Math.min(100, Math.max(0, Math.round((elapsedSeconds / (540 * 60)) * 100)));

  const casualLeave = balances[0] ?? {
    leaveType: "Casual leave",
    remaining: 12,
    total: 12,
  };
  const casualRemaining = casualLeave.remaining ?? 0;
  const casualTotal = casualLeave.total || 12;
  const casualUsed = Math.max(0, Number((casualTotal - casualRemaining).toFixed(1)));

  const presentDays = counts.presentDaysThisMonth ?? 0;
  const monthlyTarget = 22;
  const attendanceTargetPct = Math.min(100, Math.round((presentDays / monthlyTarget) * 100));

  const monthName = liveClock.toLocaleDateString(undefined, { month: "long" });
  const shortMonth = liveClock.toLocaleDateString(undefined, { month: "short" });
  const todayDateNum = liveClock.getDate();

  const presentDayNumbers = new Set(
    (dashboardData.attendanceTrend ?? [])
      .filter((p) => p.status === "PRESENT" || p.status === "WORK_FROM_HOME")
      .map((p) => {
        const d = new Date(`${p.date.slice(0, 10)}T00:00:00`);
        return d.getMonth() === liveClock.getMonth() && d.getFullYear() === liveClock.getFullYear()
          ? d.getDate()
          : -1;
      })
      .filter((d) => d > 0),
  );
  if (isCheckedIn) presentDayNumbers.add(todayDateNum);

  const todayBirthdays = todayBirthdaysQuery.data ?? [];
  const nextWeekBirthdays = (upcomingBirthdaysQuery.data ?? []).filter(
    (b) => !todayBirthdays.some((t) => t.employeeCode === b.employeeCode),
  );
  const allWeekBirthdays = [...todayBirthdays, ...nextWeekBirthdays].slice(0, 3);

  return (
    <DashboardLayout
      className={`space-y-5 transition-opacity ${
        dashboardQuery.isFetching && !isLoading ? "pointer-events-none opacity-75" : ""
      }`}
    >
      <StaggerContainer className="space-y-5">
        {/* 1. GREETING HEADER */}
        <StaggerItem>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {greetingText}, {firstName}
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {liveClock.toLocaleDateString(undefined, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}{" "}
                · {employee.department ?? "Technology"}, Mumbai HQ
              </p>
            </div>
            <div className="flex items-center gap-2">{refreshButton}</div>
          </div>
        </StaggerItem>

        {/* 2. SYSTEM-THEMED HERO WORK HOURS CARD */}
        <StaggerItem variant="card">
          <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Today&apos;s work hours</p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-foreground sm:text-4xl tabular-nums">
                  {formatDurationSeconds(elapsedSeconds)}
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {isCheckedOut
                    ? `Checked out at ${formatCheckInDisplay(attendance?.checkOut)}, Mumbai HQ`
                    : isCheckedIn
                    ? `Checked in at ${formatCheckInDisplay(attendance?.checkIn)}, Mumbai HQ`
                    : "Not checked in yet · Mumbai HQ"}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${Math.max(isCheckedIn ? 6 : 0, shiftProgressPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Shift starts 09:30 AM</span>
                <span>Ends 06:30 PM</span>
              </div>
            </div>
          </section>
        </StaggerItem>

        {/* 3. 4 COMPACT STAT CARDS */}
        <StaggerItem>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Link
              to="/hrm/tasks"
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition hover:border-primary/40"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
                <ClipboardList size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-bold leading-tight text-card-foreground tabular-nums">
                  {counts.pendingTasks ?? 0}
                </p>
                <p className="truncate text-xs text-muted-foreground">Pending tasks</p>
              </div>
            </Link>

            <Link
              to="/hrm/leave"
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition hover:border-primary/40"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info-soft text-info">
                <FileText size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-bold leading-tight text-card-foreground tabular-nums">
                  {counts.pendingLeaveRequests ?? 0}
                </p>
                <p className="truncate text-xs text-muted-foreground">Leave requests</p>
              </div>
            </Link>

            <Link
              to="/hrm/attendance"
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition hover:border-primary/40"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
                <CalendarCheck size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-bold leading-tight text-card-foreground tabular-nums">
                  {presentDays}
                </p>
                <p className="truncate text-xs text-muted-foreground">Days present</p>
              </div>
            </Link>

            <Link
              to="/hrm/attendance"
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition hover:border-primary/40"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Users size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-bold leading-tight text-card-foreground">
                  {isManager ? "Live" : isCheckedOut ? "Done" : isCheckedIn ? "Active" : "Pending"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {isManager ? "Team attendance" : "Today's status"}
                </p>
              </div>
            </Link>
          </div>
        </StaggerItem>

        {/* 4. 3 MIDDLE CARDS: CASUAL LEAVE | ATTENDANCE RING | MINI CALENDAR */}
        <StaggerItem>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {/* Casual Leave Card */}
            <article className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs">
              <div>
                <h2 className="text-sm font-semibold text-card-foreground">
                  {casualLeave.leaveType || "Casual leave"}
                </h2>
                <div className="my-5">
                  <CircularRing
                    value={casualRemaining}
                    max={casualTotal}
                    color="var(--color-primary, #EA580C)"
                    subtitle={`of ${casualTotal} days`}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Used: {casualUsed}</span>
                  <span>Year {liveClock.getFullYear()}</span>
                </div>
              </div>
              <Link
                to="/hrm/leave"
                className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-xl border border-border bg-surface-muted text-xs font-semibold text-foreground transition hover:bg-muted"
              >
                Apply for leave
              </Link>
            </article>

            {/* Monthly Attendance Card */}
            <article className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs">
              <div>
                <h2 className="text-sm font-semibold text-card-foreground">
                  Attendance, {monthName}
                </h2>
                <div className="my-5">
                  <CircularRing
                    value={presentDays}
                    max={monthlyTarget}
                    color="#2563EB"
                    subtitle={`of ${monthlyTarget} days`}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Today: {formatHours(attendance?.workingMinutes)}</span>
                  <span>{attendanceTargetPct}% of target</span>
                </div>
              </div>
              <Link
                to="/hrm/attendance"
                className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-xl border border-border bg-surface-muted text-xs font-semibold text-foreground transition hover:bg-muted"
              >
                View detailed log
              </Link>
            </article>

            {/* Mini Monthly Calendar Card */}
            <article className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs">
              <div>
                <h2 className="text-sm font-semibold text-card-foreground">
                  {monthName} {liveClock.getFullYear()}
                </h2>
                <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
                  {["M", "T", "W", "T", "F", "S", "S"].map((d, idx) => (
                    <span key={`${d}-${idx}`} className="py-1">
                      {d}
                    </span>
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs">
                  {calendarCells.map((dayNum, idx) => {
                    if (dayNum === null) {
                      return <span key={`empty-${idx}`} className="h-7" />;
                    }
                    const isToday = dayNum === todayDateNum;
                    const isPresent = presentDayNumbers.has(dayNum);
                    return (
                      <span
                        key={dayNum}
                        className={`flex h-7 items-center justify-center rounded-lg tabular-nums ${
                          isToday
                            ? "bg-primary font-bold text-primary-foreground"
                            : isPresent
                            ? "bg-primary-soft font-semibold text-primary"
                            : "text-muted-foreground"
                        }`}
                      >
                        {dayNum}
                      </span>
                    );
                  })}
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {todayDateNum} {shortMonth}: {isCheckedIn ? "present" : "not logged"}
              </p>
            </article>
          </div>
        </StaggerItem>

        {/* 5. 3 BOTTOM CARDS: UPCOMING SCHEDULE | BIRTHDAYS | ANNOUNCEMENTS */}
        <StaggerItem>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {/* Upcoming schedule */}
            <article className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs">
              <div>
                <h3 className="text-sm font-semibold text-card-foreground">Upcoming schedule</h3>
                <div className="mt-2.5 space-y-2">
                  {events.length > 0 ? (
                    events.slice(0, 2).map((event) => (
                      <div key={event.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-foreground">{event.title}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {new Date(event.date).toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                          })}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No events or holidays scheduled.</p>
                  )}
                </div>
              </div>
              <Link
                to="/hrm/announcements"
                className="mt-3 inline-block text-xs font-semibold text-primary underline underline-offset-4 hover:opacity-80"
              >
                View holiday calendar
              </Link>
            </article>

            {/* Birthdays in the next 7 days */}
            <article className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs">
              <div>
                <h3 className="text-sm font-semibold text-card-foreground">
                  Birthdays in the next 7 days
                </h3>
                <div className="mt-2.5 space-y-2">
                  {allWeekBirthdays.length > 0 ? (
                    allWeekBirthdays.map((person) => (
                      <div key={person.employeeCode} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-foreground">
                          {person.employeeName}
                        </span>
                        <span className="shrink-0 text-muted-foreground">
                          {person.today ? "Today" : person.nextBirthdayFormatted ?? person.nextBirthday}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No upcoming birthdays.</p>
                  )}
                </div>
              </div>
            </article>

            {/* Announcements */}
            <article className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs">
              <div>
                <h3 className="text-sm font-semibold text-card-foreground">Announcements</h3>
                <p className="mt-2.5 text-xs text-muted-foreground">
                  Policy updates, holidays and payslips.
                </p>
              </div>
              <Link
                to="/hrm/announcements"
                className="mt-3 inline-block text-xs font-semibold text-primary underline underline-offset-4 hover:opacity-80"
              >
                View announcements
              </Link>
            </article>
          </div>
        </StaggerItem>
      </StaggerContainer>
    </DashboardLayout>
  );
}
