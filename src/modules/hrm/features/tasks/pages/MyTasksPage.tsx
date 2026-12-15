import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CalendarDays, CheckCircle2, ClipboardList, Clock3, Plus, UserRound } from "lucide-react";

import { useAuth } from "@features/auth";
import { useToast } from "@shared/components/feedback";
import { PageHeader } from "@shared/components/ui";
import { employeeDashboardKeys } from "@features/dashboard/hooks/useDashboardData";

import { taskService } from "../services";
import type { CreateEmployeeTaskInput, EmployeeTask, EmployeeTaskPriority, EmployeeTaskStatus } from "../types";

const taskKeys = { all: ["employee-tasks"] as const, list: (scope: string) => ["employee-tasks", scope] as const, assignees: ["employee-task-assignees"] as const };
const ASSIGNER_ROLES = new Set(["ADMIN", "HR", "HR_HEAD", "SUB_HR", "MANAGER"]);
const STATUS_LABEL: Record<EmployeeTaskStatus, string> = { TODO: "To do", IN_PROGRESS: "In progress", COMPLETED: "Completed" };
const PRIORITY_CLASS: Record<EmployeeTaskPriority, string> = {
  LOW: "border-slate-200 bg-slate-50 text-slate-600",
  MEDIUM: "border-blue-200 bg-blue-50 text-blue-700",
  HIGH: "border-amber-200 bg-amber-50 text-amber-700",
  URGENT: "border-rose-200 bg-rose-50 text-rose-700",
};

function formatDueDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function MyTasksPage() {
  const { role } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canAssign = !!role && ASSIGNER_ROLES.has(role);
  const [view, setView] = useState<"mine" | "assigned">(role === "ADMIN" ? "assigned" : "mine");
  const [statusFilter, setStatusFilter] = useState<"ALL" | EmployeeTaskStatus>("ALL");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<EmployeeTaskPriority>("MEDIUM");

  const tasksQuery = useQuery({
    queryKey: taskKeys.list(view),
    queryFn: () => taskService.list(view),
    enabled: view === "mine" || canAssign,
  });
  const assigneesQuery = useQuery({ queryKey: taskKeys.assignees, queryFn: taskService.assignees, enabled: canAssign });
  const tasks = tasksQuery.data ?? [];
  const visibleTasks = useMemo(
    () => tasks.filter((task) => statusFilter === "ALL" || task.status === statusFilter),
    [tasks, statusFilter],
  );

  const createTask = useMutation({
    mutationFn: (input: CreateEmployeeTaskInput) => taskService.create(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
      setTitle(""); setDescription(""); setAssigneeId(""); setDueDate(""); setPriority("MEDIUM"); setShowForm(false);
      toast.success("Task assigned.");
    },
    onError: () => toast.error("Could not assign this task. Please try again."),
  });
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: EmployeeTaskStatus }) => taskService.updateStatus(id, status),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
        queryClient.invalidateQueries({ queryKey: employeeDashboardKeys.data }),
      ]);
      toast.success("Task status updated.");
    },
    onError: () => toast.error("Could not update the task status."),
  });

  function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !assigneeId) return;
    createTask.mutate({ title: title.trim(), description: description.trim() || undefined, assigneeId: Number(assigneeId), dueDate: dueDate || undefined, priority });
  }

  return (
    <div className="space-y-5">
      <PageHeader title={role === "ADMIN" ? "Tasks" : "My Tasks"} description={role === "ADMIN" ? "Assign work and track tasks assigned by you." : "Track your work and keep assignments moving."} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Task lists">
          {role !== "ADMIN" && (          <button type="button" role="tab" aria-selected={view === "mine"} onClick={() => setView("mine")} className={`rounded-xl border px-4 py-2 text-sm font-semibold ${view === "mine" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}>
            My tasks <span className="ml-1 opacity-75">({tasksQuery.data?.filter((task) => task.status !== "COMPLETED").length ?? 0})</span>
          </button>) }
          {canAssign && <button type="button" role="tab" aria-selected={view === "assigned"} onClick={() => setView("assigned")} className={`rounded-xl border px-4 py-2 text-sm font-semibold ${view === "assigned" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}>
            Assigned by me
          </button>}
        </div>
        {canAssign && <button type="button" onClick={() => setShowForm((value) => !value)} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:brightness-110">
          <Plus size={17} /> Assign task
        </button>}
      </div>

      {showForm && canAssign && <form onSubmit={submitTask} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-base font-bold text-foreground">New task</h2><p className="mt-1 text-xs text-muted-foreground">Managers can assign tasks to their direct reports.</p></div><ClipboardList className="text-primary" size={20} /></div>
        {assigneesQuery.isError ? <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">Could not load assignable employees. Refresh the page and try again.</div> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium text-foreground">Task title
            <input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Prepare monthly report" className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
          <label className="space-y-1.5 text-sm font-medium text-foreground">Assign to
            <select required value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} disabled={assigneesQuery.isLoading} className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30">
              <option value="">{assigneesQuery.isLoading ? "Loading employees..." : "Select an employee"}</option>
              {(assigneesQuery.data ?? []).map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.employeeCode}{employee.departmentName ? ` · ${employee.departmentName}` : ""}</option>)}
            </select>
          </label>
          <label className="space-y-1.5 text-sm font-medium text-foreground md:col-span-2">Description
            <textarea maxLength={2000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Add instructions or context (optional)" className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
          <label className="space-y-1.5 text-sm font-medium text-foreground">Due date
            <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
          <label className="space-y-1.5 text-sm font-medium text-foreground">Priority
            <select value={priority} onChange={(event) => setPriority(event.target.value as EmployeeTaskPriority)} className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30">
              <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted">Cancel</button>
          <button type="submit" disabled={createTask.isPending || assigneesQuery.isLoading || !assigneesQuery.data?.length} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{createTask.isPending ? "Assigning..." : "Assign task"}</button>
        </div>
      </form>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground"><ClipboardList size={17} className="text-primary" />{view === "mine" ? "Tasks assigned to you" : "Tasks you assigned"}</div>
        <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">Status
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "ALL" | EmployeeTaskStatus)} className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground">
            <option value="ALL">All tasks</option><option value="TODO">To do</option><option value="IN_PROGRESS">In progress</option><option value="COMPLETED">Completed</option>
          </select>
        </label>
      </div>

      {tasksQuery.isLoading ? <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">Loading tasks...</div>
        : tasksQuery.isError ? <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700">Could not load tasks. Please try again.</div>
        : visibleTasks.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center"><div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><CheckCircle2 size={21} /></div><h2 className="font-semibold text-foreground">No tasks here yet</h2><p className="mt-1 text-sm text-muted-foreground">{view === "mine" ? "Tasks assigned to you will appear here." : "Tasks you assign to employees will appear here."}</p></div>
        : <div className="grid gap-3">{visibleTasks.map((task) => <TaskCard key={task.id} task={task} view={view} onStatusChange={(status) => updateStatus.mutate({ id: task.id, status })} isUpdating={updateStatus.isPending} />)}</div>}
    </div>
  );
}

function TaskCard({ task, view, onStatusChange, isUpdating }: { task: EmployeeTask; view: "mine" | "assigned"; onStatusChange: (status: EmployeeTaskStatus) => void; isUpdating: boolean }) {
  const overdue = task.status !== "COMPLETED" && !!task.dueDate && task.dueDate < new Date().toISOString().slice(0, 10);
  const statusIcon = task.status === "COMPLETED" ? <CheckCircle2 size={15} /> : overdue ? <AlertCircle size={15} /> : <Clock3 size={15} />;
  return <article className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold text-foreground">{task.title}</h3><span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${PRIORITY_CLASS[task.priority]}`}>{task.priority}</span></div>
        {task.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{task.description}</p>}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><UserRound size={14} />{view === "mine" ? `Assigned by ${task.assignedByName}` : `Assigned to ${task.assigneeName}`}{view === "assigned" && task.assigneeEmployeeCode ? ` · ${task.assigneeEmployeeCode}` : ""}</span>
          {task.departmentName && <span>{task.departmentName}</span>}
          {task.dueDate && <span className={`inline-flex items-center gap-1.5 ${overdue ? "font-semibold text-rose-600" : ""}`}><CalendarDays size={14} />{overdue ? "Overdue · " : "Due "}{formatDueDate(task.dueDate)}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${task.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : overdue ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-700"}`}>{statusIcon}{STATUS_LABEL[task.status]}</span>
        <select aria-label={`Update status for ${task.title}`} disabled={isUpdating} value={task.status} onChange={(event) => onStatusChange(event.target.value as EmployeeTaskStatus)} className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-semibold text-foreground disabled:opacity-50">
          <option value="TODO">To do</option><option value="IN_PROGRESS">In progress</option><option value="COMPLETED">Completed</option>
        </select>
      </div>
    </div>
  </article>;
}