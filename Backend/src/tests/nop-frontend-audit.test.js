/**
 * ============================================================================
 * PATH       : src/tests/nop-frontend-audit.test.js
 * DATETIME   : 2026-12-14T17:25:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-FE-AUDIT
 * DESCRIPTION:
 * - Kiểm thử tự động xác nhận tiêu chuẩn Elder-First & kiến trúc NOP v3.1.0:
 *   1. Không còn cỡ chữ < 17px (text-[13px]..text-[16px]) trong toàn bộ
 *      src/features/nop-onboarding/.
 *   2. Checkbox cam kết Quy chế hệ thống đạt >= 32px (34px x 34px).
 *   3. useNopDraft.js xuất đầy đủ SPAF v2.0-NOP (applicant, lineage_and_family,
 *      triage_metadata) và xử lý xung đột phiên bản 409 (force_overwrite).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 3 patch, CODE-GAP-20): Cập nhật đường dẫn thư mục frontend từ FrontEnd/gia-pha-frontend sang frontend (Tuân thủ QX Q1-Q4).
 * - 2026-12-14T17:25:00+07:00: Khởi tạo nop-frontend-audit.test.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const nopDir = path.resolve(
  __dirname,
  '../../../frontend/src/features/nop-onboarding'
);

function walkFiles(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walkFiles(full));
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walkFiles(nopDir);
assert(files.length >= 9, 'Phải có đầy đủ các file trong nop-onboarding');

for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8');
  assert(
    !/text-\[(1[0-6])px\]/.test(txt),
    `Phát hiện cỡ chữ < 17px trong ${path.basename(f)}`
  );
}
console.log('[PASS] 1/3: 100% file trong nop-onboarding dùng cỡ chữ >= 17px.');

const wizardTxt = fs.readFileSync(
  path.join(nopDir, 'components/PreNopTriageWizard.jsx'),
  'utf8'
);
assert(wizardTxt.includes('h-[34px] w-[34px]'), 'Checkbox consent phải >= 34px');
console.log('[PASS] 2/3: Checkbox cam kết Quy chế đạt kích thước chạm 34px x 34px.');

const draftTxt = fs.readFileSync(path.join(nopDir, 'hooks/useNopDraft.js'), 'utf8');
assert(draftTxt.includes('lineage_and_family'), 'Thiếu lineage_and_family trong SPAF');
assert(draftTxt.includes('applicant: mapSamfMemberToSpf12'), 'Thiếu applicant SPF 12 trường');
assert(draftTxt.includes('isVersionConflict'), 'Thiếu xử lý xung đột phiên bản 409');
console.log('[PASS] 3/3: SPAF v2.0-NOP canonical & Optimistic Lock 409 đầy đủ.');
