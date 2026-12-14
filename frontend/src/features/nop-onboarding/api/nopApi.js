/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/api/nopApi.js
 * DATETIME   : 2026-12-14T17:45:00+07:00
 * VERSION    : 1.2.0-NOP-V3.1-CTX01-06
 * DESCRIPTION:
 * - Tầng gọi API tập trung cho luồng NOP v3.1.0-FINAL-FROZEN:
 *   + GET /public/tenants/search?q=<keyword> (tìm dòng họ công khai).
 *   + GET /public/tenants/:tenantId/members/claim-search?q=<keyword>
 *     (tìm thành viên chính thức trên cây gia phả cho CTX-02 SELF_CLAIM).
 *   + POST/GET/PUT /auth/register-draft & POST /auth/register.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopApi.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T14:25:00+07:00: Sửa endpoint /public/tenants/search?q= (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Bổ sung searchPublicClaimMembers() cho CTX-02 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import apiClient from '../../../lib/apiClient.js';

export async function searchPublicTenants(query = '', { turnstileToken = '' } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) {
    return [];
  }
  const headers = turnstileToken ? { 'X-Turnstile-Token': turnstileToken } : undefined;
  const res = await apiClient.get('/public/tenants/search', {
    params: { q },
    headers,
  });
  return res.data?.data || [];
}

export async function searchPublicClaimMembers(
  tenantId,
  query = '',
  { turnstileToken = '' } = {}
) {
  const tid = String(tenantId || '').trim();
  const q = String(query || '').trim();
  if (!tid || q.length < 2) {
    return [];
  }
  const headers = turnstileToken ? { 'X-Turnstile-Token': turnstileToken } : undefined;
  const res = await apiClient.get(
    `/public/tenants/${encodeURIComponent(tid)}/members/claim-search`,
    {
      params: { q },
      headers,
    }
  );
  return res.data?.data || [];
}

export async function createOrResumeNopDraft(payload) {
  const res = await apiClient.post('/auth/register-draft', payload);
  return res.data?.data || res.data;
}

export async function loadNopDraftByToken(draftToken) {
  const res = await apiClient.get(
    `/auth/register-draft/${encodeURIComponent(draftToken)}`
  );
  return res.data?.data || res.data;
}

export async function saveNopDraftByToken(
  draftToken,
  {
    tenantId = null,
    claimMode = null,
    profileDraft = {},
    expectedDraftVersion = null,
    forceOverwrite = false,
  }
) {
  const res = await apiClient.put(
    `/auth/register-draft/${encodeURIComponent(draftToken)}`,
    {
      tenantId,
      claimMode,
      profileDraft,
      expected_draft_version: expectedDraftVersion,
      force_overwrite: Boolean(forceOverwrite),
    }
  );
  return res.data?.data || res.data;
}

export async function submitNopRegistration(payload) {
  const res = await apiClient.post('/auth/register', payload);
  return res.data?.data || res.data;
}
