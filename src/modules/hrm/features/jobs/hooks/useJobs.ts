import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { jobsService } from "../services";
import type {
  JobApplicationListParams,
  JobApplicationStatus,
  JobPostingInput,
  JobPostingListParams,
  JobPostingStatus,
} from "../types";

export const jobKeys = {
  all: ["jobs"] as const,
  list: (params: JobPostingListParams) => ["jobs", "list", params] as const,
  summary: ["jobs", "summary"] as const,
  applications: (params: JobApplicationListParams) => ["jobs", "applications", params] as const,
};

export function useJobs(params: JobPostingListParams) {
  return useQuery({
    queryKey: jobKeys.list(params),
    queryFn: () => jobsService.list(params),
  });
}

export function useJobSummary() {
  return useQuery({
    queryKey: jobKeys.summary,
    queryFn: () => jobsService.summary(),
  });
}

export function useJobApplications(params: JobApplicationListParams, enabled = true) {
  return useQuery({
    queryKey: jobKeys.applications(params),
    queryFn: () => jobsService.listApplications(params),
    enabled,
  });
}

export function useCreateJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: JobPostingInput) => jobsService.create(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useUpdateJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: JobPostingInput }) =>
      jobsService.update(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useUpdateJobStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: JobPostingStatus }) =>
      jobsService.updateStatus(id, status),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useDeleteJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => jobsService.delete(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useUpdateApplicationStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      applicationId,
      status,
      hrNotes,
      rating,
    }: {
      applicationId: number;
      status: JobApplicationStatus;
      hrNotes?: string;
      rating?: number | null;
    }) => jobsService.updateApplicationStatus(applicationId, status, hrNotes, rating),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useMoveApplicationToCandidates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (applicationId: number) => jobsService.moveToCandidates(applicationId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}
