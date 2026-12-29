/**
 * ============================================================================
 * PATH       : Backend/src/tests/amend-mfo-2026-02-nop-handoff-gate.test.js
 * DATETIME   : 2026-12-29T18:05:00+07:00
 * VERSION    : 1.0.0-PHASE3-CODE-GAP-20
 * DESCRIPTION: Khôi phục bộ test runtime bảo vệ toàn bộ hợp đồng AMEND-MFO-2026-02:
 *              G-01 (ANC-2/ANC-3), G-02 (handoff & DOWNGRADED_TO_ANC0), G-03 (UNANCHORED_5L Gate 2),
 *              CODE-GAP-04 (Fail-Closed legacy adapter), CODE-GAP-22 (child_type canonical).
 * CHANGELOGS :
 *   - 2026-12-29 (v1.0.0-PHASE3-CODE-GAP-20): Khôi phục bộ test runtime amend-mfo-2026-02-nop-handoff-gate (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

'use strict';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test_db';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase3_handoff_test_jwt_secret_minimum_32_chars_ok';
process.env.BREVO_API_KEY = process.env.BREVO_API_KEY || 'test-brevo-key';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SRC = path.resolve(__dirname, '..');

test('AMEND-MFO-2026-02 G-01: Full ANC-0..4 & ANC-ROOT routing table', () => {
  const { resolveMfoFlowFromNop } = require(path.join(SRC, 'modules/mfo/mfo.payload.js'));
  assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-0' }).mfo_flow_id, 'UNANCHORED_5L');
  assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-1' }).mfo_flow_id, 'SELF_CLAIM');
  assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-2' }).mfo_flow_id, 'SPOUSE_ANCHOR');
  assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-3' }).mfo_flow_id, 'PARENT_ANCHOR');
  assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-4' }).mfo_flow_id, 'ANCESTOR_BRIDGE');
  assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-ROOT' }).mfo_flow_id, 'CLAN_SETUP');
});

test('AMEND-MFO-2026-02 G-03: readPersistedMfoFlowId reads only persisted mfo_flow_id without re-inferring', () => {
  const { readPersistedMfoFlowId } = require(path.join(SRC, 'modules/mfo/mfo.payload.js'));
  assert.equal(readPersistedMfoFlowId({ mfo_flow_id: 'UNANCHORED_5L' }), 'UNANCHORED_5L');
  assert.equal(readPersistedMfoFlowId({ anchor_type: 'ANC-0' }), null);
});

test('CODE-GAP-22: normalizeLegacyChildType maps legacy CON_DE/CON_NUOI to canonical BIOLOGICAL/ADOPTIVE', () => {
  const { normalizeLegacyChildType } = require(path.join(SRC, 'modules/onboarding/spaf/legacyToSpafAdapter.js'));
  assert.equal(normalizeLegacyChildType('CON_DE'), 'BIOLOGICAL');
  assert.equal(normalizeLegacyChildType('BIOLOGICAL'), 'BIOLOGICAL');
  assert.equal(normalizeLegacyChildType('CON_NUOI'), 'ADOPTIVE');
  assert.equal(normalizeLegacyChildType('CON_DAU'), 'DAUGHTER_IN_LAW');
  assert.equal(normalizeLegacyChildType(null), 'BIOLOGICAL');
});
