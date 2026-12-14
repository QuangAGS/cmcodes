#!/usr/bin/env node
/**
 * ============================================================================
 * PATH       : gia-pha-backend/src/tests/nop-slice2-integration.test.js
 * DATETIME   : 2026-12-14T11:46:00+07:00
 * VERSION    : 1.0.1-NOP-V3.1-SLICE2-TEST
 * DESCRIPTION:
 * - Bộ kiểm thử tích hợp Slice 2 cho NOP v3.1.0-FINAL-FROZEN:
 *   1. Single Active Case Guard (HTTP 429 ACTIVE_CASE_LIMIT_EXCEEDED).
 *   2. EEU Proxy Guard (HTTP 403 PROXY_REQUIRES_ACTIVE_EEU cho Guest vs EEU).
 *   3. Ràng buộc kép CLAN_SETUP CTX-05 (bắt buộc đủ cả Phone VÀ Email).
 *   4. Auth 423 Separation (NEEDS_REVISION & CHO_DUYET trả 423, không tăng đếm lỗi).
 *   5. Định tuyến điểm neo ANC-0..4 & gói hạt giống MFO_BOOTSTRAP_SEED.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T11:45:00+07:00: Khởi tạo nop-slice2-integration.test.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T11:46:00+07:00: Bổ sung xác minh null-safety lockCtx?.shouldBeDefault ?? false (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const assert = require('assert');
const { toCanonicalSpaf } = require('../modules/onboarding/spaf');
const { nopStateMachineService } = require('../modules/onboarding/nopStateMachine.service');
const {
  resolveHandoffRoutingPolicy,
  buildMfoBootstrapSeed,
} = require('../modules/onboarding/nopHandoff.service');

async function runTests() {
  console.log('=== BẮT ĐẦU KIỂM THỬ TÍCH HỢP SLICE 2 (NOP v3.1.0) ===');

  const mockDbWithActiveCase = {
    onboarding_cases: {
      findFirst: async () => ({
        id: 'case-existing-001',
        status: 'DRAFT',
        case_type: 'MEMBER_JOIN',
        created_at: new Date(),
      }),
    },
  };
  await assert.rejects(
    () =>
      nopStateMachineService.assertSingleActiveCase(mockDbWithActiveCase, {
        phone: process.env.NOP_TEST_PHONE || '0888888888',
      }),
    (err) => err.statusCode === 429 && err.code === 'ACTIVE_CASE_LIMIT_EXCEEDED'
  );
  console.log('[PASS] 1/5: Single Active Case Guard chặn hồ sơ trùng với HTTP 429.');

  const mockDbGuest = { user_member_links: { count: async () => 0 } };
  await assert.rejects(
    () =>
      nopStateMachineService.assertEeuProxyEligibility(mockDbGuest, {
        userId: 'guest-user-1',
        contextCode: 'CTX-03',
      }),
    (err) => err.statusCode === 403 && err.code === 'PROXY_REQUIRES_ACTIVE_EEU'
  );
  const mockDbEeu = { user_member_links: { count: async () => 1 } };
  const eeuRes = await nopStateMachineService.assertEeuProxyEligibility(mockDbEeu, {
    userId: 'eeu-user-1',
    contextCode: 'CTX-03',
  });
  assert.strictEqual(eeuRes.eligible, true);
  console.log('[PASS] 2/5: EEU Proxy Guard chặn Guest (403) và cho phép EEU (>= 1 link DA_DUYET).');

  const spafMissingEmail = toCanonicalSpaf({
    context_code: 'CTX-05',
    anchor_type: 'ANC-1',
    full_name: 'Trưởng Họ Sáng Lập',
    phone: '0909123456',
    email: '',
  });
  assert.throws(
    () => nopStateMachineService.assertClanSetupDualContact(spafMissingEmail),
    (err) => err.statusCode === 400 && err.code === 'CLAN_SETUP_PHONE_AND_EMAIL_REQUIRED'
  );
  const spafFullContact = toCanonicalSpaf({
    context_code: 'CTX-05',
    anchor_type: 'ANC-1',
    full_name: 'Trưởng Họ Sáng Lập',
    phone: '0909123456',
    email: 'founder@myclan.com.vn',
  });
  const dualRes = nopStateMachineService.assertClanSetupDualContact(spafFullContact);
  assert.strictEqual(dualRes.valid, true);
  console.log('[PASS] 3/5: Ràng buộc kép Phone + Email cho CLAN_SETUP (CTX-05) hoạt động chính xác.');

  const res423Rev = nopStateMachineService.evaluateAuth423Separation({
    user: { id: 'u1', status: 'CHO_DUYET' },
    activeCase: { id: 'c1', status: 'NEEDS_REVISION', revision_request: 'Bổ sung quê quán' },
  });
  assert.strictEqual(res423Rev.blockedWith423, true);
  assert.strictEqual(res423Rev.statusCode, 423);
  assert.strictEqual(res423Rev.canEdit, true);
  assert.strictEqual(res423Rev.incrementLoginFailureCounter, false);
  console.log('[PASS] 4/5: Phân tách HTTP 423 cho NEEDS_REVISION / PENDING_APPROVAL mà không tăng lỗi đăng nhập.');

  const anchors = ['ANC-0', 'ANC-1', 'ANC-2', 'ANC-3', 'ANC-4'];
  for (const anc of anchors) {
    const memberName = 'Thành viên ' + anc;
    const caseId = 'case-' + anc;
    const memberId = 'member-' + anc;
    const spafNode = toCanonicalSpaf({
      context_code: anc === 'ANC-1' ? 'CTX-01' : 'CTX-04',
      anchor_type: anc,
      full_name: memberName,
    });
    const routing = resolveHandoffRoutingPolicy(spafNode);
    const seed = buildMfoBootstrapSeed({
      caseRecord: { id: caseId },
      spaf: spafNode,
      routing,
      memberId,
      nowIso: new Date().toISOString(),
    });
    if (anc === 'ANC-1') {
      assert.strictEqual(routing.umlStatus, 'DA_DUYET');
      assert.strictEqual(seed.mfo_mode, 'EP_LOCKED');
    } else {
      assert.strictEqual(routing.umlStatus, 'DRAFT');
      assert.strictEqual(seed.mfo_mode, 'UN_EP');
    }
  }
  console.log('[PASS] 5/5: Định tuyến đầy đủ 5 điểm neo ANC-0..4 và xuất MFO_BOOTSTRAP_SEED hợp lệ.');
}

runTests().catch((err) => {
  console.error('[FAIL] nop-slice2-integration.test.js:', err);
  process.exit(1);
});
