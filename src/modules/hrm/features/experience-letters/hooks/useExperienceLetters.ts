import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { experienceLettersService } from "../services";
import type {
  ExperienceLetterInput,
  ExperienceLetterListParams,
  ExperienceLetterStatus,
} from "../types";

export const experienceLettersQueryKeys = {
  all: ["experience-letters"] as const,
  list: (params: ExperienceLetterListParams) => ["experience-letters", "list", params] as const,
  summary: ["experience-letters", "summary"] as const,
  my: ["experience-letters", "my"] as const,
};

export function useExperienceLetters(params: ExperienceLetterListParams, enabled = true) {
  return useQuery({
    queryKey: experienceLettersQueryKeys.list(params),
    queryFn: () => experienceLettersService.list(params),
    enabled,
  });
}

export function useExperienceLetterSummary(enabled = true) {
  return useQuery({
    queryKey: experienceLettersQueryKeys.summary,
    queryFn: () => experienceLettersService.summary(),
    enabled,
  });
}

export function useMyExperienceLetters(enabled = true) {
  return useQuery({
    queryKey: experienceLettersQueryKeys.my,
    queryFn: () => experienceLettersService.myLetters(),
    enabled,
  });
}

export function useCreateExperienceLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ExperienceLetterInput) => experienceLettersService.create(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: experienceLettersQueryKeys.all });
    },
  });
}

export function useUpdateExperienceLetterStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: ExperienceLetterStatus }) =>
      experienceLettersService.updateStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: experienceLettersQueryKeys.all });
    },
  });
}

export function useSendExperienceLetterEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => experienceLettersService.sendEmail(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: experienceLettersQueryKeys.all });
    },
  });
}

export function useDeleteExperienceLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => experienceLettersService.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: experienceLettersQueryKeys.all });
    },
  });
}
