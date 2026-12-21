import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  Award,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  Mail,
  Plus,
  Search,
  Send,
  Trash2,
} from "lucide-react";

import { useAuth } from "@features/auth";
import type { EmployeeLookupItem } from "@features/hr";
import { hrService } from "@features/hr/services";
import { useToast } from "@shared/components/feedback";
import {
  AnimatedFilterSelect,
  Card,
  DatePicker,
  Dialog,
  EmptyState,
  TableSkeleton,
} from "@shared/components/ui";
import { getApiErrorMessage } from "@shared/lib";
import { Select } from "@hrm/components/ui/select";
import { RefreshButton } from "@/components/ui/RefreshButton";

import {
  useCreateExperienceLetter,
  useDeleteExperienceLetter,
  useExperienceLetters,
  useExperienceLetterSummary,
  useMyExperienceLetters,
  useSendExperienceLetterEmail,
  useUpdateExperienceLetterStatus,
} from "../hooks";
import { experienceLettersService } from "../services";
import type {
  ExperienceLetter,
  ExperienceLetterInput,
  ExperienceLetterStatus,
} from "../types";

const STATUS_OPTIONS: Array<{ value: ExperienceLetterStatus; label: string; tone: string }> = [
  { value: "DRAFT", label: "Draft", tone: "border-border bg-surface-muted text-muted-foreground" },
  { value: "ISSUED", label: "Issued", tone: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  { value: "SENT", label: "Sent", tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
];

function StatusBadge({ status }: { status: ExperienceLetterStatus }) {
  const opt = STATUS_OPTIONS.find((s) => s.value === status) ?? STATUS_OPTIONS[1]!;
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${opt.tone}`}>
      {opt.label}
    </span>
  );
}

const inputClass =
  "h-11 w-full rounded-lg border border-border bg-surface-elevated px-3 text-sm font-medium text-foreground shadow outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60";

export function ExperienceLettersPage() {
  const { role } = useAuth();
  const isEmployee = role === "EMPLOYEE";
  const canManage = role === "ADMIN" || role === "HR" || role === "HR_HEAD" || role === "SUB_HR";
  const canDelete = role === "ADMIN" || role === "HR" || role === "HR_HEAD";
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ExperienceLetterStatus | "">("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [viewingLetter, setViewingLetter] = useState<ExperienceLetter | null>(null);

  const myLetters = useMyExperienceLetters(isEmployee);
  const summary = useExperienceLetterSummary(!isEmployee);
  const letters = useExperienceLetters(
    {
      page,
      size: 10,
      status: status || undefined,
      search: search.trim() || undefined,
    },
    !isEmployee,
  );

  const updateStatus = useUpdateExperienceLetterStatus();
  const sendEmail = useSendExperienceLetterEmail();
  const deleteLetter = useDeleteExperienceLetter();

  async function handleDownload(letter: ExperienceLetter) {
    try {
      setDownloadingId(letter.id);
      const safeName = letter.employeeName.replace(/[^a-zA-Z0-9_-]+/g, "_");
      await experienceLettersService.downloadPdf(letter.id, `Experience_Certificate_${safeName}.pdf`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to download Experience Certificate PDF."));
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleSendEmail(letter: ExperienceLetter) {
    if (!letter.recipientEmail) {
      toast.error("No recipient email is saved on this experience letter.");
      return;
    }
    try {
      setSendingId(letter.id);
      await sendEmail.mutateAsync(letter.id);
      toast.success(`Experience Certificate emailed to ${letter.recipientEmail}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to send email."));
    } finally {
      setSendingId(null);
    }
  }

  async function handleDelete(letter: ExperienceLetter) {
    if (!window.confirm(`Delete experience letter ${letter.letterNumber} for ${letter.employeeName}?`)) return;
    try {
      await deleteLetter.mutateAsync(letter.id);
      toast.success("Experience letter deleted.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to delete experience letter."));
    }
  }

  if (isEmployee) {
    const items = myLetters.data ?? [];
    return (
      <div className="space-y-4">
        <div className="flex justify-end">
          <RefreshButton
            onRefresh={() => myLetters.refetch()}
            isRefreshing={myLetters.isFetching}
            label="my experience letters"
            className="h-10 w-10 rounded-xl"
          />
        </div>

        {myLetters.isLoading ? (
          <TableSkeleton rows={3} />
        ) : items.length === 0 ? (
          <Card className="p-10 text-center">
            <EmptyState
              title="No experience certificate issued yet"
              description="Once HR issues your Experience / Relieving Certificate, you can preview and download it here."
            />
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((letter) => (
              <Card key={letter.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-foreground">
                      {letter.salutation} {letter.employeeName}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {letter.letterNumber} • {letter.designation}
                    </div>
                  </div>
                  <StatusBadge status={letter.status} />
                </div>

                <div className="text-xs text-muted-foreground space-y-1">
                  <div>
                    Tenure: <span className="font-medium text-foreground">{letter.joiningDate}</span> to{" "}
                    <span className="font-medium text-foreground">{letter.lastWorkingDay}</span>
                  </div>
                  <div>
                    Issued: <span className="font-medium text-foreground">{letter.issuedDate}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                  <button
                    type="button"
                    onClick={() => setViewingLetter(letter)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-surface-elevated transition"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(letter)}
                    disabled={downloadingId === letter.id}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow hover:bg-primary/90 transition"
                  >
                    {downloadingId === letter.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Download PDF
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {viewingLetter && (
          <ExperiencePreviewDialog
            open={Boolean(viewingLetter)}
            letter={viewingLetter}
            onClose={() => setViewingLetter(null)}
            onDownload={() => handleDownload(viewingLetter)}
            isDownloading={downloadingId === viewingLetter.id}
          />
        )}
      </div>
    );
  }

  const list = letters.data?.data ?? [];
  const meta = letters.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <RefreshButton
          onRefresh={() => Promise.all([letters.refetch(), summary.refetch()])}
          isRefreshing={letters.isFetching || summary.isFetching}
          label="experience letters"
          className="h-10 w-10 rounded-xl"
        />
        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow transition hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Generate Experience Letter
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          title="Total Certificates"
          value={summary.data?.totalLetters ?? 0}
          icon={<Award className="h-5 w-5 text-primary" />}
        />
        <SummaryCard
          title="Issued"
          value={summary.data?.issuedCount ?? 0}
          icon={<FileText className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
        />
        <SummaryCard
          title="Emailed / Sent"
          value={summary.data?.sentCount ?? 0}
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
        />
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search name, ref no, code, designation..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-lg border border-border bg-surface-elevated pl-9 pr-3 text-sm text-foreground shadow outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <AnimatedFilterSelect
            value={status}
            onValueChange={(next) => {
              setStatus(next as ExperienceLetterStatus | "");
              setPage(1);
            }}
            options={[
              { value: "", label: "All Statuses" },
              ...STATUS_OPTIONS.map((s) => ({ value: s.value, label: s.label })),
            ]}
            ariaLabel="Filter experience letters by status"
          />
        </div>
      </Card>

      {letters.isLoading ? (
        <TableSkeleton rows={6} />
      ) : letters.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          {getApiErrorMessage(letters.error, "Failed to load experience letters.")}
        </Card>
      ) : list.length === 0 ? (
        <Card className="p-10 text-center">
          <EmptyState
            title="No experience certificates found"
            description="Generate an Experience & Relieving Certificate for separated employees to preview, download PDF, or email."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/50 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Ref &amp; Employee</th>
                  <th className="px-4 py-3">Role &amp; Department</th>
                  <th className="px-4 py-3">Tenure</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {list.map((el) => (
                  <tr key={el.id} className="hover:bg-surface-muted/30 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground">
                        {el.salutation} {el.employeeName}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {el.letterNumber} {el.employeeCode ? `• ${el.employeeCode}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-medium text-foreground">{el.designation}</div>
                      {el.department && <div className="text-muted-foreground">{el.department}</div>}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-muted-foreground">
                      <div>
                        DOJ: <span className="font-medium text-foreground">{el.joiningDate}</span>
                      </div>
                      <div>
                        LWD: <span className="font-medium text-foreground">{el.lastWorkingDay}</span>
                      </div>
                      {el.emailSent && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600">
                          <Mail className="h-3 w-3" /> Emailed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {canManage ? (
                        <select
                          value={el.status}
                          onChange={(e) =>
                            updateStatus.mutate({ id: el.id, status: e.target.value as ExperienceLetterStatus })
                          }
                          className="rounded-lg border border-border bg-surface-elevated px-2 py-1 text-xs font-semibold text-foreground"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <StatusBadge status={el.status} />
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingLetter(el)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground hover:bg-surface-elevated transition shadow-sm"
                          title="View Experience Certificate"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(el)}
                          disabled={downloadingId === el.id}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary-soft px-2.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition"
                        >
                          {downloadingId === el.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          PDF
                        </button>
                        {canManage && el.recipientEmail && (
                          <button
                            type="button"
                            onClick={() => handleSendEmail(el)}
                            disabled={sendingId === el.id}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
                            title={`Email to ${el.recipientEmail}`}
                          >
                            {sendingId === el.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            Email
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(el)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-danger hover:bg-danger/10 transition shadow-sm"
                            title="Delete Experience Certificate"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page {meta.page + 1} of {meta.totalPages} ({meta.totalElements} total certificates)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-border px-2.5 py-1 font-medium disabled:opacity-50 hover:bg-surface-elevated"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-md border border-border px-2.5 py-1 font-medium disabled:opacity-50 hover:bg-surface-elevated"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </Card>
      )}

      {createOpen && <CreateExperienceDialog open={createOpen} onClose={() => setCreateOpen(false)} />}
      {viewingLetter && (
        <ExperiencePreviewDialog
          open={Boolean(viewingLetter)}
          letter={viewingLetter}
          onClose={() => setViewingLetter(null)}
          onDownload={() => handleDownload(viewingLetter)}
          isDownloading={downloadingId === viewingLetter.id}
        />
      )}
    </div>
  );
}

function SummaryCard({ title, value, icon }: { title: string; value: string | number; icon: ReactNode }) {
  return (
    <Card className="p-4 flex items-center justify-between shadow-sm">
      <div className="space-y-1">
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
        <div className="text-xl font-bold text-foreground">{value}</div>
      </div>
      <div className="rounded-xl bg-surface-muted p-2.5">{icon}</div>
    </Card>
  );
}

function CreateExperienceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const createLetter = useCreateExperienceLetter();

  const employeesQuery = useQuery({
    queryKey: ["experience-letters", "employees", "lookup"],
    queryFn: () => hrService.lookupEmployees(),
  });
  const employees: EmployeeLookupItem[] = employeesQuery.data ?? [];

  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<ExperienceLetterInput>({
    salutation: "Mr.",
    employeeName: "",
    employeeCode: "",
    recipientEmail: "",
    designation: "",
    department: "",
    joiningDate: todayStr,
    lastWorkingDay: todayStr,
    issuedDate: todayStr,
    signatoryName: "Abhinavv Dubeyy",
    signatoryDesignation: "CEO & Founder",
    sendEmail: false,
  });

  function update<K extends keyof ExperienceLetterInput>(key: K, value: ExperienceLetterInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleEmployeeSelect(empIdStr: string) {
    if (!empIdStr) {
      update("employeeId", undefined);
      return;
    }
    const id = Number(empIdStr);
    const emp = employees.find((e) => e.id === id);
    if (emp) {
      setForm((prev) => ({
        ...prev,
        employeeId: emp.id,
        employeeName: emp.name || prev.employeeName,
        employeeCode: emp.employeeCode || prev.employeeCode,
        designation: emp.designationTitle || prev.designation,
        department: emp.departmentName || prev.department,
      }));
    }
  }

  async function submitLetter(saveAsDraft: boolean) {
    if (!form.employeeName.trim() || !form.designation.trim() || !form.joiningDate || !form.lastWorkingDay) {
      toast.error("Please fill Employee Name, Designation, Joining Date, and Last Working Day.");
      return;
    }
    try {
      await createLetter.mutateAsync({
        ...form,
        employeeName: form.employeeName.trim(),
        designation: form.designation.trim(),
        status: saveAsDraft ? "DRAFT" : "ISSUED",
        sendEmail: saveAsDraft ? false : form.sendEmail,
      });
      toast.success(saveAsDraft ? "Experience Certificate saved as draft." : "Experience Certificate generated.");
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, saveAsDraft ? "Failed to save draft." : "Failed to generate experience certificate."));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await submitLetter(false);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Generate Experience Certificate" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-xs font-semibold text-foreground block mb-1">
            Select Employee (Optional — auto-fills details)
          </label>
          <Select
            value={form.employeeId ? String(form.employeeId) : ""}
            onChange={(e) => handleEmployeeSelect(e.target.value)}
          >
            <option value="">Manual / External Entry</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.employeeCode}) {emp.departmentName ? `— ${emp.departmentName}` : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">Salutation</label>
            <Select value={form.salutation} onChange={(e) => update("salutation", e.target.value)}>
              <option value="Mr.">Mr.</option>
              <option value="Ms.">Ms.</option>
              <option value="Mrs.">Mrs.</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-foreground block mb-1">
              Employee Name <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={form.employeeName}
              onChange={(e) => update("employeeName", e.target.value)}
              placeholder="Full Name"
              className={inputClass}
              required
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">Employee ID</label>
            <input
              type="text"
              value={form.employeeCode ?? ""}
              onChange={(e) => update("employeeCode", e.target.value)}
              placeholder="EMP-001"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Designation <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={form.designation}
              onChange={(e) => update("designation", e.target.value)}
              placeholder="e.g. Software Developer"
              className={inputClass}
              required
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">Department</label>
            <input
              type="text"
              value={form.department ?? ""}
              onChange={(e) => update("department", e.target.value)}
              placeholder="e.g. Tech"
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">Recipient Email</label>
            <input
              type="email"
              value={form.recipientEmail ?? ""}
              onChange={(e) => update("recipientEmail", e.target.value)}
              placeholder="employee@example.com"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Date of Joining <span className="text-danger">*</span>
            </label>
            <DatePicker value={form.joiningDate} onChange={(val) => update("joiningDate", val)} />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Last Working Day <span className="text-danger">*</span>
            </label>
            <DatePicker value={form.lastWorkingDay} onChange={(val) => update("lastWorkingDay", val)} />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">Certificate Date</label>
            <DatePicker value={form.issuedDate ?? todayStr} onChange={(val) => update("issuedDate", val)} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">Signatory Name</label>
            <input
              type="text"
              value={form.signatoryName ?? ""}
              onChange={(e) => update("signatoryName", e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">Signatory Designation</label>
            <input
              type="text"
              value={form.signatoryDesignation ?? ""}
              onChange={(e) => update("signatoryDesignation", e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-surface-muted/40 px-3 py-2.5 text-xs font-medium text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(form.sendEmail)}
            onChange={(e) => update("sendEmail", e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          <Mail className="h-4 w-4 text-primary" />
          Send Experience Certificate email notification to employee
        </label>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-elevated"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submitLetter(true)}
            disabled={createLetter.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
          >
            Save as Draft
          </button>
          <button
            type="submit"
            disabled={createLetter.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow hover:bg-primary/90 disabled:opacity-50"
          >
            {createLetter.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Generate Certificate
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function ExperiencePreviewDialog({
  open,
  letter,
  onClose,
  onDownload,
  isDownloading,
}: {
  open: boolean;
  letter: ExperienceLetter;
  onClose: () => void;
  onDownload: () => void;
  isDownloading: boolean;
}) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setPdfUrl(null);

    experienceLettersService
      .fetchPdfBlob(letter.id)
      .then((blob) => {
        if (!active) return;
        objectUrl = window.URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Could not load Experience Certificate PDF."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [open, letter.id]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`${letter.salutation} ${letter.employeeName} — ${letter.letterNumber}`}
      size="xl"
      headerActions={
        <button
          type="button"
          onClick={onDownload}
          disabled={isDownloading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-primary/90 disabled:opacity-50"
        >
          {isDownloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          {isDownloading ? "Downloading..." : "Download PDF"}
        </button>
      }
    >
      <div className="p-4">
        {loading ? (
          <div className="flex h-[70vh] items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Loading Experience Certificate preview…
          </div>
        ) : error ? (
          <div className="flex h-[40vh] items-center justify-center text-sm text-danger">{error}</div>
        ) : pdfUrl ? (
          <iframe
            src={pdfUrl}
            title={`Experience Certificate ${letter.letterNumber}`}
            className="h-[72vh] w-full rounded-lg border border-border bg-white"
          />
        ) : null}
      </div>
    </Dialog>
  );
}
