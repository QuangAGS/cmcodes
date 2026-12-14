/**
 * PATH       : frontend/src/features/membership/components/RegistrationProfileForm.jsx
 * DATETIME   : 2026-12-12T15:10:00+07:00
 * VERSION    : v3.8.0-SAMF-UAT-IMP11-NATIVE-MODAL
 * DESCRIPTION:
 * - 2026-12-11T14:40:00+07:00 | UAT-IMP11-UX-POLISH-LABELS-AND-VOICE | Đổi tiêu đề Mục 1 thành "Người xin gia nhập họ <tenants.name>*", đổi nhãn nút thành "Nhập/Sửa thông tin", bỏ "(Mở rộng)" ở nhãn input và bổ sung voiceText bật sáng nút Nghe ở Mục 3 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-11T11:05:00+07:00 | UAT-IMP12-UNIFY-SAMF-ALIAS-AND-ADDRESS-OBJ | Đồng bộ 2 chiều khóa alias/alias_name, origin_address_obj/birth_place_obj và residence_address_obj/current_residence_obj với StandardMemberForm (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-11T09:15:00+07:00 | UAT-BUG11-SYNC-ASYNC-DRAFT-VALUE | Đồng bộ state nội bộ khi prop value được khôi phục bất đồng bộ từ API bản nháp ?draft=... để giữ nguyên Tên tự, Quê quán, Nơi thường trú và Tiền nhân 3 đời (Tuân thủ nghiêm ngặt QX Q1-Q4).
 *   - Form hồ sơ đăng ký gia nhập dòng họ (NEW_PROFILE_21) sử dụng trực tiếp
 *     MemberSamfSummaryBox (kèm buildSamfSummaryRows) và StandardMemberForm (asModal=true).
 *   - Tích hợp đầy đủ:
 *     + UAT-IMP5..9: Bảng tóm tắt 2 cột MemberSamfSummaryBox & Modal StandardMemberForm
 *       chuẩn xác props (rows, onOpen, allowUnknown, isUnknown, onToggleUnknown, onConfirm, onClose).
 *     + UAT-IMP10: Hỗ trợ Âm/Dương lịch, Hoa giáp 60 năm (birth_note, death_note),
 *       Thân phận con (child_type), Huyết thống (is_clan) và nút "Không biết" cho thân nhân.
 *     + UAT-IMP11: Chuẩn hóa danh xưng chung (Cha, Mẹ, Ông, Bà, Vợ/Chồng); bộ chọn
 *       duy nhất 1 điểm nối từ danh sách thân nhân đã khai báo; gắn ngữ cảnh số đời
 *       theo đúng người được nối và loại bỏ trường thừa "Quan hệ với dòng họ".
 *     + Q4 Safety: Tự động lưu nháp vào localStorage chống mất dữ liệu khi tải lại trang.
 * CHANGELOGS :
 *   - [v3.11.0-SAMF-UAT-IMP13-HYDRATE-AND-DISPLAY-RELATIVES-SAMF-EXTENDED] (2026-12-12): Khôi phục và hiển thị đầy đủ 100% thông tin mở rộng SAMF (alias, quê quán, nơi ở hiện tại, mạng xã hội, ghi chú âm/dương lịch) cho toàn bộ 5 thân nhân (Cha, Mẹ, Ông, Bà, Vợ/Chồng) từ bản đã lưu của hồ sơ (Tuân thủ nghiêm ngặt QX Q1-Q4).
 *   - [v3.10.0-SAMF-UAT-IMP13-HYDRATE-SP-EXTENDED-FALLBACK] (2026-12-12): Hợp nhất 2 tầng dữ liệu (cấp gốc registration_profile + sp_extended) trong buildInitialState để khôi phục 100% thông tin mở rộng SAMF (alias, quê quán, nơi ở current_address, social_links, tiền nhân 3 đời) khi vào luồng REVISION (Tuân thủ nghiêm ngặt QX Q1-Q4).
 *   - [v3.9.0-SAMF-UAT-IMP11-QX-VERIFIED] (2026-12-10): Sửa đúng props CollapsibleDetailCard (statusLabel, statusVariant, defaultExpanded) để chuyển màu xanh khi hoàn chỉnh và xuất đầy đủ referrer_name/referrer_phone ra top-level (Tuân thủ QX Q1-Q4).
 *   - [v3.8.0-SAMF-UAT-IMP11-NATIVE-MODAL] (2026-12-10): Sửa đúng chữ ký props của MemberSamfSummaryBox (rows, onOpen, allowUnknown) và StandardMemberForm (isOpen, asModal, onConfirm, onClose) để loại bỏ nút thừa và khôi phục hoạt động nút Quay lại / Xác nhận (Tuân thủ QX Q1-Q4).
 *   - [v3.7.0-SAMF-UAT-IMP11] (2026-12-09): Hoàn thiện UAT-IMP11 (Single Anchor từ danh sách thân nhân, ngữ cảnh số đời theo người được nối, chuẩn hóa Ông/Bà/Vợ-Chồng) và auto-draft localStorage (Tuân thủ QX Q1-Q4).
 *   - [v3.3.0-UAT-IMP10] (2026-12-09): Tích hợp FlexibleLunarDateInput (Âm/Dương lịch + Hoa giáp 60 năm từ 784 SCN), child_type, is_clan và nút "Không biết" cho thân nhân (Tuân thủ QX Q1-Q4).
 *   - [v3.1.0-UAT-IMP10] (2026-12-09): Mở khóa is_clan trên thân nhân để hỗ trợ ngoại tộc và hôn nhân kết nối (Tuân thủ QX Q1-Q4).
 *   - [v2.5.0-UAT-IMP8] (2026-12-07): Chuẩn hóa SAMF 2 cột (MemberSamfSummaryBox + Modal StandardMemberForm) dùng chung toàn biểu mẫu (Tuân thủ QX Q1-Q4).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import CollapsibleDetailCard from '../../../components/common/CollapsibleDetailCard.jsx';
import StandardMemberForm, { MemberSamfSummaryBox, buildSamfSummaryRows, normalizeSamfMember, formatSamfAddressLine } from '../../member/components/StandardMemberForm.jsx';

const RPF_DRAFT_STORAGE_KEY = 'giapha_rpf_new_profile_draft_v1';

function loadSavedRpfDraft() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(RPF_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function saveRpfDraft(draftState) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(RPF_DRAFT_STORAGE_KEY, JSON.stringify(draftState));
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage hoặc đầy bộ nhớ
  }
}

export function clearRpfDraftStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(RPF_DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

const MEMBER_ROLE_OPTIONS = [
  { value: 'MEMBER', label: 'Thành viên trong họ' },
  { value: 'BRANCH_HEAD', label: 'Trưởng chi / Trưởng phái / Trưởng nhánh' },
  { value: 'SECRETARY', label: 'Thư ký / Người chép phả' },
  { value: 'TREASURER', label: 'Thủ quỹ dòng họ' },
  { value: 'COUNCIL_MEMBER', label: 'Thành viên Hội đồng Gia tộc' },
];

const MODAL_META = {
  applicant: {
    title: 'Hồ sơ người xin gia nhập họ',
    subtitle: 'Phần 1: Thông tin chuẩn · Phần 2: Quê quán, Nơi ở & Mạng xã hội',
  },
  father: {
    title: 'Thông tin Cha',
    subtitle: 'Khai báo chuẩn SAMF cho Cha',
  },
  mother: {
    title: 'Thông tin Mẹ',
    subtitle: 'Khai báo chuẩn SAMF cho Mẹ',
  },
  grandfather: {
    title: 'Thông tin Ông',
    subtitle: 'Khai báo chuẩn SAMF cho Ông',
  },
  grandmother: {
    title: 'Thông tin Bà',
    subtitle: 'Khai báo chuẩn SAMF cho Bà',
  },
  spouse: {
    title: 'Thông tin Vợ / Chồng',
    subtitle: 'Khai báo chuẩn SAMF cho Vợ hoặc Chồng',
  },
};

function toNullableInt(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function serializeSamfPerson(person) {
  if (!person) return null;
  const p = normalizeSamfMember(person);
  const fullName = String(p.full_name || '').trim();
  if (!fullName) return null;

  return {
    full_name: fullName,
    alias: String(p.alias ?? p.alias_name ?? '').trim() || null,
    alias_name: String(p.alias ?? p.alias_name ?? '').trim() || null,
    gender: p.gender || 'OTHER',
    is_alive: p.is_alive !== false,
    birth_day: toNullableInt(p.birth_day),
    birth_month: toNullableInt(p.birth_month),
    birth_year: toNullableInt(p.birth_year),
    is_birth_lunar: Boolean(p.is_birth_lunar),
    birth_note: String(p.birth_note || '').trim() || null,
    death_day: p.is_alive === false ? toNullableInt(p.death_day) : null,
    death_month: p.is_alive === false ? toNullableInt(p.death_month) : null,
    death_year: p.is_alive === false ? toNullableInt(p.death_year) : null,
    is_death_lunar: p.is_alive === false ? p.is_death_lunar !== false : null,
    death_note:
      p.is_alive === false ? String(p.death_note || '').trim() || null : null,
    is_clan: Boolean(p.is_clan),
    child_type: p.child_type || 'BIOLOGICAL',
    birth_place: resolveSamfAddressText(p.birth_place, p.birth_place_obj) || null,
    origin_address_kind: p.origin_address_kind || 'ORIGIN',
    origin_address_obj: p.origin_address_obj || p.birth_place_obj || null,
    birth_place_obj: p.origin_address_obj || p.birth_place_obj || null,
    current_residence: resolveSamfAddressText(p.current_residence, p.current_residence_obj) || null,
    residence_address_kind: p.residence_address_kind || 'RESIDENCE',
    residence_address_obj: p.residence_address_obj || p.current_residence_obj || null,
    current_residence_obj: p.residence_address_obj || p.current_residence_obj || null,
    phone: String(p.phone || '').trim() || null,
    email: String(p.email || '').trim() || null,
    social_links: Array.isArray(p.social_links) ? p.social_links : [],
    social_profiles: p.social_profiles || {},
  };
}

/**
 * [UAT-IMP12-QX] Tổng hợp chuỗi địa chỉ tiếng Việt đầy đủ từ object hành chính
 * - Mục đích: Đảm bảo khi EU chọn xong địa chỉ trong StandardMemberForm và bấm
 *   "Xác nhận" ngay lập tức (lần 1), chuỗi birth_place / current_residence luôn
 *   được suy diễn đầy đủ từ birth_place_obj / current_residence_obj nếu chuỗi
 *   văn bản chưa kịp đồng bộ.
 * - Lý do: Component chọn địa chỉ cập nhật object hành chính trước khi cập nhật
 *   chuỗi text nên bấm Xác nhận lần 1 bị rỗng birth_place -> ẩn khỏi bảng tóm tắt.
 * - Cách giải quyết: Hợp nhất các thành phần (detail/street, ward, district, province)
 *   từ object địa chỉ ngay trong normalizeSamfMember & serializeSamfPerson.
 */
const resolveSamfAddressText = (rawText, addrObj) => {
  const formattedFromSmf =
    typeof formatSamfAddressLine === 'function' && addrObj && typeof addrObj === 'object'
      ? String(formatSamfAddressLine(addrObj, rawText || '') || '').trim()
      : '';
  if (formattedFromSmf) return formattedFromSmf;
  const txt = String(rawText || '').trim();
  if (txt) return txt;
  if (!addrObj || typeof addrObj !== 'object') return '';
  if (addrObj.full_text) return String(addrObj.full_text).trim();
  if (addrObj.full_address) return String(addrObj.full_address).trim();
  if (addrObj.formatted_address) return String(addrObj.formatted_address).trim();
  const parts = [
    addrObj.detail || addrObj.address_line || addrObj.street || addrObj.hamlet || '',
    addrObj.ward_name || addrObj.ward?.name || addrObj.commune_name || '',
    addrObj.district_name || addrObj.district?.name || '',
    addrObj.province_name || addrObj.province?.name || addrObj.city_name || '',
  ]
    .map((x) => String(x || '').trim())
    .filter(Boolean);
  return parts.join(', ');
};

function buildInitialState(value) {
  const v = value && typeof value === 'object' ? value : {};
  const sp = v.sp_extended && typeof v.sp_extended === 'object' ? v.sp_extended : {};

  // [UAT-IMP13-QX-SSOT] Hợp nhất 2 tầng dữ liệu (cấp gốc registration_profile + sp_extended)
  // để khôi phục 100% thông tin mở rộng SAMF (alias, quê quán, nơi ở current_address, social_links, tiền nhân 3 đời)
  const resolvedAlias = String(
    v.alias ?? v.alias_name ?? sp.alias ?? sp.alias_name ?? ''
  ).trim();
  const resolvedOriginObj =
    v.origin_address_obj ||
    v.birth_place_obj ||
    sp.origin_address_obj ||
    sp.birth_place_obj ||
    null;
  const resolvedResidenceObj =
    v.residence_address_obj ||
    v.current_residence_obj ||
    sp.residence_address_obj ||
    sp.current_residence_obj ||
    null;
  const resolvedBirthPlaceText =
    resolveSamfAddressText(v.birth_place || sp.birth_place, resolvedOriginObj) || '';
  const resolvedResidenceText =
    resolveSamfAddressText(
      v.current_residence || v.address || sp.current_residence || sp.current_address || sp.address,
      resolvedResidenceObj
    ) || '';
  const resolvedSocialLinks =
    Array.isArray(v.social_links) && v.social_links.length > 0
      ? v.social_links
      : Array.isArray(sp.social_links)
        ? sp.social_links
        : [];
  const resolvedSocialProfiles = {
    ...(sp.social_profiles && typeof sp.social_profiles === 'object' ? sp.social_profiles : {}),
    ...(v.social_profiles && typeof v.social_profiles === 'object' ? v.social_profiles : {}),
  };

  const resolvedFatherName = String(v.father_name || sp.father_name || '').trim();
  const resolvedMotherName = String(v.mother_name || sp.mother_name || '').trim();
  const resolvedGrandfatherName = String(v.grandfather_name || sp.grandfather_name || '').trim();
  const resolvedGrandmotherName = String(v.grandmother_name || sp.grandmother_name || '').trim();

  return {
    applicant: normalizeSamfMember(
      {
        full_name: v.full_name || sp.full_name || '',
        alias: resolvedAlias,
        alias_name: resolvedAlias,
        gender: v.gender || sp.gender || 'MALE',
        is_alive: v.is_alive !== undefined ? v.is_alive !== false : sp.is_alive !== false,
        birth_day: v.birth_day ?? sp.birth_day ?? '',
        birth_month: v.birth_month ?? sp.birth_month ?? '',
        birth_year: v.birth_year ?? sp.birth_year ?? '',
        is_birth_lunar: Boolean(v.is_birth_lunar ?? sp.is_birth_lunar),
        birth_note: v.birth_note || sp.birth_note || '',
        death_day: v.death_day ?? sp.death_day ?? '',
        death_month: v.death_month ?? sp.death_month ?? '',
        death_year: v.death_year ?? sp.death_year ?? '',
        is_death_lunar:
          v.is_death_lunar !== undefined
            ? v.is_death_lunar !== false
            : sp.is_death_lunar !== false,
        death_note: v.death_note || sp.death_note || '',
        is_clan: v.is_clan !== undefined ? v.is_clan !== false : sp.is_clan !== false,
        child_type: v.child_type || sp.child_type || 'BIOLOGICAL',
        birth_place: resolvedBirthPlaceText,
        origin_address_kind: v.origin_address_kind || sp.origin_address_kind || 'ORIGIN',
        origin_address_obj: resolvedOriginObj,
        birth_place_obj: resolvedOriginObj,
        current_residence: resolvedResidenceText,
        residence_address_kind:
          v.residence_address_kind || sp.residence_address_kind || 'RESIDENCE',
        residence_address_obj: resolvedResidenceObj,
        current_residence_obj: resolvedResidenceObj,
        phone: v.phone || sp.phone || '',
        email: v.email || sp.email || '',
        social_links: resolvedSocialLinks,
        social_profiles: resolvedSocialProfiles,
      },
      { gender: 'MALE', is_alive: true, is_clan: true, child_type: 'BIOLOGICAL' }
    ),
    // [UAT-IMP13-QX-SSOT] Helper chuẩn hóa 100% trường mở rộng SAMF cho từng thân nhân
    // (Cha, Mẹ, Ông, Bà, Vợ/Chồng) từ bản đã lưu trong sp_extended
    ...(() => {
      const hydrateRelative = (rawObj, fallbackFullName, defaults) => {
        const src = rawObj && typeof rawObj === 'object' ? rawObj : {};
        const relAlias = String(src.alias ?? src.alias_name ?? '').trim();
        const relOriginObj = src.origin_address_obj || src.birth_place_obj || null;
        const relResidenceObj = src.residence_address_obj || src.current_residence_obj || null;
        const relBirthPlace =
          resolveSamfAddressText(src.birth_place, relOriginObj) || '';
        const relResidence =
          resolveSamfAddressText(
            src.current_residence || src.current_address || src.address,
            relResidenceObj
          ) || '';
        return normalizeSamfMember(
          {
            ...src,
            full_name: src.full_name || fallbackFullName || '',
            alias: relAlias,
            alias_name: relAlias,
            birth_place: relBirthPlace,
            origin_address_kind: src.origin_address_kind || 'ORIGIN',
            origin_address_obj: relOriginObj,
            birth_place_obj: relOriginObj,
            current_residence: relResidence,
            residence_address_kind: src.residence_address_kind || 'RESIDENCE',
            residence_address_obj: relResidenceObj,
            current_residence_obj: relResidenceObj,
            social_links: Array.isArray(src.social_links) ? src.social_links : [],
            social_profiles:
              src.social_profiles && typeof src.social_profiles === 'object'
                ? src.social_profiles
                : {},
          },
          defaults
        );
      };

      return {
        father: hydrateRelative(sp.father, resolvedFatherName, {
          gender: 'MALE',
          is_alive: true,
          is_clan: false,
          child_type: 'BIOLOGICAL',
        }),
        father_unknown: Boolean(sp.father_unknown),
        mother: hydrateRelative(sp.mother, resolvedMotherName, {
          gender: 'FEMALE',
          is_alive: true,
          is_clan: false,
          child_type: 'BIOLOGICAL',
        }),
        mother_unknown: Boolean(sp.mother_unknown),
        grandfather: hydrateRelative(
          sp.paternal_grandfather || sp.grandfather,
          resolvedGrandfatherName,
          { gender: 'MALE', is_alive: false, is_clan: false, child_type: 'BIOLOGICAL' }
        ),
        grandfather_unknown: Boolean(
          sp.paternal_grandfather_unknown || sp.grandfather_unknown
        ),
        grandmother: hydrateRelative(
          sp.paternal_grandmother || sp.grandmother,
          resolvedGrandmotherName,
          { gender: 'FEMALE', is_alive: false, is_clan: false, child_type: 'BIOLOGICAL' }
        ),
        grandmother_unknown: Boolean(
          sp.paternal_grandmother_unknown || sp.grandmother_unknown
        ),
        spouse: hydrateRelative(sp.spouse, String(v.spouse_name || sp.spouse_name || '').trim(), {
          gender: '',
          is_alive: true,
          is_clan: false,
          child_type: 'BIOLOGICAL',
        }),
      };
    })(),
    spouse_unknown: Boolean(sp.spouse_unknown),
    anchor_mode: sp.anchor_mode || 'KNOWN_EP',
    anchor_relation: sp.proposed_anchor_relation || sp.anchor_relation || 'FATHER',
    anchor_ancestor_note: sp.anchor_ancestor_note || '',
    branch_name: v.branch_name || sp.branch_name || '',
    generation: v.generation ?? sp.generation ?? '',
    member_role: v.member_role || sp.member_role || 'MEMBER',
    referrer_name: v.referrer_name || sp.referrer_name || '',
    referrer_relation: v.referrer_relation || sp.referrer_relation || '',
    referrer_phone: v.referrer_phone || sp.referrer_phone || '',
    referrer_phone_country: v.referrer_phone_country || sp.referrer_phone_country || 'VN',
    note: v.note || sp.note || '',
  };
}

export default function RegistrationProfileForm({
  value,
  clanName = '',
  disabled = false,
  errors = {},
  focusRequest = null,
  onFocusZone,
  onChange,
}) {
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [state, setState] = useState(() => {
    const hasIncomingData = Boolean(
      String(value?.full_name || '').trim() ||
        String(value?.alias || value?.alias_name || '').trim() ||
        (value?.sp_extended && Object.keys(value.sp_extended).length > 0)
    );
    if (hasIncomingData) {
      // [UAT-IMP13-QX] Xóa nháp localStorage cũ khi đã có dữ liệu hồ sơ khôi phục từ server (isRevision / draftToken)
      clearRpfDraftStorage();
      return buildInitialState(value);
    }
    const saved = loadSavedRpfDraft();
    if (saved && saved.applicant) {
      return { ...buildInitialState(value), ...saved };
    }
    return buildInitialState(value);
  });

  console.warn('[REV-AUDIT-FE][RPF-STATE]', {
    applicantName: state?.applicant?.full_name || null,
    applicantAlias: state?.applicant?.alias || state?.applicant?.alias_name || null,
    applicantBirthPlace: state?.applicant?.birth_place || null,
    applicantResidence: state?.applicant?.current_residence || null,
    applicantSocialLinks: state?.applicant?.social_links || [],
    fatherName: state?.father?.full_name || null,
    motherName: state?.mother?.full_name || null,
    grandfatherName: state?.grandfather?.full_name || null,
    grandmotherName: state?.grandmother?.full_name || null,
  });

  const [activeModal, setActiveModal] = useState(null); // 'applicant' | 'father' | 'mother' | 'grandfather' | 'grandmother' | 'spouse'
  const rootRef = useRef(null);

  useEffect(() => {
    if (focusRequest && rootRef.current) {
      rootRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusRequest]);

  useEffect(() => {
    const hasIncomingData = Boolean(String(value?.full_name || '').trim());
    if (!hasIncomingData) {
      const saved = loadSavedRpfDraft();
      if (saved && String(saved.applicant?.full_name || '').trim()) {
        setHasRestoredDraft(true);
        emitChange(state);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * [UAT-Bug11/12-QX] Đồng bộ lại state nội bộ khi prop value được khôi phục bất đồng bộ từ API (?draft=...)
   * - Mục đích: Khi JoinClanForm tải xong dữ liệu bản nháp từ Backend (chứa alias_name,
   *   birth_place_obj, current_residence_obj, sp_extended...), cập nhật ngay vào
   *   state hiển thị của RegistrationProfileForm thay vì giữ state trống lúc mount.
   * - Lý do: RegistrationProfileForm khởi tạo state 1 lần trong useState() trước khi
   *   API GET /auth/register-draft/:token hoàn tất nên bị mất trắng thông tin mở rộng.
   * - Cách giải quyết: Theo dõi chữ ký dữ liệu từ prop value; khi có dữ liệu khôi phục
   *   mới từ bên ngoài và khác với state hiện tại thì gọi setState(buildInitialState(value)).
   */
  const lastSyncedValueSigRef = useRef('');
  useEffect(() => {
    if (!value || typeof value !== 'object') return;
    const hasIncomingExtended = Boolean(
      String(value.full_name || '').trim() ||
        String(value.alias || value.alias_name || '').trim() ||
        String(value.birth_place || '').trim() ||
        (value.origin_address_obj || value.birth_place_obj) ||
        String(value.current_residence || value.address || value.sp_extended?.current_address || '').trim() ||
        (value.residence_address_obj || value.current_residence_obj) ||
        (value.sp_extended && Object.keys(value.sp_extended).length > 0)
    );
    if (!hasIncomingExtended) return;

    const incomingSig = JSON.stringify({
      full_name: value.full_name || '',
      alias_name: value.alias || value.alias_name || '',
      birth_place: value.birth_place || '',
      birth_place_obj: (value.origin_address_obj || value.birth_place_obj) || null,
      current_residence: value.current_residence || '',
      current_residence_obj: (value.residence_address_obj || value.current_residence_obj) || null,
      sp_extended: value.sp_extended || null,
    });

    if (incomingSig !== lastSyncedValueSigRef.current) {
      lastSyncedValueSigRef.current = incomingSig;
      const _built = buildInitialState(value);
      console.info('[DRAFT-AUDIT-FE][3-RPF-SYNC]', {
        incomingAlias: value.alias_name || null,
        builtApplicantAlias: _built.applicant?.alias_name || null,
        incomingBirthPlace: value.birth_place || null,
        builtBirthPlace: _built.applicant?.birth_place || null,
        builtBirthPlaceObj: _built.applicant?.birth_place_obj || null,
        incomingResidence: value.current_residence || null,
        builtResidence: _built.applicant?.current_residence || null,
        builtResidenceObj: _built.applicant?.current_residence_obj || null,
      });
      setState(_built);
      setHasRestoredDraft(true);
    }
  }, [value]);

  useEffect(() => {
    saveRpfDraft(state);
  }, [state]);

  const emitChange = (nextState) => {
    if (!onChange) return;
    const app = normalizeSamfMember(nextState.applicant);

    const anchorRel = nextState.anchor_relation || 'FATHER';
    const anchorNameMap = {
      FATHER: !nextState.father_unknown ? String(nextState.father?.full_name || '').trim() : '',
      MOTHER: !nextState.mother_unknown ? String(nextState.mother?.full_name || '').trim() : '',
      GRANDFATHER: !nextState.grandfather_unknown
        ? String(nextState.grandfather?.full_name || '').trim()
        : '',
      GRANDMOTHER: !nextState.grandmother_unknown
        ? String(nextState.grandmother?.full_name || '').trim()
        : '',
      SPOUSE: !nextState.spouse_unknown ? String(nextState.spouse?.full_name || '').trim() : '',
      ANCESTOR: String(nextState.anchor_ancestor_note || '').trim(),
    };

    const spExtended = {
      anchor_mode: nextState.anchor_mode,
      proposed_anchor_relation:
        nextState.anchor_mode === 'KNOWN_EP' ? anchorRel : null,
      proposed_anchor_name:
        nextState.anchor_mode === 'KNOWN_EP' ? anchorNameMap[anchorRel] || null : null,
      anchor_ancestor_note:
        nextState.anchor_mode === 'KNOWN_EP' && anchorRel === 'ANCESTOR'
          ? String(nextState.anchor_ancestor_note || '').trim() || null
          : null,
      generation_of:
        nextState.anchor_mode === 'KNOWN_EP' ? anchorRel : 'APPLICANT',
      father_unknown: Boolean(nextState.father_unknown),
      father: nextState.father_unknown ? null : serializeSamfPerson(nextState.father),
      mother_unknown: Boolean(nextState.mother_unknown),
      mother: nextState.mother_unknown ? null : serializeSamfPerson(nextState.mother),
      paternal_grandfather_unknown: Boolean(nextState.grandfather_unknown),
      paternal_grandfather: nextState.grandfather_unknown
        ? null
        : serializeSamfPerson(nextState.grandfather),
      grandfather: nextState.grandfather_unknown
        ? null
        : serializeSamfPerson(nextState.grandfather),
      paternal_grandmother_unknown: Boolean(nextState.grandmother_unknown),
      paternal_grandmother: nextState.grandmother_unknown
        ? null
        : serializeSamfPerson(nextState.grandmother),
      grandmother: nextState.grandmother_unknown
        ? null
        : serializeSamfPerson(nextState.grandmother),
      spouse_unknown: Boolean(nextState.spouse_unknown),
      spouse: nextState.spouse_unknown ? null : serializeSamfPerson(nextState.spouse),
      branch_name: String(nextState.branch_name || '').trim() || null,
      generation: toNullableInt(nextState.generation),
      member_role: nextState.member_role || 'MEMBER',
      referrer_name: String(nextState.referrer_name || '').trim() || null,
      referrer_relation: String(nextState.referrer_relation || '').trim() || null,
      referrer_phone: String(nextState.referrer_phone || '').trim() || null,
      note: String(nextState.note || '').trim() || null,
    };

    console.warn('[DRAFT-AUDIT-FE][RPF-EMIT]', {
      full_name: String(app.full_name || '').trim(),
      alias: String(app.alias ?? app.alias_name ?? '').trim(),
      alias_name: String(app.alias ?? app.alias_name ?? '').trim(),
      birth_place: resolveSamfAddressText(app.birth_place, app.birth_place_obj),
      has_birth_place_obj: Boolean(app.birth_place_obj),
      current_residence: resolveSamfAddressText(app.current_residence, app.current_residence_obj),
      has_current_residence_obj: Boolean(app.current_residence_obj),
      has_sp_extended: Boolean(spExtended),
    });
    onChange({
      full_name: String(app.full_name || '').trim(),
      alias: String(app.alias ?? app.alias_name ?? '').trim(),
      alias_name: String(app.alias ?? app.alias_name ?? '').trim(),
      gender: app.gender || 'MALE',
      is_alive: app.is_alive !== false,
      birth_day: app.birth_day,
      birth_month: app.birth_month,
      birth_year: app.birth_year,
      is_birth_lunar: Boolean(app.is_birth_lunar),
      birth_note: String(app.birth_note || '').trim(),
      death_day: app.is_alive === false ? app.death_day : '',
      death_month: app.is_alive === false ? app.death_month : '',
      death_year: app.is_alive === false ? app.death_year : '',
      is_death_lunar: app.is_alive === false ? app.is_death_lunar !== false : true,
      death_note: app.is_alive === false ? String(app.death_note || '').trim() : '',
      is_clan: app.is_clan !== false,
      child_type: app.child_type || 'BIOLOGICAL',
      birth_place: resolveSamfAddressText(app.birth_place, app.birth_place_obj),
      origin_address_kind: app.origin_address_kind || 'ORIGIN',
      origin_address_obj: app.origin_address_obj || app.birth_place_obj || null,
      birth_place_obj: app.origin_address_obj || app.birth_place_obj || null,
      current_residence: resolveSamfAddressText(app.current_residence, app.current_residence_obj),
      residence_address_kind: app.residence_address_kind || 'RESIDENCE',
      residence_address_obj: app.residence_address_obj || app.current_residence_obj || null,
      current_residence_obj: app.residence_address_obj || app.current_residence_obj || null,
      phone: String(app.phone || '').trim(),
      email: String(app.email || '').trim(),
      social_links: Array.isArray(app.social_links) ? app.social_links : [],
      social_profiles: app.social_profiles || {},
      father_name: nextState.father_unknown
        ? ''
        : String(nextState.father?.full_name || '').trim(),
      mother_name: nextState.mother_unknown
        ? ''
        : String(nextState.mother?.full_name || '').trim(),
      grandfather_name: nextState.grandfather_unknown
        ? ''
        : String(nextState.grandfather?.full_name || '').trim(),
      grandmother_name: nextState.grandmother_unknown
        ? ''
        : String(nextState.grandmother?.full_name || '').trim(),
      branch_name: String(nextState.branch_name || '').trim(),
      generation: nextState.generation,
      member_role: nextState.member_role || 'MEMBER',
      temp_relationship: app.child_type || 'BIOLOGICAL',
      referrer_name: String(nextState.referrer_name || '').trim(),
      referrer_relation: String(nextState.referrer_relation || '').trim(),
      referrer_phone: String(nextState.referrer_phone || '').trim(),
      referrer_phone_country: nextState.referrer_phone_country || 'VN',
      note: String(nextState.note || '').trim(),
      sp_extended: spExtended,
    });
  };

  const updateState = (updater) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      emitChange(next);
      return next;
    });
  };

  const openSamfModal = (roleKey) => {
    onFocusZone?.();
    setActiveModal(roleKey);
  };

  const handleModalConfirm = (confirmedMember) => {
    if (!activeModal) return;
    const saved = normalizeSamfMember(confirmedMember);
    updateState((prev) => ({
      ...prev,
      [activeModal]: saved,
      ...(activeModal !== 'applicant' ? { [`${activeModal}_unknown`]: false } : {}),
    }));
    setActiveModal(null);
  };

  const applicantComplete = Boolean(
    String(state.applicant?.full_name || '').trim() && state.applicant?.gender
  );
  const hasValidAnchor =
    state.anchor_mode === 'UNKNOWN_EP' ||
    (state.anchor_mode === 'KNOWN_EP' && Boolean(state.anchor_relation));
  const genealogyComplete = Boolean(
    (state.father_unknown || String(state.father?.full_name || '').trim()) &&
      hasValidAnchor
  );
  const referrerComplete = Boolean(
    String(state.referrer_name || '').trim() &&
      String(state.referrer_phone || '').trim().replace(/\D/g, '').length >= 9
  );

  const applicantErrorText = [errors.full_name, errors.gender, errors.birth_year]
    .filter(Boolean)
    .join(' · ');

  const anchorCandidates = useMemo(
    () =>
      [
        {
          value: 'FATHER',
          roleLabel: 'Cha',
          isUnknown: Boolean(state.father_unknown),
          personName: !state.father_unknown ? String(state.father?.full_name || '').trim() : '',
        },
        {
          value: 'MOTHER',
          roleLabel: 'Mẹ',
          isUnknown: Boolean(state.mother_unknown),
          personName: !state.mother_unknown ? String(state.mother?.full_name || '').trim() : '',
        },
        {
          value: 'GRANDFATHER',
          roleLabel: 'Ông',
          isUnknown: Boolean(state.grandfather_unknown),
          personName: !state.grandfather_unknown
            ? String(state.grandfather?.full_name || '').trim()
            : '',
        },
        {
          value: 'GRANDMOTHER',
          roleLabel: 'Bà',
          isUnknown: Boolean(state.grandmother_unknown),
          personName: !state.grandmother_unknown
            ? String(state.grandmother?.full_name || '').trim()
            : '',
        },
        {
          value: 'SPOUSE',
          roleLabel: 'Vợ / Chồng',
          isUnknown: Boolean(state.spouse_unknown),
          personName: !state.spouse_unknown ? String(state.spouse?.full_name || '').trim() : '',
        },
        {
          value: 'ANCESTOR',
          roleLabel: 'Tổ tiên đời xa hơn (Cụ / Kỵ...)',
          isUnknown: false,
          personName: String(state.anchor_ancestor_note || '').trim(),
          alwaysAvailable: true,
        },
      ].filter((item) => item.alwaysAvailable || (!item.isUnknown && Boolean(item.personName))),
    [
      state.father_unknown,
      state.father?.full_name,
      state.mother_unknown,
      state.mother?.full_name,
      state.grandfather_unknown,
      state.grandfather?.full_name,
      state.grandmother_unknown,
      state.grandmother?.full_name,
      state.spouse_unknown,
      state.spouse?.full_name,
      state.anchor_ancestor_note,
    ]
  );

  useEffect(() => {
    if (state.anchor_mode !== 'KNOWN_EP') return;
    const validValues = anchorCandidates.map((c) => c.value);
    if (validValues.length > 0 && !validValues.includes(state.anchor_relation)) {
      updateState({ anchor_relation: validValues[0] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.anchor_mode, anchorCandidates]);

  const generationLabel = useMemo(() => {
    if (state.anchor_mode !== 'KNOWN_EP') {
      return 'Đời thứ mấy của người xin gia nhập';
    }
    const rel = state.anchor_relation || 'FATHER';
    const picked = anchorCandidates.find((c) => c.value === rel);
    if (!picked) return 'Đời thứ mấy trên Cây Chính';
    if (rel === 'ANCESTOR') {
      return picked.personName
        ? `Đời thứ mấy của vị tổ điểm nối (${picked.personName}) trên Cây Chính`
        : 'Đời thứ mấy của vị tổ điểm nối trên Cây Chính';
    }
    return picked.personName
      ? `Đời thứ mấy của ${picked.roleLabel} (${picked.personName}) trên Cây Chính`
      : `Đời thứ mấy của ${picked.roleLabel} trên Cây Chính`;
  }, [state.anchor_mode, state.anchor_relation, anchorCandidates]);

  const inputClass =
    'w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-medium text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-slate-100';
  const labelClass = 'block text-base font-bold text-slate-900 mb-1.5';

  return (
    <div ref={rootRef} className="space-y-4">
      {/* Thanh trạng thái hoàn thiện hồ sơ & Khôi phục nháp tự động (Q4 Safety) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span>●</span> Đã hoàn chỉnh
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-600">
            <span>○</span> Chưa hoàn chỉnh
          </span>
          {hasRestoredDraft && (
            <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-extrabold text-sky-900">
              Đã khôi phục bản nháp tự động
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            clearRpfDraftStorage();
            setHasRestoredDraft(false);
            const fresh = buildInitialState({});
            setState(fresh);
            emitChange(fresh);
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300"
        >
          Xóa nháp làm lại
        </button>
      </div>

      {/* ===================================================================== */}
      {/* MỤC 1: HỒ SƠ NGƯỜI XIN GIA NHẬP HỌ (CHUẨN SAMF 2 CỘT + MODAL)         */}
      {/* ===================================================================== */}
      <CollapsibleDetailCard
        title="1. Hồ sơ người xin gia nhập họ"
        statusLabel={applicantComplete ? 'Hoàn chỉnh' : 'Chưa hoàn chỉnh'}
        statusVariant={applicantComplete ? 'complete' : 'pending'}
        defaultExpanded={true}
        voiceText="Mục 1: Hồ sơ người xin gia nhập họ. Bác bấm nút Nhập hoặc Sửa thông tin để khai báo họ tên, ngày sinh âm dương lịch, huyết thống và nơi ở."
      >
        <MemberSamfSummaryBox
          title={String(clanName || value?.clanName || "").trim() ? `Người xin gia nhập họ ${String(clanName || value?.clanName || "").trim()}` : "Người xin gia nhập họ"}
          required={true}
          actionLabel="Nhập/Sửa thông tin"
          rows={buildSamfSummaryRows(state.applicant, { includeExtended: true, fallbackBirthPlace: state.applicant.birth_place, fallbackResidence: state.applicant.current_residence, fallbackSocialProfiles: state.applicant.social_profiles })}
          onOpen={() => openSamfModal('applicant')}
          disabled={disabled}
          errorText={applicantErrorText}
          fieldKey="applicant_samf"
        />
      </CollapsibleDetailCard>

      {/* ===================================================================== */}
      {/* MỤC 2: TIỀN NHÂN & VỊ TRÍ TRÊN PHẢ HỆ (UAT-IMP10 + UAT-IMP11)         */}
      {/* ===================================================================== */}
      <CollapsibleDetailCard
        title="2. Tiền nhân & Vị trí trên phả hệ"
        statusLabel={genealogyComplete ? 'Hoàn chỉnh' : 'Chưa hoàn chỉnh'}
        statusVariant={genealogyComplete ? 'complete' : 'pending'}
        defaultExpanded={true}
        voiceText="Mục 2: Tiền nhân và Vị trí trên phả hệ. Bác khai báo thông tin Cha, Mẹ, Ông, Bà hoặc Vợ Chồng, sau đó chọn một điểm nối trực tiếp vào cây gia phả."
      >
        <div className="space-y-4">
          {/* 5 khung tóm tắt SAMF dùng trực tiếp MemberSamfSummaryBox */}
          <div className="space-y-3">
            <MemberSamfSummaryBox
              title="Cha"
              required={true}
              rows={buildSamfSummaryRows(state.father, { includeExtended: true, fallbackBirthPlace: state.father?.birth_place, fallbackResidence: state.father?.current_residence, fallbackSocialProfiles: state.father?.social_profiles })}
              onOpen={() => openSamfModal('father')}
              disabled={disabled}
              errorText={errors.father_name || ''}
              fieldKey="father_samf"
              allowUnknown={true}
              isUnknown={Boolean(state.father_unknown)}
              onToggleUnknown={(val) => updateState({ father_unknown: val })}
            />

            <MemberSamfSummaryBox
              title="Mẹ"
              required={false}
              rows={buildSamfSummaryRows(state.mother, { includeExtended: true, fallbackBirthPlace: state.mother?.birth_place, fallbackResidence: state.mother?.current_residence, fallbackSocialProfiles: state.mother?.social_profiles })}
              onOpen={() => openSamfModal('mother')}
              disabled={disabled}
              fieldKey="mother_samf"
              allowUnknown={true}
              isUnknown={Boolean(state.mother_unknown)}
              onToggleUnknown={(val) => updateState({ mother_unknown: val })}
            />

            <MemberSamfSummaryBox
              title="Ông"
              required={false}
              rows={buildSamfSummaryRows(state.grandfather, { includeExtended: true, fallbackBirthPlace: state.grandfather?.birth_place, fallbackResidence: state.grandfather?.current_residence, fallbackSocialProfiles: state.grandfather?.social_profiles })}
              onOpen={() => openSamfModal('grandfather')}
              disabled={disabled}
              fieldKey="grandfather_samf"
              allowUnknown={true}
              isUnknown={Boolean(state.grandfather_unknown)}
              onToggleUnknown={(val) =>
                updateState({ grandfather_unknown: val })
              }
            />

            <MemberSamfSummaryBox
              title="Bà"
              required={false}
              rows={buildSamfSummaryRows(state.grandmother, { includeExtended: true, fallbackBirthPlace: state.grandmother?.birth_place, fallbackResidence: state.grandmother?.current_residence, fallbackSocialProfiles: state.grandmother?.social_profiles })}
              onOpen={() => openSamfModal('grandmother')}
              disabled={disabled}
              fieldKey="grandmother_samf"
              allowUnknown={true}
              isUnknown={Boolean(state.grandmother_unknown)}
              onToggleUnknown={(val) =>
                updateState({ grandmother_unknown: val })
              }
            />

            <MemberSamfSummaryBox
              title="Vợ / Chồng"
              required={false}
              rows={buildSamfSummaryRows(state.spouse, { includeExtended: true, fallbackBirthPlace: state.spouse?.birth_place, fallbackResidence: state.spouse?.current_residence, fallbackSocialProfiles: state.spouse?.social_profiles })}
              onOpen={() => openSamfModal('spouse')}
              disabled={disabled}
              fieldKey="spouse_samf"
              allowUnknown={true}
              isUnknown={Boolean(state.spouse_unknown)}
              onToggleUnknown={(val) => updateState({ spouse_unknown: val })}
            />
          </div>

          {/* Khối xác định điểm nối duy nhất trên Cây Gia Phả */}
          <div className="space-y-3 rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 p-4">
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold text-indigo-950">
                Xác định điểm nối trên Cây Gia Phả
              </span>
            </div>

            <div className="space-y-2">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition ${
                  state.anchor_mode === 'KNOWN_EP'
                    ? 'border-indigo-600 bg-white shadow-sm'
                    : 'border-slate-200 bg-white/70 hover:border-indigo-300'
                }`}
              >
                <input
                  type="radio"
                  name="rpf_anchor_mode"
                  disabled={disabled}
                  checked={state.anchor_mode === 'KNOWN_EP'}
                  onChange={() => updateState({ anchor_mode: 'KNOWN_EP' })}
                  className="mt-1 h-4 w-4 text-indigo-600"
                />
                <span className="text-sm font-bold text-slate-900">
                  Đã biết rõ điểm nối trên Cây Chính
                </span>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition ${
                  state.anchor_mode === 'UNKNOWN_EP'
                    ? 'border-amber-600 bg-amber-50 shadow-sm'
                    : 'border-slate-200 bg-white/70 hover:border-amber-300'
                }`}
              >
                <input
                  type="radio"
                  name="rpf_anchor_mode"
                  disabled={disabled}
                  checked={state.anchor_mode === 'UNKNOWN_EP'}
                  onChange={() => updateState({ anchor_mode: 'UNKNOWN_EP' })}
                  className="mt-1 h-4 w-4 text-amber-600"
                />
                <span className="text-sm font-bold text-slate-900">
                  Chưa rõ điểm nối trên Cây Chính{' '}
                  <span className="font-normal text-slate-600">
                    (Nhánh thất lạc / khuyết đời trung gian — mở khung 5 đời dựng trước)
                  </span>
                </span>
              </label>
            </div>

            {state.anchor_mode === 'KNOWN_EP' && (
              <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-white p-3">
                <label className="block text-sm font-extrabold text-indigo-950">
                  Chọn 1 điểm nối trực tiếp vào Sổ Họ:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {anchorCandidates.map((cand) => {
                    const active = (state.anchor_relation || 'FATHER') === cand.value;
                    const displayTitle =
                      cand.value === 'ANCESTOR'
                        ? cand.roleLabel
                        : `${cand.roleLabel}: ${cand.personName}`;
                    return (
                      <button
                        key={cand.value}
                        type="button"
                        disabled={disabled}
                        onClick={() => updateState({ anchor_relation: cand.value })}
                        className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-left text-sm font-bold transition ${
                          active
                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-400'
                        }`}
                      >
                        {displayTitle}
                      </button>
                    );
                  })}
                </div>

                {(state.anchor_relation || 'FATHER') === 'ANCESTOR' && (
                  <input
                    type="text"
                    disabled={disabled}
                    value={state.anchor_ancestor_note || ''}
                    onChange={(e) =>
                      updateState({ anchor_ancestor_note: e.target.value })
                    }
                    placeholder="Nhập họ tên / húy hiệu vị tổ điểm nối (nếu nhớ)..."
                    className={inputClass}
                  />
                )}
              </div>
            )}
          </div>

          {/* Tên Chi / Phái / Nhánh */}
          <div>
            <label className={labelClass}>
              Tên Chi / Phái / Nhánh{' '}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={state.branch_name || ''}
              onChange={(e) => updateState({ branch_name: e.target.value })}
              placeholder="Ví dụ: Chi 2 - Phái Giáp"
              className={inputClass}
            />
          </div>

          {/* Đời thứ mấy gắn ngữ cảnh người được nối */}
          <div>
            <label className={labelClass}>
              {generationLabel}{' '}
            </label>
            <input
              type="number"
              min={1}
              max={100}
              disabled={disabled}
              value={state.generation ?? ''}
              onChange={(e) => updateState({ generation: e.target.value })}
              placeholder="Ví dụ: 8"
              className={inputClass}
            />
          </div>

          {/* Vai vế / Chức trách trong họ */}
          <div>
            <label className={labelClass}>Vai vế / Chức trách trong họ</label>
            <select
              disabled={disabled}
              value={state.member_role || 'MEMBER'}
              onChange={(e) => updateState({ member_role: e.target.value })}
              className={inputClass}
            >
              {MEMBER_ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </CollapsibleDetailCard>

      {/* ===================================================================== */}
      {/* MỤC 3: NGƯỜI GIỚI THIỆU & GHI CHÚ XÁC MINH                            */}
      {/* ===================================================================== */}
      <CollapsibleDetailCard
        title="3. Người giới thiệu & Ghi chú xác minh"
        statusLabel={referrerComplete ? 'Hoàn chỉnh' : 'Chưa hoàn chỉnh'}
        statusVariant={referrerComplete ? 'complete' : 'pending'}
        defaultExpanded={true}
        voiceText="Mục 3: Người giới thiệu và Ghi chú xác minh. Bác nhập họ tên cùng số điện thoại của người thân trong họ giới thiệu bác để Hội đồng gia tộc liên hệ xác minh."
      >
        <div className="space-y-3">
          <div>
            <label className={labelClass}>Họ và tên người giới thiệu <span className="text-rose-600">*</span></label>
            <input
              type="text"
              disabled={disabled}
              value={state.referrer_name || ''}
              onChange={(e) => updateState({ referrer_name: e.target.value })}
              placeholder="Ví dụ: Ông Nguyễn Văn B (Trưởng chi 2)"
              className={inputClass}
            />
          </div>

          <div className="space-y-3">
            <div>
              <label className={labelClass}>Quan hệ với người giới thiệu</label>
              <input
                type="text"
                disabled={disabled}
                value={state.referrer_relation || ''}
                onChange={(e) =>
                  updateState({ referrer_relation: e.target.value })
                }
                placeholder="Ví dụ: Chú ruột, Anh họ..."
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Số điện thoại người giới thiệu <span className="text-rose-600">*</span></label>
              <input
                type="tel"
                disabled={disabled}
                value={state.referrer_phone || ''}
                onChange={(e) =>
                  updateState({ referrer_phone: e.target.value })
                }
                placeholder="Ví dụ: 0912345678"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Ghi chú bổ sung cho Hội đồng Gia tộc</label>
            <textarea
              rows={3}
              disabled={disabled}
              value={state.note || ''}
              onChange={(e) => updateState({ note: e.target.value })}
              placeholder="Nhập thông tin bổ sung về gia phả, mộ phần, nơi chuyển cư..."
              className={inputClass}
            />
          </div>
        </div>
      </CollapsibleDetailCard>

      {/* ===================================================================== */}
      {/* MODAL CHUẨN SAMF (DÙNG TRỰC TIẾP asModal=true, onConfirm, onClose)    */}
      {/* ===================================================================== */}
      {activeModal && (
        <StandardMemberForm
          isOpen={Boolean(activeModal)}
          asModal={true}
          title={MODAL_META[activeModal]?.title || 'Thông tin thành viên (SAMF)'}
          subtitle={MODAL_META[activeModal]?.subtitle || ''}
          value={state[activeModal]}
          onConfirm={handleModalConfirm}
          onClose={() => setActiveModal(null)}
          requiredFields={
            activeModal === 'applicant'
              ? ['full_name', 'gender']
              : ['full_name']
          }
          disabled={disabled}
        />
      )}
    </div>
  );
}
