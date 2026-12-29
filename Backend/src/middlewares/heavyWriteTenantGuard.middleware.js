/**
 * ============================================================================
 * PATH       : Backend/src/middlewares/heavyWriteTenantGuard.middleware.js
 * DATETIME   : 2026-12-29T16:00:00+07:00
 * VERSION    : 1.1.0-PHASE1-CODE-GAP-07
 * DESCRIPTION: Heavy-Write Tenant Context Guard chặn thao tác ghi chéo dòng họ Multi-Home.
 * CHANGELOGS :
 *   - [v1.1.0-PHASE1-CODE-GAP-07] (2026-12-29): Chuyển sang Fail-Closed — từ chối (HTTP 409 TENANT_CONTEXT_REQUIRED) khi request ghi trọng yếu có activeTenantId trên JWT nhưng thiếu header X-Active-Tenant-Id; giữ nguyên HTTP 409 TENANT_CONTEXT_MISMATCH khi lệch ngữ cảnh dòng họ (QX Q1-Q4).
 * ============================================================================
 */

'use strict';

/**
 * [PHASE-1 W1.1 / CODE-GAP-07] Heavy-Write Tenant Context Guard.
 * Chặn thao tác ghi chéo dòng họ khi mở nhiều tab Multi-Home (Fail-Closed).
 */
function heavyWriteTenantGuard(req, res, next) {
  const method = String(req.method || '').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return next();
  }

  const jwtTenantId =
    req.user?.activeTenantId || req.user?.tenantId || req.user?.tenant_id || null;

  const rawHeader = req.headers?.['x-active-tenant-id'];
  const headerTenantId =
    rawHeader !== undefined && rawHeader !== null ? String(rawHeader).trim() : '';

  if (jwtTenantId && !headerTenantId) {
    return res.status(409).json({
      ok: false,
      status: 'error',
      code: 'TENANT_CONTEXT_REQUIRED',
      message: 'Thiếu header ngữ cảnh dòng họ (X-Active-Tenant-Id) cho thao tác ghi trọng yếu. Vui lòng tải lại trang.',
      correlationId: req.correlationId || null,
    });
  }

  if (jwtTenantId && headerTenantId && String(headerTenantId) !== String(jwtTenantId)) {
    return res.status(409).json({
      ok: false,
      status: 'error',
      code: 'TENANT_CONTEXT_MISMATCH',
      message: 'Ngữ cảnh dòng họ đã thay đổi ở tab khác. Vui lòng tải lại trang trước khi thao tác.',
      correlationId: req.correlationId || null,
    });
  }

  return next();
}

module.exports = { heavyWriteTenantGuard };
