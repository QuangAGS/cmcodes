'use strict';

/**
 * [PHASE-1 W1.1 / CODE-GAP-07] Heavy-Write Tenant Context Guard.
 * Chặn thao tác ghi chéo dòng họ khi mở nhiều tab Multi-Home.
 */
function heavyWriteTenantGuard(req, res, next) {
  const method = String(req.method || '').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return next();
  }
  const headerTenantId = req.headers['x-active-tenant-id'];
  if (!headerTenantId) {
    return next();
  }
  const jwtTenantId =
    req.user?.activeTenantId || req.user?.tenantId || req.user?.tenant_id || null;
  if (jwtTenantId && String(headerTenantId) !== String(jwtTenantId)) {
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
