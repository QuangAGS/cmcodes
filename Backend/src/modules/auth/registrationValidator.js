/**
 * ============================================================================
 * PATH       : src/modules/auth/registrationValidator.js
 * DATETIME   : 2026-12-12T11:05:00+07:00
 * VERSION    : 1.8.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - Căn cứ: AMEND-RP-OP-2026-01-V1.1, UAT-IMP4/5/6 & PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1.
 * - [1.8.0-UNIFIED-E2E-V2.1]: Bổ sung các trường phân tầng SP-CORE / SP-EXTENDED
 *   và RAP Seed (`anchor_discovery_status`, `needs_unanchored_grant`, `suggested_lot_title`,
 *   `source_citation`, `rap_scope`, `sp_core`, `sp_extended`).
 * - Tuân thủ nguyên tắc Q1 (bảo tồn luồng cũ), Q2 (bảo toàn contract), Q3 (chuẩn tài liệu).
 * CHANGELOGS :
 * - 2026-12-12 (1.9.0-UAT-IMP13-SAMF-EXTENDED-SCHEMA): Bổ sung alias_name, birth_place_obj, origin_address_obj, current_residence, current_residence_obj, residence_address_obj, birth_note, death_note, is_birth_lunar, is_death_lunar vào REGISTRATION_SCHEMA để không bị cắt bỏ khi đăng ký và bổ sung hồ sơ REVISION (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-11-22 (1.7.0): UAT-IMP6 Clan Setup fields.
 * - 2026-12-01 (1.8.0): Thêm RAP Seed V2.1 fields vào REGISTRATION_SCHEMA.
 * ============================================================================
 */

'use strict';

const { isValidPhoneNumber, normalizeCanonicalPhone } = require('../../shared/utils/slug.utils');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(0(3|5|7|8|9)[0-9]{8}|\+[1-9][0-9]{6,14})$/;
const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;

const REGISTRATION_SCHEMA = {
  full_name: { type: 'string', required: true, max: 100 },
  alias: { type: 'string', required: false, max: 100 },
  gender: { type: 'string', required: true, enum: ['NAM', 'NU', 'KHAC'] },
  birth_year: { type: 'number', required: false, min: 1800, max: new Date().getFullYear() },
  birth_month: { type: 'number', required: false, min: 1, max: 12 },
  birth_day: { type: 'number', required: false, min: 1, max: 31 },
  birth_place: { type: 'string', required: false, max: 200 },
  death_year: { type: 'number', required: false, min: 1800, max: new Date().getFullYear() },
  is_alive: { type: 'boolean', required: false, default: true },
  generation: { type: 'number', required: false, min: 1, max: 20 },
  phone: {
    type: 'string',
    required: false,
    max: 25,
    customValidate: (val) => isValidPhoneNumber(val, 'VN'),
    normalize: (val) => normalizeCanonicalPhone(val, 'VN') || String(val).trim(),
    patternMessage: 'Số điện thoại không đúng định dạng quốc gia hoặc quốc tế E.164 (VD: 0912345678 hoặc +14085551234).'
  },
  email: {
    type: 'string',
    required: false,
    max: 100,
    pattern: EMAIL_REGEX,
    patternMessage: 'Email không đúng định dạng hợp lệ.'
  },
  member_role: { type: 'string', required: false, max: 50, default: 'THANH_VIEN' },
  branch_name: { type: 'string', required: false, max: 100 },
  father_name: { type: 'string', required: false, max: 100 },
  mother_name: { type: 'string', required: false, max: 100 },
  grandfather_name: { type: 'string', required: false, max: 100 },
  grandmother_name: { type: 'string', required: false, max: 100 },
  address: { type: 'string', required: false, max: 500 },
  note: { type: 'string', required: false, max: 1000 },
  claimed_member_id: {
    type: 'string',
    required: false,
    max: 36,
    pattern: UUID_REGEX,
    patternMessage: 'claimed_member_id phải đúng định dạng chuẩn UUID.'
  },
  proof_documents: { type: 'array', required: false },
  social_profiles: { type: 'object', required: false },
  social_links: { type: 'array', required: false },
  referrer_name: { type: 'string', required: false, max: 120 },
  referrer_phone: {
    type: 'string',
    required: false,
    max: 25,
    customValidate: (val) => isValidPhoneNumber(val, 'VN'),
    normalize: (val) => normalizeCanonicalPhone(val, 'VN') || String(val).trim(),
    patternMessage: 'Số điện thoại người giới thiệu không đúng định dạng quốc gia hoặc quốc tế E.164 (VD: 0912345678 hoặc +14085551234).',
  },
  referrer_phone_country: { type: 'string', required: false, max: 10 },
  referrer_info: { type: 'object', required: false },
  elder_name: { type: 'string', required: false, max: 120 },
  elder_phone: {
    type: 'string',
    required: false,
    max: 25,
    customValidate: (val) => isValidPhoneNumber(val, 'VN'),
    normalize: (val) => normalizeCanonicalPhone(val, 'VN') || String(val).trim(),
    patternMessage: 'Số điện thoại người cao niên xác minh không đúng định dạng quốc gia hoặc quốc tế E.164.',
  },
  child_type: {
    type: 'string',
    required: false,
    enum: ['CON_DE', 'CON_DAU', 'CON_RE', 'CON_NUOI', 'CON_DO_DAU', 'CON_RIENG', 'KHAC'],
  },
  temp_relationship: {
    type: 'string',
    required: false,
    enum: ['CON_DE', 'CON_DAU', 'CON_RE', 'CON_NUOI', 'CON_DO_DAU', 'CON_RIENG', 'KHAC'],
  },
  claim_mode: {
    type: 'string',
    required: false,
    enum: ['CLAIM_EM', 'NEW_PROFILE_21', 'CLAN_SETUP'],
  },
  claim_verification: { type: 'object', required: false },
  setup_purpose: {
    type: 'string',
    required: false,
    enum: ['FAMILY_START', 'CLAN_DIGITIZE', 'FAMILY_CONNECT', 'OTHER'],
  },
  known_generations: {
    type: 'string',
    required: false,
    enum: ['1_2', '3_4', '5_PLUS'],
  },
  earliest_ancestor_name: { type: 'string', required: false, max: 120 },
  clan_origin_place: { type: 'string', required: false, max: 200 },
  agreed_rules: { type: 'boolean', required: false },
  agreed_rules_snapshot: { type: 'string', required: false, max: 30000 },
  agreed_tos_version: { type: 'string', required: false, max: 20 },
  agreed_clan_rules_version: { type: 'number', required: false, min: 1 },
  // [UNIFIED-E2E-V2.1] Các trường RAP Seed & phân tầng SP-CORE / SP-EXTENDED
  anchor_discovery_status: {
    type: 'string',
    required: false,
    enum: ['KNOWN_EP', 'UNKNOWN_EP'],
  },
  needs_unanchored_grant: { type: 'boolean', required: false },
  suggested_lot_title: { type: 'string', required: false, max: 200 },
  source_citation: { type: 'string', required: false, max: 500 },
  rap_scope: { type: 'string', required: false, max: 20 },
  sp_core: { type: 'object', required: false },
  sp_extended: { type: 'object', required: false },
  // [UAT-IMP13-QX-SSOT] Bảo toàn trọn vẹn các trường mở rộng SAMF & địa chỉ cấu trúc
  alias_name: { type: 'string', required: false, max: 100 },
  birth_place_obj: { type: 'object', required: false },
  origin_address_kind: { type: 'string', required: false, max: 30 },
  origin_address_obj: { type: 'object', required: false },
  current_residence: { type: 'string', required: false, max: 500 },
  current_residence_obj: { type: 'object', required: false },
  residence_address_kind: { type: 'string', required: false, max: 30 },
  residence_address_obj: { type: 'object', required: false },
  birth_note: { type: 'string', required: false, max: 500 },
  death_month: { type: 'number', required: false, min: 1, max: 12 },
  death_day: { type: 'number', required: false, min: 1, max: 31 },
  death_note: { type: 'string', required: false, max: 500 },
  is_birth_lunar: { type: 'boolean', required: false },
  is_death_lunar: { type: 'boolean', required: false },
  is_clan: { type: 'boolean', required: false },
  branch_id: { type: 'string', required: false, max: 36 },
};

function formatSamfAddressObj(addr) {
  if (!addr || typeof addr !== 'object') return '';
  if (addr.full_text) return String(addr.full_text).trim();
  if (addr.full_address) return String(addr.full_address).trim();
  const main = [addr.line1, addr.line2, addr.sub_locality, addr.locality, addr.admin_area || addr.province]
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .join(', ');
  const note = String(addr.notes || '').trim();
  if (main && note) return `${main} (Địa chỉ cũ: ${note})`;
  return main || note || '';
}

function normalizeIncomingSpafV2(raw = {}) {
  if (!raw || typeof raw !== 'object') return {};
  const isSpafV2 =
    raw.schema_version === '2.0-NOP' ||
    Boolean(raw.application_context || raw.lineage_and_family || raw.governance_and_proofs);

  if (!isSpafV2) {
    return { ...raw };
  }

  const appCtx = raw.application_context && typeof raw.application_context === 'object'
    ? raw.application_context
    : {};
  const applicant = raw.applicant && typeof raw.applicant === 'object'
    ? raw.applicant
    : {};
  const lineage = raw.lineage_and_family && typeof raw.lineage_and_family === 'object'
    ? raw.lineage_and_family
    : {};
  const gov = raw.governance_and_proofs && typeof raw.governance_and_proofs === 'object'
    ? raw.governance_and_proofs
    : {};
  const clanSetup = raw.clan_setup_info && typeof raw.clan_setup_info === 'object'
    ? raw.clan_setup_info
    : {};

  const ctxCode = raw.context_code || appCtx.ctx_code || null;
  const anchorType =
    raw.anchor_type ||
    lineage.anchor_spec?.anchor_level ||
    lineage.anchor_spec?.anchor_type ||
    null;

  const fatherName =
    raw.father_name ||
    (lineage.father && !lineage.father.is_unknown ? lineage.father.full_name : '') ||
    '';
  const motherName =
    raw.mother_name ||
    (lineage.mother && !lineage.mother.is_unknown ? lineage.mother.full_name : '') ||
    '';
  const grandfatherName =
    raw.grandfather_name ||
    (lineage.grandfather && !lineage.grandfather.is_unknown ? lineage.grandfather.full_name : '') ||
    '';
  const grandmotherName =
    raw.grandmother_name ||
    (lineage.grandmother && !lineage.grandmother.is_unknown ? lineage.grandmother.full_name : '') ||
    '';

  const bInfo = applicant.birth_date_info || {};
  const dInfo = applicant.death_date_info || {};
  const secAns = gov.security_answers || {};
  const hasSecAnswers = Boolean(
    secAns.father_name_answer || secAns.mother_name_answer || secAns.birth_or_branch_answer
  );

  const claimMode =
    raw.claim_mode ||
    (ctxCode === 'CTX-05'
      ? 'CLAN_SETUP'
      : appCtx.mode === 'SELF_CLAIM' || ctxCode === 'CTX-02'
        ? 'CLAIM_EM'
        : 'NEW_PROFILE_21');

  const anchorDiscoveryStatus =
    raw.anchor_discovery_status ||
    (ctxCode === 'CTX-05'
      ? undefined
      : appCtx.mode === 'SELF_CLAIM' || raw.claimed_member_id || appCtx.target_member_id
        ? 'KNOWN_EP'
        : anchorType === 'ANC-0'
          ? 'UNKNOWN_EP'
          : 'KNOWN_EP');

  const clanRelation = raw.triage_answers?.clanRelation || appCtx.triage_metadata?.clan_relation || '';
  const isClanFlag =
    typeof raw.is_clan === 'boolean'
      ? raw.is_clan
      : clanRelation === 'noi'
        ? true
        : clanRelation === 'ngoai' || clanRelation === 'dau_re'
          ? false
          : undefined;

  return {
    ...raw,
    full_name: raw.full_name || applicant.full_name || '',
    alias: raw.alias || applicant.alias_name || undefined,
    alias_name: raw.alias_name || applicant.alias_name || undefined,
    gender: raw.gender || applicant.gender || 'NAM',
    is_alive: raw.is_alive !== undefined ? raw.is_alive : applicant.is_alive !== false,
    birth_day: raw.birth_day ?? bInfo.day ?? undefined,
    birth_month: raw.birth_month ?? bInfo.month ?? undefined,
    birth_year: raw.birth_year ?? bInfo.year ?? undefined,
    is_birth_lunar: raw.is_birth_lunar !== undefined ? raw.is_birth_lunar : bInfo.is_lunar,
    birth_note: raw.birth_note || bInfo.lunar_year_text || undefined,
    death_day: raw.death_day ?? dInfo?.day ?? undefined,
    death_month: raw.death_month ?? dInfo?.month ?? undefined,
    death_year: raw.death_year ?? dInfo?.year ?? undefined,
    is_death_lunar: raw.is_death_lunar !== undefined ? raw.is_death_lunar : dInfo?.is_lunar,
    death_note: raw.death_note || dInfo?.burial_place || undefined,
    phone: raw.phone || applicant.contact?.phone || undefined,
    email: raw.email || applicant.contact?.email || undefined,
    origin_address_obj: raw.origin_address_obj || applicant.hometown_address || undefined,
    birth_place_obj: raw.birth_place_obj || applicant.hometown_address || undefined,
    residence_address_obj: raw.residence_address_obj || applicant.current_residence || undefined,
    current_residence_obj: raw.current_residence_obj || applicant.current_residence || undefined,
    birth_place:
      raw.birth_place ||
      formatSamfAddressObj(applicant.hometown_address) ||
      undefined,
    address:
      raw.address ||
      formatSamfAddressObj(applicant.current_residence) ||
      undefined,
    note: raw.note || applicant.biography || clanSetup.description || undefined,
    father_name: fatherName || undefined,
    mother_name: motherName || undefined,
    grandfather_name: grandfatherName || undefined,
    grandmother_name: grandmotherName || undefined,
    claimed_member_id: raw.claimed_member_id || appCtx.target_member_id || undefined,
    claim_mode: claimMode,
    anchor_discovery_status: anchorDiscoveryStatus,
    needs_unanchored_grant:
      raw.needs_unanchored_grant !== undefined
        ? raw.needs_unanchored_grant
        : anchorDiscoveryStatus === 'UNKNOWN_EP',
    referrer_name: raw.referrer_name || gov.referrer?.full_name || undefined,
    referrer_phone: raw.referrer_phone || gov.referrer?.phone || undefined,
    earliest_ancestor_name:
      raw.earliest_ancestor_name || clanSetup.founderAncestorName || undefined,
    clan_origin_place:
      raw.clan_origin_place || clanSetup.ancestralHallPlace || undefined,
    is_clan: isClanFlag,
    claim_verification:
      raw.claim_verification ||
      (hasSecAnswers
        ? {
            layer1_lineage: secAns.father_name_answer || '',
            layer2_branch_origin: secAns.mother_name_answer || '',
            layer3_note: secAns.birth_or_branch_answer || '',
            security_answers: secAns,
          }
        : undefined),
  };
}

function validateRegistrationProfile(rawInput = {}) {
  const data = normalizeIncomingSpafV2(rawInput);
  const cleanData = {};

  for (const [key, rule] of Object.entries(REGISTRATION_SCHEMA)) {
    let val = data[key];

    if (val === undefined || val === null || val === '') {
      if (rule.required) {
        const err = new Error(`Trường [${key}] là bắt buộc.`);
        err.status = 400;
        err.code = 'VALIDATION_REQUIRED';
        throw err;
      }
      if (rule.default !== undefined) {
        cleanData[key] = rule.default;
      }
      continue;
    }

    if (rule.type === 'number' && typeof val === 'string' && !isNaN(val)) {
      val = Number(val);
    }

    if (rule.type === 'boolean' && typeof val === 'string') {
      val = val === 'true' || val === '1';
    }

    if (rule.type === 'array') {
      if (!Array.isArray(val)) {
        const err = new Error(`Trường [${key}] phải là mảng.`);
        err.status = 400;
        err.code = 'VALIDATION_TYPE';
        throw err;
      }
      cleanData[key] = val;
      continue;
    }

    if (rule.type === 'object') {
      if (typeof val !== 'object' || Array.isArray(val)) {
        const err = new Error(`Trường [${key}] phải là object.`);
        err.status = 400;
        err.code = 'VALIDATION_TYPE';
        throw err;
      }
      cleanData[key] = val;
      continue;
    }

    if (typeof val !== rule.type) {
      const err = new Error(`Trường [${key}] phải là ${rule.type}.`);
      err.status = 400;
      err.code = 'VALIDATION_TYPE';
      throw err;
    }

    if (rule.type === 'string' && rule.max && val.length > rule.max) {
      const err = new Error(`Trường [${key}] không được vượt quá ${rule.max} ký tự.`);
      err.status = 400;
      err.code = 'VALIDATION_MAX';
      throw err;
    }

    if (rule.pattern && typeof val === 'string' && !rule.pattern.test(val.trim())) {
      const err = new Error(rule.patternMessage || `Trường [${key}] sai định dạng.`);
      err.status = 400;
      err.code = 'VALIDATION_FORMAT';
      throw err;
    }

    if (rule.customValidate && typeof val === 'string') {
      if (!rule.customValidate(val)) {
        const err = new Error(rule.patternMessage || `Trường [${key}] sai định dạng.`);
        err.status = 400;
        err.code = 'VALIDATION_FORMAT';
        throw err;
      }
      if (typeof rule.normalize === 'function') {
        val = rule.normalize(val);
      }
    }

    if (rule.type === 'number') {
      if (rule.min !== undefined && val < rule.min) {
        const err = new Error(`Trường [${key}] phải >= ${rule.min}.`);
        err.status = 400;
        err.code = 'VALIDATION_MIN';
        throw err;
      }
      if (rule.max !== undefined && val > rule.max) {
        const err = new Error(`Trường [${key}] phải <= ${rule.max}.`);
        err.status = 400;
        err.code = 'VALIDATION_MAX';
        throw err;
      }
    }

    if (rule.enum && !rule.enum.includes(val)) {
      const err = new Error(`Giá trị [${val}] không hợp lệ cho [${key}].`);
      err.status = 400;
      err.code = 'VALIDATION_ENUM';
      throw err;
    }

    cleanData[key] = val;
  }

  // Bảo toàn nguyên vẹn gói SPAF v2.0-NOP (CTX-01..06) sau khi đã kiểm tra & trích xuất
  if (
    data.schema_version === '2.0-NOP' ||
    data.application_context ||
    data.lineage_and_family ||
    data.governance_and_proofs
  ) {
    cleanData.schema_version = data.schema_version || '2.0-NOP';
    if (data.context_code) cleanData.context_code = data.context_code;
    if (data.anchor_type) cleanData.anchor_type = data.anchor_type;
    if (data.target_tenant_id) cleanData.target_tenant_id = data.target_tenant_id;
    if (data.application_context) cleanData.application_context = data.application_context;
    if (data.applicant) cleanData.applicant = data.applicant;
    if (data.lineage_and_family) cleanData.lineage_and_family = data.lineage_and_family;
    if (data.governance_and_proofs) cleanData.governance_and_proofs = data.governance_and_proofs;
    if (data.clan_setup_info) cleanData.clan_setup_info = data.clan_setup_info;
    if (data.triage_metadata) cleanData.triage_metadata = data.triage_metadata;
    if (data.triage_answers) cleanData.triage_answers = data.triage_answers;
    if (Array.isArray(data.relatives)) cleanData.relatives = data.relatives;
  }

  return cleanData;
}

module.exports = {
  validateRegistrationProfile,
  REGISTRATION_SCHEMA,
  EMAIL_REGEX,
  PHONE_REGEX,
  UUID_REGEX
};
