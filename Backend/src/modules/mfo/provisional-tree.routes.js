/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/mfo/provisional-tree.routes.js
 * DATETIME    : 2026-12-05T21:45:00+07:00
 * VERSION     : 1.0.0-WAVE5-L2
 * DESCRIPTION : Routes cho Kho Cụm Phả hệ Dự bị (/api/provisional-trees/*).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 7)
 * CHANGELOGS  :
 *   - [v1.0.2-S0.1-ALS] (2026-12-27): Bọc rõ runWithTenantContext({ tenantId, userId }) ngay trong middleware sau verifyToken để đảm bảo ALS luôn được thiết lập trước khi vào controller/service (Tuân thủ S0.1, QX Q1-Q4).
 *   - [v1.0.1-S0.1-TENANT-CONTEXT] (2026-12-27): Gắn verifyToken (cơ chế chuẩn như /api/mfo/*) cho toàn bộ
 *     router để ALS tenant context được thiết lập từ JWT (S0.1), và gắn req.tenantId / req.userId từ
 *     req.user mà controller đang đọc (trước đây luôn undefined). Fail-Closed: thiếu token -> 401,
 *     token không có dòng họ -> 403; không dùng allowUnscoped, không nới lỏng cô lập tenant.
 *     Không thêm checkRole để không chặn vai trò hợp lệ ngoài danh sách READ (GUEST/EDITOR/KHAC);
 *     phân quyền nghiệp vụ vẫn do resolveAuthorityContext trong service. (Tuân thủ QX Q1-Q4).
 *   - [v1.0.0-WAVE5-L2] (2026-12-05): Khởi tạo mới trong Wave 5.2 (Lát 2).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const controller = require('./provisional-tree.controller');
const { verifyToken } = require('../../middlewares/auth.middleware');
const { runWithTenantContext } = require('../../lib/prisma');

// [S0.1] Mọi endpoint của Kho Cụm Dự bị đều yêu cầu JWT; verifyToken chạy tenantContext.run từ JWT.
router.use(verifyToken);

// Controller đọc req.tenantId / req.userId — lấy từ JWT đã xác thực, không lấy từ query/body/header client.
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
router.post('/', controller.postCreateTree);
router.get('/:id', controller.getTreeDetail);
router.put('/:id/nodes', controller.putTreeNodes);
router.post('/:id/submit-gate1', controller.postSubmitGate1);

router.post('/:id/verify-gate1', controller.postVerifyGate1);
router.post('/:id/attach-anchor', controller.postAttachAnchor);
router.post('/:id/gate2-commit', controller.postGate2Commit);

module.exports = router;
