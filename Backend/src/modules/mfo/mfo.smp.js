/**
 * PATH       : src/modules/mfo/mfo.smp.js
* DATETIME   : 2026-10-29T20:20:00+07:00
 * VERSION    : 1.2.0-WP-U5L-02-COMPLETENESS
 * DESCRIPTION: Schema SMP. Tiếp nhận child_order/sibling_seq từ Cửa 2. EU không gửi đời và cha mẹ.
 * TUÂN THỦ   : QX (Bảo tồn) & MFO-DOCTRINE-3.0-20261013 (Mục 7 & 10).
 *
 * CHANGE LOG:
 * - 2026-10-29T20:20:00+07:00 | 1.1.0 | Thêm: tiếp nhận child_order và sibling_seq trong childSmp. Bỏ: cấm child_order khỏi FORBIDDEN. Giữ: cấm đời, cha mẹ. Lý do: EU cần lưu thứ tự con để ghi sổ.
 * - 2026-10-11T14:00:00+07:00 | 1.0.0 | Khởi tạo Schema SMP; kiểm tra các trường bắt buộc, whitelist ngày tháng.
*/

'use strict';

const { fail } = require('./mfo.payload.js');

const GENDERS = new Set(['NAM', 'NU', 'KHAC']);
const CHILD_TYPES = new Set(['BIOLOGICAL', 'ADOPTIVE', 'FOSTER', 'STEPCHILD', 'OTHER', 'CON_DE', 'CON_NUOI', 'CON_DO_DAU', 'CON_RIENG', 'KHAC']);
// <2026-10-29T20:20:00+07:00> Mục đích: Bỏ child_order khỏi cấm. Lý do: thứ tự con do EU khai ở Cửa 2 để lưu sổ.
const FORBIDDEN = ['generation', 'father_id', 'mother_id', 'parent_union_id', 'granted_generation'];
function boolOf(value) {
  if (value === true || value === false) return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

function intOf(value, min, max) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return undefined;
  return n;
}

function textOf(value) {
  return String(value || '').trim();
}

function datePart(raw, field, min, max, out) {
  if (raw[field] == null || raw[field] === '') return;
  const n = intOf(raw[field], min, max);
  if (n === undefined) fail('SMP có ngày không hợp lệ.', 422, 'MFO_SMP_INVALID');
  out[field] = n;
}

function optionalDates(raw, out) {
  datePart(raw, 'birth_day', 1, 31, out);
  datePart(raw, 'birth_month', 1, 12, out);
  datePart(raw, 'birth_year', 1, 3000, out);
  datePart(raw, 'death_day', 1, 31, out);
  datePart(raw, 'death_month', 1, 12, out);
  datePart(raw, 'death_year', 1, 3000, out);
  const birthLunar = boolOf(raw.is_birth_lunar);
  const deathLunar = boolOf(raw.is_death_lunar);
  if (birthLunar != null) out.is_birth_lunar = birthLunar;
  if (deathLunar != null) out.is_death_lunar = deathLunar;
  if (textOf(raw.birth_note)) out.birth_note = textOf(raw.birth_note);
  if (textOf(raw.death_note)) out.death_note = textOf(raw.death_note);
  if (textOf(raw.alias)) out.alias = textOf(raw.alias);
  if (raw.origin_address !== undefined) out.origin_address = raw.origin_address;
  if (raw.residence_address !== undefined) out.residence_address = raw.residence_address;
  if (raw.contact !== undefined) out.contact = raw.contact;
  if (textOf(raw.note)) out.note = textOf(raw.note);
}

function baseSmp(raw, isClan) {
  FORBIDDEN.forEach((field) => {
    if (raw[field] != null) fail('EU không được gửi đời hoặc cha mẹ.', 422, 'MFO_SMP_FORBIDDEN');
  });
  const fullName = textOf(raw.full_name || raw.partner_full_name);
  const gender = String(raw.gender || raw.partner_gender || '').toUpperCase();
  const alive = boolOf(raw.is_alive != null ? raw.is_alive : raw.partner_is_alive);
  if (!fullName) fail('SMP thiếu họ tên.', 422, 'MFO_SMP_INVALID');
  if (!GENDERS.has(gender)) fail('SMP thiếu giới tính.', 422, 'MFO_SMP_INVALID');
  if (alive == null) fail('SMP thiếu còn sống hay đã mất.', 422, 'MFO_SMP_INVALID');
  const out = {
    full_name: fullName,
    gender,
    is_clan: isClan,
    is_alive: alive,
  };
  optionalDates(raw, out);
  if (alive === false && !out.death_year && !out.death_note) {
    out.death_note = out.death_note || null;
  }
  return out;
}

function childSmp(raw) {
  const out = baseSmp(raw, true);
  const childType = String(raw.child_type || '').toUpperCase();
  if (!CHILD_TYPES.has(childType)) fail('Con phải có child_type.', 422, 'MFO_SMP_INVALID');
  out.child_type = childType;
  const anonymous = boolOf(raw.is_anonymous);
  if (anonymous != null) out.is_anonymous = anonymous;
  // 🌟 TIẾP NHẬN VÀ LƯU THỨ TỰ CON VÀO STAGING DATA
  const orderRaw = raw.sibling_seq ?? raw.child_order;
  const order = intOf(orderRaw, 1, 99);
  if (order !== undefined && order !== null) {
    out.sibling_seq = order;
    out.child_order = order;
  }
  return out;
}

function spouseSmp(raw) {
  return baseSmp(raw, false);
}

function indexDelta(delta) {
  const children = new Set();
  const spouses = new Set();
  (Array.isArray(delta && delta.draft_children) ? delta.draft_children : []).forEach((row) => {
    if (row && row.id) children.add(String(row.id));
  });
  (Array.isArray(delta && delta.draft_spouses) ? delta.draft_spouses : []).forEach((row) => {
    if (row && row.union_id) spouses.add(String(row.union_id));
  });
  return { children, spouses };
}

function normalizeStaging(raw, delta) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const index = indexDelta(delta);
  const out = {};
  Object.keys(source).forEach((key) => {
    const item = source[key];
    if (!item || typeof item !== 'object') fail('SMP không đúng dạng.', 422, 'MFO_SMP_INVALID');
    if (index.children.has(key)) out[key] = childSmp(item);
    else if (index.spouses.has(key)) out[key] = spouseSmp(item);
    else if (key === 'line-0' || key === 'line0') out[key] = baseSmp(item, true);
    else fail('SMP không thuộc người nháp của khung.', 422, 'MFO_SMP_UNKNOWN');
  });
  return out;
}

/**
 * [AMEND-MFO-2026-01 V3.2 - WP02-T03] Đánh giá độ đầy đủ 100% thông tin định danh
 * của toàn bộ nút trong lô 5L tại Backend (Single Source of Truth cho Adaptive Auto-Advance
 * ở Cửa 1 và chốt chặn INV-05 ở Cửa 2).
 *
 * @param {object} payload - proposals.payload
 * @returns {{
 *   isComplete: boolean,
 *   totalNodes: number,
 *   concretizedCount: number,
 *   missingKeys: string[],
 *   reusedExistingMembers: Array<{ key: string, existingMemberId: string, fullName: string }>,
 * }}
 */
function isMemberInfoComplete(smp) {
  if (!smp || typeof smp !== 'object') return false;
  const fullName = textOf(smp.full_name || smp.partner_full_name);
  const gender = String(smp.gender || smp.partner_gender || '').toUpperCase();
  const alive = boolOf(smp.is_alive != null ? smp.is_alive : smp.partner_is_alive);
  return Boolean(fullName) && GENDERS.has(gender) && alive !== null;
}

function evaluateConcretizationCompleteness(payload = {}) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const lotMode = String(p.lot_mode || 'ANCHORED').toUpperCase();
  const delta = p.canvas_delta && typeof p.canvas_delta === 'object' ? p.canvas_delta : {};
  const staging = p.smp_staging_data && typeof p.smp_staging_data === 'object' ? p.smp_staging_data : {};

  const missingKeys = [];
  const reusedExistingMembers = [];
  let totalNodes = 0;
  let concretizedCount = 0;

  // 1. Kiểm tra nút đỉnh Line 0 nếu là lô UNANCHORED hoặc CLAN_SETUP
  if (lotMode === 'UNANCHORED' || lotMode === 'CLAN_SETUP') {
    totalNodes += 1;
    const line0Node = p.line0_draft_node || staging['line-0'] || staging.line0 || null;
    if (isMemberInfoComplete(line0Node)) {
      concretizedCount += 1;
      const reusedId = line0Node?.reused_existing_member_id || line0Node?.existing_member_id || null;
      if (reusedId) {
        reusedExistingMembers.push({
          key: 'line-0',
          existingMemberId: String(reusedId),
          fullName: textOf(line0Node.full_name),
        });
      }
    } else {
      missingKeys.push('line-0');
    }
  }

  // 2. Kiểm tra toàn bộ con nháp trong canvas_delta.draft_children
  const draftChildren = Array.isArray(delta.draft_children) ? delta.draft_children : [];
  for (const child of draftChildren) {
    if (!child || !child.id) continue;
    const key = String(child.id);
    totalNodes += 1;
    const smp = staging[key];
    const childType = String(smp?.child_type || '').toUpperCase();
    if (isMemberInfoComplete(smp) && CHILD_TYPES.has(childType)) {
      concretizedCount += 1;
      const reusedId = smp?.reused_existing_member_id || smp?.existing_member_id || null;
      if (reusedId) {
        reusedExistingMembers.push({
          key,
          existingMemberId: String(reusedId),
          fullName: textOf(smp.full_name),
        });
      }
    } else {
      missingKeys.push(key);
    }
  }

  // 3. Kiểm tra toàn bộ hôn phối nháp trong canvas_delta.draft_spouses
  const draftSpouses = Array.isArray(delta.draft_spouses) ? delta.draft_spouses : [];
  for (const spouse of draftSpouses) {
    if (!spouse || !spouse.union_id) continue;
    const key = String(spouse.union_id);
    totalNodes += 1;
    const smp = staging[key];
    if (isMemberInfoComplete(smp)) {
      concretizedCount += 1;
      const reusedId = smp?.reused_existing_member_id || smp?.existing_member_id || null;
      if (reusedId) {
        reusedExistingMembers.push({
          key,
          existingMemberId: String(reusedId),
          fullName: textOf(smp.full_name || smp.partner_full_name),
        });
      }
    } else {
      missingKeys.push(key);
    }
  }

  return {
    isComplete: missingKeys.length === 0,
    totalNodes,
    concretizedCount,
    missingKeys,
    reusedExistingMembers,
  };
}

module.exports = {
  normalizeStaging,
  evaluateConcretizationCompleteness,
};
