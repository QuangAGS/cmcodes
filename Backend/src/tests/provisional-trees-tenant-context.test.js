/**
 * ============================================================================
 * PATH       : Backend/src/tests/provisional-trees-tenant-context.test.js
 * DATETIME   : 2026-12-29T18:10:00+07:00
 * VERSION    : 1.0.0-PHASE3-CODE-GAP-20
 * DESCRIPTION: Khôi phục bộ test runtime bảo vệ cô lập tenant S0.1 ALS, heavyWriteTenantGuard
 *              và route POST /:id/return-revision cho Kho Cụm Phả hệ Dự bị (provisional_trees).
 * CHANGELOGS :
 *   - 2026-12-29 (v1.0.0-PHASE3-CODE-GAP-20): Khôi phục bộ test runtime provisional-trees-tenant-context (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

'use strict';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test_db';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase3_pt_tenant_test_jwt_secret_minimum_32_chars_ok';
process.env.BREVO_API_KEY = process.env.BREVO_API_KEY || 'test-brevo-key';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SRC = path.resolve(__dirname, '..');

test('S0.1 ALS: provisional-tree.routes binds req.tenantId/req.userId from JWT activeTenantId inside AsyncLocalStorage', async () => {
  const router = require(path.join(SRC, 'modules/mfo/provisional-tree.routes.js'));
  const { tenantContext } = require(path.join(SRC, 'lib/prisma.js'));

  const alsMiddlewareLayer = router.stack.find((l) => !l.route && l.name === '<anonymous>');
  assert.ok(alsMiddlewareLayer, 'ALS tenant binding middleware missing on provisional-tree.routes');

  let capturedAls = null;
  const req = {
    user: { activeTenantId: 'tenant-jwt-01', tenant_id: 'tenant-legacy-99', userId: 'user-01' },
    query: { tenant_id: 'tenant-evil-client' },
  };
  await new Promise((resolve, reject) => {
    alsMiddlewareLayer.handle(req, {}, (err) => {
      if (err) return reject(err);
      capturedAls = tenantContext.getStore();
      return resolve();
    });
  });

  assert.equal(req.tenantId, 'tenant-jwt-01');
  assert.equal(req.userId, 'user-01');
  assert.equal(capturedAls?.tenantId, 'tenant-jwt-01');
  assert.equal(capturedAls?.allowUnscoped, false);
});

test('CODE-GAP-07 & CODE-GAP-16: POST /:id/return-revision is registered with heavyWriteTenantGuard', () => {
  const router = require(path.join(SRC, 'modules/mfo/provisional-tree.routes.js'));
  const { heavyWriteTenantGuard } = require(path.join(SRC, 'middlewares/heavyWriteTenantGuard.middleware.js'));

  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/:id/return-revision' && l.route.methods.post
  );
  assert.ok(layer, 'POST /:id/return-revision route missing');
  assert.equal(
    layer.route.stack.some((s) => s.handle === heavyWriteTenantGuard),
    true,
    'heavyWriteTenantGuard missing on POST /:id/return-revision'
  );
});
