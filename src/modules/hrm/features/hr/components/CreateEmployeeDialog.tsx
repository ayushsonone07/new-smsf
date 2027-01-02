import { useEffect, useMemo, useState, type FormEvent } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";

import { useAuth } from "@features/auth";
import { useToast } from "@shared/components/feedback";
import { DatePicker, Dialog } from "@shared/components/ui";
import { getApiErrorMessage } from "@shared/lib";

import { useDepartments, useDesignations } from "../hooks";
import { hrService } from "../services";

import { Select } from "@hrm/components/ui/select";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { AlternateLaptopListInput } from "./AlternateLaptopListInput";

import type { Candidate, CreateEmployeeInput, EmploymentType, UserRole } from "../types";

interface CreateEmployeeDialogProps {
  candidate?: Candidate | null;
  open?: boolean | undefined;
  onClose: () => void;
  onCreated: (employeeId: number) => void;
}

const ROLES: UserRole[] = ["employee", "manager", "hr", "sub_hr"];
const HR_CREATABLE_ROLES: UserRole[] = ["employee", "sub_hr", "manager"];
const SUB_HR_CREATABLE_ROLES: UserRole[] = ["employee"];
const EMPLOYMENT_TYPES: EmploymentType[] = ["full_time", "part_time", "contract", "intern"];
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const PHONE_RE = /^(\+?\d{1,3}[\s-]?)?\d{10}$/;

type Errors = Partial<Record<keyof CreateEmployeeInput, string>>;

export function CreateEmployeeDialog({ candidate = null, open, onClose, onCreated }: CreateEmployeeDialogProps) {
  const dialogOpen = open ?? Boolean(candidate);
  const { role: creatorRole, user: currentUser } = useAuth();
  const userScope = currentUser?.locationScope?.toUpperCase();
  const isBranchScopedHr =
    (creatorRole === "HR" || creatorRole === "SUB_HR") &&
    (userScope === "NOIDA" || userScope === "JABALPUR");
  const [values, setValues] = useState<CreateEmployeeInput>(() => ({
    ...emptyValues(candidate),
    workLocation: isBranchScopedHr ? userScope : candidate?.workLocation || "JABALPUR",
  }));
  const [errors, setErrors] = useState<Errors>({});
  const toast = useToast();
  const qc = useQueryClient();
  const departments = useDepartments(dialogOpen);
  const designations = useDesignations(dialogOpen);
  const managers = useQuery({
    queryKey: ["hr", "employees", "manager-options"],
    queryFn: hrService.listManagerEmployees,
    enabled: dialogOpen,
  });

  const departmentItems = departments.data ?? [];
  const designationItems = designations.data ?? [];
  const managerItems = managers.data ?? [];
  const creatableRoles = rolesForCreator(creatorRole);
  const filteredDesignations = values.departmentId
    ? designationItems.filter(
        (designation) =>
          designation.departmentId == null || designation.departmentId === values.departmentId,
      )
    : designationItems;

  const mutation = useMutation<number, Error, CreateEmployeeInput>({
    mutationFn: (input) => {
      if (candidate) return hrService.createEmployeeFromCandidate(candidate.id, input);
      return hrService.createEmployee(input);
    },
    onSuccess: async (employeeId) => {
      await qc.invalidateQueries({ queryKey: ["hr"] });
      toast.success("Employee created", "Send the onboarding form when ready.");
      onCreated(employeeId);
    },
    onError: (err) => {
      toast.error("Couldn't create employee", getApiErrorMessage(err));
    },
  });

  const isDirty = useMemo(
    () =>
      values.email !== (candidate?.email ?? "") ||
      values.name !== (candidate?.name ?? "") ||
      values.phone !== (candidate?.phone ?? "") ||
      values.employeeCode.length > 0 ||
      values.joiningDate.length > 0 ||
      values.departmentId > 0 ||
      Boolean(values.designationId) ||
      Boolean(values.managerId) ||
      Boolean(values.laptopSerialNumber) ||
      Boolean(values.alternateLaptopSerialNumbers) ||
      Boolean(values.laptopType) ||
      Boolean(values.isCompanySim) ||
      Boolean(values.companyPhoneNumber) ||
      Boolean(values.alternateCompanyPhoneNumbers) ||
      Boolean(values.isIdCard) ||
      Boolean(values.idCardNumber) ||
      Boolean(values.isVisitingCard) ||
      Boolean(values.visitingCardNumber),
    [candidate, values],
  );

  useEffect(() => {
    if (!dialogOpen) return;
    setValues({
      ...emptyValues(candidate),
      workLocation: isBranchScopedHr ? userScope : candidate?.workLocation || "JABALPUR",
    });
    setErrors({});
    mutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogOpen, candidate?.id, isBranchScopedHr, userScope]);

  useEffect(() => {
    if (!values.designationId || !values.departmentId) return;
    const selectedDesignation = designationItems.find((item) => item.id === values.designationId);
    if (
      selectedDesignation?.departmentId &&
      selectedDesignation.departmentId !== values.departmentId
    ) {
      update("designationId", null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values.departmentId, designationItems]);

  function update<K extends keyof CreateEmployeeInput>(key: K, value: CreateEmployeeInput[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed: CreateEmployeeInput = {
      ...values,
      email: values.email.trim(),
      name: values.name.trim(),
      phone: values.phone.trim(),
      alternatePhone: values.alternatePhone?.trim() || "",
      employeeCode: values.employeeCode.trim(),
      designationId: values.designationId || null,
      managerId: values.managerId || null,
      laptopSerialNumber: values.laptopSerialNumber?.trim() || "",
      alternateLaptopSerialNumbers: values.alternateLaptopSerialNumbers?.trim() || "",
      laptopType: values.laptopType?.trim() || "",
      isCompanySim: Boolean(values.isCompanySim),
      companyPhoneNumber: values.isCompanySim ? (values.companyPhoneNumber?.trim() || "") : "",
      alternateCompanyPhoneNumbers: values.isCompanySim ? (values.alternateCompanyPhoneNumbers?.trim() || "") : "",
      isIdCard: Boolean(values.isIdCard),
      idCardNumber: values.isIdCard ? (values.idCardNumber?.trim() || "") : "",
      isVisitingCard: Boolean(values.isVisitingCard),
      visitingCardNumber: values.isVisitingCard ? (values.visitingCardNumber?.trim() || "") : "",
    };
    const nextErrors = validate(trimmed);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    mutation.mutate(trimmed);
  }

  function close() {
    if (mutation.isPending) return;
    if (!isDirty || window.confirm("Discard the employee form changes?")) onClose();
  }

  return (
    <Dialog
      open={dialogOpen}
      onClose={close}
      title="Create employee"
      description={candidate ? "Create the employee record first, then send the onboarding form." : "Create an employee directly, then continue onboarding setup."}
      size="lg"
      headerActions={
        <RefreshButton
          onRefresh={() => Promise.all([departments.refetch(), designations.refetch(), managers.refetch()])}
          isRefreshing={departments.isFetching || designations.isFetching || managers.isFetching}
          label="departments, designations and managers"
        />
      }
    >
      <form onSubmit={submit} noValidate>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              id="emp-name"
              label="Full name"
              required
              error={errors.name}
              input={
                <input
                  id="emp-name"
                  value={values.name}
                  onChange={(e) => update("name", e.target.value)}
                  className={fieldClass(errors.name)}
                  disabled={mutation.isPending}
                />
              }
            />
            <Field
              id="emp-email"
              label="Email"
              required
              error={errors.email}
              input={
                <input
                  id="emp-email"
                  type="email"
                  value={values.email}
                  onChange={(e) => update("email", e.target.value)}
                  className={fieldClass(errors.email)}
                  disabled={mutation.isPending}
                />
              }
            />
            <Field
              id="emp-phone"
              label="Phone"
              required
              error={errors.phone}
              input={
                <input
                  id="emp-phone"
                  value={values.phone}
                  onChange={(e) => update("phone", e.target.value)}
                  placeholder="10-digit primary mobile number"
                  className={fieldClass(errors.phone)}
                  disabled={mutation.isPending}
                />
              }
            />
            <Field
              id="emp-alt-phone"
              label="Alternate phone(s)"
              error={errors.alternatePhone}
              input={
                <input
                  id="emp-alt-phone"
                  value={values.alternatePhone ?? ""}
                  onChange={(e) => update("alternatePhone", e.target.value)}
                  placeholder="e.g. 9876543210, 9123456789 (optional)"
                  className={fieldClass(errors.alternatePhone)}
                  disabled={mutation.isPending}
                />
              }
            />
            <Field
              id="emp-role"
              label="Role"
              required
              input={
                <Select
                  id="emp-role"
                  value={values.role}
                  onChange={(e) => update("role", e.target.value as UserRole)}
                  className={fieldClass()}
                  disabled={mutation.isPending}
                >
                  {creatableRoles.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </Select>
              }
            />
            <Field
              id="emp-code"
              label="Employee code"
              required
              error={errors.employeeCode}
              input={
                <input
                  id="emp-code"
                  value={values.employeeCode}
                  onChange={(e) => update("employeeCode", e.target.value)}
                  placeholder="EMP-1042"
                  className={fieldClass(errors.employeeCode)}
                  disabled={mutation.isPending}
                />
              }
            />
            <Field
              id="emp-joining"
              label="Joining date"
              required
              error={errors.joiningDate}
              input={
                <DatePicker
                  id="emp-joining"
                  value={values.joiningDate}
                  onChange={(value) => update("joiningDate", value)}
                  required
                  ariaLabel="Choose joining date"
                  buttonClassName={fieldClass(errors.joiningDate)}
                  disabled={mutation.isPending}
                />
              }
            />
            <Field
              id="emp-type"
              label="Employment type"
              required
              input={
                <Select
                  id="emp-type"
                  value={values.employmentType}
                  onChange={(e) => update("employmentType", e.target.value as EmploymentType)}
                  className={fieldClass()}
                  disabled={mutation.isPending}
                >
                  {EMPLOYMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type.replace("_", " ")}
                    </option>
                  ))}
                </Select>
              }
            />
            <Field
              id="emp-department"
              label="Department"
              required
              error={errors.departmentId}
              input={
                <Select
                  id="emp-department"
                  value={values.departmentId || ""}
                  onChange={(e) => {
                    update("departmentId", e.target.value ? Number(e.target.value) : 0);
                    update("designationId", null);
                  }}
                  className={`${fieldClass(errors.departmentId)}${refreshingClass(departments)}`}
                  disabled={mutation.isPending || departments.isLoading}
                >
                  <option value="">
                    {departments.isLoading ? "Loading departments..." : "Select department"}
                  </option>
                  {departmentItems.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </Select>
              }
            />
            <Field
              id="emp-designation"
              label="Designation"
              error={errors.designationId}
              input={
                <Select
                  id="emp-designation"
                  value={values.designationId || ""}
                  onChange={(e) =>
                    update("designationId", e.target.value ? Number(e.target.value) : null)
                  }
                  className={`${fieldClass(errors.designationId)}${refreshingClass(designations)}`}
                  disabled={mutation.isPending || designations.isLoading}
                >
                  <option value="">
                    {designations.isLoading ? "Loading designations..." : "No designation"}
                  </option>
                  {filteredDesignations.map((designation) => (
                    <option key={designation.id} value={designation.id}>
                      {designation.title}
                      {designation.departmentName ? ` - ${designation.departmentName}` : ""}
                    </option>
                  ))}
                </Select>
              }
            />
            <Field
              id="emp-manager"
              label="Manager"
              error={errors.managerId}
              input={
                <Select
                  id="emp-manager"
                  value={values.managerId || ""}
                  onChange={(e) =>
                    update("managerId", e.target.value ? Number(e.target.value) : null)
                  }
                  className={`${fieldClass(errors.managerId)}${refreshingClass(managers)}`}
                  disabled={mutation.isPending || managers.isLoading}
                >
                  <option value="">
                    {managers.isLoading ? "Loading managers..." : "No manager"}
                  </option>
                  {managerItems.map((manager) => (
                    <option key={manager.id} value={manager.id}>
                      {manager.name} ({manager.employeeCode})
                    </option>
                  ))}
                </Select>
              }
            />
            <Field
              id="emp-work-location"
              label="Office location"
              required
              input={
                <Select
                  id="emp-work-location"
                  value={isBranchScopedHr ? userScope : values.workLocation || "JABALPUR"}
                  onChange={(e) => update("workLocation", e.target.value)}
                  className={fieldClass()}
                  disabled={mutation.isPending || isBranchScopedHr}
                >
                  <option value="JABALPUR">Jabalpur</option>
                  <option value="NOIDA">Noida</option>
                </Select>
              }
            />
            <Field
              id="emp-laptop"
              label="Primary laptop serial number"
              input={
                <input
                  id="emp-laptop"
                  value={values.laptopSerialNumber || ""}
                  onChange={(e) => update("laptopSerialNumber", e.target.value)}
                  placeholder="e.g. LPT-982341 (optional)"
                  className={fieldClass()}
                  disabled={mutation.isPending}
                />
              }
            />
            <Field
              id="emp-laptop-type"
              label="Primary laptop type"
              input={
                <input
                  id="emp-laptop-type"
                  value={values.laptopType || ""}
                  onChange={(e) => update("laptopType", e.target.value)}
                  placeholder="e.g. Dell / MacBook / Lenovo (optional)"
                  className={fieldClass()}
                  disabled={mutation.isPending}
                />
              }
            />
            <div className="sm:col-span-2">
              <Field
                id="emp-laptop-alt"
                label="Alternate laptop(s) (Serial & Type)"
                input={
                  <AlternateLaptopListInput
                    value={values.alternateLaptopSerialNumbers || ""}
                    onChange={(next) => update("alternateLaptopSerialNumbers", next)}
                    disabled={mutation.isPending}
                  />
                }
              />
            </div>
            <Field
              id="emp-company-sim"
              label="Company SIM"
              input={
                <Select
                  id="emp-company-sim"
                  value={values.isCompanySim ? "yes" : "no"}
                  onChange={(e) => {
                    const isYes = e.target.value === "yes";
                    update("isCompanySim", isYes);
                    if (!isYes) {
                      update("companyPhoneNumber", "");
                      update("alternateCompanyPhoneNumbers", "");
                    }
                  }}
                  className={fieldClass()}
                  disabled={mutation.isPending}
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </Select>
              }
            />
            {values.isCompanySim ? (
              <>
                <Field
                  id="emp-company-phone"
                  label="Company mobile number"
                  required
                  error={errors.companyPhoneNumber}
                  input={
                    <input
                      id="emp-company-phone"
                      type="tel"
                      value={values.companyPhoneNumber || ""}
                      onChange={(e) => update("companyPhoneNumber", e.target.value)}
                      placeholder="e.g. +91 98765 43210"
                      className={fieldClass(errors.companyPhoneNumber)}
                      disabled={mutation.isPending}
                    />
                  }
                />
                <Field
                  id="emp-company-phone-alt"
                  label="Alternate company SIM(s)"
                  input={
                    <input
                      id="emp-company-phone-alt"
                      type="text"
                      value={values.alternateCompanyPhoneNumbers || ""}
                      onChange={(e) => update("alternateCompanyPhoneNumbers", e.target.value)}
                      placeholder="e.g. 9876543211, 9876543212 (optional)"
                      className={fieldClass()}
                      disabled={mutation.isPending}
                    />
                  }
                />
              </>
            ) : null}

            <Field
              id="emp-id-card"
              label="ID Card Issued"
              input={
                <Select
                  id="emp-id-card"
                  value={values.isIdCard ? "yes" : "no"}
                  onChange={(e) => {
                    const isYes = e.target.value === "yes";
                    update("isIdCard", isYes);
                    update("idCardNumber", "");
                  }}
                  className={fieldClass()}
                  disabled={mutation.isPending}
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </Select>
              }
            />

            <Field
              id="emp-visiting-card"
              label="Visiting Card Issued"
              input={
                <Select
                  id="emp-visiting-card"
                  value={values.isVisitingCard ? "yes" : "no"}
                  onChange={(e) => {
                    const isYes = e.target.value === "yes";
                    update("isVisitingCard", isYes);
                    update("visitingCardNumber", "");
                  }}
                  className={fieldClass()}
                  disabled={mutation.isPending}
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </Select>
              }
            />

          </div>

          {mutation.error ? (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{getApiErrorMessage(mutation.error)}</span>
            </p>
          ) : null}

          {departments.error ? (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>Could not load departments: {getApiErrorMessage(departments.error)}</span>
            </p>
          ) : null}

          {designations.error ? (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>Could not load designations: {getApiErrorMessage(designations.error)}</span>
            </p>
          ) : null}

          {managers.error ? (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>Could not load managers: {getApiErrorMessage(managers.error)}</span>
            </p>
          ) : null}
        </div>

        <footer className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4 pb-1">
          <button
            type="button"
            onClick={close}
            disabled={mutation.isPending}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
            {mutation.isPending ? "Creating..." : "Create employee"}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

function emptyValues(candidate: Candidate | null): CreateEmployeeInput {
  return {
    email: candidate?.email ?? "",
    name: candidate?.name ?? "",
    phone: candidate?.phone ?? "",
    alternatePhone: "",
    role: "employee",
    employeeCode: "",
    joiningDate: "",
    employmentType: "full_time",
    departmentId: 0,
    designationId: null,
    managerId: null,
    workLocation: candidate?.workLocation || "JABALPUR",
    laptopSerialNumber: "",
    alternateLaptopSerialNumbers: "",
    laptopType: "",
    isCompanySim: false,
    companyPhoneNumber: "",
    alternateCompanyPhoneNumbers: "",
    isIdCard: false,
    idCardNumber: "",
    isVisitingCard: false,
    visitingCardNumber: "",
  };
}

function rolesForCreator(creatorRole: string | null): UserRole[] {
  switch (creatorRole) {
    case "HR":
      return HR_CREATABLE_ROLES;
    case "SUB_HR":
      return SUB_HR_CREATABLE_ROLES;
    default:
      return ROLES;
  }
}

function validate(values: CreateEmployeeInput): Errors {
  const errors: Errors = {};
  if (!values.name) errors.name = "Name is required.";
  if (!values.email) errors.email = "Email is required.";
  else if (!EMAIL_RE.test(values.email)) errors.email = "Enter a valid email.";
  if (!values.phone) errors.phone = "Phone is required.";
  else if (!PHONE_RE.test(values.phone))
    errors.phone = "Enter a single 10-digit mobile number. Put extra numbers in Alternate phone(s).";
  if (values.alternatePhone && values.alternatePhone.length > 100)
    errors.alternatePhone = "Alternate phone(s) must be at most 100 characters.";
  if (!values.employeeCode) errors.employeeCode = "Employee code is required.";
  if (!values.joiningDate) errors.joiningDate = "Joining date is required.";
  if (!values.departmentId || values.departmentId < 1)
    errors.departmentId = "Department is required.";
  if (values.designationId != null && values.designationId < 1)
    errors.designationId = "Use a valid designation.";
  if (values.managerId != null && values.managerId < 1) errors.managerId = "Use a valid manager.";
  if (values.isCompanySim && !values.companyPhoneNumber?.trim()) {
    errors.companyPhoneNumber = "Company mobile number is required.";
  }
  return errors;
}

interface FieldProps {
  id: string;
  label: string;
  required?: boolean | undefined;
  error?: string | undefined;
  input: React.ReactNode;
}

function Field({ id, label, required, error, input }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
      </label>
      <div className="mt-1.5">{input}</div>
      {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}

/** Dims a lookup dropdown while its options are being re-fetched in the background. */
function refreshingClass(query: { isFetching: boolean; isLoading: boolean }): string {
  return query.isFetching && !query.isLoading ? " opacity-60" : "";
}

function fieldClass(error?: string): string {
  const base =
    "w-full rounded-lg border bg-white px-3 py-2 text-sm transition-colors focus:outline-none focus:ring-1 disabled:bg-slate-50 disabled:text-slate-400";
  const tone = error
    ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500"
    : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500";
  return `${base} ${tone}`;
}
