/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/governance/api/governanceApi.js
 * DATETIME    : 2026-12-05T23:21:00+07:00
 * VERSION     : 1.0.0-WAVE5-UI
 * DESCRIPTION : API Client cho Quản trị 4 tầng (/api/governance/*):
 *               - Ngữ cảnh quyền & Seed Context 5 chế độ
 *               - Bổ nhiệm & thu hồi Chức danh / Nhiệm kỳ (member_offices)
 *               - Cấp & thu hồi Ủy quyền Đa miền / MX (profile_edit_grants)
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3 | PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3
 * CHANGELOGS  :
 *   - [v1.0.1-WAVE5-QX] (2026-12-05): Sửa endpoint getMfoSeedContext sang /mfo/seed-context khớp route Backend (Tuân thủ Q1-Q4).
 *   - [v1.0.0-WAVE5-UI] (2026-12-05): Khởi tạo API client quản trị Wave 5.
 * ============================================================================
 */

import apiClient from '../../../lib/apiClient';

export async function getGovernanceContext() {
  const res = await apiClient.get('/governance/context');
  return res.data?.data || res.data;
}

export async function getMfoSeedContext() {
  const res = await apiClient.get('/mfo/plans/seed-context');
  return res.data?.data || res.data;
}

export async function listMemberOffices(params = {}) {
  const res = await apiClient.get('/governance/offices', { params });
  return res.data?.data || [];
}

export async function appointMemberOffice(payload) {
  const res = await apiClient.post('/governance/offices', payload);
  return res.data?.data || res.data;
}

export async function revokeMemberOffice(officeId, reason = '') {
  const res = await apiClient.post(`/governance/offices/${officeId}/revoke`, { reason });
  return res.data?.data || res.data;
}

export async function listProfileGrants(params = {}) {
  const res = await apiClient.get('/governance/grants', { params });
  return res.data?.data || [];
}

export async function grantProfileAuthority(payload) {
  const res = await apiClient.post('/governance/grants', payload);
  return res.data?.data || res.data;
}

export async function revokeProfileGrant(grantId, reason = '') {
  const res = await apiClient.post(`/governance/grants/${grantId}/revoke`, { reason });
  return res.data?.data || res.data;
}

export async function searchClanMembers(q) {
  const res = await apiClient.get('/members', { params: { search: q, limit: 20 } });
  const payload = res.data?.data || res.data;
  return Array.isArray(payload) ? payload : payload?.items || payload?.members || [];
}

export async function listClanBranches() {
  const res = await apiClient.get('/branches');
  const payload = res.data?.data || res.data;
  return Array.isArray(payload) ? payload : payload?.items || payload?.branches || [];
}
