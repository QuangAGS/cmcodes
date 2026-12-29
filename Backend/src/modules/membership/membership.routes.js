/**
 * ============================================================================
 * PATH       : src/modules/membership/membership.routes.js
 * DATETIME   : 2026-11-23T15:50:00+07:00
 * VERSION    : 1.3.0-ISO29148-UAT-BUG12
 * DESCRIPTION:
 * - Routes cho luồng C1 & C1-S theo AMEND-RP-OP-2026-02-FE-V1.5.0:
 *   + GET  /api/membership/eligibility
 *   + GET  /api/membership/status
 *   + POST /api/membership/cases
 *   + POST /api/membership/clan-setup
 *   + POST /api/membership/cases/:caseId/revision
 *   + POST /api/membership/cases/:caseId/reopen
 *   + POST /api/membership/cases/:caseId/approve
 *   + POST /api/membership/cases/:caseId/return-revision
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (v1.4.0-PHASE1-CODE-GAP-07): Gắn heavyWriteTenantGuard cho các thao tác phê duyệt/trả sửa/nộp lại Multi-Home (/cases/:caseId/approve, /return-revision, /revision, /reopen) (QX Q1-Q4).
 * - 2026-11-13T09:45:00+07:00 (v1.0.0-MULTIHOME-AMEND02-V15-LAT3): Khởi tạo routes C1 & C1-S.
 * - 2026-11-13T10:30:00+07:00 (v1.1.0-MULTIHOME-AMEND02-V15-LAT3): Thêm route approve & return-revision.
 * - 2026-11-14T11:15:00+07:00 (v1.2.0-MULTIHOME-UAT-BUG4-PROACTIVE-CHECK): Thêm GET /eligibility.
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const express = require('express');
const router = express.Router();

const membershipController = require('./membership.controller');
const membershipService = require('./membership.service');
const { verifyToken, checkRole } = require('../../middlewares/auth.middleware');
const { heavyWriteTenantGuard } = require('../../middlewares/heavyWriteTenantGuard.middleware');
const { asyncHandler } = require('../../shared/errors');
const {
  onboardingWriteRateLimiter,
  onboardingAdminRateLimiter,
} = require('../../middlewares/rateLimit.middleware');

const ADMIN_ROLES = [
  'SYSTEM_ADMIN',
  'CLAN_ADMIN',
  'TRUONG_HO',
  'TRUONG_TOC',
  'TRUONG_NGANH',
  'TRUONG_CHI',
];

router.get('/eligibility', verifyToken, asyncHandler(membershipController.checkEligibility));
router.get('/status', verifyToken, asyncHandler(membershipController.getStatus));
router.get(
  '/founder-prefill',
  verifyToken,
  asyncHandler(async (req, res) => {
    const actorId = req.user.userId || req.user.id;
    const data = await membershipService.getFounderPrefillData(actorId);
    res.status(200).json({ success: true, status: 'success', data });
  })
);

router.post(
  '/cases',
  onboardingWriteRateLimiter,
  verifyToken,
  asyncHandler(membershipController.createCase)
);

router.post(
  '/clan-setup',
  onboardingWriteRateLimiter,
  verifyToken,
  asyncHandler(membershipController.clanSetup)
);

router.post(
  '/cases/:caseId/revision',
  onboardingWriteRateLimiter,
  verifyToken,
  heavyWriteTenantGuard,
  asyncHandler(membershipController.submitRevision)
);

router.post(
  '/cases/:caseId/reopen',
  onboardingWriteRateLimiter,
  verifyToken,
  heavyWriteTenantGuard,
  asyncHandler(membershipController.reopenCase)
);

router.post(
  '/cases/:caseId/approve',
  onboardingAdminRateLimiter,
  verifyToken,
  checkRole(...ADMIN_ROLES),
  heavyWriteTenantGuard,
  asyncHandler(membershipController.approveCase)
);

router.post(
  '/cases/:caseId/return-revision',
  onboardingAdminRateLimiter,
  verifyToken,
  checkRole(...ADMIN_ROLES),
  heavyWriteTenantGuard,
  asyncHandler(membershipController.returnForRevision)
);

module.exports = router;
