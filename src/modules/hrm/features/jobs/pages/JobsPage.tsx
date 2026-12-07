import { useEffect, useState, type FormEvent } from "react";

import {
  Briefcase,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  Globe,
  Loader2,
  Plus,
  Search,
  Star,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";

import { useAuth } from "@features/auth";
import { useToast } from "@shared/components/feedback";
import {
  AnimatedFilterSelect,
  Card,
  Dialog,
  EmptyState,
  TableSkeleton,
} from "@shared/components/ui";
import { getApiErrorMessage } from "@shared/lib";
import { Select } from "@hrm/components/ui/select";
import { RefreshButton } from "@/components/ui/RefreshButton";

import {
  useCreateJob,
  useDeleteJob,
  useJobApplications,
  useJobs,
  useJobSummary,
  useMoveApplicationToCandidates,
  useUpdateApplicationStatus,
  useUpdateJob,
  useUpdateJobStatus,
} from "../hooks";
import { jobsService } from "../services";
import type {
  JobApplication,
  JobApplicationStatus,
  JobEmploymentType,
  JobPosting,
  JobPostingInput,
  JobPostingStatus,
} from "../types";

const JOB_STATUS_OPTIONS: Array<{ value: JobPostingStatus; label: string; tone: string }> = [
  { value: "OPEN", label: "Open (Live)", tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  { value: "DRAFT", label: "Draft", tone: "border-border bg-surface-muted text-muted-foreground" },
  { value: "CLOSED", label: "Closed", tone: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300" },
];

const EMPLOYMENT_TYPES: Array<{ value: JobEmploymentType; label: string }> = [
  { value: "FULL_TIME", label: "Full-Time" },
  { value: "PART_TIME", label: "Part-Time" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "CONTRACT", label: "Contract" },
  { value: "REMOTE", label: "Remote" },
];

const APPLICATION_STATUS_OPTIONS: Array<{ value: JobApplicationStatus; label: string; tone: string }> = [
  { value: "NEW", label: "New", tone: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  { value: "SHORTLISTED", label: "Shortlisted", tone: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  { value: "REJECTED", label: "Rejected", tone: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300" },
];

const inputClass =
  "h-10 w-full rounded-lg border border-border bg-surface-elevated px-3 text-sm font-medium text-foreground shadow-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60";

const textareaClass =
  "w-full rounded-lg border border-border bg-surface-elevated p-3 text-sm text-foreground shadow-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20";

const EMPTY_FORM: JobPostingInput = {
  title: "",
  department: "",
  location: "Jabalpur",
  employmentType: "FULL_TIME",
  workMode: "ON_SITE",
  priority: "NORMAL",
  hiringManagerName: "",
  experienceRequired: "",
  salaryRange: "",
  openingsCount: 1,
  skills: "",
  summary: "",
  description: "",
  responsibilities: "",
  qualifications: "",
  closingDate: "",
  status: "OPEN",
};

export function JobsPage() {
  const { role } = useAuth();
  const canDelete = role === "ADMIN" || role === "HR" || role === "HR_HEAD";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<"jobs" | "applications">("jobs");

  // Jobs tab state
  const [jobPage, setJobPage] = useState(1);
  const [jobStatusFilter, setJobStatusFilter] = useState<JobPostingStatus | "">("");
  const [jobTypeFilter, setJobTypeFilter] = useState<JobEmploymentType | "">("");
  const [jobSearchInput, setJobSearchInput] = useState("");
  const [jobSearch, setJobSearch] = useState("");

  // Applications tab state
  const [appPage, setAppPage] = useState(1);
  const [appJobFilter, setAppJobFilter] = useState<number | "">("");
  const [appStatusFilter, setAppStatusFilter] = useState<JobApplicationStatus | "">("");
  const [appSearchInput, setAppSearchInput] = useState("");
  const [appSearch, setAppSearch] = useState("");

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobPosting | null>(null);
  const [form, setForm] = useState<JobPostingInput>(EMPTY_FORM);
  const [apiInfoOpen, setApiInfoOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [ratingDraft, setRatingDraft] = useState<number>(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setJobSearch(jobSearchInput.trim());
      setJobPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [jobSearchInput]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setAppSearch(appSearchInput.trim());
      setAppPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [appSearchInput]);

  const { data: summary } = useJobSummary();
  const { data: jobsRes, isLoading: jobsLoading, refetch: refetchJobs } = useJobs({
    page: jobPage,
    size: 10,
    status: jobStatusFilter,
    employmentType: jobTypeFilter,
    search: jobSearch,
  });

  const { data: appsRes, isLoading: appsLoading, refetch: refetchApps } = useJobApplications(
    {
      page: appPage,
      size: 10,
      jobPostingId: appJobFilter,
      status: appStatusFilter,
      search: appSearch,
    },
    activeTab === "applications",
  );

  const createJob = useCreateJob();
  const updateJob = useUpdateJob();
  const updateJobStatus = useUpdateJobStatus();
  const deleteJob = useDeleteJob();
  const updateAppStatus = useUpdateApplicationStatus();
  const moveToCandidates = useMoveApplicationToCandidates();

  const jobs = jobsRes?.data ?? [];
  const jobsMeta = jobsRes?.meta;
  const applications = appsRes?.data ?? [];
  const appsMeta = appsRes?.meta;

  const openCreateModal = () => {
    setEditingJob(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (job: JobPosting) => {
    setEditingJob(job);
    setForm({
      title: job.title,
      department: job.department ?? "",
      location: job.location ?? "Jabalpur",
      employmentType: job.employmentType,
      workMode: (job.workMode as JobPostingInput["workMode"]) ?? "ON_SITE",
      priority: (job.priority as JobPostingInput["priority"]) ?? "NORMAL",
      hiringManagerName: job.hiringManagerName ?? "",
      experienceRequired: job.experienceRequired ?? "",
      salaryRange: job.salaryRange ?? "",
      openingsCount: job.openingsCount ?? 1,
      skills: job.skills ?? "",
      summary: job.summary ?? "",
      description: job.description ?? "",
      responsibilities: job.responsibilities ?? "",
      qualifications: job.qualifications ?? "",
      closingDate: job.closingDate ?? "",
      status: job.status,
    });
    setFormOpen(true);
  };

  const handleSubmitJob = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Job title is required");
      return;
    }
    const payload: JobPostingInput = {
      ...form,
      closingDate: form.closingDate || undefined,
      openingsCount: Number(form.openingsCount) || 1,
    };
    try {
      if (editingJob) {
        await updateJob.mutateAsync({ id: editingJob.id, input: payload });
        toast.success("Job opening updated");
      } else {
        await createJob.mutateAsync(payload);
        toast.success("Job opening created");
      }
      setFormOpen(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleJobStatusChange = async (job: JobPosting, status: JobPostingStatus) => {
    try {
      await updateJobStatus.mutateAsync({ id: job.id, status });
      toast.success(`${job.jobCode} marked as ${status}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteJob = async (job: JobPosting) => {
    if (!window.confirm(`Delete job "${job.title}" (${job.jobCode}) and its applications?`)) {
      return;
    }
    try {
      await deleteJob.mutateAsync(job.id);
      toast.success("Job opening deleted");
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleAppStatusChange = async (app: JobApplication, status: JobApplicationStatus) => {
    try {
      await updateAppStatus.mutateAsync({ applicationId: app.id, status });
      toast.success(`Application marked ${status}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleSaveAppNotes = async () => {
    if (!selectedApp) return;
    try {
      await updateAppStatus.mutateAsync({
        applicationId: selectedApp.id,
        status: selectedApp.status,
        hrNotes: notesDraft,
        rating: ratingDraft > 0 ? ratingDraft : null,
      });
      toast.success("HR review saved");
      setSelectedApp(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleMoveToCandidates = async (app: JobApplication) => {
    try {
      const updated = await moveToCandidates.mutateAsync(app.id);
      toast.success(
        `${app.applicantName} moved to Candidates (#${updated.linkedCandidateId ?? ""})`,
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDownloadResume = async (app: JobApplication) => {
    if (!app.resumeUrl) return;
    try {
      await jobsService.downloadResume(app.resumeUrl, app.resumeFileName ?? "resume.pdf");
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleViewResume = async (app: JobApplication) => {
    if (!app.resumeUrl) return;
    try {
      await jobsService.viewResume(app.resumeUrl);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const copyText = (txt: string) => {
    void navigator.clipboard.writeText(txt);
    toast.success("Copied to clipboard");
  };

  const apiBase = window.location.origin;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Job Openings & Careers
          </h1>
          <p className="text-sm text-muted-foreground">
            Publish jobs directly to mbgcard.in Careers page and manage incoming candidate applications.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RefreshButton
            onRefresh={() => {
              void refetchJobs();
              if (activeTab === "applications") void refetchApps();
            }}
          />
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Post New Job
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Job Postings</span>
            <Briefcase className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{summary?.totalJobs ?? 0}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Open (Live on Website)</span>
            <Globe className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {summary?.openJobs ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Applications</span>
            <Users className="h-4 w-4 text-blue-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{summary?.totalApplications ?? 0}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">New Unreviewed</span>
            <CheckCircle2 className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {summary?.newApplications ?? 0}
          </p>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("jobs")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            activeTab === "jobs"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          Job Openings ({summary?.totalJobs ?? jobs.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("applications")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            activeTab === "applications"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          Website Applications ({summary?.totalApplications ?? 0})
        </button>
      </div>

      {activeTab === "jobs" ? (
        <Card className="p-4 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={jobSearchInput}
                onChange={(e) => setJobSearchInput(e.target.value)}
                placeholder="Search title, code, department, location..."
                className={`${inputClass} pl-9`}
              />
            </div>
            <div className="w-full md:w-44">
              <AnimatedFilterSelect
                ariaLabel="Filter by job status"
                value={jobStatusFilter}
                onValueChange={(val) => {
                  setJobStatusFilter(val as JobPostingStatus | "");
                  setJobPage(1);
                }}
                options={[
                  { value: "", label: "All Statuses" },
                  ...JOB_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
                ]}
              />
            </div>
            <div className="w-full md:w-44">
              <AnimatedFilterSelect
                ariaLabel="Filter by employment type"
                value={jobTypeFilter}
                onValueChange={(val) => {
                  setJobTypeFilter(val as JobEmploymentType | "");
                  setJobPage(1);
                }}
                options={[
                  { value: "", label: "All Types" },
                  ...EMPLOYMENT_TYPES.map((o) => ({ value: o.value, label: o.label })),
                ]}
              />
            </div>
          </div>

          {jobsLoading ? (
            <TableSkeleton rows={5} />
          ) : jobs.length === 0 ? (
            <EmptyState
              title="No job openings yet"
              description="Click 'Post New Job' to publish your first opening to mbgcard.in."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-4">Job</th>
                    <th className="py-3 pr-4">Dept & Location</th>
                    <th className="py-3 pr-4">Type & Exp</th>
                    <th className="py-3 pr-4">Applications</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-surface-muted/40">
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">{job.title}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {job.jobCode}
                          </span>
                          {job.priority && job.priority !== "NORMAL" ? (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                job.priority === "URGENT"
                                  ? "bg-rose-500/15 text-rose-600"
                                  : "bg-amber-500/15 text-amber-600"
                              }`}
                            >
                              {job.priority}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          Openings: {job.hiredCount ?? 0}/{job.openingsCount} hired
                          {job.workMode ? ` • ${job.workMode.replace("_", "-")}` : ""}
                          {job.hiringManagerName ? ` • HM: ${job.hiringManagerName}` : ""}
                          {job.closingDate ? ` • Closes ${job.closingDate}` : ""}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="text-foreground">{job.department || "—"}</div>
                        <div className="text-xs text-muted-foreground">{job.location || "Jabalpur"}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="text-foreground">
                          {EMPLOYMENT_TYPES.find((t) => t.value === job.employmentType)?.label ??
                            job.employmentType}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {job.experienceRequired || "Any experience"}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => {
                            setAppJobFilter(job.id);
                            setAppPage(1);
                            setActiveTab("applications");
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary hover:bg-primary/20"
                        >
                          <Users className="h-3 w-3" />
                          {job.applicationCount} Applied
                        </button>
                        {job.applicationCount > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                            <span>Shortlisted: {job.shortlistedCount ?? 0}</span>
                            <span>• Interview: {job.interviewCount ?? 0}</span>
                            <span>• Hired: {job.hiredCount ?? 0}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <Select
                          value={job.status}
                          onChange={(e) =>
                            void handleJobStatusChange(job, e.target.value as JobPostingStatus)
                          }
                          className="h-8 w-32 text-xs"
                        >
                          {JOB_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(`https://mbgcard.in/careers/${job.slug}`)
                            }
                            title="Copy public apply link"
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-primary"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(job)}
                            title="Edit job"
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteJob(job)}
                              title="Delete job"
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {jobsMeta && jobsMeta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Page {jobPage} of {jobsMeta.totalPages} ({jobsMeta.totalElements} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={jobPage <= 1}
                  onClick={() => setJobPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-border px-3 py-1 disabled:opacity-50"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={jobPage >= jobsMeta.totalPages}
                  onClick={() => setJobPage((p) => p + 1)}
                  className="rounded border border-border px-3 py-1 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-4 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={appSearchInput}
                onChange={(e) => setAppSearchInput(e.target.value)}
                placeholder="Search applicant name, email, phone, job..."
                className={`${inputClass} pl-9`}
              />
            </div>
            <div className="w-full md:w-52">
              <AnimatedFilterSelect
                ariaLabel="Filter by job opening"
                value={appJobFilter === "" ? "" : String(appJobFilter)}
                onValueChange={(val) => {
                  setAppJobFilter(val ? Number(val) : "");
                  setAppPage(1);
                }}
                options={[
                  { value: "", label: "All Job Openings" },
                  ...jobs.map((j) => ({ value: String(j.id), label: j.title })),
                ]}
              />
            </div>
            <div className="w-full md:w-44">
              <AnimatedFilterSelect
                ariaLabel="Filter by application status"
                value={appStatusFilter}
                onValueChange={(val) => {
                  setAppStatusFilter(val as JobApplicationStatus | "");
                  setAppPage(1);
                }}
                options={[
                  { value: "", label: "All Statuses" },
                  ...APPLICATION_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
                ]}
              />
            </div>
          </div>

          {appsLoading ? (
            <TableSkeleton rows={5} />
          ) : applications.length === 0 ? (
            <EmptyState
              title="No applications received yet"
              description="Applications submitted from mbgcard.in Careers page will appear here automatically."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-4">Applicant</th>
                    <th className="py-3 pr-4">Applied For</th>
                    <th className="py-3 pr-4">Exp & CTC</th>
                    <th className="py-3 pr-4">Links</th>
                    <th className="py-3 pr-4">Resume</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {applications.map((app) => (
                    <tr key={app.id} className="hover:bg-surface-muted/40">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">{app.applicantName}</span>
                          {app.applicationCode ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {app.applicationCode}
                            </span>
                          ) : null}
                          {app.rating ? (
                            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-500">
                              <Star className="h-3 w-3 fill-amber-400" />
                              {app.rating}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {app.email} • {app.phone}
                          {app.city ? ` • ${app.city}` : ""}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-foreground">{app.jobTitle}</div>
                        <div className="text-xs text-muted-foreground">{app.jobCode}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="text-foreground">{app.totalExperience || "—"}</div>
                        <div className="text-xs text-muted-foreground">
                          {app.expectedCtc ? `Exp: ${app.expectedCtc}` : ""}
                          {app.noticePeriod ? ` • NP: ${app.noticePeriod}` : ""}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        {app.linkedinUrl || app.portfolioUrl ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {app.linkedinUrl && (
                              <a
                                href={app.linkedinUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-xs font-medium text-primary hover:bg-surface-muted"
                              >
                                LinkedIn ↗
                              </a>
                            )}
                            {app.portfolioUrl && (
                              <a
                                href={app.portfolioUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-xs font-medium text-primary hover:bg-surface-muted"
                              >
                                Portfolio ↗
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {app.resumeUrl ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleViewResume(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-muted"
                              title="View Resume"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadResume(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-primary hover:bg-surface-muted"
                              title="Download Resume"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Resume
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not uploaded</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <Select
                          value={app.status}
                          disabled={app.status === "REJECTED"}
                          onChange={(e) =>
                            void handleAppStatusChange(app, e.target.value as JobApplicationStatus)
                          }
                          className="h-8 w-40 text-xs"
                        >
                          {APPLICATION_STATUS_OPTIONS.map((opt) => (
                            <option
                              key={opt.value}
                              value={opt.value}
                              disabled={
                                (app.status === "SHORTLISTED" && opt.value === "NEW") ||
                                (app.status === "REJECTED" && opt.value !== "REJECTED")
                              }
                            >
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {app.linkedCandidateId ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Candidate #{app.linkedCandidateId}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleMoveToCandidates(app)}
                              disabled={moveToCandidates.isPending}
                              title="Shortlist & move to Candidates recruitment pipeline"
                              className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-50"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Move to Candidates
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedApp(app);
                              setNotesDraft(app.hrNotes ?? "");
                              setRatingDraft(app.rating ?? 0);
                            }}
                            className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-muted"
                          >
                            {app.hrNotes || app.rating ? "Review" : "Add Notes"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {appsMeta && appsMeta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Page {appPage} of {appsMeta.totalPages} ({appsMeta.totalElements} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={appPage <= 1}
                  onClick={() => setAppPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-border px-3 py-1 disabled:opacity-50"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={appPage >= appsMeta.totalPages}
                  onClick={() => setAppPage((p) => p + 1)}
                  className="rounded border border-border px-3 py-1 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Create / Edit Job Modal */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingJob ? `Edit Job (${editingJob.jobCode})` : "Post New Job Opening"}
        size="lg"
      >
        <form onSubmit={handleSubmitJob} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Job Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Java Backend Developer"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Department</label>
              <input
                type="text"
                value={form.department ?? ""}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="e.g. Engineering / Sales"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Location</label>
              <input
                type="text"
                value={form.location ?? ""}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Jabalpur / Remote"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Employment Type</label>
              <Select
                value={form.employmentType ?? "FULL_TIME"}
                onChange={(e) =>
                  setForm({ ...form, employmentType: e.target.value as JobEmploymentType })
                }
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Work Mode</label>
              <Select
                value={form.workMode ?? "ON_SITE"}
                onChange={(e) => setForm({ ...form, workMode: e.target.value })}
              >
                <option value="ON_SITE">On-Site</option>
                <option value="HYBRID">Hybrid</option>
                <option value="REMOTE">Remote</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Priority</label>
              <Select
                value={form.priority ?? "NORMAL"}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Hiring Manager</label>
              <input
                type="text"
                value={form.hiringManagerName ?? ""}
                onChange={(e) => setForm({ ...form, hiringManagerName: e.target.value })}
                placeholder="e.g. Mr. Utkarsh Jain"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Experience Required</label>
              <input
                type="text"
                value={form.experienceRequired ?? ""}
                onChange={(e) => setForm({ ...form, experienceRequired: e.target.value })}
                placeholder="e.g. 1-3 Years / Fresher"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Salary Range</label>
              <input
                type="text"
                value={form.salaryRange ?? ""}
                onChange={(e) => setForm({ ...form, salaryRange: e.target.value })}
                placeholder="e.g. ₹3 - ₹5 LPA"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">No. of Openings</label>
              <input
                type="number"
                min={1}
                value={form.openingsCount ?? 1}
                onChange={(e) => setForm({ ...form, openingsCount: Number(e.target.value) })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Closing Date</label>
              <input
                type="date"
                value={form.closingDate ?? ""}
                onChange={(e) => setForm({ ...form, closingDate: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Skills (comma-separated)</label>
              <input
                type="text"
                value={form.skills ?? ""}
                onChange={(e) => setForm({ ...form, skills: e.target.value })}
                placeholder="e.g. Java, Spring Boot, MySQL"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Status</label>
              <Select
                value={form.status ?? "OPEN"}
                onChange={(e) => setForm({ ...form, status: e.target.value as JobPostingStatus })}
              >
                {JOB_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">
              Short Summary (shown on website card)
            </label>
            <input
              type="text"
              value={form.summary ?? ""}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="1-2 lines overview for mbgcard.in Careers card"
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">Job Description</label>
            <textarea
              rows={3}
              value={form.description ?? ""}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Role overview and team details..."
              className={textareaClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Key Responsibilities</label>
              <textarea
                rows={3}
                value={form.responsibilities ?? ""}
                onChange={(e) => setForm({ ...form, responsibilities: e.target.value })}
                placeholder="Bullet points or responsibilities..."
                className={textareaClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Qualifications</label>
              <textarea
                rows={3}
                value={form.qualifications ?? ""}
                onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                placeholder="Education, certifications, skills..."
                className={textareaClass}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createJob.isPending || updateJob.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {(createJob.isPending || updateJob.isPending) && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {editingJob ? "Save Changes" : "Publish Job"}
            </button>
          </div>
        </form>
      </Dialog>

      {/* Application Notes Dialog */}
      <Dialog
        open={Boolean(selectedApp)}
        onClose={() => setSelectedApp(null)}
        title={selectedApp ? `Review — ${selectedApp.applicantName}` : "Review Application"}
      >
        <div className="space-y-4">
          {selectedApp && (
            <div className="rounded-xl border border-border bg-surface-muted/60 p-3 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                <div>
                  <span className="font-mono font-semibold text-foreground">{selectedApp.applicationCode}</span>
                  <span className="mx-1.5 text-muted-foreground">•</span>
                  <span className="font-medium text-foreground">{selectedApp.jobTitle}</span>
                  {selectedApp.jobCode && (
                    <span className="ml-1 text-muted-foreground">({selectedApp.jobCode})</span>
                  )}
                </div>
                {selectedApp.resumeUrl && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleViewResume(selectedApp)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-muted transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadResume(selectedApp)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-muted transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Resume
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-muted-foreground">
                <div>
                  <span className="font-semibold text-foreground">Email: </span>
                  <a href={`mailto:${selectedApp.email}`} className="text-primary hover:underline break-all">
                    {selectedApp.email}
                  </a>
                </div>
                <div>
                  <span className="font-semibold text-foreground">Phone: </span>
                  <a href={`tel:${selectedApp.phone}`} className="text-primary hover:underline">
                    {selectedApp.phone}
                  </a>
                </div>
                <div>
                  <span className="font-semibold text-foreground">City: </span>
                  {selectedApp.city || "—"}
                </div>
                <div>
                  <span className="font-semibold text-foreground">Experience: </span>
                  {selectedApp.totalExperience || "—"}
                </div>
                <div>
                  <span className="font-semibold text-foreground">Current CTC: </span>
                  {selectedApp.currentCtc || "—"}
                </div>
                <div>
                  <span className="font-semibold text-foreground">Expected CTC: </span>
                  {selectedApp.expectedCtc || "—"}
                </div>
                <div>
                  <span className="font-semibold text-foreground">Notice Period: </span>
                  {selectedApp.noticePeriod || "—"}
                </div>
              </div>

              {(selectedApp.linkedinUrl || selectedApp.portfolioUrl) && (
                <div className="flex flex-wrap gap-3 pt-1 border-t border-border/60">
                  {selectedApp.linkedinUrl && (
                    <a
                      href={selectedApp.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary hover:underline"
                    >
                      LinkedIn Profile ↗
                    </a>
                  )}
                  {selectedApp.portfolioUrl && (
                    <a
                      href={selectedApp.portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary hover:underline"
                    >
                      Portfolio / Website ↗
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
          {selectedApp?.coverLetter && (
            <div className="rounded-lg bg-surface-muted p-3 text-xs text-muted-foreground">
              <strong className="block text-foreground mb-1">Cover Letter / Message:</strong>
              {selectedApp.coverLetter}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">Candidate Rating</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingDraft(star)}
                  className="rounded p-1 hover:bg-surface-muted"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= ratingDraft ? "fill-amber-400 text-amber-500" : "text-slate-300"
                    }`}
                  />
                </button>
              ))}
              {ratingDraft > 0 && (
                <span className="ml-2 text-xs text-muted-foreground">{ratingDraft}/5</span>
              )}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">HR Review Notes</label>
            <textarea
              rows={4}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Interview feedback, call summary, etc..."
              className={textareaClass}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelectedApp(null)}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAppNotes()}
              disabled={updateAppStatus.isPending}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Save Notes
            </button>
          </div>
        </div>
      </Dialog>

      {/* WordPress Integration Info Modal */}
      <Dialog
        open={apiInfoOpen}
        onClose={() => setApiInfoOpen(false)}
        title="WordPress Careers Integration Endpoints"
        size="lg"
      >
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            Share these public endpoints with your WordPress developer for <strong>mbgcard.in/careers</strong> (no auth token required):
          </p>
          <div className="space-y-3">
            {[
              { label: "1. List All Open Jobs (GET)", url: `${apiBase}/api/v1/public/careers/jobs` },
              { label: "2. Job Detail by ID (GET)", url: `${apiBase}/api/v1/public/careers/jobs/{id}` },
              { label: "3. Job Detail by Slug (GET)", url: `${apiBase}/api/v1/public/careers/jobs/slug/{slug}` },
              {
                label: "4. Candidate Apply Form (POST multipart/form-data)",
                url: `${apiBase}/api/v1/public/careers/jobs/{id}/apply`,
              },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-border bg-surface-muted p-3">
                <div className="text-xs font-semibold text-foreground mb-1">{item.label}</div>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs text-primary break-all">{item.url}</code>
                  <button
                    type="button"
                    onClick={() => copyText(item.url)}
                    className="shrink-0 rounded p-1 text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
                    title="Copy URL"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
