import { useEffect, useState } from "react";

import {
  Building2,
  Clock,
  CalendarDays,
  Bell,
  User,
  Shield,
  Globe,
  Check,
  X,
  Wifi,
  Loader2,
  Pencil,
  Save,
} from "lucide-react";

import { env } from "@config/env";
import { useAuth, useMyProfile } from "@features/auth";
import { PageHeader, Card, CardSkeleton, ErrorDisplay, StatusBadge, StaggerContainer, StaggerItem } from "@shared/components/ui";
import { useToast } from "@shared/components/feedback";
import { cn } from "@/lib/utils";
import { RefreshButton } from "@/components/ui/RefreshButton";



import {
  useCompanyProfile,
  useUpdateCompanyProfile,
  useWorkingHours,
  useUpdateWorkingHours,
  useNotifications,
  useUpdateNotifications,
  useSecuritySettings,
  useLanguageSettings,
  useUpdateLanguage,
} from "../hooks";

import type {
  CompanyProfile,
  LanguageSettings,
  NotificationSetting,
  SecuritySettings,
  WorkingHours,
} from "../types";

const COMPANY_DEMO: CompanyProfile = {
  companyName: "MBG Card India Pvt Ltd",
  email: "hr@mbgcard.com",
  phone: "+91 98765 43210",
  website: "https://mbgcard.com",
  address: "Jabalpur, Madhya Pradesh, India",
  logoUrl: "",
  timezone: "Asia/Kolkata (IST)",
  currency: "INR (₹)",
};

const HOURS_DEMO: WorkingHours = {
  workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  startTime: "10:30",
  endTime: "19:00",
  gracePeriodMinutes: 15,
  breakDurationMinutes: 60,
  weeklyOffDays: ["Sunday"],
};

const NOTIFICATIONS_DEMO: NotificationSetting = {
  emailNotifications: true,
  pushNotifications: true,
  smsNotifications: false,
  leaveReminders: true,
  attendanceAlerts: true,
};

const SECURITY_DEMO: SecuritySettings = {
  twoFactorEnabled: true,
  passwordLastChangedAt: "42 days ago",
  activeSessionCount: 2,
  loginAlertsEnabled: true,
};

const LANGUAGE_DEMO: LanguageSettings = {
  language: "English (India)",
  timezone: "Asia/Kolkata (IST)",
  dateFormat: "DD MMM YYYY",
};

const DEMO_ENABLED = env.enableDemoData;

type SettingsTab =
  | "company"
  | "hours"
  | "holidays"
  | "notifications"
  | "profile"
  | "security"
  | "language";

interface TabDef {
  id: SettingsTab;
  label: string;
  icon: typeof Building2;
  adminOnly: boolean;
}

const TABS: TabDef[] = [
  { id: "company", label: "Company Profile", icon: Building2, adminOnly: true },
  { id: "hours", label: "Working Hours", icon: Clock, adminOnly: true },
  { id: "holidays", label: "Holidays", icon: CalendarDays, adminOnly: true },
  { id: "notifications", label: "Notifications", icon: Bell, adminOnly: false },
  { id: "profile", label: "Profile", icon: User, adminOnly: false },
  { id: "security", label: "Security", icon: Shield, adminOnly: false },
  { id: "language", label: "Language", icon: Globe, adminOnly: false },
];

function SettingsPage() {
  const { role } = useAuth();
  const isAdmin = role === "ADMIN" || role === "HR" || role === "HR_HEAD";
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

  const visibleTabs = TABS.filter((t) => !t.adminOnly || isAdmin);

  return (
    <StaggerContainer>
      <StaggerItem>
        <PageHeader title="Settings" description="Manage your application preferences." />
      </StaggerItem>

      <StaggerItem>
        <div className="flex flex-nowrap gap-2 overflow-x-auto border-b border-border pb-1 scrollbar-none">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-t-xl px-4 py-2.5 text-sm font-semibold transition-all",
                  activeTab === tab.id
                    ? "border-b-2 border-primary bg-primary-soft text-primary"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </StaggerItem>

      <StaggerItem>
        <div className="min-h-[400px]">{renderTabContent(activeTab)}</div>
      </StaggerItem>
    </StaggerContainer>
  );
}

export { SettingsPage };
export default SettingsPage;

function renderTabContent(tab: SettingsTab) {
  switch (tab) {
    case "company":
      return <CompanySection />;
    case "hours":
      return <WorkingHoursSection />;
    case "holidays":
      return <HolidaysSection />;
    case "notifications":
      return <NotificationSection />;
    case "profile":
      return <ProfileSection />;
    case "security":
      return <SecuritySection />;
    case "language":
      return <LanguageSection />;
  }
}

interface SectionQuery {
  refetch: () => Promise<unknown>;
  isFetching: boolean;
  isLoading: boolean;
}

function SectionCard({
  title,
  children,
  query,
  refreshLabel,
  headerAction,
}: {
  title: string;
  children: React.ReactNode;
  /** The query behind this section; adds a refresh button that reloads only it. */
  query?: SectionQuery;
  refreshLabel?: string;
  headerAction?: React.ReactNode;
}) {
  const refreshing = Boolean(query && query.isFetching && !query.isLoading);
  return (
    <Card padding="md">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-card-foreground">{title}</h3>
        <div className="flex items-center gap-2">
          {headerAction}
          {query ? (
            <RefreshButton
              onRefresh={() => query.refetch()}
              isRefreshing={query.isFetching}
              label={refreshLabel ?? title.toLowerCase()}
            />
          ) : null}
        </div>
      </div>
      <div
        className={cn("transition-opacity", refreshing && "pointer-events-none opacity-60")}
        aria-busy={refreshing}
      >
        {children}
      </div>
    </Card>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
      <span className="w-44 shrink-0 text-sm font-medium text-muted-foreground">{label}</span>
      <span className="text-sm text-card-foreground">{value}</span>
    </div>
  );
}

function BoolBadge({ value }: { value: boolean }) {
  return value ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success">
      <Check size={12} /> Enabled
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      <X size={12} /> Disabled
    </span>
  );
}

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const INPUT_CLASS =
  "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

function EditButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition hover:bg-muted"
    >
      <Pencil size={13} />
      Edit
    </button>
  );
}

function CompanySection() {
  const { role } = useAuth();
  const canEdit = role === "ADMIN" || role === "HR_HEAD";
  const toast = useToast();
  const query = useCompanyProfile();
  const updateMutation = useUpdateCompanyProfile();
  const { data, isLoading } = query;
  const profile = data ?? (DEMO_ENABLED ? COMPANY_DEMO : null);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    companyName: "",
    email: "",
    phone: "",
    website: "",
    address: "",
    timezone: "",
    currency: "",
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      companyName: profile.companyName ?? "",
      email: profile.email ?? "",
      phone: profile.phone ?? "",
      website: profile.website ?? "",
      address: profile.address ?? "",
      timezone: profile.timezone ?? "",
      currency: profile.currency ?? "",
    });
  }, [profile]);

  if (isLoading) return <CardSkeleton count={1} />;
  if (!profile) return <ErrorDisplay message="Company profile could not be loaded from the server." />;

  const handleCancel = () => {
    setForm({
      companyName: profile.companyName ?? "",
      email: profile.email ?? "",
      phone: profile.phone ?? "",
      website: profile.website ?? "",
      address: profile.address ?? "",
      timezone: profile.timezone ?? "",
      currency: profile.currency ?? "",
    });
    setEditing(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) {
      toast.error("Validation Error", "Company name is required.");
      return;
    }
    updateMutation.mutate(
      {
        companyName: form.companyName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        website: form.website.trim(),
        address: form.address.trim(),
        timezone: form.timezone.trim(),
        currency: form.currency.trim(),
      },
      {
        onSuccess: () => {
          toast.success("Company Updated", "Company profile saved successfully.");
          setEditing(false);
        },
        onError: () => {
          toast.error("Update Failed", "Could not update company profile.");
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Company Profile"
        query={query}
        refreshLabel="company profile"
        headerAction={canEdit && !editing ? <EditButton onClick={() => setEditing(true)} /> : null}
      >
        {editing ? (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Company Name *</label>
                <input
                  type="text"
                  required
                  value={form.companyName}
                  onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Phone</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Website</label>
                <input
                  type="text"
                  value={form.website}
                  onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Timezone</label>
                <input
                  type="text"
                  value={form.timezone}
                  onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                  placeholder="Asia/Kolkata"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Currency</label>
                <input
                  type="text"
                  value={form.currency}
                  onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                  placeholder="INR"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-semibold text-muted-foreground">Address</label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCancel}
                disabled={updateMutation.isPending}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow transition hover:opacity-90 disabled:opacity-50"
              >
                {updateMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {updateMutation.isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <Field label="Company Name" value={profile.companyName || "—"} />
            <Field label="Email" value={profile.email || "—"} />
            <Field label="Phone" value={profile.phone || "—"} />
            <Field label="Website" value={profile.website || "—"} />
            <Field label="Address" value={profile.address || "—"} />
            <Field label="Timezone" value={profile.timezone || "—"} />
            <Field label="Currency" value={profile.currency || "—"} />
          </div>
        )}
      </SectionCard>
      <IpRestrictionCard profile={profile} />
    </div>
  );
}

function IpRestrictionCard({ profile }: { profile: CompanyProfile }) {
  const toast = useToast();
  const updateMutation = useUpdateCompanyProfile();
  const [enabled, setEnabled] = useState(Boolean(profile.isIpRestrictionEnabled));
  const [ips, setIps] = useState(profile.allowedOfficeIps ?? "");
  const [detecting, setDetecting] = useState(false);

  useEffect(() => {
    setEnabled(Boolean(profile.isIpRestrictionEnabled));
    setIps(profile.allowedOfficeIps ?? "");
  }, [profile.isIpRestrictionEnabled, profile.allowedOfficeIps]);

  const handleDetectIp = async () => {
    setDetecting(true);
    try {
      const res = await fetch("https://api.ipify.org?format=json");
      const data = await res.json();
      if (data?.ip) {
        setIps((prev) => {
          const currentList = prev.split(",").map((s) => s.trim()).filter(Boolean);
          if (!currentList.includes(data.ip)) {
            return currentList.length > 0 ? currentList.join(", ") + ", " + data.ip : data.ip;
          }
          return prev;
        });
        toast.success("IP Detected", "Added " + data.ip + " to allowed IPs. Remember to save!");
      }
    } catch {
      toast.error("Detect Failed", "Could not detect IP automatically. Please enter it manually.");
    } finally {
      setDetecting(false);
    }
  };

  const handleSave = () => {
    updateMutation.mutate(
      {
        companyName: profile.companyName,
        isIpRestrictionEnabled: enabled,
        allowedOfficeIps: ips.trim() || null,
      },
      {
        onSuccess: () => {
          toast.success("Settings Saved", "Office IP restriction settings updated successfully.");
        },
        onError: () => {
          toast.error("Save Failed", "Could not update office IP restriction settings.");
        },
      }
    );
  };

  const isDirty =
    enabled !== Boolean(profile.isIpRestrictionEnabled) ||
    ips.trim() !== (profile.allowedOfficeIps ?? "").trim();

  return (
    <Card className="p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Wifi size={20} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-card-foreground">Office Network & IP Restriction</h3>
            <p className="text-xs text-muted-foreground">
              Restrict employee Check-in and Check-out to authorized office Wi-Fi / IP addresses
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="relative inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="peer sr-only"
            />
            <div className="peer h-6 w-11 rounded-full bg-muted after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all after:content-[''] peer-checked:bg-primary peer-checked:after:translate-x-full peer-focus:outline-none" />
          </label>
          <span className="text-sm font-medium text-card-foreground">
            {enabled ? "Active" : "Disabled"}
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="allowed-ips" className="text-sm font-medium text-card-foreground">
              Allowed Office IP Addresses
            </label>
            <button
              type="button"
              onClick={handleDetectIp}
              disabled={detecting}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline disabled:opacity-50"
            >
              {detecting ? <Loader2 size={12} className="animate-spin" /> : <Globe size={12} />}
              {detecting ? "Detecting..." : "Detect & Add My Current IP"}
            </button>
          </div>
          <input
            id="allowed-ips"
            type="text"
            value={ips}
            onChange={(e) => setIps(e.target.value)}
            placeholder="e.g. 103.21.244.5, 122.161.50.12"
            disabled={!enabled || updateMutation.isPending}
            className="w-full rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Enter office public IP addresses separated by commas. If enabled, employees outside these IPs will not be allowed to check in or out.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground flex items-start gap-2">
          <Shield size={16} className="mt-0.5 shrink-0 text-primary" />
          <span>
            <strong>Admin Exemption:</strong> Company Administrators are always exempt from IP restrictions so you can never be locked out of the system.
          </span>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || updateMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updateMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
            {updateMutation.isPending ? "Saving..." : "Save IP Settings"}
          </button>
        </div>
      </div>
    </Card>
  );
}

function WorkingHoursSection() {
  const { role } = useAuth();
  const canEdit = role === "ADMIN" || role === "HR_HEAD";
  const toast = useToast();
  const query = useWorkingHours();
  const updateMutation = useUpdateWorkingHours();
  const { data, isLoading } = query;
  const hours = data ?? (DEMO_ENABLED ? HOURS_DEMO : null);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    workingDays: [] as string[],
    startTime: "10:00",
    endTime: "19:00",
    gracePeriodMinutes: 15,
    breakDurationMinutes: 60,
    weeklyOffDays: [] as string[],
  });

  useEffect(() => {
    if (!hours) return;
    setForm({
      workingDays: hours.workingDays ?? [],
      startTime: (hours.startTime ?? "10:00").slice(0, 5),
      endTime: (hours.endTime ?? "19:00").slice(0, 5),
      gracePeriodMinutes: hours.gracePeriodMinutes ?? 0,
      breakDurationMinutes: hours.breakDurationMinutes ?? 0,
      weeklyOffDays: hours.weeklyOffDays ?? [],
    });
  }, [hours]);

  if (isLoading) return <CardSkeleton count={1} />;
  if (!hours) return <ErrorDisplay message="Working-hours settings could not be loaded from the server." />;

  const toggleWorkingDay = (day: string) => {
    setForm((prev) => {
      const exists = prev.workingDays.includes(day);
      const nextWorking = exists
        ? prev.workingDays.filter((d) => d !== day)
        : WEEKDAYS.filter((d) => d === day || prev.workingDays.includes(d));
      const nextOff = WEEKDAYS.filter((d) => !nextWorking.includes(d));
      return { ...prev, workingDays: [...nextWorking], weeklyOffDays: [...nextOff] };
    });
  };

  const handleCancel = () => {
    setForm({
      workingDays: hours.workingDays ?? [],
      startTime: (hours.startTime ?? "10:00").slice(0, 5),
      endTime: (hours.endTime ?? "19:00").slice(0, 5),
      gracePeriodMinutes: hours.gracePeriodMinutes ?? 0,
      breakDurationMinutes: hours.breakDurationMinutes ?? 0,
      weeklyOffDays: hours.weeklyOffDays ?? [],
    });
    setEditing(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.startTime || !form.endTime) {
      toast.error("Validation Error", "Start time and end time are required.");
      return;
    }
    updateMutation.mutate(
      {
        workingDays: form.workingDays,
        startTime: form.startTime,
        endTime: form.endTime,
        gracePeriodMinutes: Number(form.gracePeriodMinutes) || 0,
        breakDurationMinutes: Number(form.breakDurationMinutes) || 0,
        weeklyOffDays: form.weeklyOffDays,
      },
      {
        onSuccess: () => {
          toast.success("Working Hours Updated", "Working hours saved successfully.");
          setEditing(false);
        },
        onError: () => {
          toast.error("Update Failed", "Could not update working hours.");
        },
      },
    );
  };

  return (
    <SectionCard
      title="Working Hours"
      query={query}
      refreshLabel="working hours"
      headerAction={canEdit && !editing ? <EditButton onClick={() => setEditing(true)} /> : null}
    >
      {editing ? (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Working Days</label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = form.workingDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleWorkingDay(day)}
                    className={cn(
                      "cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                      active
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-background text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {day.slice(0, 3)}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              Weekly Off: {form.weeklyOffDays.length > 0 ? form.weeklyOffDays.join(", ") : "None"}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Start Time *</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">End Time *</label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Grace Period (minutes)</label>
              <input
                type="number"
                min={0}
                value={form.gracePeriodMinutes}
                onChange={(e) => setForm((f) => ({ ...f, gracePeriodMinutes: Number(e.target.value) }))}
                className={INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Break Duration (minutes)</label>
              <input
                type="number"
                min={0}
                value={form.breakDurationMinutes}
                onChange={(e) => setForm((f) => ({ ...f, breakDurationMinutes: Number(e.target.value) }))}
                className={INPUT_CLASS}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCancel}
              disabled={updateMutation.isPending}
              className="cursor-pointer rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow transition hover:opacity-90 disabled:opacity-50"
            >
              {updateMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {updateMutation.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
            <span className="w-44 shrink-0 text-sm font-medium text-muted-foreground">Working Days</span>
            <span className="text-sm text-card-foreground">{hours.workingDays.join(", ") || "—"}</span>
          </div>
          <Field label="Start Time" value={hours.startTime} />
          <Field label="End Time" value={hours.endTime} />
          <Field label="Grace Period" value={`${hours.gracePeriodMinutes} min`} />
          <Field label="Break Duration" value={`${hours.breakDurationMinutes} min`} />
          <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
            <span className="w-44 shrink-0 text-sm font-medium text-muted-foreground">Weekly Off Days</span>
            <span className="text-sm text-card-foreground">{hours.weeklyOffDays.join(", ") || "—"}</span>
          </div>
        </div>
      )}
    </SectionCard>
  );
}

function HolidaysSection() {
  if (!DEMO_ENABLED) {
    return <SectionCard title="Holidays"><p className="text-sm text-muted-foreground">Use the Holidays page for the authoritative company calendar.</p></SectionCard>;
  }
  const holidays: [string, string, string][] = [
    ["National Coder’s Day", "10 Aug 2026", "Company"],
    ["Independence Day", "15 Aug 2026", "National"],
    ["Gandhi Jayanti", "02 Oct 2026", "National"],
    ["Diwali", "08 Nov 2026", "National"],
  ];
  return (
    <SectionCard title="Upcoming Holidays">
      <div className="divide-y divide-border">
        {holidays.map(([name, date, type]) => (
          <div key={name} className="flex items-center justify-between gap-4 py-3">
            <div><p className="text-sm font-semibold text-card-foreground">{name}</p><p className="text-xs text-muted-foreground">{date}</p></div>
            <StatusBadge label={type} tone={type === "Company" ? "emerald" : "amber"} />
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 transition hover:bg-muted/40">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-primary"
      />
    </label>
  );
}

function NotificationSection() {
  const toast = useToast();
  const query = useNotifications();
  const updateMutation = useUpdateNotifications();
  const { data, isLoading } = query;
  const notifications = data ?? (DEMO_ENABLED ? NOTIFICATIONS_DEMO : null);

  const [form, setForm] = useState<NotificationSetting>({
    emailNotifications: true,
    pushNotifications: true,
    smsNotifications: false,
    leaveReminders: true,
    attendanceAlerts: true,
  });

  useEffect(() => {
    if (!notifications) return;
    setForm({
      emailNotifications: Boolean(notifications.emailNotifications),
      pushNotifications: Boolean(notifications.pushNotifications),
      smsNotifications: Boolean(notifications.smsNotifications),
      leaveReminders: Boolean(notifications.leaveReminders),
      attendanceAlerts: Boolean(notifications.attendanceAlerts),
    });
  }, [notifications]);

  if (isLoading) return <CardSkeleton count={1} />;
  if (!notifications) return <ErrorDisplay message="Notification preferences could not be loaded from the server." />;

  const isDirty =
    form.emailNotifications !== Boolean(notifications.emailNotifications) ||
    form.pushNotifications !== Boolean(notifications.pushNotifications) ||
    form.smsNotifications !== Boolean(notifications.smsNotifications) ||
    form.leaveReminders !== Boolean(notifications.leaveReminders) ||
    form.attendanceAlerts !== Boolean(notifications.attendanceAlerts);

  const handleSave = () => {
    updateMutation.mutate(form, {
      onSuccess: () => {
        toast.success("Preferences Saved", "Notification preferences updated.");
      },
      onError: () => {
        toast.error("Save Failed", "Could not update notification preferences.");
      },
    });
  };

  return (
    <SectionCard title="Notification Preferences" query={query} refreshLabel="notification preferences">
      <div className="space-y-5">
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Channels</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <ToggleRow
              label="Email"
              description="Receive updates via email"
              checked={form.emailNotifications}
              onChange={(v) => setForm((f) => ({ ...f, emailNotifications: v }))}
            />
            <ToggleRow
              label="Push"
              description="Browser & in-app alerts"
              checked={form.pushNotifications}
              onChange={(v) => setForm((f) => ({ ...f, pushNotifications: v }))}
            />
            <ToggleRow
              label="SMS"
              description="Text message alerts"
              checked={form.smsNotifications}
              onChange={(v) => setForm((f) => ({ ...f, smsNotifications: v }))}
            />
          </div>
        </div>
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Alerts</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <ToggleRow
              label="Leave Reminders"
              description="Approvals and pending leave alerts"
              checked={form.leaveReminders}
              onChange={(v) => setForm((f) => ({ ...f, leaveReminders: v }))}
            />
            <ToggleRow
              label="Attendance Alerts"
              description="Check-in/out and late arrival alerts"
              checked={form.attendanceAlerts}
              onChange={(v) => setForm((f) => ({ ...f, attendanceAlerts: v }))}
            />
          </div>
        </div>
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || updateMutation.isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updateMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {updateMutation.isPending ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </div>
    </SectionCard>
  );
}

function ProfileSection() {
  const { user } = useAuth();
  const query = useMyProfile();
  const { data: profile, isLoading } = query;
  if (isLoading) return <CardSkeleton count={1} />;
  if (!profile) return <ErrorDisplay message="Profile details could not be loaded from the server." />;
  return (
    <SectionCard title="Profile" query={query} refreshLabel="profile">
      <div className="space-y-3">
        <Field label="Name" value={profile.name} />
        <Field label="Email" value={profile.email} />
        <Field label="Phone" value={profile.phone ?? "—"} />
        <Field label="Employee Code" value={profile.employeeCode} />
        <Field label="Department" value={profile.departmentName ?? "—"} />
        <Field label="Designation" value={profile.designationName ?? "—"} />
        <Field label="Manager" value={profile.managerName ?? "—"} />
        <Field label="Role" value={user?.role ?? profile.role} />
      </div>
    </SectionCard>
  );
}

function SecuritySection() {
  const query = useSecuritySettings();
  const { data, isLoading } = query;
  if (isLoading) return <CardSkeleton count={1} />;
  const security = data ?? (DEMO_ENABLED ? SECURITY_DEMO : null);
  if (!security) return <ErrorDisplay message="Security settings could not be loaded from the server." />;
  return (
    <SectionCard title="Security" query={query} refreshLabel="security settings">
      <div className="space-y-3">
        <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
          <span className="w-44 shrink-0 text-sm font-medium text-muted-foreground">Two-Factor Auth</span>
          <BoolBadge value={security.twoFactorEnabled} />
        </div>
        <Field label="Password Last Changed" value={security.passwordLastChangedAt || "—"} />
        <Field label="Active Sessions" value={String(security.activeSessionCount)} />
        <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
          <span className="w-44 shrink-0 text-sm font-medium text-muted-foreground">Login Alerts</span>
          <BoolBadge value={security.loginAlertsEnabled} />
        </div>
      </div>
    </SectionCard>
  );
}



const LANGUAGE_OPTIONS = ["en", "English (India)", "English (US)", "Hindi"];
const TIMEZONE_OPTIONS = [
  "Asia/Kolkata",
  "Asia/Kolkata (IST)",
  "UTC",
  "Asia/Dubai",
  "Europe/London",
  "America/New_York",
];
const DATE_FORMAT_OPTIONS = ["DD/MM/YYYY", "DD MMM YYYY", "YYYY-MM-DD", "MM/DD/YYYY"];

function LanguageSection() {
  const toast = useToast();
  const query = useLanguageSettings();
  const updateMutation = useUpdateLanguage();
  const { data, isLoading } = query;
  const language = data ?? (DEMO_ENABLED ? LANGUAGE_DEMO : null);

  const [form, setForm] = useState<LanguageSettings>({
    language: "en",
    timezone: "Asia/Kolkata",
    dateFormat: "DD/MM/YYYY",
  });

  useEffect(() => {
    if (!language) return;
    setForm({
      language: language.language || "en",
      timezone: language.timezone || "Asia/Kolkata",
      dateFormat: language.dateFormat || "DD/MM/YYYY",
    });
  }, [language]);

  if (isLoading) return <CardSkeleton count={1} />;
  if (!language) return <ErrorDisplay message="Language settings could not be loaded from the server." />;

  const isDirty =
    form.language !== (language.language || "en") ||
    form.timezone !== (language.timezone || "Asia/Kolkata") ||
    form.dateFormat !== (language.dateFormat || "DD/MM/YYYY");

  const handleSave = () => {
    updateMutation.mutate(form, {
      onSuccess: () => {
        toast.success("Language Updated", "Language & region preferences saved.");
      },
      onError: () => {
        toast.error("Save Failed", "Could not update language preferences.");
      },
    });
  };

  const langOpts = LANGUAGE_OPTIONS.includes(form.language)
    ? LANGUAGE_OPTIONS
    : [form.language, ...LANGUAGE_OPTIONS];
  const tzOpts = TIMEZONE_OPTIONS.includes(form.timezone)
    ? TIMEZONE_OPTIONS
    : [form.timezone, ...TIMEZONE_OPTIONS];
  const dfOpts = DATE_FORMAT_OPTIONS.includes(form.dateFormat)
    ? DATE_FORMAT_OPTIONS
    : [form.dateFormat, ...DATE_FORMAT_OPTIONS];

  return (
    <SectionCard title="Language & Region" query={query} refreshLabel="language settings">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Language</label>
            <select
              value={form.language}
              onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
              className={INPUT_CLASS}
            >
              {langOpts.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Timezone</label>
            <select
              value={form.timezone}
              onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
              className={INPUT_CLASS}
            >
              {tzOpts.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Date Format</label>
            <select
              value={form.dateFormat}
              onChange={(e) => setForm((f) => ({ ...f, dateFormat: e.target.value }))}
              className={INPUT_CLASS}
            >
              {dfOpts.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || updateMutation.isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updateMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {updateMutation.isPending ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </div>
    </SectionCard>
  );
}

