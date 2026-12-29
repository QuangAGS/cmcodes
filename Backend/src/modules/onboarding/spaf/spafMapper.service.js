/**
 * ============================================================================
 * PATH       : src/modules/onboarding/spaf/spafMapper.service.js
 * DATETIME   : 2026-12-14T11:10:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE1
 * DESCRIPTION:
 * - Bộ ánh xạ đối xứng hai chiều giữa dữ liệu biểu mẫu SAMF (StandardMemberForm,
 *   AddressForm, FlexibleLunarDateInput) và định dạng chuẩn SPAF v2.0-NOP.
 * - Xuất 2 hàm lõi đối xứng: toCanonicalSpaf() và fromCanonicalSpaf().
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T11:10:00+07:00: Khởi tạo toCanonicalSpaf & fromCanonicalSpaf khớp 100% cấu trúc SAMF (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const {
  SPAF_SCHEMA_VERSION,
  NEUTRAL_RELATIVE_ROLES,
  validateSpafPayload,
} = require('./spaf.schema');

/**
 * - Mục đích: Chuẩn hóa số điện thoại về định dạng E.164 (+84...).
 * - Lý do: Đồng nhất định danh giữa luồng LP (/auth), Single Active Case Guard (429) và hồ sơ thành viên.
 * - Cách giải quyết: Chuyển đầu số 0 nội địa sang +84 và loại bỏ khoảng trắng, dấu gạch ngang.
 */
function normalizePhoneE164(rawPhone, defaultCountryCode = '+84') {
  if (!rawPhone) return null;
  const cleaned = String(rawPhone).replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('0') && defaultCountryCode === '+84') {
    return `+84${cleaned.slice(1)}`;
  }
  return `${defaultCountryCode}${cleaned}`;
}

/**
 * - Mục đích: Chuẩn hóa đối tượng địa chỉ khớp 100% với AddressForm.jsx (EMPTY_ADDRESS).
 * - Lý do: Đảm bảo SamfSpafWrapper.jsx nạp ngược lại AddressForm không bị mất cấp hành chính hoặc ghi chú địa chỉ cũ.
 * - Cách giải quyết: Ánh xạ đầy đủ country_code, admin_area, locality, sub_locality, line1, line2, postal_code, full_address, notes.
 */
function normalizeSamfAddressObject(addr, fallbackText = '') {
  const src = addr && typeof addr === 'object' ? addr : {};
  return {
    address_id: src.address_id || src.id || '',
    country_code: src.country_code || 'VN',
    admin_area: src.admin_area || src.province_name || '',
    locality: src.locality || src.district_name || '',
    sub_locality: src.sub_locality || src.ward_name || '',
    line1: src.line1 || '',
    line2: src.line2 || '',
    postal_code: src.postal_code || '',
    full_address: src.full_address || String(fallbackText || '').trim(),
    notes: src.notes || '',
  };
}

/**
 * - Mục đích: Chuẩn hóa cấu trúc ngày Âm/Dương linh hoạt khớp FlexibleLunarDateInput.jsx.
 * - Lý do: Người cao tuổi có thể chỉ nhớ năm, con giáp Can Chi (note), hoặc ngày giỗ Âm lịch.
 * - Cách giải quyết: Bảo toàn đủ 5 trường { day, month, year, is_lunar, note }.
 */
function normalizeSamfDateStruct(raw = {}, prefix = 'birth', defaultIsLunar = false) {
  const nested = raw[`${prefix}_date`] && typeof raw[`${prefix}_date`] === 'object'
    ? raw[`${prefix}_date`]
    : {};

  const dayVal = raw[`${prefix}_day`] ?? nested.day ?? '';
  const monthVal = raw[`${prefix}_month`] ?? nested.month ?? '';
  const yearVal = raw[`${prefix}_year`] ?? nested.year ?? '';
  const isLunarVal = raw[`is_${prefix}_lunar`] ?? nested.is_lunar ?? defaultIsLunar;
  const noteVal = raw[`${prefix}_note`] ?? nested.note ?? '';

  return {
    day: dayVal === '' || dayVal == null ? '' : Number(dayVal) || '',
    month: monthVal === '' || monthVal == null ? '' : Number(monthVal) || '',
    year: yearVal === '' || yearVal == null ? '' : Number(yearVal) || '',
    is_lunar: Boolean(isLunarVal),
    note: String(noteVal || '').trim(),
  };
}

/**
 * - Mục đích: Chuẩn hóa một bản ghi thân nhân về 5 nhãn trung tính của SPAF v2.0-NOP.
 * - Lý do: Thống nhất các vai trò tiền nhân/hôn phối từ SAMF summary box (Cha, Mẹ, Ông, Bà, Vợ/Chồng)
 *          và hỗ trợ người không rõ thông tin (is_unknown) hoặc người đã mất không có tài khoản.
 * - Cách giải quyết: Chuẩn hóa role thuộc {CHA, ME, ONG, BA, VO_CHONG} kèm gói dữ liệu SAMF của thân nhân.
 */
function normalizeSpafRelative(rel = {}) {
  const roleAliasMap = {
    FATHER: 'CHA',
    CHA: 'CHA',
    MOTHER: 'ME',
    ME: 'ME',
    GRANDFATHER: 'ONG',
    ONG: 'ONG',
    GRANDMOTHER: 'BA',
    BA: 'BA',
    SPOUSE: 'VO_CHONG',
    VO: 'VO_CHONG',
    CHONG: 'VO_CHONG',
    VO_CHONG: 'VO_CHONG',
  };

  const normalizedRole = roleAliasMap[String(rel.role || '').toUpperCase()] || 'CHA';
  const safeRole = NEUTRAL_RELATIVE_ROLES.includes(normalizedRole) ? normalizedRole : 'CHA';
  const isUnknown = Boolean(rel.is_unknown);
  const isAlive = isUnknown ? true : rel.is_alive !== false;

  return {
    role: safeRole,
    is_unknown: isUnknown,
    is_alive: isAlive,
    has_no_account: Boolean(rel.has_no_account ?? !isAlive ?? isUnknown),
    linked_member_id: rel.linked_member_id || null,
    full_name: isUnknown ? '' : String(rel.full_name || '').trim(),
    gender:
      rel.gender ||
      (safeRole === 'ME' || safeRole === 'BA' ? 'NU' : 'NAM'),
    is_clan: typeof rel.is_clan === 'boolean' ? rel.is_clan : null,
    child_type: rel.child_type || 'BIOLOGICAL',
    birth_date: isUnknown
      ? { day: '', month: '', year: '', is_lunar: false, note: '' }
      : normalizeSamfDateStruct(rel, 'birth', false),
    death_date:
      isUnknown || isAlive
        ? { day: '', month: '', year: '', is_lunar: true, note: '' }
        : normalizeSamfDateStruct(rel, 'death', true),
    origin_address: isUnknown
      ? normalizeSamfAddressObject({})
      : normalizeSamfAddressObject(rel.origin_address_obj || rel.origin_address, rel.birth_place),
    residence_address: isUnknown
      ? normalizeSamfAddressObject({})
      : normalizeSamfAddressObject(rel.residence_address_obj || rel.residence_address, rel.current_residence),
    note: isUnknown ? '' : String(rel.note || '').trim(),
  };
}

/**
 * - Mục đích: Chuyển đổi dữ liệu biểu mẫu SAMF / Pre-NOP sang chuẩn SPAF v2.0-NOP.
 * - Lý do: Lưu trữ đồng nhất vào onboarding_cases.metadata.spaf.
 * - Cách giải quyết: Ánh xạ 12 trường SPF lõi + Extents + 5 nhãn thân nhân trung tính, giữ lại
 *                   dữ liệu đã có ở existingSpaf nếu cập nhật từng phần.
 *
 * @param {object} rawInput
 * @param {object} [existingSpaf=null]
 * @returns {object}
 */
function toCanonicalSpaf(rawInput = {}, existingSpaf = null) {
  const prev = existingSpaf && typeof existingSpaf === 'object' ? existingSpaf : {};
  const prevSpf = prev.spf && typeof prev.spf === 'object' ? prev.spf : {};
  const src = rawInput.spf && typeof rawInput.spf === 'object'
    ? { ...rawInput, ...rawInput.spf }
    : rawInput;

  const isAlive =
    src.is_alive !== undefined
      ? src.is_alive !== false
      : prevSpf.is_alive !== undefined
        ? prevSpf.is_alive !== false
        : true;

  const spf = {
    full_name: String(src.full_name ?? prevSpf.full_name ?? '').trim(),
    gender: ['NAM', 'NU', 'KHAC'].includes(src.gender)
      ? src.gender
      : (prevSpf.gender || 'NAM'),
    is_alive: isAlive,
    birth_date: normalizeSamfDateStruct(
      { ...(prevSpf.birth_date || {}), ...src },
      'birth',
      false
    ),
    death_date: isAlive
      ? { day: '', month: '', year: '', is_lunar: true, note: '' }
      : normalizeSamfDateStruct(
          { ...(prevSpf.death_date || {}), ...src },
          'death',
          true
        ),
    is_clan:
      typeof src.is_clan === 'boolean'
        ? src.is_clan
        : typeof prevSpf.is_clan === 'boolean'
          ? prevSpf.is_clan
          : null,
    child_type: src.child_type || prevSpf.child_type || 'BIOLOGICAL',
    alias: String(src.alias ?? prevSpf.alias ?? '').trim(),
    origin_address: {
      kind: src.origin_address_kind || prevSpf.origin_address?.kind || 'ORIGIN',
      ...normalizeSamfAddressObject(
        src.origin_address_obj || src.origin_address || prevSpf.origin_address,
        src.birth_place
      ),
    },
    residence_address: {
      kind: src.residence_address_kind || prevSpf.residence_address?.kind || 'RESIDENCE',
      ...normalizeSamfAddressObject(
        src.residence_address_obj || src.residence_address || prevSpf.residence_address,
        src.current_residence
      ),
    },
    contact: {
      phone: normalizePhoneE164(
        src.phone ?? src.contact?.phone ?? prevSpf.contact?.phone
      ),
      email:
        String(src.email ?? src.contact?.email ?? prevSpf.contact?.email ?? '')
          .trim()
          .toLowerCase() || null,
      social_links: Array.isArray(src.social_links)
        ? src.social_links
        : Array.isArray(src.contact?.social_links)
          ? src.contact.social_links
          : Array.isArray(prevSpf.contact?.social_links)
            ? prevSpf.contact.social_links
            : [{ id: 'soc-1', type: 'Zalo', value: '' }],
    },
    note: String(src.note ?? prevSpf.note ?? '').trim(),
  };

  const rawRelatives = Array.isArray(rawInput.relatives)
    ? rawInput.relatives
    : Array.isArray(prev.relatives)
      ? prev.relatives
      : [];

  return {
    schema_version: SPAF_SCHEMA_VERSION,
    context_code: rawInput.context_code ?? prev.context_code ?? null,
    anchor_type: rawInput.anchor_type ?? prev.anchor_type ?? 'ANC-0',
    target_tenant_id: rawInput.target_tenant_id ?? rawInput.tenant_id ?? prev.target_tenant_id ?? null,
    target_branch_id: rawInput.target_branch_id ?? prev.target_branch_id ?? null,
    target_anchor_member_id:
      rawInput.target_anchor_member_id ??
      rawInput.claimed_member_id ??
      prev.target_anchor_member_id ??
      null,
    generation:
      rawInput.generation !== undefined && rawInput.generation !== ''
        ? Number(rawInput.generation)
        : prev.generation ?? null,
    clan_setup_info: rawInput.clan_setup_info ?? prev.clan_setup_info ?? null,
    triage_answers: {
      ...(prev.triage_answers || {}),
      ...(rawInput.triage_answers || {}),
    },
    spf,
    relatives: rawRelatives.map(normalizeSpafRelative),
    updated_at: new Date().toISOString(),
  };
}

/**
 * - Mục đích: Đổ ngược dữ liệu từ SPAF v2.0-NOP thành props phẳng tương thích 100% với StandardMemberForm.jsx.
 * - Lý do: Giúp SamfSpafWrapper.jsx hiển thị chính xác toàn bộ dữ liệu đã lưu nháp hoặc trả sửa (NEEDS_REVISION).
 * - Cách giải quyết: Bung 12 trường SPF và các đối tượng ngày/địa chỉ/liên hệ về đúng tên biến của SAMF.
 *
 * @param {object} spaf
 * @returns {object}
 */
function fromCanonicalSpaf(spaf) {
  const normalized =
    spaf && validateSpafPayload(spaf, { strict: false }).valid
      ? spaf
      : toCanonicalSpaf(spaf || {});

  const { spf } = normalized;

  return {
    schema_version: normalized.schema_version,
    context_code: normalized.context_code,
    anchor_type: normalized.anchor_type,
    target_tenant_id: normalized.target_tenant_id,
    target_branch_id: normalized.target_branch_id,
    target_anchor_member_id: normalized.target_anchor_member_id,
    generation: normalized.generation,
    clan_setup_info: normalized.clan_setup_info,
    triage_answers: normalized.triage_answers || {},

    full_name: spf.full_name,
    gender: spf.gender,
    is_alive: spf.is_alive,
    birth_day: spf.birth_date.day,
    birth_month: spf.birth_date.month,
    birth_year: spf.birth_date.year,
    is_birth_lunar: spf.birth_date.is_lunar,
    birth_note: spf.birth_date.note,
    death_day: spf.death_date.day,
    death_month: spf.death_date.month,
    death_year: spf.death_date.year,
    is_death_lunar: spf.death_date.is_lunar,
    death_note: spf.death_date.note,
    is_clan: spf.is_clan,
    child_type: spf.child_type,
    alias: spf.alias,
    origin_address_kind: spf.origin_address.kind || 'ORIGIN',
    origin_address_obj: normalizeSamfAddressObject(spf.origin_address),
    birth_place: spf.origin_address.full_address || '',
    residence_address_kind: spf.residence_address.kind || 'RESIDENCE',
    residence_address_obj: normalizeSamfAddressObject(spf.residence_address),
    current_residence: spf.residence_address.full_address || '',
    phone: spf.contact.phone || '',
    email: spf.contact.email || '',
    social_links: spf.contact.social_links || [{ id: 'soc-1', type: 'Zalo', value: '' }],
    note: spf.note,

    relatives: (normalized.relatives || []).map((rel) => ({
      role: rel.role,
      is_unknown: rel.is_unknown,
      is_alive: rel.is_alive,
      has_no_account: rel.has_no_account,
      linked_member_id: rel.linked_member_id,
      full_name: rel.full_name,
      gender: rel.gender,
      is_clan: rel.is_clan,
      child_type: rel.child_type,
      birth_day: rel.birth_date?.day ?? '',
      birth_month: rel.birth_date?.month ?? '',
      birth_year: rel.birth_date?.year ?? '',
      is_birth_lunar: Boolean(rel.birth_date?.is_lunar),
      birth_note: rel.birth_date?.note || '',
      death_day: rel.death_date?.day ?? '',
      death_month: rel.death_date?.month ?? '',
      death_year: rel.death_date?.year ?? '',
      is_death_lunar: rel.death_date?.is_lunar !== false,
      death_note: rel.death_date?.note || '',
      origin_address_obj: normalizeSamfAddressObject(rel.origin_address),
      residence_address_obj: normalizeSamfAddressObject(rel.residence_address),
      note: rel.note || '',
    })),
  };
}

module.exports = {
  normalizePhoneE164,
  normalizeSamfAddressObject,
  normalizeSamfDateStruct,
  normalizeSpafRelative,
  toCanonicalSpaf,
  fromCanonicalSpaf,
};
