/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/hooks/useSmallTrees.js
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.1-PHASE15-HARDENED
 * DESCRIPTION : Custom hooks TanStack Query cho phân hệ Small Trees.
 *               Bảo toàn 100% hooks cũ và bổ sung các hooks mới cho Phase 1.5.
 * CHANGELOGS  :
 * - 2026-11-26T08:00:00+07:00 | v1.0.0-FE02 | Khởi tạo hooks FE-02.
 * - 2026-11-27T09:52:00+07:00 | v1.5.0-PHASE15 | Bổ sung hooks CRUD bản nháp NHAP & Cửa 1.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED | Đồng bộ gói bàn giao v2.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  listSmallTrees,
  listPending,
  getSmallTreeById,
  createSmallTree,
  updateSmallTree,
  deleteSmallTree,
  verifySmallTreeGate1,
  mergeSmallTree,
  cancelSmallTree,
  updateSmallTreeStatus,
} from '../api/smallTreesApi';

export function useSmallTreesList(params, options = {}) {
  return useQuery({
    queryKey: ['small-trees', params?.tenant_id, params?.status],
    queryFn: () => listSmallTrees(params),
    enabled: Boolean(params?.tenant_id),
    ...options,
  });
}

export function usePendingSmallTrees(params, options = {}) {
  return useQuery({
    queryKey: ['small-trees-pending', params?.tenant_id],
    queryFn: () => listPending(params),
    enabled: Boolean(params?.tenant_id),
    ...options,
  });
}

export function useSmallTreeById(id, options = {}) {
  return useQuery({
    queryKey: ['small-tree', id],
    queryFn: () => getSmallTreeById(id),
    enabled: Boolean(id),
    ...options,
  });
}

export function useCreateSmallTree() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSmallTree,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['small-trees'] });
      queryClient.invalidateQueries({ queryKey: ['small-trees-pending'] });
    },
  });
}

export function useUpdateSmallTree() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => updateSmallTree(id, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['small-trees'] });
      queryClient.invalidateQueries({ queryKey: ['small-trees-pending'] });
      if (variables?.id) {
        queryClient.invalidateQueries({ queryKey: ['small-tree', variables.id] });
      }
    },
  });
}

export function useDeleteSmallTree() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => deleteSmallTree(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['small-trees'] });
      queryClient.invalidateQueries({ queryKey: ['small-trees-pending'] });
      if (id) {
        queryClient.invalidateQueries({ queryKey: ['small-tree', id] });
      }
    },
  });
}

export function useVerifySmallTreeGate1() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => verifySmallTreeGate1(id, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['small-trees'] });
      queryClient.invalidateQueries({ queryKey: ['small-trees-pending'] });
      if (variables?.id) {
        queryClient.invalidateQueries({ queryKey: ['small-tree', variables.id] });
      }
    },
  });
}

export function useMergeSmallTree() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => mergeSmallTree(id, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['small-trees'] });
      queryClient.invalidateQueries({ queryKey: ['small-trees-pending'] });
      if (variables?.id) {
        queryClient.invalidateQueries({ queryKey: ['small-tree', variables.id] });
      }
    },
  });
}

export function useCancelSmallTree() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => cancelSmallTree(id, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['small-trees'] });
      queryClient.invalidateQueries({ queryKey: ['small-trees-pending'] });
      if (variables?.id) {
        queryClient.invalidateQueries({ queryKey: ['small-tree', variables.id] });
      }
    },
  });
}

export function useUpdateSmallTreeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => updateSmallTreeStatus(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['small-trees'] });
      queryClient.invalidateQueries({ queryKey: ['small-trees-pending'] });
    },
  });
}
