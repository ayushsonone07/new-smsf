import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FileText,
  Filter,
  Globe,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";

import { useAuth } from "@features/auth";
import { useToast } from "@shared/components/feedback";
import { getApiErrorMessage } from "@shared/lib";
import { Card } from "@shared/components/ui";

import { useCurrentPolicy, useMyPolicyStatus, usePolicyAcknowledgments, usePublishPolicy } from "../hooks";
import type { EmployeePolicyAcknowledgmentItem, PolicySection } from "../types";

const SECTION_ICONS: Record<number, any> = {
  1: UserCheck,
  2: Clock,
  3: Calendar,
  4: FileText,
  5: AlertTriangle,
  6: ShieldCheck,
  7: Lock,
  8: Building2,
  9: FileCheck2,
  10: ShieldAlert,
  11: Shield,
  12: FileText,
  13: Lock,
  14: FileText,
  15: MapPin,
};

export function CompanyPolicyPage() {
  const { role } = useAuth();
  const toast = useToast();
  const canManage = role === "ADMIN" || role === "HR" || role === "HR_HEAD" || role === "SUB_HR";

  const [activeTab, setActiveTab] = useState<"document" | "acknowledgments" | "editor">("document");
  const { data: policy, isLoading: isPolicyLoading } = useCurrentPolicy();
  const { data: myStatus } = useMyPolicyStatus();
  const { data: acksSummary, isLoading: isAcksLoading } = usePolicyAcknowledgments(canManage);
  const publishMutation = usePublishPolicy();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACCEPTED" | "PENDING">("ALL");

  // Policy Editor state (Admin / HR)
  const [editCompanyName, setEditCompanyName] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editEffectiveDate, setEditEffectiveDate] = useState("");
  const [editChangeSummary, setEditChangeSummary] = useState("");
  const [editSections, setEditSections] = useState<Array<{ sectionNumber: number; title: string; points: string[] }>>([]);

  function openEditor() {
    setEditCompanyName(policy?.companyName || "MBG CARD INDIA PVT. LTD.");
    setEditTitle(policy?.title || "EMPLOYEE POLICIES & CODE OF CONDUCT");
    setEditEffectiveDate(new Date().toISOString().slice(0, 10));
    setEditChangeSummary("");
    setEditSections(
      (policy?.sections ?? []).map((s, idx) => ({
        sectionNumber: idx + 1,
        title: s.title,
        points: [...s.points],
      })),
    );
    setActiveTab("editor");
  }

  async function handlePublishPolicy() {
    if (!editTitle.trim()) {
      toast.error("Policy title is required.");
      return;
    }
    const cleanSections = editSections
      .map((sec, idx) => ({
        sectionNumber: idx + 1,
        title: sec.title.trim(),
        points: sec.points.map((p) => p.trim()).filter(Boolean),
      }))
      .filter((sec) => sec.title.length > 0 && sec.points.length > 0);

    if (cleanSections.length === 0) {
      toast.error("Add at least one section with one policy point.");
      return;
    }

    try {
      const updated = await publishMutation.mutateAsync({
        companyName: editCompanyName.trim() || "MBG CARD INDIA PVT. LTD.",
        title: editTitle.trim(),
        effectiveDate: editEffectiveDate || undefined,
        changeSummary: editChangeSummary.trim() || undefined,
        sections: cleanSections,
      });
      toast.success(`Published ${updated.version}! All employees will be prompted to accept on login.`);
      setActiveTab("document");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to publish policy."));
    }
  }

  const sections: PolicySection[] = policy?.sections ?? [];

  const filteredSections = sections.filter((sec) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      sec.title.toLowerCase().includes(term) ||
      sec.points.some((p) => p.toLowerCase().includes(term))
    );
  });

  const acksList = acksSummary?.acknowledgments ?? [];

  const filteredAcks = useMemo(() => {
    return acksList.filter((item) => {
      const matchSearch =
        !search.trim() ||
        (item.employeeName && item.employeeName.toLowerCase().includes(search.toLowerCase())) ||
        (item.employeeCode && item.employeeCode.toLowerCase().includes(search.toLowerCase())) ||
        (item.signatureName && item.signatureName.toLowerCase().includes(search.toLowerCase())) ||
        (item.departmentName && item.departmentName.toLowerCase().includes(search.toLowerCase()));

      const matchStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACCEPTED" && item.acknowledged) ||
        (statusFilter === "PENDING" && !item.acknowledged);

      return matchSearch && matchStatus;
    });
  }, [acksList, search, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3 text-xs font-semibold text-foreground hover:bg-surface-muted transition shadow-sm"
        >
          <Printer className="h-4 w-4" />
          Print
        </button>
      </div>

      {/* Tabs Header (Visible to HR & Admin) */}
      {canManage && (
        <div className="flex items-center gap-2 border-b border-border pb-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("document");
              setSearch("");
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === "document"
                ? "bg-primary text-primary-foreground shadow"
                : "text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
            }`}
          >
            <FileText className="h-4 w-4" />
            Policy Document ({sections.length} Sections)
          </button>

          {canManage && (
            <button
              type="button"
              onClick={openEditor}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${
                activeTab === "editor"
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
              }`}
            >
              <Pencil className="h-4 w-4" />
              Edit &amp; Publish Policy
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveTab("acknowledgments");
              setSearch("");
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === "acknowledgments"
                ? "bg-primary text-primary-foreground shadow"
                : "text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
            }`}
          >
            <Users className="h-4 w-4" />
            Employee Sign-offs & Audit Log
            {acksSummary && (
              <span
                className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  activeTab === "acknowledgments"
                    ? "bg-white/20 text-white"
                    : "bg-surface-muted text-muted-foreground"
                }`}
              >
                {acksSummary.acceptedCount} / {acksSummary.totalEmployees}
              </span>
            )}
          </button>
        </div>
      )}

      {/* TAB 1: Policy Document View */}
      {activeTab === "document" && (
        <div className="space-y-6">
          {/* Employee's own Acknowledgment Status Card */}
          {myStatus?.acknowledged ? (
            <Card className="border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <div>
                  <span className="font-bold text-sm block">Your Acknowledgment is Recorded</span>
                  <span>
                    Digitally signed by <strong>{myStatus.signatureName || myStatus.employeeName}</strong> ({myStatus.employeeCode}) on{" "}
                    {myStatus.acceptedAt
                      ? new Date(myStatus.acceptedAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Active"}
                    .
                  </span>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Version {myStatus.policyVersion || "v1.0"}
              </span>
            </Card>
          ) : (
            <Card className="border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <div>
                  <span className="font-bold text-sm block">Acknowledgment Pending</span>
                  <span>Please review and digitally acknowledge the company policies.</span>
                </div>
              </div>
            </Card>
          )}

          {/* Search Bar */}
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search policy points (e.g. probation, notice, leaves)..."
              className="h-10 w-full rounded-lg border border-border bg-surface-elevated pl-9 pr-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Sections List */}
          <div className="space-y-4">
            {isPolicyLoading ? (
              <div className="py-20 text-center text-sm text-muted-foreground">
                Loading official policy documentation...
              </div>
            ) : filteredSections.length === 0 ? (
              <Card className="p-8 text-center text-sm text-muted-foreground">
                No policy matching "{search}" found.
              </Card>
            ) : (
              filteredSections.map((sec) => {
                const Icon = SECTION_ICONS[sec.sectionNumber] || FileText;
                return (
                  <Card key={sec.sectionNumber} className="p-5 space-y-3 shadow-sm hover:border-primary/40 transition">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary font-bold text-xs">
                        {sec.sectionNumber}
                      </div>
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-primary" />
                        <h3 className="text-base font-bold text-foreground">{sec.title}</h3>
                      </div>
                    </div>

                    <ul className="space-y-2 text-sm text-foreground/90 pl-3">
                      {sec.points.map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary flex-shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: HR / Admin Policy Editor & Publisher */}
      {canManage && activeTab === "editor" && (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Edit &amp; Publish Company Policy
                </h3>
                <p className="text-xs text-muted-foreground">
                  Current active version: <strong>{policy?.version || "v1.0"}</strong>. Publishing automatically creates a new version and requires all employees to re-acknowledge on next login.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("document")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePublishPolicy}
                  disabled={publishMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow hover:opacity-95 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {publishMutation.isPending ? "Publishing..." : "Publish New Version"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground">Company Name</label>
                <input
                  type="text"
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground">Policy Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground">Effective Date</label>
                <input
                  type="date"
                  value={editEffectiveDate}
                  onChange={(e) => setEditEffectiveDate(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground">
                What Changed? (Shown to employees in the login popup)
              </label>
              <input
                type="text"
                value={editChangeSummary}
                onChange={(e) => setEditChangeSummary(e.target.value)}
                placeholder="e.g. Added work-from-home guidelines & updated notice period rule"
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </Card>

          <div className="space-y-4">
            {editSections.map((sec, sIdx) => (
              <Card key={sIdx} className="p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                    {sIdx + 1}
                  </span>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditSections((prev) =>
                        prev.map((item, idx) => (idx === sIdx ? { ...item, title: val } : item)),
                      );
                    }}
                    placeholder="Section title"
                    className="h-9 flex-1 rounded-lg border border-border bg-surface px-3 text-sm font-bold text-foreground focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditSections((prev) => prev.filter((_, idx) => idx !== sIdx))
                    }
                    title="Delete section"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-elevated text-muted-foreground hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 pl-2">
                  {sec.points.map((pt, pIdx) => (
                    <div key={pIdx} className="flex items-start gap-2">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <textarea
                        rows={2}
                        value={pt}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditSections((prev) =>
                            prev.map((item, idx) =>
                              idx === sIdx
                                ? {
                                    ...item,
                                    points: item.points.map((p, j) => (j === pIdx ? val : p)),
                                  }
                                : item,
                            ),
                          );
                        }}
                        placeholder="Enter policy point..."
                        className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditSections((prev) =>
                            prev.map((item, idx) =>
                              idx === sIdx
                                ? { ...item, points: item.points.filter((_, j) => j !== pIdx) }
                                : item,
                            ),
                          )
                        }
                        title="Remove point"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-elevated text-muted-foreground hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setEditSections((prev) =>
                        prev.map((item, idx) =>
                          idx === sIdx ? { ...item, points: [...item.points, ""] } : item,
                        ),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border bg-surface-muted/60 px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/50"
                  >
                    <Plus className="h-3.5 w-3.5 text-primary" />
                    Add Point
                  </button>
                </div>
              </Card>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  setEditSections((prev) => [
                    ...prev,
                    {
                      sectionNumber: prev.length + 1,
                      title: `New Policy Section ${prev.length + 1}`,
                      points: [""],
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-primary/50 bg-primary/5 px-4 py-2 text-xs font-bold text-primary hover:bg-primary/10"
              >
                <Plus className="h-4 w-4" />
                Add New Section
              </button>

              <button
                type="button"
                onClick={handlePublishPolicy}
                disabled={publishMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground shadow hover:opacity-95 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {publishMutation.isPending ? "Publishing..." : "Publish New Version"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HR / Admin Audit Log & Sign-offs */}
      {canManage && activeTab === "acknowledgments" && (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-4 flex items-center justify-between shadow-sm">
              <div>
                <span className="text-xs font-medium text-muted-foreground block">Total Employees</span>
                <span className="text-2xl font-bold text-foreground">{acksSummary?.totalEmployees ?? 0}</span>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600">
                <Users className="h-5 w-5" />
              </div>
            </Card>

            <Card className="p-4 flex items-center justify-between shadow-sm">
              <div>
                <span className="text-xs font-medium text-muted-foreground block">Signed & Acknowledged</span>
                <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {acksSummary?.acceptedCount ?? 0}
                  {acksSummary && acksSummary.totalEmployees > 0 && (
                    <span className="text-xs font-normal text-muted-foreground ml-1.5">
                      ({((acksSummary.acceptedCount / acksSummary.totalEmployees) * 100).toFixed(0)}%)
                    </span>
                  )}
                </span>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </Card>

            <Card className="p-4 flex items-center justify-between shadow-sm">
              <div>
                <span className="text-xs font-medium text-muted-foreground block">Pending Sign-off</span>
                <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {acksSummary?.pendingCount ?? 0}
                </span>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
                <Clock className="h-5 w-5" />
              </div>
            </Card>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by employee name, code, or signature..."
                className="h-10 w-full rounded-lg border border-border bg-surface-elevated pl-9 pr-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-surface-elevated p-1 rounded-lg border border-border">
              {(["ALL", "ACCEPTED", "PENDING"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStatusFilter(mode)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                    statusFilter === mode
                      ? "bg-primary text-primary-foreground shadow"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {mode === "ALL" ? "All" : mode === "ACCEPTED" ? "Signed" : "Pending"}
                </button>
              ))}
            </div>
          </div>

          {/* Audit Log Table */}
          <Card className="overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted/50 text-muted-foreground font-semibold border-b border-border uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Accepted Date & Time</th>
                    <th className="px-4 py-3">Digital Signature</th>
                    <th className="px-4 py-3">IP Address (Proof)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {isAcksLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">
                        Loading employee acknowledgments...
                      </td>
                    </tr>
                  ) : filteredAcks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">
                        No employee records found.
                      </td>
                    </tr>
                  ) : (
                    filteredAcks.map((item) => (
                      <tr key={item.employeeId} className="hover:bg-surface-muted/30 transition">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-foreground text-sm">
                            {item.employeeName || "—"}
                          </div>
                          <span className="text-xs text-muted-foreground">{item.employeeCode}</span>
                        </td>
                        <td className="px-4 py-3.5 text-foreground/80">
                          {item.departmentName || "—"}
                          {item.designationTitle && (
                            <span className="block text-[11px] text-muted-foreground">
                              {item.designationTitle}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          {item.acknowledged ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> Signed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                              <Clock className="h-3 w-3" /> Pending
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-foreground">
                          {item.acceptedAt ? (
                            <span>
                              {new Date(item.acceptedAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          ) : (
                            <span className="text-muted-foreground italic">Not signed yet</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          {item.signatureName ? (
                            <span className="font-mono text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded">
                              {item.signatureName}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          {item.ipAddress ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-mono">
                              <Globe className="h-3 w-3 text-muted-foreground/70" />
                              {item.ipAddress}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
