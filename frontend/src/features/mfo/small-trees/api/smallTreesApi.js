/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/api/smallTreesApi.js
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.1-PHASE15-HARDENED
 * DESCRIPTION : API client cho Small Trees. Bảo toàn toàn bộ exports Phase 1 và
 *               cung cấp đầy đủ endpoint Phase 1.5 (PATCH, DELETE soft-delete,
 *               POST verify-gate1, POST cancel).
 * CHANGELOGS  :
 * - 2026-11-26T08:00:00+07:00 | v1.0.0-FE02 | Khởi tạo API client FE-02.
 * - 2026-11-27T09:52:00+07:00 | v1.5.0-PHASE15 | Bổ sung endpoint [NEW API] Phase 1.5.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED | Đồng bộ gói bàn giao v2.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { apiClient } from '../../../../lib/apiClient';

export const listSmallTrees = (params) =>
  apiClient.get('/small-trees', { params }).then((r) => r.data);

export const listPending = (params) =>
  apiClient.get('/small-trees/pending-merge', { params }).then((r) => r.data);

export const getSmallTreeById = (id) =>
  apiClient.get(`/small-trees/${id}`).then((r) => r.data);

export const createSmallTree = (payload) =>
  apiClient.post('/small-trees', payload).then((r) => r.data);

/** [Phase 1.5 - NEW API] Cập nhật bản nháp NHAP (gồm mảng members & deleted_at của từng node) hoặc gửi ghép */
export const updateSmallTree = (id, payload) =>
  apiClient.patch(`/small-trees/${id}`, payload).then((r) => r.data);

/** [Phase 1.5 - NEW API] Xóa mềm cả bản nháp NHAP (BE cập nhật deleted_at = NOW()) */
export const deleteSmallTree = (id) =>
  apiClient.delete(`/small-trees/${id}`).then((r) => r.data);

/** [Phase 1.5 - NEW API] Thẩm định nội dung Cửa 1 (Elder / Trưởng chi / Admin) */
export const verifySmallTreeGate1 = (id, payload) =>
  apiClient.post(`/small-trees/${id}/verify-gate1`, payload).then((r) => r.data);

/** [Cửa 2 - CLAN_ADMIN] Phê duyệt ghép nhánh vào Cây Chính */
export const mergeSmallTree = (id, payload) =>
  apiClient.post(`/small-trees/${id}/merge`, payload).then((r) => r.data);

/** [Phase 1.5] Hủy yêu cầu ghép (chủ sở hữu rút yêu cầu USER_WITHDRAWN hoặc Admin từ chối) */
export const cancelSmallTree = (id, payload = {}) =>
  apiClient.post(`/small-trees/${id}/cancel`, payload).then((r) => r.data);

export const updateSmallTreeStatus = (id, payload) =>
  apiClient.patch(`/small-trees/${id}/status`, payload).then((r) => r.data);
