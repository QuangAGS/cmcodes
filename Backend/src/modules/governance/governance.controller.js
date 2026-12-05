/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/governance/governance.controller.js
 * DATETIME    : 2026-12-05T21:15:00+07:00
 * VERSION     : 1.0.0-WAVE5-L1
 * DESCRIPTION : Controller xử lý các request HTTP cho module Governance
 *               (Xem ngữ cảnh quyền hiện tại, Quản lý chức danh & Ủy quyền).
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L1] (2026-12-05): Tạo mới trong Wave 5.1 (Lát 1).
 * ============================================================================
 */

const asyncHandler = require('../../shared/errors/asyncHandler');
const { resolveAuthorityContext } = require('./authority-scope.service');
const {
  listMemberOffices,
  appointMemberOffice,
  revokeMemberOffice,
} = require('./office.service');
const {
  listProfileGrants,
  grantProfileAuthority,
  revokeProfileGrant,
} = require('./grant.service');

const getMyAuthorityContext = asyncHandler(async (req, res) => {
  const tenantId = req.tenantId;
  const userId = req.userId || req.user?.id;
  const context = await resolveAuthorityContext(tenantId, userId);
  return res.json({ ok: true, data: context });
});

const getOffices = asyncHandler(async (req, res) => {
  const items = await listMemberOffices(req.tenantId, req.query || {});
  return res.json({ ok: true, data: items });
});

const postAppointOffice = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const created = await appointMemberOffice(
    req.tenantId,
    userId,
    req.body,
    req.correlationId
  );
  return res.status(201).json({ ok: true, data: created });
});

const patchRevokeOffice = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const updated = await revokeMemberOffice(
    req.tenantId,
    userId,
    req.params.id,
    req.body || {},
    req.correlationId
  );
  return res.json({ ok: true, data: updated });
});

const getGrants = asyncHandler(async (req, res) => {
  const items = await listProfileGrants(req.tenantId, req.query || {});
  return res.json({ ok: true, data: items });
});

const postCreateGrant = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const created = await grantProfileAuthority(
    req.tenantId,
    userId,
    req.body,
    { correlationId: req.correlationId }
  );
  return res.status(201).json({ ok: true, data: created });
});

const patchRevokeGrant = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const updated = await revokeProfileGrant(
    req.tenantId,
    userId,
    req.params.id,
    req.body?.reason || null,
    req.correlationId
  );
  return res.json({ ok: true, data: updated });
});

module.exports = {
  getMyAuthorityContext,
  getOffices,
  postAppointOffice,
  patchRevokeOffice,
  getGrants,
  postCreateGrant,
  patchRevokeGrant,
};
