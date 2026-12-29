'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.resolve(__dirname, '..');

test('G-01: resolveMfoFlowFromNop maps ANC-2=SPOUSE_ANCHOR and ANC-3=PARENT_ANCHOR', () => {
  const { resolveMfoFlowFromNop } = require('../modules/mfo/mfo.payload.js');
  const spouse = resolveMfoFlowFromNop(null, { anchor_type: 'ANC-2' });
  const parent = resolveMfoFlowFromNop(null, { anchor_type: 'ANC-3' });
  assert.equal(spouse.mfo_flow_id, 'SPOUSE_ANCHOR');
  assert.equal(parent.mfo_flow_id, 'PARENT_ANCHOR');
});

test('G-02: auth.service.js & membership.service.js persist DOWNGRADED_TO_ANC0 and mfo_flow_id', () => {
  for (const rel of ['modules/auth/auth.service.js', 'modules/membership/membership.service.js']) {
    const content = fs.readFileSync(path.join(SRC, rel), 'utf8');
    assert.match(content, /DOWNGRADED_TO_ANC0/, `${rel} thiếu xử lý DOWNGRADED_TO_ANC0`);
    assert.match(content, /resolveMfoFlowFromNop/, `${rel} thiếu gọi resolveMfoFlowFromNop`);
    assert.match(content, /mfo_flow_id:\s*resolvedMfoFlow\.mfo_flow_id/, `${rel} thiếu lưu mfo_flow_id`);
  }
});

test('G-03: mfoResultProcess.definition.js restores UNANCHORED_5L Gate 2 exception', () => {
  const content = fs.readFileSync(
    path.join(SRC, 'modules/mfo/definitions/mfoResultProcess.definition.js'),
    'utf8'
  );
  assert.match(content, /readPersistedMfoFlowId/);
  assert.match(content, /isUnanchored5LFlow/);
  assert.match(content, /lotMode === 'UNANCHORED' && !isUnanchored5LFlow/);
});

test('W1.1: heavyWriteTenantGuard blocks mismatched X-Active-Tenant-Id with 409', () => {
  const { heavyWriteTenantGuard } = require('../middlewares/heavyWriteTenantGuard.middleware.js');

  // Case 1: Match -> next() called
  let nextCalled = false;
  heavyWriteTenantGuard(
    { method: 'POST', headers: { 'x-active-tenant-id': 'tenant-A' }, user: { activeTenantId: 'tenant-A' } },
    { status: () => { throw new Error('Should not return error'); } },
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, true);

  // Case 2: Mismatch -> 409 TENANT_CONTEXT_MISMATCH
  let statusCode = null;
  let body = null;
  heavyWriteTenantGuard(
    { method: 'POST', headers: { 'x-active-tenant-id': 'tenant-B' }, user: { activeTenantId: 'tenant-A' }, correlationId: 'corr-1' },
    {
      status(code) {
        statusCode = code;
        return { json(payload) { body = payload; } };
      },
    },
    () => { throw new Error('Should not call next()'); }
  );
  assert.equal(statusCode, 409);
  assert.equal(body?.code, 'TENANT_CONTEXT_MISMATCH');
});

test('W1.2: CommunicationHook maps MFO_RESULT_RETURN_FOR_REVISION & mfo.ledger separates correlation_id', () => {
  const hookContent = fs.readFileSync(
    path.join(SRC, 'shared/frameworks/srpf/communication/CommunicationHook.js'),
    'utf8'
  );
  assert.match(hookContent, /MFO_RESULT_RETURN_FOR_REVISION:/);

  const ledgerContent = fs.readFileSync(path.join(SRC, 'modules/mfo/mfo.ledger.js'), 'utf8');
  assert.match(ledgerContent, /case_correlation_id:\s*caseCorrelationId/);
});

test('W1.3: mfo.gate2.js drops granted_generation=1 fallback & mfoPlanProcess syncs Elder roles', () => {
  const gate2Content = fs.readFileSync(path.join(SRC, 'modules/mfo/mfo.gate2.js'), 'utf8');
  assert.doesNotMatch(gate2Content, /Number\(rootPayload\.granted_generation \|\| 1\)/);
  assert.match(gate2Content, /GRANTED_GENERATION_REQUIRED/);

  const planContent = fs.readFileSync(
    path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'),
    'utf8'
  );
  assert.match(planContent, /\[SRPF_ACTIONS\.RETURN_FOR_REVISION\]:.*ELDER/);
  assert.match(planContent, /\[SRPF_ACTIONS\.REJECT\]:.*ELDER/);
});
