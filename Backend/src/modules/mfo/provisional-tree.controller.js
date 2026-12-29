/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/mfo/provisional-tree.controller.js
 * DATETIME    : 2026-12-05T21:45:00+07:00
 * VERSION     : 1.0.0-WAVE5-L2
 * CHANGELOGS  :
 *   - 2026-12-29 (Phase 2 patch, CODE-GAP-16): Bổ sung handler postReturnForRevision cho vòng sửa NEEDS_REVISION của cụm phả hệ dự bị (Tuân thủ QX Q1-Q4).
 * DESCRIPTION : Controller REST API cho Kho Cụm Phả hệ Dự bị (/api/provisional-trees/*).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 7)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L2] (2026-12-05): Khởi tạo mới trong Wave 5.2 (Lát 2).
 * ============================================================================
 */

const asyncHandler = require('../../shared/errors/asyncHandler');
const provisionalService = require('./provisional-tree.service');
const provisionalGateService = require('./provisional-tree.gate.service');

const postCreateTree = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const created = await provisionalService.createProvisionalTree(
    tenantId,
    userId,
    req.body,
    req.correlationId
  );
  return res.status(201).json({ ok: true, data: created });
});

const getListTrees = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const items = await provisionalService.listProvisionalTrees(
    tenantId,
    userId,
    req.query || {}
  );
  return res.json({ ok: true, data: items });
});

const getSearchReferences = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const result = await provisionalService.searchReferencesForCluster(
    tenantId,
    userId,
    req.query?.q || '',
    req.query?.exclude_tree_id || null
  );
  return res.json({ ok: true, data: result });
});

const getTreeDetail = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const tree = await provisionalService.getProvisionalTreeById(
    tenantId,
    userId,
    req.params.id
  );
  return res.json({ ok: true, data: tree });
});

const putTreeNodes = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const nodes = await provisionalService.upsertProvisionalTreeNodes(
    tenantId,
    userId,
    req.params.id,
    req.body?.nodes || []
  );
  return res.json({ ok: true, data: nodes });
});

const postSubmitGate1 = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const updated = await provisionalService.submitProvisionalTreeGate1(
    tenantId,
    userId,
    req.params.id,
    req.correlationId
  );
  return res.json({ ok: true, data: updated });
});


const postVerifyGate1 = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const updated = await provisionalGateService.verifyProvisionalTreeGate1(
    tenantId,
    userId,
    req.params.id,
    req.body || {},
    req.correlationId
  );
  return res.json({ ok: true, data: updated });
});

const postAttachAnchor = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const updated = await provisionalGateService.attachAnchorToProvisionalTree(
    tenantId,
    userId,
    req.params.id,
    req.body || {},
    req.correlationId
  );
  return res.json({ ok: true, data: updated });
});

const postGate2Commit = asyncHandler(async (req, res) => {
  const userId = req.userId || req.user?.id;
  const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId || req.user?.tenant_id;
  const result = await provisionalGateService.commitProvisionalTreeGate2(
    tenantId,
    userId,
    req.params.id,
    req.body || {},
    req.correlationId
  );
  return res.json({ ok: true, data: result });
});

async function postReturnForRevision(req, res, next) {
  try {
    const tenantId = req.user?.activeTenantId || req.tenantId || req.user?.tenantId;
    const userId = req.userId || req.user?.userId || req.user?.id;
    const correlationId = req.correlationId || req.headers['x-correlation-id'];
    const data = await service.returnProvisionalTreeForRevision(
      tenantId,
      userId,
      req.params.id,
      req.body || {},
      correlationId
    );
    return res.status(200).json({ ok: true, status: 'success', data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  postVerifyGate1,
  postAttachAnchor,
  postGate2Commit,
  postCreateTree,
  getListTrees,
  getSearchReferences,
  getTreeDetail,
  putTreeNodes,
  postSubmitGate1,
  postReturnForRevision,
};
