'use strict';
/**
 * ============================================================================
 * PATH       : src/tests/provisional-trees-tenant-context.test.js
 * DATETIME   : 2026-12-27T10:15:00+00:00
 * VERSION    : 1.0.0
 * DESCRIPTION: Kiểm tra GET /api/provisional-trees (và toàn bộ router Kho Cụm Dự bị)
 *              thiết lập ALS tenant context từ JWT trước khi resolveAuthorityContext
 *              gọi member_offices.findMany (S0.1), gắn req.tenantId / req.userId,
 *              và Fail-Closed khi không có token / token không có dòng họ.
 * CHANGELOGS :
 *   - 2026-12-27: Khởi tạo kiểm thử hồi quy S0.1 cho provisional-tree.routes.js (QX Q1-Q4).
 * ============================================================================
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'provisional-trees-tenant-test-secret';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://u:p@127.0.0.1:1/none';

const express = require('express');
const jwt = require('jsonwebtoken');
const { tenantContext } = require('../lib/prisma.js');
const provisionalService = require('../modules/mfo/provisional-tree.service');
const provisionalGateService = require('../modules/mfo/provisional-tree.gate.service');
const routes = require('../modules/mfo/provisional-tree.routes');

const TENANT = '11111111-1111-1111-1111-111111111111';
const USER = '22222222-2222-2222-2222-222222222222';

let server;
let base;
const calls = [];

function record(name) {
  return async (tenantId, userId) => {
    const store = tenantContext.getStore() || null;
    let s01 = null;
    try {
      // Gọi thật member_offices.findMany qua Prisma extension để kiểm tra S0.1.
      const prisma = require('../lib/prisma.js');
      await (prisma.prisma || prisma).member_offices.findMany({ take: 1 });
    } catch (err) {
      if (String(err.message).includes('S0.1 Tenant context missing')) s01 = err.message;
    }
    calls.push({ name, tenantId, userId, alsTenantId: store?.tenantId || null, allowUnscoped: store?.allowUnscoped === true, s01 });
    return [];
  };
}

before(async () => {
  provisionalService.listProvisionalTrees = record('list');
  provisionalService.searchReferencesForCluster = record('search');
  provisionalService.getProvisionalTreeById = record('detail');
  provisionalService.createProvisionalTree = record('create');
  provisionalGateService.commitProvisionalTreeGate2 = record('gate2');

  const app = express();
  app.use(express.json());
  app.use('/api/provisional-trees', routes);
  app.use((err, req, res, next) => {
    res.status(err.statusCode || 500).json({ message: err.message, code: err.code });
  });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api/provisional-trees`;
});

after(() => server && server.close());

function token(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '5m' });
}

async function hit(path, opts = {}) {
  const res = await fetch(base + path, opts);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

test('không có token: Fail-Closed 401, không chạm service', async () => {
  calls.length = 0;
  const r = await hit('/');
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});

test('token không hợp lệ: 401', async () => {
  calls.length = 0;
  const r = await hit('/', { headers: { Authorization: 'Bearer not-a-jwt' } });
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});

test('token USER không có dòng họ: Fail-Closed 403', async () => {
  calls.length = 0;
  const t = token({ userId: USER, role: 'USER', status: 'DA_DUYET' });
  const r = await hit('/', { headers: { Authorization: `Bearer ${t}` } });
  assert.equal(r.status, 403);
  assert.equal(calls.length, 0);
});

test('GET / với JWT ANC-0 (USER, tenantId): ALS tenant được gắn, không còn S0.1, req.tenantId/userId đúng', async () => {
  calls.length = 0;
  const t = token({ userId: USER, role: 'USER', roleInTenant: 'USER', tenantId: TENANT, activeTenantId: TENANT, status: 'DA_DUYET' });
  const r = await hit('/', { headers: { Authorization: `Bearer ${t}` } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.alsTenantId, TENANT);
  assert.equal(c.tenantId, TENANT);
  assert.equal(c.userId, USER);
  assert.equal(c.allowUnscoped, false);
  assert.equal(c.s01, null);
});

test('các route khác trong router cũng có ALS tenant từ JWT', async () => {
  const t = token({ userId: USER, role: 'GUEST', tenantId: TENANT, activeTenantId: TENANT, status: 'DA_DUYET' });
  for (const [path, opts, name] of [
    ['/search?q=a', {}, 'search'],
    ['/abc', {}, 'detail'],
    ['/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 'create'],
    ['/abc/gate2-commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 'gate2'],
  ]) {
    calls.length = 0;
    const r = await hit(path, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${t}` } });
    assert.equal(r.status, name === 'create' ? 201 : 200, `${name}: ${JSON.stringify(r.body)}`);
    assert.equal(calls[0]?.name, name);
    assert.equal(calls[0]?.alsTenantId, TENANT);
    assert.equal(calls[0]?.tenantId, TENANT);
    assert.equal(calls[0]?.s01, null);
  }
});

test('không có JWT nhưng có x-tenant-slug giả: vẫn 401 (không mở đường vòng)', async () => {
  calls.length = 0;
  const r = await hit('/', { headers: { 'x-tenant-slug': 'anything' } });
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});
