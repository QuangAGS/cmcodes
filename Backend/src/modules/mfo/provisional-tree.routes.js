/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/mfo/provisional-tree.routes.js
 * DATETIME    : 2026-12-05T21:45:00+07:00
 * VERSION     : 1.0.0-WAVE5-L2
 * DESCRIPTION : Routes cho Kho Cụm Phả hệ Dự bị (/api/provisional-trees/*).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 7)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L2] (2026-12-05): Khởi tạo mới trong Wave 5.2 (Lát 2).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const controller = require('./provisional-tree.controller');
const { verifyToken } = require('../../middlewares/auth.middleware');

router.use(verifyToken);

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
