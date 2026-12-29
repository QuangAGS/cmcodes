/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/mfo/provisional-tree.routes.js
 * DATETIME    : 2026-12-05T21:45:00+07:00
 * VERSION     : 1.0.0-WAVE5-L2
 * DESCRIPTION : Routes cho Kho Cụm Phả hệ Dự bị (/api/provisional-trees/*).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 7)
 * CHANGELOGS  :
 *   - [v1.0.5-PHASE2-CODE-GAP-16] (2026-12-29): Bổ sung route POST /:id/return-revision (có heavyWriteTenantGuard) cho vòng sửa NEEDS_REVISION (QX Q1-Q4).
 *   - [v1.0.4-PHASE1-CODE-GAP-07] (2026-12-29): Gắn heavyWriteTenantGuard bảo vệ các thao tác ghi trọng yếu trên Kho Cụm Phả hệ Dự bị (QX Q1-Q4).
 *   - [v1.0.3-PHASE0-S0.1-ALS] (2026-12-29): Phase 0 blocker patch (CODE-GAP-05): khôi phục mẫu đã kiểm chứng tại 4da66d8/0c55257 — gắn req.tenantId / req.userId từ JWT (ưu tiên activeTenantId) và bọc runWithTenantContext ngay sau verifyToken để ALS luôn được thiết lập trước controller/service. Không dùng allowUnscoped (Tuân thủ S0.1, QX Q1-Q4).
 *   - [v1.0.0-WAVE5-L2] (2026-12-05): Khởi tạo mới trong Wave 5.2 (Lát 2).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const controller = require('./provisional-tree.controller');
const { verifyToken } = require('../../middlewares/auth.middleware');
const { runWithTenantContext } = require('../../lib/prisma');
const { heavyWriteTenantGuard } = require('../../middlewares/heavyWriteTenantGuard.middleware');

// [S0.1] Mọi endpoint của Kho Cụm Dự bị đều yêu cầu JWT; verifyToken chạy tenantContext.run từ JWT.
router.use(verifyToken);

// Controller đọc req.tenantId / req.userId — lấy từ JWT đã xác thực (ưu tiên activeTenantId),
// không lấy từ query/body/header client. Bọc runWithTenantContext để ALS luôn được thiết lập.
router.use((req, res, next) => {
  req.tenantId = req.user?.activeTenantId || req.user?.tenantId || req.user?.tenant_id || null;
  req.userId = req.user?.userId || req.user?.id || null;
  if (!req.tenantId) {
    return next();
  }
  return runWithTenantContext(
    {
      tenantId: req.tenantId,
      activeTenantId: req.tenantId,
      activeMemberId: req.user?.activeMemberId || null,
      activeLinkStatus: req.user?.activeLinkStatus || null,
      userId: req.userId,
      allowUnscoped: false,
    },
    next
  );
});

router.get('/search', controller.getSearchReferences);
router.get('/', controller.getListTrees);
router.post('/', heavyWriteTenantGuard, controller.postCreateTree);
router.get('/:id', controller.getTreeDetail);
router.put('/:id/nodes', heavyWriteTenantGuard, controller.putTreeNodes);
router.post('/:id/submit-gate1', heavyWriteTenantGuard, controller.postSubmitGate1);
router.post('/:id/return-revision', heavyWriteTenantGuard, controller.postReturnForRevision);

router.post('/:id/verify-gate1', heavyWriteTenantGuard, controller.postVerifyGate1);
router.post('/:id/attach-anchor', heavyWriteTenantGuard, controller.postAttachAnchor);
router.post('/:id/gate2-commit', heavyWriteTenantGuard, controller.postGate2Commit);

module.exports = router;
