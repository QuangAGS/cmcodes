/**
 * PATH       : src/modules/genealogy/entity-resolution.routes.js
 * DATETIME   : 2026-11-25T16:20:00+07:00
 * VERSION    : 1.1.0-WP03-WIRED
 * DESCRIPTION:
 * - Routes cho Wizard Entity Resolution của Admin (gắn verifyToken, checkRole, assertActiveLink).
 * CHANG LOGS:
 *   - 2026-12-29 (v1.2.0-PHASE1-CODE-GAP-07): Gắn heavyWriteTenantGuard cho /merge và /unmerge (QX Q1-Q4).
 *   - 2026-11-25: Tạo mới routes với middleware xác thực và kiểm tra quyền.
 */

'use strict';

const express = require('express');
const {
  previewMergeHandler,
  executeMergeHandler,
  wizardSummaryHandler,
  unmergeHandler,
} = require('./entity-resolution.controller.js');
const {
  verifyToken,
  checkRole,
  assertActiveLink,
} = require('../../middlewares/auth.middleware');
const { heavyWriteTenantGuard } = require('../../middlewares/heavyWriteTenantGuard.middleware');

const ADMIN_ROLES = ['CLAN_ADMIN', 'SYSTEM_ADMIN'];

const router = express.Router();

router.post('/preview', verifyToken, checkRole(ADMIN_ROLES), previewMergeHandler);
router.post('/merge', verifyToken, checkRole(ADMIN_ROLES), heavyWriteTenantGuard, assertActiveLink, executeMergeHandler);
router.post('/unmerge', verifyToken, checkRole(ADMIN_ROLES), heavyWriteTenantGuard, assertActiveLink, unmergeHandler);
router.get('/wizard-summary', verifyToken, checkRole(ADMIN_ROLES), wizardSummaryHandler);

module.exports = router;
