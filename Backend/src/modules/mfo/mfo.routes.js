/**
 * PATH       : backend/src/modules/mfo/mfo.routes.js
 * DATETIME   : 2026-12-01T23:20:00+07:00
 * VERSION    : 3.5.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - [AMEND-RP-OP-2026-02 V1.2] Lát 2/7:
 *   + Gắn assertActiveLink vào các thao tác trình, duyệt, trả sửa, bác bỏ Cửa 1 & Cửa 2.
 *   + Bảo vệ toàn vẹn tiến trình phả đồ MFO không bị thao túng bởi phiên bị thu hồi quyền.
 * CHANGE LOGS:
 * - [v3.6.0-PHASE1-CODE-GAP-07] (2026-12-29): Gắn heavyWriteTenantGuard sau verifyToken cho các endpoint Heavy-Write Cửa 1, Cửa 2 và ủy quyền UNANCHORED (QX Q1-Q4).
 * - [CHANGE-LOG-2026-02 V1.0] Lát 2/7:
 *   + Thêm middleware assertActiveLink vào các endpoint cần thiết.
 */

'use strict';

const express = require('express');
const router = express.Router();
const mfoController = require('./mfo.controller');
const {
  canonicalMemberRedirectMiddleware,
} = require('../../middlewares/canonical-member-redirect.middleware');
const {
  verifyToken,
  checkRole,
  assertActiveLink,
} = require('../../middlewares/auth.middleware');
const { heavyWriteTenantGuard } = require('../../middlewares/heavyWriteTenantGuard.middleware');

const READ = ['USER', 'VIEWER', 'CLAN_ADMIN', 'SYSTEM_ADMIN'];
const WRITE = ['USER', 'CLAN_ADMIN', 'SYSTEM_ADMIN'];
const ADMIN = ['CLAN_ADMIN', 'SYSTEM_ADMIN'];
const GATE1_REVIEWERS = ['USER', 'ELDER', 'BRANCH_HEAD', 'TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI', 'CLAN_ADMIN', 'SYSTEM_ADMIN'];

// =============================================================================
// 1. NHÓM API TRUY VẤN CÂY PHẢ HỆ & FULL-SET (CANVAS 5L) - READ-ONLY
// =============================================================================
router.get('/origins/:originId/tree', verifyToken, checkRole(READ), canonicalMemberRedirectMiddleware({ paramNames: ['originId', 'targetMemberId', 'id'] }), mfoController.getOriginTree);
router.get('/origins/:originId/full-set', verifyToken, checkRole(READ), canonicalMemberRedirectMiddleware({ paramNames: ['originId', 'targetMemberId', 'id'] }), mfoController.getFullMfoSet);

// =============================================================================
// 2. NHÓM API DANH SÁCH & BẢN NHÁP (DRAFT - STAGING)
// =============================================================================
router.get('/plans/seed-context', verifyToken, checkRole(READ), mfoController.getSeedContext);
router.get('/plans/can-create', verifyToken, checkRole(READ), mfoController.canCreate);
router.get('/plans', verifyToken, checkRole(READ), mfoController.listPlans);
router.get('/plans/:id/draft-payload', verifyToken, checkRole(READ), mfoController.getDraftPayload);
router.get('/plans/:id', verifyToken, checkRole(READ), mfoController.getPlan);

router.post('/plans/draft', verifyToken, checkRole(WRITE), mfoController.saveDraft);
router.put('/plans/:id', verifyToken, checkRole(WRITE), mfoController.updatePlan);
router.delete('/plans/:id/draft', verifyToken, checkRole(WRITE), mfoController.deleteDraft);
router.post('/plans/:id/staging', verifyToken, checkRole(WRITE), mfoController.saveStaging);
router.post('/plans/:id/abort', verifyToken, checkRole(WRITE), mfoController.abortPlan);

// =============================================================================
// 3. NHÓM API TRÌNH & THẨM ĐỊNH KHUNG 5L (GATE 1) - HEAVY WRITE
// =============================================================================
router.post(
  '/plans',
  verifyToken,
  checkRole(WRITE),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.createPlan
);

router.post(
  '/plans/:id/approve',
  verifyToken,
  checkRole(GATE1_REVIEWERS),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.approvePlan
);

router.post(
  '/plans/:id/return',
  verifyToken,
  checkRole(ADMIN),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.returnPlanForRevision
);

router.post(
  '/plans/:id/reject',
  verifyToken,
  checkRole(ADMIN),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.rejectPlan
);

// =============================================================================
// 4. NHÓM API TRÌNH & NGHIỆM THU TỜ KHAI (GATE 2) - HEAVY WRITE
// =============================================================================
router.post(
  '/plans/:id/result',
  verifyToken,
  checkRole(WRITE),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.submitResult
);

router.post(
  '/plans/:id/result/approve',
  verifyToken,
  checkRole(ADMIN),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.approveResult
);

router.post(
  '/plans/:id/result/reject',
  verifyToken,
  checkRole(ADMIN),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.terminateResult
);

router.post(
  '/plans/:id/result/return',
  verifyToken,
  checkRole(ADMIN),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.rejectResult
);

router.post(
  '/plans/:id/result/return-to-gate1',
  verifyToken,
  checkRole(ADMIN),
  heavyWriteTenantGuard,
  assertActiveLink, // <-- Heavy-write
  mfoController.returnToGate1
);

// =============================================================================
// 5. NHÓM API QUẢN LÝ ỦY QUYỀN LÔ 5L CHƯA GẮN NEO (UNANCHORED_GRANT - WP-U5L-01)
// =============================================================================
router.get(
  '/grants/unanchored/me',
  verifyToken,
  checkRole(READ),
  mfoController.getMyUnanchoredGrantStatus
);

router.post(
  '/grants/unanchored',
  verifyToken,
  checkRole(ADMIN),
  heavyWriteTenantGuard,
  assertActiveLink,
  mfoController.setUnanchoredGrant
);

module.exports = router;
