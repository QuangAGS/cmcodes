/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/governance/governance.routes.js
 * DATETIME    : 2026-12-05T21:15:00+07:00
 * VERSION     : 1.0.0-WAVE5-L1
 * DESCRIPTION : Định tuyến REST API cho Governance (/api/governance/*).
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L1] (2026-12-05): Tạo mới trong Wave 5.1 (Lát 1).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const controller = require('./governance.controller');

router.get('/context', controller.getMyAuthorityContext);

router.get('/offices', controller.getOffices);
router.post('/offices', controller.postAppointOffice);
router.patch('/offices/:id/revoke', controller.patchRevokeOffice);

router.get('/grants', controller.getGrants);
router.post('/grants', controller.postCreateGrant);
router.patch('/grants/:id/revoke', controller.patchRevokeGrant);

module.exports = router;
