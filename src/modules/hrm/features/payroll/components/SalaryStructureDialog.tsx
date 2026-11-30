import { useEffect, useState, type FormEvent } from "react";

import { FileSpreadsheet, Loader2, Plus, X } from "lucide-react";

import { useToast } from "@shared/components/feedback";
import { Dialog } from "@shared/components/ui";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { getApiErrorMessage } from "@shared/lib";

import { cn } from "@hrm/lib/utils";
import type { EmploymentType, EmployeeLookupItem } from "@features/hr";

import { useSalaryStructure, useSaveSalaryStructure } from "../hooks";
import { formatMoney } from "../lib/payrollFormat";

import { EmployeeSelect } from "./EmployeeSelect";

interface SalaryStructureDialogProps {
  open: boolean;
  onClose: () => void;
  initialEmployeeId?: number | "";
  onOpenBulkImport?: () => void;
}

interface ComponentField {
  key: "basicSalary" | "hra" | "specialAllowance" | "otherAllowance" | "incentive" | "cra";
  label: string;
  hint?: string;
  optional?: boolean;
}

const EMPLOYMENT_TYPES: { value: "full_time" | "intern"; label: string }[] = [
  { value: "full_time", label: "Full-Time" },
  { value: "intern", label: "Intern" },
];

const FIELDS: ComponentField[] = [
  { key: "basicSalary", label: "Basic Salary", hint: "60% of Fixed Salary" },
  { key: "hra", label: "HRA", hint: "24% of Fixed Salary" },
  { key: "specialAllowance", label: "Special Allowance", hint: "10% of Fixed Salary" },
  { key: "otherAllowance", label: "Other Allowance", hint: "6% of Fixed Salary" },
  { key: "incentive", label: "Incentive", optional: true, hint: "Optional performance incentive" },
  { key: "cra", label: "CRA", optional: true, hint: "Optional CRA allowance" },
];

export function SalaryStructureDialog({
  open,
  onClose,
  initialEmployeeId = "",
  onOpenBulkImport,
}: SalaryStructureDialogProps) {
  const [employmentType, setEmploymentType] = useState<"full_time" | "intern">("full_time");
  const [employeeId, setEmployeeId] = useState<number | "">(initialEmployeeId);
  const [fixedSalary, setFixedSalary] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [pfEnabled, setPfEnabled] = useState(true);
  const [esiEnabled, setEsiEnabled] = useState(true);
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [customEarnings, setCustomEarnings] = useState<{ description: string; amount: string }[]>([]);
  const [customDeductions, setCustomDeductions] = useState<{ description: string; amount: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const structureQuery = useSalaryStructure(employeeId === "" ? 0 : employeeId);
  const { data: structure, isLoading } = structureQuery;
  // When a refresh returns a changed structure, the effect below re-seeds the form from it;
  // an unchanged structure keeps the same reference, so unsaved edits are not discarded.
  const structureRefreshing = structureQuery.isFetching && !isLoading;
  const save = useSaveSalaryStructure();
  const toast = useToast();

  const isFullTime = employmentType === "full_time";
  const isIntern = employmentType === "intern";

  useEffect(() => {
    if (initialEmployeeId !== "") setEmployeeId(initialEmployeeId);
  }, [initialEmployeeId, open]);

  useEffect(() => {
    if (structure) {
      if (structure.stipend != null && Number(structure.stipend) > 0) {
        setEmploymentType("intern");
      }
      setFixedSalary(
        structure.fixedSalary != null && Number(structure.fixedSalary) > 0
          ? String(structure.fixedSalary)
          : ""
      );
      setValues({
        stipend: String(structure.stipend ?? structure.fixedSalary ?? 0),
        basicSalary: String(structure.basicSalary ?? 0),
        hra: String(structure.hra ?? 0),
        specialAllowance: String(structure.specialAllowance ?? 0),
        otherAllowance: String(structure.otherAllowance ?? 0),
        incentive: structure.incentive != null && Number(structure.incentive) > 0 ? String(structure.incentive) : "",
        cra: structure.cra != null && Number(structure.cra) > 0 ? String(structure.cra) : "",
      });
      setPfEnabled(structure.pfEnabled);
      setEsiEnabled(structure.esiEnabled);
      setEffectiveFrom(structure.effectiveFrom ?? new Date().toISOString().slice(0, 10));
      setCustomEarnings(
        (structure.customEarnings ?? []).map((item) => ({
          description: item.description ?? "",
          amount: String(item.amount ?? "0"),
        })),
      );
      setCustomDeductions(
        (structure.customDeductions ?? []).map((item) => ({
          description: item.description ?? "",
          amount: String(item.amount ?? "0"),
        })),
      );
    } else if (employeeId === "") {
      setFixedSalary("");
      setValues({});
      setCustomEarnings([]);
      setCustomDeductions([]);
    }
  }, [structure, employeeId]);

  function handleEmploymentTypeChange(type: "full_time" | "intern") {
    setEmploymentType(type);
    setEmployeeId("");
    setFixedSalary("");
    setValues({});
    setCustomEarnings([]);
    setCustomDeductions([]);
    setErrors({});
  }

  function handleEmployeeChange(id: number, emp?: EmployeeLookupItem) {
    setEmployeeId(id);
    if (emp?.employmentType === "intern") {
      setEmploymentType("intern");
    } else {
      setEmploymentType("full_time");
    }
  }

  function handleFixedSalaryChange(val: string) {
    setFixedSalary(val);
    const num = parseFloat(val);
    if (!isNaN(num) && num >= 0) {
      setValues((prev) => ({
        ...prev,
        basicSalary: (num * 0.60).toFixed(2),
        hra: (num * 0.24).toFixed(2),
        specialAllowance: (num * 0.10).toFixed(2),
        otherAllowance: (num * 0.06).toFixed(2),
      }));
    }
  }

  const customEarningsTotal = customEarnings.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const customDeductionsTotal = customDeductions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const baseGross = isFullTime
    ? FIELDS.reduce((sum, field) => sum + (Number(values[field.key]) || 0), 0)
    : (Number(values.stipend) || 0) + (Number(values.incentive) || 0) + (Number(values.cra) || 0);
  const gross = baseGross + customEarningsTotal;
  const netEstimate = Math.max(0, gross - customDeductionsTotal);

  const disabled = save.isPending || isLoading;

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (employeeId === "") errs.employeeId = "Select an employee.";

    if (isFullTime) {
      for (const field of FIELDS) {
        if (field.optional && (!values[field.key] || values[field.key].trim() === "")) {
          continue;
        }
        const num = Number(values[field.key]);
        if (!values[field.key] || Number.isNaN(num) || num < 0) {
          errs[field.key] = "Enter a valid amount (0 or more).";
        }
      }
    } else {
      const stipendNum = Number(values.stipend);
      if (!values.stipend || Number.isNaN(stipendNum) || stipendNum < 0) {
        errs.stipend = isIntern ? "Enter a valid monthly stipend." : "Enter a valid monthly amount.";
      }
      if (values.incentive && values.incentive.trim() !== "") {
        const incNum = Number(values.incentive);
        if (Number.isNaN(incNum) || incNum < 0) {
          errs.incentive = "Enter a valid incentive amount.";
        }
      }
      if (values.cra && values.cra.trim() !== "") {
        const craNum = Number(values.cra);
        if (Number.isNaN(craNum) || craNum < 0) {
          errs.cra = "Enter a valid CRA amount.";
        }
      }
    }

    if (!effectiveFrom) errs.effectiveFrom = "Effective date is required.";

    for (const [idx, item] of customEarnings.entries()) {
      const hasDesc = item.description.trim() !== "";
      const num = Number(item.amount);
      if (hasDesc && (item.amount === "" || Number.isNaN(num) || num < 0)) {
        errs[`customEarning_${idx}`] = "Enter a valid non-negative amount.";
      } else if (!hasDesc && item.amount !== "" && num > 0) {
        errs[`customEarning_${idx}`] = "Description is required.";
      }
    }
    for (const [idx, item] of customDeductions.entries()) {
      const hasDesc = item.description.trim() !== "";
      const num = Number(item.amount);
      if (hasDesc && (item.amount === "" || Number.isNaN(num) || num < 0)) {
        errs[`customDeduction_${idx}`] = "Enter a valid non-negative amount.";
      } else if (!hasDesc && item.amount !== "" && num > 0) {
        errs[`customDeduction_${idx}`] = "Description is required.";
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    const sanitizedEarnings = customEarnings
      .filter((item) => item.description.trim() !== "")
      .map((item) => ({
        description: item.description.trim(),
        amount: item.amount.trim() !== "" ? item.amount : "0",
      }));
    const sanitizedDeductions = customDeductions
      .filter((item) => item.description.trim() !== "")
      .map((item) => ({
        description: item.description.trim(),
        amount: item.amount.trim() !== "" ? item.amount : "0",
      }));

    const payloadInput = isFullTime
      ? {
          employeeId: employeeId as number,
          fixedSalary: fixedSalary && fixedSalary.trim() !== "" ? fixedSalary : "0",
          stipend: "0",
          basicSalary: values.basicSalary ?? "0",
          hra: values.hra ?? "0",
          specialAllowance: values.specialAllowance ?? "0",
          otherAllowance: values.otherAllowance ?? "0",
          incentive: values.incentive && values.incentive.trim() !== "" ? values.incentive : "0",
          cra: values.cra && values.cra.trim() !== "" ? values.cra : "0",
          pfEnabled,
          esiEnabled,
          effectiveFrom,
          customEarnings: sanitizedEarnings,
          customDeductions: sanitizedDeductions,
        }
      : {
          employeeId: employeeId as number,
          fixedSalary: values.stipend ?? "0",
          stipend: values.stipend ?? "0",
          basicSalary: "0",
          hra: "0",
          specialAllowance: "0",
          otherAllowance: "0",
          incentive: values.incentive && values.incentive.trim() !== "" ? values.incentive : "0",
          cra: values.cra && values.cra.trim() !== "" ? values.cra : "0",
          pfEnabled: false,
          esiEnabled: false,
          effectiveFrom,
          customEarnings: sanitizedEarnings,
          customDeductions: sanitizedDeductions,
        };

    save.mutate(
      {
        employeeId: employeeId as number,
        input: payloadInput,
      },
      {
        onSuccess: () => {
          toast.success(structure ? "Salary structure updated." : "Salary structure created.");
          onClose();
        },
        onError: (err) => {
          toast.error(getApiErrorMessage(err, "Failed to save salary structure."));
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Salary Structure"
      size="md"
      headerActions={
        employeeId !== "" ? (
          <RefreshButton
            onRefresh={() => structureQuery.refetch()}
            isRefreshing={structureQuery.isFetching}
            label="salary structure"
          />
        ) : undefined
      }
    >
      <form
        onSubmit={handleSubmit}
        className={`space-y-5 p-6 transition-opacity ${structureRefreshing ? "pointer-events-none opacity-60" : ""}`}
        aria-busy={structureRefreshing}
      >
        {onOpenBulkImport ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-foreground">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Need to set salaries for 1000+ employees?</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBulkImport();
              }}
              className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400 shrink-0 ml-2 cursor-pointer"
            >
              Bulk Excel Import →
            </button>
          </div>
        ) : null}

        {/* Employment Type - Single Start Line */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Employment Type <span className="text-danger">*</span>
          </label>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface-muted p-1">
            {EMPLOYMENT_TYPES.map((type) => {
              const isSelected = employmentType === type.value;
              return (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => handleEmploymentTypeChange(type.value)}
                  disabled={disabled}
                  className={cn(
                    "rounded-lg px-2.5 py-2 text-center text-xs font-semibold transition-all",
                    isSelected
                      ? "bg-surface-elevated text-primary shadow-sm ring-1 ring-border"
                      : "text-muted-foreground hover:bg-surface-elevated/50 hover:text-foreground",
                  )}
                >
                  {type.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Employee Selection */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="structure-employee" className="block text-sm font-semibold text-foreground">
              Employee <span className="text-danger">*</span>
            </label>
            <span className="text-xs text-muted-foreground">
              Showing: <span className="font-semibold text-primary">{EMPLOYMENT_TYPES.find((t) => t.value === employmentType)?.label}</span>
            </span>
          </div>
          <EmployeeSelect
            value={employeeId}
            onChange={handleEmployeeChange}
            disabled={disabled}
            employmentType={employmentType}
            placeholder={`Select ${EMPLOYMENT_TYPES.find((t) => t.value === employmentType)?.label} employee`}
          />
          {errors.employeeId ? (
            <p className="mt-1 text-xs text-danger">{errors.employeeId}</p>
          ) : null}
          {structure && !isLoading ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Editing the existing structure (id {structure.id}, effective{" "}
              {structure.effectiveFrom ?? "-"}). Updating preserves historical payrolls.
            </p>
          ) : null}
        </div>

        {isLoading && employeeId !== "" ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading current structure…
          </div>
        ) : null}

        {/* Full-Time: Fixed Salary & Breakdown */}
        {isFullTime ? (
          <>
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="payroll-fixedSalary" className="block text-sm font-semibold text-foreground">
                  Fixed Salary (Monthly)
                </label>
                <span className="text-xs font-medium text-primary">Auto-calculates breakdown</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Entering fixed salary automatically calculates: 60% Basic, 24% HRA, 10% Special Allowance, 6% Other Allowance. You can still adjust individual fields below.
              </p>
              <div className="relative pt-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">₹</span>
                <input
                  id="payroll-fixedSalary"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={fixedSalary}
                  onChange={(e) => handleFixedSalaryChange(e.target.value)}
                  disabled={disabled}
                  placeholder="0.00"
                  className="block w-full rounded-xl border border-border bg-surface-elevated pl-8 pr-4 py-2.5 text-sm font-semibold text-foreground shadow transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {FIELDS.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`payroll-${field.key}`}
                    className="mb-1.5 block text-sm font-semibold text-foreground"
                  >
                    {field.label} {!field.optional ? <span className="text-danger">*</span> : <span className="text-xs font-normal text-muted-foreground ml-1">(Optional)</span>}
                  </label>
                  <input
                    id={`payroll-${field.key}`}
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={values[field.key] ?? ""}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    disabled={disabled}
                    placeholder="0.00"
                    className="block w-full rounded-xl border border-border bg-surface-elevated px-4 py-2.5 text-sm text-foreground shadow transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                  />
                  {field.hint ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">{field.hint}</p>
                  ) : null}
                  {errors[field.key] ? (
                    <p className="mt-1 text-xs text-danger">{errors[field.key]}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </>
        ) : (
          /* Intern / Part-Time / Contract: Simple Stipend / Fixed Amount + Incentive */
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="payroll-stipend" className="block text-sm font-semibold text-foreground">
                  {isIntern ? "Monthly Stipend" : "Monthly Fixed Pay"} <span className="text-danger">*</span>
                </label>
                <span className="text-xs font-medium text-primary">Direct payout</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {isIntern
                  ? "Consolidated monthly internship stipend amount (no allowance breakdown)."
                  : "Consolidated monthly pay or retainer fee."}
              </p>
              <div className="relative pt-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">₹</span>
                <input
                  id="payroll-stipend"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={values.stipend ?? ""}
                  onChange={(e) => setValues((prev) => ({ ...prev, stipend: e.target.value }))}
                  disabled={disabled}
                  placeholder="0.00"
                  className="block w-full rounded-xl border border-border bg-surface-elevated pl-8 pr-4 py-2.5 text-sm font-semibold text-foreground shadow transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>
              {errors.stipend ? <p className="mt-1 text-xs text-danger">{errors.stipend}</p> : null}
            </div>

            <div>
              <label htmlFor="payroll-incentive-simple" className="mb-1.5 block text-sm font-semibold text-foreground">
                Incentive <span className="text-xs font-normal text-muted-foreground ml-1">(Optional)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">₹</span>
                <input
                  id="payroll-incentive-simple"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={values.incentive ?? ""}
                  onChange={(e) => setValues((prev) => ({ ...prev, incentive: e.target.value }))}
                  disabled={disabled}
                  placeholder="0.00"
                  className="block w-full rounded-xl border border-border bg-surface-elevated pl-8 pr-4 py-2.5 text-sm text-foreground shadow transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Optional performance or milestone incentive
              </p>
              {errors.incentive ? <p className="mt-1 text-xs text-danger">{errors.incentive}</p> : null}
            </div>

            <div>
              <label htmlFor="payroll-cra-simple" className="mb-1.5 block text-sm font-semibold text-foreground">
                CRA <span className="text-xs font-normal text-muted-foreground ml-1">(Optional)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">₹</span>
                <input
                  id="payroll-cra-simple"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={values.cra ?? ""}
                  onChange={(e) => setValues((prev) => ({ ...prev, cra: e.target.value }))}
                  disabled={disabled}
                  placeholder="0.00"
                  className="block w-full rounded-xl border border-border bg-surface-elevated pl-8 pr-4 py-2.5 text-sm text-foreground shadow transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Optional CRA allowance
              </p>
              {errors.cra ? <p className="mt-1 text-xs text-danger">{errors.cra}</p> : null}
            </div>
          </div>
        )}

        {/* Additional Earnings & Deductions Items */}
        <CustomItemsSection
          title="Additional Earnings"
          addLabel="Add Earnings Item"
          placeholder="e.g. Travel Allowance / Bonus"
          items={customEarnings}
          onChange={setCustomEarnings}
          errorPrefix="customEarning"
          errors={errors}
          disabled={disabled}
        />

        <CustomItemsSection
          title="Deductions"
          addLabel="Add Deductions Item"
          placeholder="e.g. Income Tax / Loan EMI"
          items={customDeductions}
          onChange={setCustomDeductions}
          errorPrefix="customDeduction"
          errors={errors}
          disabled={disabled}
        />

        {/* Monthly Total Display */}
        <div className="rounded-xl bg-surface-muted px-4 py-3 text-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-medium text-foreground">
              {isIntern ? "Monthly Stipend: " : "Monthly Gross: "}
            </span>
            <span className="font-bold text-foreground">₹ {formatMoney(gross.toFixed(2))}</span>
          </div>
          {customDeductionsTotal > 0 ? (
            <>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Custom Deductions:</span>
                <span>- ₹ {formatMoney(customDeductionsTotal.toFixed(2))}</span>
              </div>
              <div className="flex items-center justify-between border-t border-border/60 pt-1">
                <span className="font-semibold text-foreground">Estimated Net:</span>
                <span className="font-bold text-primary">₹ {formatMoney(netEstimate.toFixed(2))}</span>
              </div>
            </>
          ) : null}
        </div>

        <div>
          <label htmlFor="structure-effective" className="mb-1.5 block text-sm font-semibold text-foreground">
            Effective From <span className="text-danger">*</span>
          </label>
          <input
            id="structure-effective"
            type="date"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
            disabled={disabled}
            className="block w-full rounded-xl border border-border bg-surface-elevated px-4 py-2.5 text-sm text-foreground shadow transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
          />
          {errors.effectiveFrom ? (
            <p className="mt-1 text-xs text-danger">{errors.effectiveFrom}</p>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-60"
          >
            Close
          </button>
          <button
            type="submit"
            disabled={disabled}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow transition-all hover:brightness-110 disabled:opacity-60"
          >
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save Structure
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface CustomItemsSectionProps {
  title: string;
  addLabel: string;
  placeholder: string;
  items: { description: string; amount: string }[];
  onChange: (next: { description: string; amount: string }[]) => void;
  errorPrefix: string;
  errors: Record<string, string>;
  disabled: boolean;
}

function CustomItemsSection({
  title,
  addLabel,
  placeholder,
  items,
  onChange,
  errorPrefix,
  errors,
  disabled,
}: CustomItemsSectionProps) {
  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-surface-muted/30 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...items, { description: "", amount: "" }])}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-all hover:brightness-110 disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" />
          {addLabel}
        </button>
      </div>

      {items.length > 0 ? (
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_140px_36px] gap-2 text-xs font-medium text-muted-foreground">
            <span>Description</span>
            <span>Amount</span>
            <span />
          </div>
          {items.map((item, idx) => (
            <div key={idx} className="space-y-1">
              <div className="grid grid-cols-[1fr_140px_36px] items-center gap-2">
                <input
                  type="text"
                  value={item.description}
                  onChange={(e) => {
                    const next = items.map((row, i) =>
                      i === idx ? { ...row, description: e.target.value } : row,
                    );
                    onChange(next);
                  }}
                  disabled={disabled}
                  placeholder={placeholder}
                  className="block w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={item.amount}
                    onChange={(e) => {
                      const next = items.map((row, i) =>
                        i === idx ? { ...row, amount: e.target.value } : row,
                      );
                      onChange(next);
                    }}
                    disabled={disabled}
                    placeholder="0.00"
                    className="block w-full rounded-xl border border-border bg-surface-elevated pl-7 pr-2.5 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                  />
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(items.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${title} item ${idx + 1}`}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 transition-colors hover:bg-rose-500/20 disabled:opacity-60 dark:text-rose-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {errors[`${errorPrefix}_${idx}`] ? (
                <p className="text-xs text-danger">{errors[`${errorPrefix}_${idx}`]}</p>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No custom {title.toLowerCase()} added. Click &ldquo;{addLabel}&rdquo; to add one.
        </p>
      )}
    </div>
  );
}