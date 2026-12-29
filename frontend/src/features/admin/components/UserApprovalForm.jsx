/**
 * =============================================================================
 * PATH       : frontend/src/features/admin/components/UserApprovalForm.jsx
 * DATETIME   : 2026-12-01T22:50:00+07:00
 * VERSION    : 15.6.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Lát 1]:
 *   1. Bổ sung khối kiểm soát Trùng lặp Đa tín hiệu (`dedupCheck.maxScore >= 75`):
 *      - Hiển thị cảnh báo đỏ danh sách ứng viên nghi trùng kèm Tứ giác nhận diện
 *        (Họ tên + Năm sinh + Tên Cha/Mẹ + Chi/Quê quán).
 *      - Khóa nút "Phê duyệt hồ sơ" cho tới khi Admin tích chọn ô xác nhận bắt buộc:
 *        "Tôi đã kiểm tra và xác nhận đây là hai người khác nhau trùng tên (không phải 1 người lập 2 tài khoản)"
 *        (`confirmDistinctPerson = true`).
 *   2. Bổ sung khối **Pre-checked Grant (`UNANCHORED_GRANT`)**:
 *      - Tự động hiển thị ở trạng thái đã tích chọn mặc định khi `rapSeed.needs_unanchored_grant === true`
 *        (hoặc `anchor_discovery_status === 'UNKNOWN_EP'`).
 *      - Cho phép `CLAN_ADMIN` bỏ tích (từ chối cấp grant) hoặc giữ nguyên tích để cấp đồng bộ
 *        trong 1 DB Transaction khi phê duyệt `DA_DUYET`.
 * - Bảo toàn trọn vẹn UAT-IMP5 (Card 2 dòng / 3 cột, Approval Gate từng nhóm thông tin,
 *   EM 3 lớp, 21 trường, CLAN SETUP C1-S/C2-S, Multi-Home C1, từ chối lần cuối 2 bước).
 * =============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 3 patch, CODE-GAP-22): Đồng bộ bảng nhãn child_type hỗ trợ cả enum canonical ('BIOLOGICAL', 'ADOPTIVE', ...) và enum cũ ('CON_DE', 'CON_NUOI', ...) (QX Q1-Q4).
 * - 2026-11-23 (15.5.0): UAT-Bug 12.
 * - 2026-12-01 (15.6.0): Bổ sung Deduplication >= 75 Gate & Pre-checked UNANCHORED_GRANT (V2.1).
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Save,
  X,
  Lock,
  Search,
  Phone,
  Eye,
  CheckCircle2,
  CircleDashed,
  ShieldCheck,
  AlertTriangle,
  GitBranch,
} from 'lucide-react';
import CollapsibleDetailCard from '../../../components/common/CollapsibleDetailCard.jsx';
import StandardMemberForm from '../../member/components/StandardMemberForm.jsx';
import AdminDoublePersonAnchorComparator from './AdminDoublePersonAnchorComparator.jsx';
import KeyValueDetailTable from '../../../components/common/KeyValueDetailTable.jsx';
import ZoneVoiceButton from '../../elder-doctrine/components/ZoneVoiceButton.jsx';
import apiClient from '../../../lib/apiClient.js';
import { resolveVerificationPrompts } from '../../membership/components/ClaimMemberWizard.jsx';
import {
  SETUP_PURPOSE_LABELS,
  KNOWN_GENERATIONS_LABELS,
} from '../../onboarding/constants/platformRulesCatalog.js';

const GENDER_LABELS = {
  NAM: 'Nam',
  MALE: 'Nam',
  NU: 'Nữ',
  NỮ: 'Nữ',
  FEMALE: 'Nữ',
  KHAC: 'Khác',
};

const RELATIONSHIP_DISPLAY_LABELS = {
  CON_DE: 'Con đẻ',
  CON_DAU: 'Con dâu',
  CON_RE: 'Con rể',
  CON_NUOI: 'Con nuôi',
  CON_DO_DAU: 'Con đỡ đầu',
  CON_RIENG: 'Con riêng',
  SPOUSE_FAMILY: 'Nhà dâu / rể (Hôn phối)',
  MATERNAL: 'Họ ngoại',
  GUARDIAN: 'Đỡ đầu / Giám hộ',
  PRIMARY_PATERNAL: 'Họ nội (Trực hệ)',
  DESCENDANT_FAMILY: 'Dòng dõi hậu duệ',
  OTHER: 'Khác',
  KHAC: 'Khác',
};

const MEMBER_ROLE_LABELS = {
  THANH_VIEN: 'Thành viên trong họ',
  TRUONG_CHI: 'Trưởng chi / Trưởng phái',
  TRUONG_NGANH: 'Trưởng ngành',
  TRUONG_TOC: 'Trưởng tộc',
  TRUONG_HO: 'Trưởng họ (Người sáng lập)',
  CLAN_ADMIN: 'Quản trị viên dòng họ',
  KHAC: 'Vai vế khác',
};

const SOCIAL_LABEL_MAP = {
  zalo: 'Zalo',
  facebook: 'Facebook',
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  viber: 'Viber',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  khac: 'Mạng xã hội khác',
};

function cleanStr(val, fallback = '') {
  if (val === undefined || val === null) return fallback;
  const text = String(val).trim();
  return text || fallback;
}

const resolveEffectiveIsClan = (
  memberIsClan,
  summaryIsClan,
  snapshotIsClan
) => {
  if (typeof memberIsClan === 'boolean') return memberIsClan;
  if (typeof summaryIsClan === 'boolean') return summaryIsClan;
  if (typeof snapshotIsClan === 'boolean') return snapshotIsClan;
  return null;
};

const formatClanRelationshipDisplay = ({
  isClan,
  memberGender,
  memberChildType,
  summaryChildType,
  snapshotChildType,
  linkType,
  snapshotRelationship,
}) => {
  let effectiveChildType = String(
    memberChildType || summaryChildType || snapshotChildType || ''
  ).toUpperCase();
  const effectiveLinkType = String(linkType || '').toUpperCase();
  const rawRel = String(snapshotRelationship || '').toUpperCase();
  const gender = String(memberGender || '').toUpperCase();

  if (isClan === false && (!effectiveChildType || effectiveChildType === 'CON_DE')) {
    effectiveChildType =
      gender === 'NAM' ? 'CON_RE' : gender === 'NU' ? 'CON_DAU' : 'KHAC';
  }

  const childLabel = effectiveChildType
    ? RELATIONSHIP_DISPLAY_LABELS[effectiveChildType] || effectiveChildType
    : '';
  const linkLabel = effectiveLinkType
    ? RELATIONSHIP_DISPLAY_LABELS[effectiveLinkType] || effectiveLinkType
    : '';

  if (typeof isClan === 'boolean') {
    const clanScopeLabel = isClan ? 'Nội tộc' : 'Ngoại tộc';
    const roleLabel =
      childLabel ||
      (rawRel ? RELATIONSHIP_DISPLAY_LABELS[rawRel] || snapshotRelationship : '') ||
      linkLabel;
    return roleLabel ? `${clanScopeLabel} — ${roleLabel}` : clanScopeLabel;
  }

  const declaredRole =
    childLabel ||
    (rawRel ? RELATIONSHIP_DISPLAY_LABELS[rawRel] || snapshotRelationship : '');
  if (declaredRole && linkLabel && declaredRole !== linkLabel) {
    return `${declaredRole} (${linkLabel})`;
  }
  return declaredRole || linkLabel || 'Chưa khai báo';
};

function extractSocialRows(regProfile, snapshot, userCore) {
  const rows = [];
  const links = Array.isArray(regProfile?.social_links)
    ? regProfile.social_links
    : Array.isArray(snapshot?.social_links)
      ? snapshot.social_links
      : null;

  if (links && links.length > 0) {
    links.forEach((item) => {
      const val = cleanStr(item?.value);
      if (!val) return;
      rows.push({
        label: cleanStr(item?.type, 'Mạng xã hội'),
        value: val,
      });
    });
    if (rows.length > 0) return rows;
  }

  const sp =
    (regProfile?.social_profiles &&
    typeof regProfile.social_profiles === 'object'
      ? regProfile.social_profiles
      : null) ||
    (snapshot?.social_profiles && typeof snapshot.social_profiles === 'object'
      ? snapshot.social_profiles
      : null) ||
    (userCore?.social_profiles && typeof userCore.social_profiles === 'object'
      ? userCore.social_profiles
      : {});

  Object.entries(sp).forEach(([k, v]) => {
    const val = cleanStr(v);
    if (!val) return;
    const norm = String(k).trim().toLowerCase();
    rows.push({
      label: SOCIAL_LABEL_MAP[norm] || k,
      value: val,
    });
  });

  return rows;
}

function formatSpafAddressText(addr) {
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

function formatSpafPersonSummary(personObj) {
  if (!personObj || typeof personObj !== 'object') return '';
  if (personObj.is_unknown) return 'Không biết';
  const name = String(personObj.full_name || '').trim();
  if (!name) return '';
  const bYear = personObj.birth_date_info?.year || personObj.birth_year || '';
  const dYear = personObj.death_date_info?.year || personObj.death_year || '';
  const life =
    personObj.is_alive === false
      ? `Đã mất${dYear ? ` (${dYear})` : ''}`
      : bYear
        ? `Sinh ${bYear}`
        : '';
  return life ? `${name} — ${life}` : name;
}

const UserApprovalForm = ({
  userData,
  onSubmit,
  onCancel,
  loading,
  onOpenClanLookup,
  serverDedupAlert = null,
}) => {
  const raw = userData?.rawBackendData || userData || {};

  const userCore = raw.userData || raw;
  const snapshot = userCore.temp_snapshot || raw.temp_snapshot || {};
  const caseMetadata = raw.caseMetadata || userCore.caseMetadata || {};
  const rapSeed =
    raw.rapSeed ||
    userCore.rapSeed ||
    (caseMetadata.rap_seed && typeof caseMetadata.rap_seed === 'object'
      ? caseMetadata.rap_seed
      : null);
  const rawRegProfile =
    caseMetadata.registration_profile &&
    typeof caseMetadata.registration_profile === 'object'
      ? caseMetadata.registration_profile
      : raw.registration_profile && typeof raw.registration_profile === 'object'
        ? raw.registration_profile
        : {};

  // [NOP-V3.1-SMOKEBUG3] Trải phẳng SPAF v2.0-NOP (CTX-01..06) để hiển thị đầy đủ trên Form duyệt
  const regProfile = useMemo(() => {
    const app = rawRegProfile.applicant && typeof rawRegProfile.applicant === 'object'
      ? rawRegProfile.applicant
      : {};
    const lin = rawRegProfile.lineage_and_family && typeof rawRegProfile.lineage_and_family === 'object'
      ? rawRegProfile.lineage_and_family
      : {};
    const gov = rawRegProfile.governance_and_proofs && typeof rawRegProfile.governance_and_proofs === 'object'
      ? rawRegProfile.governance_and_proofs
      : {};
    const setup = rawRegProfile.clan_setup_info && typeof rawRegProfile.clan_setup_info === 'object'
      ? rawRegProfile.clan_setup_info
      : {};
    const appCtx = rawRegProfile.application_context && typeof rawRegProfile.application_context === 'object'
      ? rawRegProfile.application_context
      : {};

    const bInfo = app.birth_date_info || {};
    const dInfo = app.death_date_info || {};
    const secAns = gov.security_answers || {};
    const hasSec = Boolean(
      secAns.father_name_answer || secAns.mother_name_answer || secAns.birth_or_branch_answer
    );

    const spouseObj = Array.isArray(lin.spouses) && lin.spouses.length > 0 ? lin.spouses[0] : null;

    return {
      ...rawRegProfile,
      context_code: rawRegProfile.context_code || appCtx.ctx_code || snapshot.context_code || '',
      anchor_type:
        rawRegProfile.anchor_type ||
        lin.anchor_spec?.anchor_level ||
        snapshot.anchor_type ||
        '',
      full_name: rawRegProfile.full_name || app.full_name || snapshot.full_name || '',
      alias: rawRegProfile.alias || app.alias_name || snapshot.alias || '',
      gender: rawRegProfile.gender || app.gender || snapshot.gender || 'NAM',
      is_alive: rawRegProfile.is_alive !== undefined ? rawRegProfile.is_alive : app.is_alive !== false,
      birth_day: rawRegProfile.birth_day ?? bInfo.day ?? '',
      birth_month: rawRegProfile.birth_month ?? bInfo.month ?? '',
      birth_year: rawRegProfile.birth_year ?? bInfo.year ?? snapshot.birth_year ?? '',
      death_year: rawRegProfile.death_year ?? dInfo?.year ?? '',
      phone: rawRegProfile.phone || app.contact?.phone || '',
      email: rawRegProfile.email || app.contact?.email || '',
      birth_place:
        rawRegProfile.birth_place ||
        formatSpafAddressText(app.hometown_address) ||
        formatSpafAddressText(rawRegProfile.origin_address_obj) ||
        snapshot.birth_place ||
        '',
      address:
        rawRegProfile.address ||
        formatSpafAddressText(app.current_residence) ||
        formatSpafAddressText(rawRegProfile.residence_address_obj) ||
        snapshot.address ||
        '',
      note: rawRegProfile.note || app.biography || setup.description || snapshot.note || '',
      father_name:
        formatSpafPersonSummary(lin.father) ||
        rawRegProfile.father_name ||
        snapshot.father_name ||
        '',
      mother_name:
        formatSpafPersonSummary(lin.mother) ||
        rawRegProfile.mother_name ||
        snapshot.mother_name ||
        '',
      grandfather_name:
        formatSpafPersonSummary(lin.grandfather) ||
        rawRegProfile.grandfather_name ||
        snapshot.grandfather_name ||
        '',
      grandmother_name:
        formatSpafPersonSummary(lin.grandmother) ||
        rawRegProfile.grandmother_name ||
        snapshot.grandmother_name ||
        '',
      spouse_name:
        formatSpafPersonSummary(spouseObj) || '',
      referrer_name:
        rawRegProfile.referrer_name || gov.referrer?.full_name || snapshot.referrer_name || '',
      referrer_phone:
        rawRegProfile.referrer_phone || gov.referrer?.phone || snapshot.referrer_phone || '',
      claimed_member_id:
        rawRegProfile.claimed_member_id || appCtx.target_member_id || snapshot.claimed_member_id || '',
      earliest_ancestor_name:
        rawRegProfile.earliest_ancestor_name ||
        setup.founderAncestorName ||
        snapshot.earliest_ancestor_name ||
        '',
      clan_origin_place:
        rawRegProfile.clan_origin_place ||
        setup.ancestralHallPlace ||
        snapshot.clan_origin_place ||
        '',
      claim_verification:
        rawRegProfile.claim_verification ||
        (hasSec
          ? {
              layer1_lineage: secAns.father_name_answer || '—',
              layer2_branch_origin: secAns.mother_name_answer || '—',
              layer3_note: secAns.birth_or_branch_answer || '—',
            }
          : {}),
    };
  }, [rawRegProfile, snapshot]);
  const claimVerification =
    regProfile.claim_verification &&
    typeof regProfile.claim_verification === 'object'
      ? regProfile.claim_verification
      : {};

  const isMultiHomeCase =
    raw.isMultiHomeCase === true || userCore.isMultiHomeCase === true;
  const isClaimEmCase =
    regProfile.context_code === 'CTX-02' ||
    regProfile.claim_mode === 'CLAIM_EM' ||
    Boolean(
      regProfile.claimed_member_id ||
        snapshot.claimed_member_id ||
        caseMetadata.claimed_member_id
    );
  const isClanSetupCase =
    regProfile.context_code === 'CTX-05' ||
    raw.caseType === 'CLAN_SETUP' ||
    userCore.caseType === 'CLAN_SETUP' ||
    regProfile.claim_mode === 'CLAN_SETUP';

  // [UNIFIED-E2E-V2.1] Trạng thái trùng lặp >= 75 điểm & Pre-checked UNANCHORED_GRANT
  const dedupInfo = useMemo(() => {
    if (serverDedupAlert && Array.isArray(serverDedupAlert.candidates)) {
      return {
        maxScore: Number(serverDedupAlert.dedup_score || 75),
        requiresConfirmation: true,
        candidates: serverDedupAlert.candidates,
      };
    }
    const baseDedup = raw.dedupCheck || userCore.dedupCheck || null;
    if (baseDedup && typeof baseDedup === 'object') {
      return {
        maxScore: Number(baseDedup.maxScore || 0),
        requiresConfirmation:
          baseDedup.requiresConfirmation === true ||
          Number(baseDedup.maxScore || 0) >= 75,
        candidates: Array.isArray(baseDedup.candidates) ? baseDedup.candidates : [],
      };
    }
    return { maxScore: 0, requiresConfirmation: false, candidates: [] };
  }, [serverDedupAlert, raw.dedupCheck, userCore.dedupCheck]);

  const seedSuggestsUnanchored = Boolean(
    !isClanSetupCase &&
      !isClaimEmCase &&
      (rapSeed?.needs_unanchored_grant === true ||
        rapSeed?.anchor_discovery_status === 'UNKNOWN_EP' ||
        regProfile.needs_unanchored_grant === true ||
        regProfile.anchor_discovery_status === 'UNKNOWN_EP')
  );

  const agreedRulesObj = raw.agreedRules || userCore.agreedRules || {};
  const hasAgreedRules = Boolean(
    agreedRulesObj.agreed ||
      regProfile.agreed_rules ||
      caseMetadata.agreed_rules
  );
  const agreedRulesText = hasAgreedRules
    ? `Đã cam kết tuân thủ (v${agreedRulesObj.tosVersion || regProfile.agreed_tos_version || '1.0'})${
        agreedRulesObj.agreedAt
          ? ` — ${new Date(agreedRulesObj.agreedAt).toLocaleString('vi-VN')}`
          : ''
      }`
    : 'Hồ sơ nộp trước khi áp dụng cam kết nội quy điện tử';

  const tenant = userCore.tenant || raw.tenant || raw.tenantData;
  const member = userCore.member_profile || raw.member_profile || raw.memberData;

  const effectiveIsClan = resolveEffectiveIsClan(
    member?.is_clan,
    claimVerification?.claimed_member_summary?.is_clan,
    snapshot.is_clan
  );

  const resolvedRelationshipDisplay = formatClanRelationshipDisplay({
    isClan: effectiveIsClan,
    memberGender: member?.gender || regProfile.gender || snapshot.gender,
    memberChildType: member?.child_type,
    summaryChildType: claimVerification?.claimed_member_summary?.child_type,
    snapshotChildType: regProfile.child_type || snapshot.child_type,
    linkType: caseMetadata.link_type || snapshot.link_type,
    snapshotRelationship:
      regProfile.temp_relationship || snapshot.relationship,
  });

  const currentUserStatus =
    isMultiHomeCase && raw.caseStatus
      ? raw.caseStatus === 'REJECTED'
        ? 'TU_CHOI'
        : raw.caseStatus === 'APPROVED' || raw.caseStatus === 'MERGED'
          ? 'DA_DUYET'
          : 'CHO_DUYET'
      : raw.status || userCore.status || 'CHO_DUYET';

  const isFinalRejectionRecord =
    userCore.isFinalRejection === true || raw.isFinalRejection === true;

  const resolveDefaultNewStatus = (status, isFinal) => {
    if (status === 'CHO_DUYET') return 'DA_DUYET';
    if (status === 'TU_CHOI' && !isFinal) return 'CHO_DUYET';
    return '';
  };

  const [verifiedCards, setVerifiedCards] = useState({});
  const [expandedCards, setExpandedCards] = useState({
    MUC_I: true,
    MUC_II: true,
    MUC_III: true,
    MUC_IV: true,
    APPLICANT_MESSAGE: true,
  });
  const [sectionNotes, setSectionNotes] = useState(() => {
    // Chỉ giữ lại ghi chú đang soạn cho đúng vòng hiện tại (nếu hồ sơ đang ở NEEDS_REVISION).
    // Khi Guest đã nộp lại (CHO_DUYET/SUBMITTED), bắt đầu vòng mới với {} để không bắt giải trình lại bút phê cũ.
    if (raw.caseStatus === 'NEEDS_REVISION' || userCore.caseStatus === 'NEEDS_REVISION') {
      const saved = caseMetadata.revision_section_notes;
      return saved && typeof saved === 'object' ? { ...saved } : {};
    }
    return {};
  });
  const [openSectionNoteEditors, setOpenSectionNoteEditors] = useState(() => {
    if (raw.caseStatus !== 'NEEDS_REVISION' && userCore.caseStatus !== 'NEEDS_REVISION') {
      return {};
    }
    const saved = caseMetadata.revision_section_notes;
    if (!saved || typeof saved !== 'object') return {};
    const initialOpen = {};
    Object.entries(saved).forEach(([k, v]) => {
      if (String(v || '').trim()) initialOpen[k] = true;
    });
    return initialOpen;
  });
  const [inspectRelativeModal, setInspectRelativeModal] = useState(null);
  const [confirmedAnchorMember, setConfirmedAnchorMember] = useState(null);
  const [anchorResolutionDecision, setAnchorResolutionDecision] = useState('');
  const [showRawJson, setShowRawJson] = useState(false);
  const [duplicateClanMatches, setDuplicateClanMatches] = useState([]);
  const [confirmFinalStep2, setConfirmFinalStep2] = useState(false);
  const [confirmDistinctPerson, setConfirmDistinctPerson] = useState(false);
  const [grantUnanchored, setGrantUnanchored] = useState(seedSuggestsUnanchored);
  const [localValidationMsg, setLocalValidationMsg] = useState('');

  useEffect(() => {
    setGrantUnanchored(seedSuggestsUnanchored);
  }, [seedSuggestsUnanchored]);

  const [formState, setFormState] = useState({
    userId: userCore.id || raw.id,
    newStatus: resolveDefaultNewStatus(
      currentUserStatus,
      isFinalRejectionRecord
    ),
    adminNote: userCore.adminNote || '',
    tenantId: tenant?.id || null,
    newTenantStatus: tenant?.status || 'CHO_DUYET',
    isFinalRejection: false,
  });

  useEffect(() => {
    if (!isClanSetupCase) {
      setDuplicateClanMatches([]);
      return undefined;
    }
    const targetName = cleanStr(
      tenant?.name || tenant?.clan_name || snapshot.clanName,
      ''
    );
    if (!targetName || targetName.length < 2) return undefined;

    let cancelled = false;
    apiClient
      .get('/tenants', { params: { q: targetName, page: 1, limit: 10 } })
      .then((res) => {
        if (cancelled) return;
        const items = res.data?.data?.items || res.data?.items || [];
        const others = items.filter((t) => t && t.id !== tenant?.id);
        setDuplicateClanMatches(others);
      })
      .catch(() => {
        if (!cancelled) setDuplicateClanMatches([]);
      });

    return () => {
      cancelled = true;
    };
  }, [isClanSetupCase, tenant?.id, tenant?.name, tenant?.clan_name, snapshot.clanName]);

  const toggleCardVerification = (cardKey, checked) => {
    setVerifiedCards((prev) => ({
      ...prev,
      [cardKey]: checked,
    }));
    if (checked) {
      setExpandedCards((prev) => ({
        ...prev,
        [cardKey]: false,
      }));
    }
    setLocalValidationMsg('');
  };

  const referrerName = cleanStr(
    regProfile.referrer_name ||
      regProfile.referrer_info?.full_name ||
      snapshot.referrer_name ||
      caseMetadata.referrer_name ||
      raw.referrer_name
  );
  const referrerPhone = cleanStr(
    regProfile.referrer_phone ||
      regProfile.referrer_info?.phone ||
      snapshot.referrer_phone ||
      caseMetadata.referrer_phone ||
      raw.referrer_phone
  );

  const reviewCards = useMemo(() => {
    const appCtx =
      rawRegProfile.application_context &&
      typeof rawRegProfile.application_context === 'object'
        ? rawRegProfile.application_context
        : {};
    const triageMeta =
      appCtx.triage_metadata || rawRegProfile.triage_metadata || {};
    const triageAns = rawRegProfile.triage_answers || {};
    const setupInfo =
      rawRegProfile.clan_setup_info &&
      typeof rawRegProfile.clan_setup_info === 'object'
        ? rawRegProfile.clan_setup_info
        : {};
    const lin =
      rawRegProfile.lineage_and_family &&
      typeof rawRegProfile.lineage_and_family === 'object'
        ? rawRegProfile.lineage_and_family
        : {};

    const ctxCode = cleanStr(
      regProfile.context_code || appCtx.ctx_code,
      isClanSetupCase
        ? 'CTX-05'
        : isClaimEmCase
          ? 'CTX-02'
          : isMultiHomeCase
            ? 'CTX-04'
            : 'CTX-01'
    );

    const CTX_SUMMARY_LABELS = {
      'CTX-01': 'Xin gia nhập nội tộc (Khai báo hồ sơ mới)',
      'CTX-02': 'Nhận lại hồ sơ có sẵn trên cây gia phả',
      'CTX-03': 'Khai hộ hồ sơ cho người thân cao tuổi',
      'CTX-04': 'Thành viên xin gia nhập thêm dòng họ khác',
      'CTX-05': 'Khởi tạo dòng họ mới (Lập gia phả gốc)',
      'CTX-06': 'Hồ sơ bổ sung theo yêu cầu của Ban Quản trị',
    };

    const ANCHOR_SUMMARY_LABELS = {
      'ANC-0': 'Chưa xác định được điểm nối trên Cây Chính (Cần xét cấp nhánh tạm)',
      'ANC-1': 'Nối trực tiếp vào bản ghi có sẵn trên cây (Nhận lại hồ sơ)',
      'ANC-2': 'Đã biết điểm nối qua Vợ / Chồng trên cây gia phả',
      'ANC-3': 'Đã biết điểm nối qua Cha / Mẹ trên cây gia phả',
      'ANC-4': 'Đã biết điểm nối qua Ông / Bà trên cây gia phả',
      'ANC-ROOT': 'Gốc khởi tạo dòng họ mới',
    };

    const anchorCode = cleanStr(
      regProfile.anchor_type || lin.anchor_spec?.anchor_level,
      isClanSetupCase ? 'ANC-ROOT' : isClaimEmCase ? 'ANC-1' : 'ANC-0'
    );

    const applicantStatusLabel =
      ctxCode === 'CTX-03'
        ? 'Thành viên đã có tài khoản đứng ra khai hộ'
        : isMultiHomeCase || ctxCode === 'CTX-04'
          ? 'Thành viên đã được duyệt ở dòng họ gốc'
          : 'Khách đăng ký tài khoản mới';

    const targetClanLabel = isClanSetupCase
      ? `${cleanStr(setupInfo.clanName || tenant?.name || tenant?.clan_name || snapshot.clanName, 'Chưa rõ')} (Tạo dòng họ mới)`
      : `${cleanStr(tenant?.name || tenant?.clan_name, 'Chưa chọn')} (Dòng họ có sẵn trên hệ thống)`;

    const genderCode = String(
      regProfile.gender || snapshot.gender || 'NAM'
    ).toUpperCase();
    const genderLabel = GENDER_LABELS[genderCode] || 'Nam';
    const roleCode = String(
      regProfile.member_role || snapshot.member_role || ''
    ).toUpperCase();
    const memberRoleLabel =
      MEMBER_ROLE_LABELS[roleCode] || cleanStr(roleCode, 'Thành viên trong họ');

    const applicantName = cleanStr(
      regProfile.full_name || snapshot.full_name || userCore.name,
      'Chưa khai báo'
    );
    const isTechnicalApplicantName = /^\d{4,10}_[0-9a-f]{6,8}$/i.test(applicantName);
    const applicantAlias = cleanStr(regProfile.alias || snapshot.alias);
    const birthDateText =
      [
        regProfile.birth_day,
        regProfile.birth_month,
        regProfile.birth_year || snapshot.birth_year,
      ]
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
        .join('/') || 'Chưa rõ';
    const aliveText =
      regProfile.is_alive === false
        ? `Đã mất${regProfile.death_year ? ` (Năm mất: ${regProfile.death_year})` : ''}`
        : 'Còn sống';
    const birthPlace = cleanStr(
      regProfile.birth_place || snapshot.birth_place
    );
    const addressText = cleanStr(regProfile.address || snapshot.address);
    const noteText = cleanStr(regProfile.note || snapshot.note);
    const phoneText = cleanStr(
      userCore.phone || regProfile.phone,
      'Chưa khai báo'
    );
    const emailText = cleanStr(
      userCore.email || regProfile.email,
      'Không khai báo'
    );

    // =========================================================================
    // MỤC I: TÓM TẮT KẾT QUẢ PRE-NOP & ĐỊNH VỊ DÒNG HỌ (Bảo toàn cấu trúc NOP)
    // =========================================================================
    const mucIRows = [
      {
        label: 'Hình thức đăng ký',
        value: CTX_SUMMARY_LABELS[ctxCode] || 'Xin gia nhập dòng họ',
      },
      {
        label: 'Dòng họ tham gia',
        value: targetClanLabel,
      },
      {
        label: 'Tư cách người nộp đơn',
        value: applicantStatusLabel,
      },
      {
        label: 'Quan hệ với dòng họ',
        value: resolvedRelationshipDisplay,
      },
      {
        label: 'Tình trạng kết nối Cây Chính',
        value: ANCHOR_SUMMARY_LABELS[anchorCode] || anchorCode,
      },
    ];

    if (isClanSetupCase) {
      mucIRows.push(
        {
          label: 'Mục I.1 — Tên dòng họ mới',
          value: cleanStr(
            setupInfo.clanName || tenant?.name || tenant?.clan_name || snapshot.clanName,
            'Chưa khai báo'
          ),
        },
        {
          label: 'Mục I.2 — Thủy tổ đời thứ nhất',
          value: cleanStr(
            setupInfo.founderAncestorName ||
              regProfile.earliest_ancestor_name ||
              snapshot.earliest_ancestor_name,
            'Chưa khai báo'
          ),
        },
        {
          label: 'Mục I.3 — Địa danh Nhà thờ Tổ / Quê gốc',
          value: cleanStr(
            setupInfo.ancestralHallPlace ||
              regProfile.clan_origin_place ||
              snapshot.clan_origin_place,
            'Chưa khai báo'
          ),
        }
      );
    }

    if (isClaimEmCase) {
      const emSum = claimVerification?.claimed_member_summary || {};
      const treeMemberName = cleanStr(
        member?.full_name || emSum.full_name || regProfile.full_name,
        'Chưa rõ'
      );
      const treeGen = member?.generation ?? emSum.generation ?? 'Chưa rõ';
      const treeBranch = cleanStr(
        member?.branch_name || member?.branch?.name || emSum.branch_name,
        'Chưa rõ'
      );
      mucIRows.push({
        label: 'Hồ sơ trên cây xin nhận lại',
        value: `${treeMemberName} (Đời thứ ${treeGen} — ${treeBranch})`,
      });
    }

    const mucICard = {
      id: 'MUC_I',
      shortLabel: 'Mục I (Phân loại đầu vào & Dòng họ)',
      title: 'Mục I. Phân loại đầu vào',
      voiceText: `Mục một: Tóm tắt phân loại đầu vào. ${CTX_SUMMARY_LABELS[ctxCode] || ''}. Dòng họ ${targetClanLabel}. Tư cách ${applicantStatusLabel}.`,
      confirmLabel:
        'Tôi đã đọc và kiểm tra xong Mục I (Phân loại đầu vào & Dòng họ).',
      rows: mucIRows,
      notes:
        isClanSetupCase && (setupInfo.description || tenant?.description)
          ? [
              {
                label: 'Mô tả dòng họ khởi tạo',
                value: cleanStr(setupInfo.description || tenant?.description),
              },
            ]
          : [],
      extraContent: isClanSetupCase ? (
        <div className="space-y-2.5">
          {duplicateClanMatches.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-base text-amber-950 space-y-1"
            >
              <p className="font-bold text-amber-900">
                Cảnh báo đối chiếu tự động: Phát hiện {duplicateClanMatches.length} dòng họ có tên tương tự trên hệ thống:
              </p>
              <ul className="list-disc pl-5 text-sm font-semibold">
                {duplicateClanMatches.slice(0, 3).map((m) => (
                  <li key={m.id}>
                    {m.name} ({m.slug || 'Chưa mã'} — {m.status})
                  </li>
                ))}
              </ul>
            </div>
          )}
          {typeof onOpenClanLookup === 'function' && (
            <button
              type="button"
              onClick={() =>
                onOpenClanLookup(
                  cleanStr(setupInfo.clanName || tenant?.name || ''),
                  { mode: 'CLAN_DIRECTORY' }
                )
              }
              className="min-h-[48px] h-12 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50 px-4 text-base font-bold text-blue-800 whitespace-nowrap hover:bg-blue-100"
            >
              <Search size={18} />
              <span>Kiểm tra trùng dòng họ trên hệ thống</span>
            </button>
          )}
        </div>
      ) : null,
    };

    // =========================================================================
    // MỤC II: NHÂN THÂN CHUẨN CỦA NGƯỜI ĐĂNG KÝ / NGƯỜI ĐƯỢC KHAI HỘ (SPF)
    // =========================================================================
    const mucIICard = {
      id: 'MUC_II',
      shortLabel: 'Mục II (Nhân thân)',
      title:
        ctxCode === 'CTX-03'
          ? 'Mục II. Nhân thân người thân được khai hộ'
          : isClanSetupCase
            ? 'Mục II. Nhân thân Quản trị viên sáng lập'
            : 'Mục II. Thông tin người đăng ký',
      voiceText: `Mục hai: Thông tin nhân thân. Họ và tên khai sinh: ${applicantName}. Giới tính: ${genderLabel}. Tình trạng: ${aliveText}.`,
      confirmLabel:
        'Tôi đã đọc và kiểm tra xong Mục II (Thông tin nhân thân).',
      rows: [],
      notes: [],
      extraContent: (() => {
        const fName = cleanStr(regProfile.father_name || snapshot.father_name);
        const mName = cleanStr(regProfile.mother_name || snapshot.mother_name);
        const appSurname = applicantName.split(/\s+/)[0]?.toLowerCase() || '';
        const fSurname = fName.split(/\s+/)[0]?.toLowerCase() || '';
        const mSurname = mName.split(/\s+/)[0]?.toLowerCase() || '';
        const hasSurnameMismatch =
          !isTechnicalApplicantName &&
          Boolean(appSurname) &&
          Boolean(fSurname) &&
          Boolean(mSurname) &&
          appSurname !== fSurname &&
          appSurname !== mSurname;

        const birthYearMatch = String(birthDateText || "").match(/\b(18|19|20)\d{2}\b/);
        const birthYearShort = birthYearMatch ? birthYearMatch[0] : "";
        const deathYearMatch = String(aliveText || "").match(/\b(18|19|20)\d{2}\b/);
        const deathYearShort = deathYearMatch ? deathYearMatch[0] : "";
        const isDeceasedShort = String(aliveText || "").toLowerCase().includes("mất");
        const aliveShort = isDeceasedShort
          ? [
              birthYearShort ? `Sinh ${birthYearShort}` : "",
              deathYearShort ? `Mất ${deathYearShort}` : "Đã mất",
            ]
              .filter(Boolean)
              .join(" · ")
          : [
              String(aliveText || "").toLowerCase().includes("sống") ? "Còn sống" : (aliveText || ""),
              birthYearShort ? `Sinh ${birthYearShort}` : "",
            ]
              .filter(Boolean)
              .join(" · ");
        const summaryTitle = [
          applicantName,
          aliveShort ? `— ${aliveShort}` : "",
          
        ].filter(Boolean).join(" ");
        const metaLine = [genderLabel, birthPlace].filter(Boolean).join(" • ");

        return (
          <div className="space-y-2.5">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="space-y-1">
                <div className="text-[18px] font-extrabold text-slate-900 leading-snug">
                  {summaryTitle}
                </div>
                {metaLine && (
                  <div className="text-[15px] font-medium text-slate-600 leading-snug">
                    {metaLine}
                  </div>
                )}
              </div>
              {/* Smoke-Bug3: luôn hiện Xem chi tiết Mục II */ true && (
                <button
                  type="button"
                  onClick={() =>
                    setInspectRelativeModal({
                      title: `Chi tiết hồ sơ ${applicantName}`,
                      value: {
                        ...(rawRegProfile?.applicant && typeof rawRegProfile.applicant === 'object'
                          ? rawRegProfile.applicant
                          : {}),
                        ...(regProfile && typeof regProfile === 'object' ? regProfile : {}),
                        ...(userData?.temp_snapshot || {}),
                        ...(userData?.userData?.temp_snapshot || {}),
                        full_name:
                          rawRegProfile?.applicant?.full_name ||
                          regProfile?.full_name ||
                          userData?.temp_snapshot?.full_name ||
                          applicantName,
                        alias:
                          rawRegProfile?.applicant?.alias ||
                          regProfile?.alias ||
                          userData?.temp_snapshot?.alias ||
                          applicantAlias ||
                          undefined,
                        birth_place:
                          rawRegProfile?.applicant?.birth_place ||
                          regProfile?.birth_place ||
                          userData?.temp_snapshot?.birth_place ||
                          birthPlace ||
                          undefined,
                        current_address:
                          rawRegProfile?.applicant?.current_address ||
                          regProfile?.current_address ||
                          userData?.temp_snapshot?.current_address ||
                          addressText ||
                          undefined,
                      },
                    })
                  }
                  className="w-full min-h-[46px] rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold text-[16px] flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Eye size={18} />
                  <span>Xem chi tiết</span>
                </button>
              )}
            </div>
            {isTechnicalApplicantName && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-base font-bold text-rose-800">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <span>
                  Cảnh báo: Họ tên đang hiển thị dưới dạng mã nội bộ ({applicantName}). Quản trị viên có thể ghi chú tại Mục II và yêu cầu bổ sung.
                </span>
              </div>
            )}
            {hasSurnameMismatch && (
              <div className="flex items-start gap-2 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-base font-semibold text-amber-950">
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" />
                <span>
                  <strong>Cảnh báo đối chiếu huyết thống:</strong> Họ của người đăng ký (<strong>{applicantName.split(/\s+/)[0]}</strong>) khác với họ của Cha (<strong>{fName.split(/\s+/)[0]}</strong>) và họ của Mẹ (<strong>{mName.split(/\s+/)[0]}</strong>).
                </span>
              </div>
            )}
          </div>
        );
      })(),
    };

    // Helper chuyển đổi dữ liệu SPAF/relatives[] thành value chuẩn cho StandardMemberForm (mode chỉ đọc)
    const buildSamfInspectValue = (roleKey, defaultGender, fallbackName = '') => {
      const linMap = {
        CHA: lin.father,
        ME: lin.mother,
        ONG: lin.grandfather,
        BA: lin.grandmother,
        VO_CHONG: Array.isArray(lin.spouses) && lin.spouses.length > 0 ? lin.spouses[0] : null,
      };
      const spfObj = linMap[roleKey] && typeof linMap[roleKey] === 'object' ? linMap[roleKey] : {};
      const arrItem = Array.isArray(rawRegProfile.relatives)
        ? rawRegProfile.relatives.find((r) => String(r?.role || '').toUpperCase() === roleKey) || {}
        : {};

      const isUnknown = Boolean(spfObj.is_unknown || arrItem.is_unknown);
      const name = cleanStr(spfObj.full_name || arrItem.full_name || fallbackName);
      const effectiveIsClan =
        typeof spfObj.is_clan === 'boolean'
          ? spfObj.is_clan
          : typeof arrItem.is_clan === 'boolean'
            ? arrItem.is_clan
            : roleKey === 'CHA' || roleKey === 'ONG' || roleKey === 'BA'
              ? true
              : false;
      const effectiveChildType =
        spfObj.child_type ||
        arrItem.child_type ||
        (effectiveIsClan ? 'CON_DE' : defaultGender === 'NAM' ? 'CON_RE' : 'CON_DAU');

      const bInfo = spfObj.birth_date_info || {};
      const dInfo = spfObj.death_date_info || {};

      return {
        isUnknown,
        hasData: !isUnknown && Boolean(name),
        samfValue: {
          ...arrItem,
          full_name: name,
          alias: cleanStr(spfObj.alias_name || spfObj.alias || arrItem.alias),
          alias_name: cleanStr(spfObj.alias_name || spfObj.alias || arrItem.alias_name),
          gender: spfObj.gender || arrItem.gender || defaultGender,
          is_clan: effectiveIsClan,
          child_type: effectiveChildType,
          is_alive: spfObj.is_alive !== undefined ? spfObj.is_alive !== false : arrItem.is_alive !== false,
          birth_day: bInfo.day ?? arrItem.birth_day ?? '',
          birth_month: bInfo.month ?? arrItem.birth_month ?? '',
          birth_year: bInfo.year ?? arrItem.birth_year ?? '',
          is_birth_lunar: Boolean(bInfo.is_lunar ?? arrItem.is_birth_lunar),
          birth_note: cleanStr(bInfo.lunar_year_text || arrItem.birth_note),
          death_day: dInfo.day ?? arrItem.death_day ?? '',
          death_month: dInfo.month ?? arrItem.death_month ?? '',
          death_year: dInfo.year ?? arrItem.death_year ?? '',
          is_death_lunar: (dInfo.is_lunar ?? arrItem.is_death_lunar) !== false,
          death_note: cleanStr(dInfo.burial_place || arrItem.death_note),
          origin_address_obj: spfObj.hometown_address || arrItem.origin_address_obj || undefined,
          birth_place_obj: spfObj.hometown_address || arrItem.birth_place_obj || undefined,
          residence_address_obj: spfObj.current_residence || arrItem.residence_address_obj || undefined,
          current_residence_obj: spfObj.current_residence || arrItem.current_residence_obj || undefined,
          note: cleanStr(spfObj.biography || arrItem.note),
        },
      };
    };

    const relativeInspectEntries = [
      {
        role: 'CHA',
        codeLabel: 'Mục III.1 — Cha đẻ',
        modalTitle: 'Chi tiết hồ sơ Cha đẻ (Mục III.1)',
        summaryText: cleanStr(regProfile.father_name || snapshot.father_name, 'Chưa khai báo'),
        inspect: buildSamfInspectValue('CHA', 'NAM', snapshot.father_name),
      },
      {
        role: 'ME',
        codeLabel: 'Mục III.2 — Mẹ đẻ',
        modalTitle: 'Chi tiết hồ sơ Mẹ đẻ (Mục III.2)',
        summaryText: cleanStr(regProfile.mother_name || snapshot.mother_name, 'Chưa khai báo'),
        inspect: buildSamfInspectValue('ME', 'NU', snapshot.mother_name),
      },
      {
        role: 'ONG',
        codeLabel: 'Mục III.3 — Ông nội',
        modalTitle: 'Chi tiết hồ sơ Ông nội (Mục III.3)',
        summaryText: cleanStr(regProfile.grandfather_name || snapshot.grandfather_name, 'Chưa khai báo'),
        inspect: buildSamfInspectValue('ONG', 'NAM', snapshot.grandfather_name),
      },
      {
        role: 'BA',
        codeLabel: 'Mục III.4 — Bà nội',
        modalTitle: 'Chi tiết hồ sơ Bà nội (Mục III.4)',
        summaryText: cleanStr(regProfile.grandmother_name || snapshot.grandmother_name, 'Chưa khai báo'),
        inspect: buildSamfInspectValue('BA', 'NU', snapshot.grandmother_name),
      },
      {
        role: 'VO_CHONG',
        codeLabel: 'Mục III.5 — Vợ / Chồng',
        modalTitle: 'Chi tiết hồ sơ Vợ / Chồng (Mục III.5)',
        summaryText: cleanStr(regProfile.spouse_name, 'Chưa khai báo'),
        inspect: buildSamfInspectValue('VO_CHONG', 'NU', ''),
      },
    ];

    // =========================================================================
    // MỤC III: TIỀN NHÂN & CÁCH NỐI CÂY / XÁC MINH GIA MẬT (THEO CTX-01..06)
    // =========================================================================
    let mucIIICard;
    if (isClaimEmCase) {
      const emSum = claimVerification?.claimed_member_summary || {};
      const adminVerPrompts = resolveVerificationPrompts({
        linkType: caseMetadata.link_type || '',
        childType: member?.child_type || emSum.child_type || '',
      });
      const treeMemberName = cleanStr(
        member?.full_name || emSum.full_name || regProfile.full_name,
        'Chưa rõ'
      );
      const treeGen = member?.generation ?? emSum.generation ?? 'Chưa rõ';
      const treeBranch = cleanStr(
        member?.branch_name || member?.branch?.name || emSum.branch_name,
        'Chưa rõ'
      );

      mucIIICard = {
        id: 'MUC_III',
        shortLabel: 'Mục III (Xác minh gia đình)',
        title: 'Mục III. Đối chiếu hồ sơ trên cây & 3 câu hỏi xác minh',
        voiceText: `Mục ba: Đối chiếu hồ sơ nhận lại trên cây ${treeMemberName}, đời thứ ${treeGen}.`,
        confirmLabel:
          'Tôi đã đọc và kiểm tra xong Mục III (Đối chiếu hồ sơ & 3 câu hỏi xác minh).',
        rows: [
          { label: 'Hồ sơ gốc trên sổ họ', value: treeMemberName },
          { label: 'Đời thứ & Chi/Nhánh trên sổ', value: `Đời thứ ${treeGen} — ${treeBranch}` },
          ...(member?.father_name || emSum.father_name
            ? [
                {
                  label: 'Họ tên Cha lưu trên sổ',
                  value: member?.father_name || emSum.father_name,
                },
              ]
            : []),
          {
            label: `Câu 1 — ${adminVerPrompts.layer1Label}`,
            value: cleanStr(
              claimVerification.layer1_lineage || snapshot.father_name,
              'Chưa trả lời'
            ),
          },
          {
            label: `Câu 2 — ${adminVerPrompts.layer2Label}`,
            value: cleanStr(
              claimVerification.layer2_branch_origin || snapshot.branch_name,
              'Chưa trả lời'
            ),
          },
        ],
        notes: [
          {
            label: `Câu 3 — ${adminVerPrompts.layer3Label}`,
            value: cleanStr(
              claimVerification.layer3_guarantor_note || snapshot.note,
              'Chưa trả lời'
            ),
          },
        ],
        extraContent: !member ? (
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-base font-bold text-rose-800">
            Cảnh báo: Không tìm thấy bản ghi thành viên hợp lệ trên cây phả hệ!
          </div>
        ) : null,
      };
    } else {
      const visibleRelativeEntries = relativeInspectEntries.filter((entry) => {
        if (!['ANC-2', 'ANC-3', 'ANC-4'].includes(anchorCode)) return true;
        const dRole = lin.anchor_spec?.declared_anchor_role || (anchorCode === 'ANC-2' ? 'VO_CHONG' : '');
        const tEntry =
          relativeInspectEntries.find((e) => e.role === dRole && e.inspect?.hasData) ||
          relativeInspectEntries.find((e) => e.inspect?.hasData) ||
          relativeInspectEntries.find((e) => e.role === dRole) ||
          relativeInspectEntries[0];
        return entry.role !== tEntry?.role;
      });
      const muc3SubCheckIds = visibleRelativeEntries.map((entry) => `MUC_III_${entry.role}`);

      mucIIICard = {
        id: 'MUC_III',
        shortLabel: 'Mục III (Tiền nhân & Nối cây)',
        hasSubChecks: true,
        subCheckIds: muc3SubCheckIds,
        title: isClanSetupCase
          ? 'Mục III. Nhánh gốc đời đầu (Cha, Mẹ & Thân nhân)'
          : 'Mục III. Tiền nhân & Cách nối vào cây phả hệ',
        voiceText: `Mục ba: Tiền nhân và cách nối cây. Cha là ${cleanStr(regProfile.father_name || snapshot.father_name, 'chưa rõ')}.`,
        confirmLabel:
          'Tôi đã đọc và kiểm tra xong Mục III (Tiền nhân & Cách nối cây gia phả).',
        rows: [
          ...(regProfile.branch_name || snapshot.branch_name
            ? [
                {
                  label: 'Chi / Phái / Nhánh khai báo',
                  value: regProfile.branch_name || snapshot.branch_name,
                },
              ]
            : []),
          ...(regProfile.generation || snapshot.generation
            ? [
                {
                  label: 'Đời thứ khai báo',
                  value: `Đời thứ ${regProfile.generation || snapshot.generation}`,
                },
              ]
            : []),
          { label: 'Vai vế / Chức trách', value: memberRoleLabel },
          ...(rapSeed?.suggested_lot_title
            ? [
                {
                  label: 'Tên gợi nhớ nhánh dự kiến',
                  value: rapSeed.suggested_lot_title,
                },
              ]
            : []),
        ],
        notes: [],
        extraContent: (
          <div className="space-y-3.5">
            {['ANC-2', 'ANC-3', 'ANC-4'].includes(anchorCode) && (() => {
              const declaredRole =
                lin.anchor_spec?.declared_anchor_role ||
                (anchorCode === 'ANC-2' ? 'VO_CHONG' : '');
              const targetRelEntry =
                relativeInspectEntries.find((e) => e.role === declaredRole && e.inspect?.hasData) ||
                relativeInspectEntries.find((e) => e.inspect?.hasData) ||
                relativeInspectEntries.find((e) => e.role === declaredRole) ||
                relativeInspectEntries[0];
              const effectiveStatus =
                anchorResolutionDecision ||
                lin.anchor_spec?.anchor_resolution_status ||
                'PENDING_ADMIN_VERIFY';

              return (
                <AdminDoublePersonAnchorComparator
                  tenantId={tenant?.id || userCore.tenant_id || raw.tenant_id || ''}
                  anchorLevel={anchorCode}
                  declaredRole={declaredRole}
                  guestRelativeEntry={targetRelEntry}
                  resolutionStatus={effectiveStatus}
                  confirmedDbMember={confirmedAnchorMember}
                  anchorNote={sectionNotes.MUC_III || ''}
                  disabled={currentUserStatus === 'DA_DUYET' || isFinalRejectionRecord || loading}
                  onConfirmAnchorMember={(dbMem, noteFromDpf) => {
                    setConfirmedAnchorMember(dbMem);
                    if (dbMem?.id) {
                      setAnchorResolutionDecision('CONFIRMED_ANCHOR');
                      setGrantUnanchored(false);
                    }
                    if (noteFromDpf) {
                      setSectionNotes((prev) => ({ ...prev, MUC_III: noteFromDpf }));
                    }
                  }}
                  onDowngradeToAnc0={(noteFromDpf) => {
                    setConfirmedAnchorMember(null);
                    setAnchorResolutionDecision('DOWNGRADED_TO_ANC0');
                    setGrantUnanchored(true);
                    if (noteFromDpf) {
                      setSectionNotes((prev) => ({ ...prev, MUC_III: noteFromDpf }));
                    }
                  }}
                  onRequestRevisionWithDraftNote={(noteFromDpf) => {
                    setAnchorResolutionDecision('NEEDS_REVISION');
                    setOpenSectionNoteEditors((prev) => ({
                      ...prev,
                      MUC_III: true,
                    }));
                    setSectionNotes((prev) => ({
                      ...prev,
                      MUC_III:
                        noteFromDpf ||
                        prev.MUC_III ||
                        'Thông tin người thân chỉ định nối vào cây gia phả chưa đủ căn cứ đối chiếu với sổ gốc. Đề nghị bác bổ sung chi tiết (tên tự, năm sinh, chi/phái hoặc tên đời trên) để Ban Quản trị xác minh.',
                    }));
                    setFormState((prev) => ({
                      ...prev,
                      newStatus: 'RETURN_FOR_REVISION',
                    }));
                  }}
                  onInspectGuestDetail={() => {
                    if (targetRelEntry) {
                      setInspectRelativeModal({
                        title: targetRelEntry.modalTitle,
                        value: targetRelEntry.inspect.samfValue,
                      });
                    }
                  }}
                />
              );
            })()}

            {visibleRelativeEntries.map((entry) => {
                const subId = `MUC_III_${entry.role}`;
                const sv = entry.inspect?.samfValue || {};
                const gLbl = sv.gender === 'NU' ? 'Nữ' : sv.gender === 'NAM' ? 'Nam' : '';
                const cLbl = sv.is_clan === false ? 'Ngoại tộc' : sv.is_clan === true ? 'Nội tộc' : '';
                const childMap = { BIOLOGICAL: 'Con đẻ', CON_DE: 'Con đẻ', ADOPTIVE: 'Con nuôi', ADOPTED: 'Con nuôi', CON_NUOI: 'Con nuôi', FOSTER: 'Con đỡ đầu', STEPCHILD: 'Con riêng', DAUGHTER_IN_LAW: 'Con dâu', CON_DAU: 'Con dâu', SON_IN_LAW: 'Con rể', CON_RE: 'Con rể', OTHER: 'Khác', KHAC: 'Khác' };
                const rLbl = childMap[sv.child_type] || '';
                const oAddr = sv.origin_address_obj?.full_address || sv.birth_place_obj?.full_address || sv.birth_place || '';
                const metaLine = [gLbl, cLbl, rLbl, oAddr].filter(Boolean).join(' • ');
                const subNote = sectionNotes[subId] || '';
                const subChecked = Boolean(verifiedCards[subId]);
                const subExplainOpen = Boolean(openSectionNoteEditors[subId]);

                return (
                  <div
                    key={entry.role}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="space-y-1">
                      <div className="text-[13px] font-extrabold uppercase tracking-wide text-slate-500">
                        {entry.codeLabel}
                      </div>
                      <div className="text-[18px] font-extrabold text-slate-900 break-words leading-snug">
                        {entry.summaryText}
                      </div>
                      {metaLine && (
                        <div className="text-[15px] font-medium text-slate-600 leading-snug">
                          {metaLine}
                        </div>
                      )}
                    </div>

                    {/* Smoke-Bug3: luôn hiện đủ 3 nút */ true && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setInspectRelativeModal({
                              title: entry.modalTitle,
                              value: entry.inspect?.samfValue || { full_name: entry.summaryText || '' },
                            })
                          }
                          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 active:bg-blue-100 px-3.5 py-2 text-[16px] font-bold text-blue-800 hover:bg-blue-100 transition cursor-pointer"
                        >
                          <Eye size={18} />
                          <span>Xem chi tiết</span>
                        </button>

                        <div className="space-y-2 pt-0.5">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => {
                                const nextVerified = { ...verifiedCards, [subId]: true };
                                toggleCardVerification(subId, true);
                                setOpenSectionNoteEditors((prev) => ({ ...prev, [subId]: false }));
                                if (muc3SubCheckIds.length > 0 && muc3SubCheckIds.every((sid) => Boolean(nextVerified[sid]))) {
                                  setExpandedCards((prev) => ({ ...prev, MUC_III: false }));
                                }
                              }}
                              className={`min-h-[46px] px-2.5 rounded-xl border-2 font-bold text-[15px] flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                subChecked
                                  ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
                                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              <span>{subChecked && !subExplainOpen ? '✓ ' : ''}Đã kiểm tra</span>
                            </button>
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => {
                                const nextOpen = !subExplainOpen;
                                setOpenSectionNoteEditors((prev) => ({ ...prev, [subId]: nextOpen }));
                                if (nextOpen) toggleCardVerification(subId, false);
                              }}
                              className={`min-h-[46px] px-2.5 rounded-xl border-2 font-bold text-[15px] flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                openSectionNoteEditors[subId]
                                  ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
                                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              <span>Cần giải trình</span>
                            </button>
                          </div>

                          {subExplainOpen && (
                            <textarea
                              rows={2}
                              disabled={loading}
                              value={subNote}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSectionNotes((prev) => ({ ...prev, [subId]: val }));
                                setLocalValidationMsg('');
                              }}
                              placeholder={`Ghi rõ thông tin cần giải trình ở ${entry.codeLabel}...`}
                              className="w-full rounded-xl border-2 border-amber-400 bg-white p-3 text-[16px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-amber-600 leading-snug"
                            />
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
          </div>
        ),
      };
    }

    // =========================================================================
    // MỤC IV: TÁCH RÕ 2 VÙNG — NGƯỜI GIỚI THIỆU & LIÊN HỆ NGƯỜI KHAI HỒ SƠ
    // =========================================================================
    const socialRows = extractSocialRows(regProfile, snapshot, userCore);
    const mucIVCard = {
      id: 'MUC_IV',
      shortLabel:
        ctxCode === 'CTX-03'
          ? 'Mục IV (Người khai hộ & Liên hệ)'
          : 'Mục IV (Người giới thiệu & Liên hệ)',
      title:
        ctxCode === 'CTX-03'
          ? 'Mục IV. Người khai hộ & Liên hệ'
          : 'Mục IV. Người giới thiệu trong dòng họ & Thông tin liên hệ',
      voiceText: referrerName
        ? `Mục bốn: Người giới thiệu là ${referrerName}, số điện thoại ${referrerPhone || 'chưa có'}. Điện thoại người đăng ký ${phoneText}.`
        : `Mục bốn: Thông tin liên hệ. Số điện thoại ${phoneText}. Email ${emailText}.`,
      confirmLabel:
        'Tôi đã đọc và kiểm tra xong Mục IV (Người giới thiệu & Thông tin liên hệ).',
      rows: [],
      notes: [],
      extraContent: (
        <div className="space-y-4">
          {/* Thanh trạng thái Tự khai / Khai hộ theo SSOT */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/80 p-1">
            <div
              className={`min-h-[36px] rounded-lg text-[14px] font-bold flex items-center justify-center ${
                ctxCode !== 'CTX-03'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Tự khai
            </div>
            <div
              className={`min-h-[36px] rounded-lg text-[14px] font-bold flex items-center justify-center ${
                ctxCode === 'CTX-03'
                  ? 'bg-white text-blue-800 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Khai hộ
            </div>
          </div>

          {/* Vùng IV.1: Thông tin người giới thiệu */}
          {!isClanSetupCase && !isClaimEmCase && (
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3">
              <div className="text-base font-extrabold text-emerald-950">
                Mục IV.1 — Thông tin người giới thiệu trong dòng họ
              </div>

              <KeyValueDetailTable
                rows={[
                  {
                    label: 'Họ và tên người giới thiệu',
                    value: referrerName || 'Chưa khai báo',
                  },
                  {
                    label: 'SĐT người giới thiệu',
                    value: referrerPhone || 'Chưa khai báo',
                  },
                ]}
              />

              {anchorCode === 'ANC-0' && !referrerName && !referrerPhone && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-base font-semibold text-rose-800">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                  <span>
                    Hồ sơ chưa xác định được điểm nối trên Cây Chính nhưng chưa có thông tin người giới thiệu. Ban Quản trị có thể ghi chú tại Mục IV để yêu cầu bổ sung.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
                {referrerPhone && (
                  <a
                    href={`tel:${referrerPhone.replace(/\s+/g, '')}`}
                    className="min-h-[48px] h-12 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-base font-bold text-emerald-900 whitespace-nowrap hover:bg-emerald-100"
                  >
                    <Phone size={18} />
                    <span>Gọi người giới thiệu ({referrerPhone})</span>
                  </a>
                )}

                {typeof onOpenClanLookup === 'function' && (
                  <button
                    type="button"
                    onClick={() => onOpenClanLookup(referrerPhone || referrerName || '')}
                    className="min-h-[48px] h-12 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50 px-4 text-base font-bold text-blue-800 whitespace-nowrap hover:bg-blue-100"
                  >
                    <Search size={18} />
                    <span>
                      {referrerName || referrerPhone
                        ? 'Tra cứu người giới thiệu trên sổ họ'
                        : 'Mở công cụ tra cứu sổ họ'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Vùng IV.2: Thông tin liên hệ của người khai hồ sơ & Cam kết nội quy */}
          <div className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="text-base font-extrabold text-slate-900">
              Mục IV.2 — Thông tin liên hệ của người khai hồ sơ &amp; Cam kết nội quy
            </div>

            <KeyValueDetailTable
              rows={[
                { label: 'Số điện thoại liên hệ', value: phoneText },
                { label: 'Địa chỉ Email liên hệ', value: emailText },
                ...socialRows,
                { label: 'Cam kết nội quy', value: agreedRulesText },
              ]}
            />

            {phoneText &&
              phoneText !== 'Chưa khai báo' &&
              phoneText !== 'Chưa có số' && (
                <a
                  href={`tel:${phoneText.replace(/\s+/g, '')}`}
                  className="min-h-[48px] h-12 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-800 whitespace-nowrap hover:bg-slate-100"
                >
                  <Phone size={18} className="text-emerald-600" />
                  <span>Gọi người khai hồ sơ ({phoneText})</span>
                </a>
              )}
          </div>
        </div>
      ),
    };

    // =========================================================================
    // CARD RIÊNG: LỜI NHẮN CHO BAN QUẢN TRỊ DÒNG HỌ ĐỂ TRÌNH PHÊ DUYỆT
    // =========================================================================
    const applicantMessageCard = {
      id: 'APPLICANT_MESSAGE',
      shortLabel: 'Lời nhắn trình phê duyệt',
      title: 'Lời nhắn cho Ban Quản trị dòng họ để trình phê duyệt',
      voiceText: noteText
        ? `Lời nhắn của người khai hồ sơ gửi Ban Quản trị: ${noteText}`
        : 'Người khai hồ sơ không để lại lời nhắn bổ sung.',
      confirmLabel:
        'Tôi đã đọc xong lời nhắn trình phê duyệt của người khai hồ sơ.',
      rows: [],
      notes: [],
      extraContent: (
        <div className="space-y-1.5">
          <div className="text-sm italic font-medium text-slate-600">
            Nội dung lời nhắn của người khai hồ sơ
          </div>
          <div className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[16px] font-bold text-slate-900 leading-relaxed whitespace-pre-wrap break-words">
            {noteText ||
              'Người khai hồ sơ không để lại lời nhắn bổ sung (Ví dụ minh họa: Kính gửi Ban Quản trị dòng họ, tôi là con thứ hai của ông Đỗ Trọng Nghê, xin đăng ký bổ sung thông tin gia đình vào sổ họ).'}
          </div>
        </div>
      ),
    };

    return [mucICard, mucIICard, mucIIICard, mucIVCard, applicantMessageCard];

  }, [
    rawRegProfile,
    regProfile,
    snapshot,
    userCore,
    tenant,
    member,
    claimVerification,
    caseMetadata,
    isClanSetupCase,
    isClaimEmCase,
    isMultiHomeCase,
    resolvedRelationshipDisplay,
    referrerName,
    referrerPhone,
    duplicateClanMatches,
    onOpenClanLookup,
    rapSeed,
    agreedRulesText,
    anchorResolutionDecision,
    confirmedAnchorMember,
    sectionNotes,
    verifiedCards,
    openSectionNoteEditors,
  ]);

  const isCardComplete = (card) => {
    if (card?.hasSubChecks && Array.isArray(card.subCheckIds) && card.subCheckIds.length > 0) {
      return card.subCheckIds.every((sid) => Boolean(verifiedCards[sid]));
    }
    return Boolean(verifiedCards[card?.id]);
  };
  const verifiedCount = reviewCards.filter((c) => isCardComplete(c)).length;
  const totalCardsCount = reviewCards.length;
  const unverifiedCards = reviewCards.filter((c) => !isCardComplete(c));
  const allCardsVerified = totalCardsCount > 0 && unverifiedCards.length === 0;

  const isApproveAction = formState.newStatus === 'DA_DUYET';
  const isActionLockedByStatus =
    currentUserStatus === 'DA_DUYET' || isFinalRejectionRecord;
  const isDedupBlocked =
    isApproveAction && dedupInfo.requiresConfirmation && !confirmDistinctPerson;
  const isApproveBlockedByGate =
    isApproveAction && (!allCardsVerified || isDedupBlocked);

  const handleLocalSubmit = (e) => {
    e.preventDefault();
    setLocalValidationMsg('');

    if (isApproveAction && !allCardsVerified) {
      setLocalValidationMsg(
        `Ban Quản trị cần tích khẳng định đã đọc và kiểm tra đủ ${totalCardsCount}/${totalCardsCount} chỉ mục thông tin (còn thiếu: ${unverifiedCards
          .map((c) => c.shortLabel)
          .join(', ')}) trước khi phê duyệt hồ sơ.`
      );
      return;
    }

    if (isDedupBlocked) {
      setLocalValidationMsg(
        `Phát hiện nhân vật nghi trùng cao trên Sổ Họ (${dedupInfo.maxScore} điểm). Vui lòng tích xác nhận đây là hai người khác nhau trùng tên trước khi phê duyệt.`
      );
      return;
    }

    if (!formState.adminNote || formState.adminNote.trim() === '') {
      setLocalValidationMsg(
        'Vui lòng nhập Bút phê / Ghi chú của Ban Quản trị trước khi lưu quyết định.'
      );
      return;
    }

    if (!formState.newStatus) {
      setLocalValidationMsg(
        'Trạng thái hiện tại không cho phép thao tác tại biểu mẫu này.'
      );
      return;
    }

    let newStatus = formState.newStatus;
    let isFinalRejection = formState.isFinalRejection === true;

    if (newStatus === 'FINAL_REJECT') {
      newStatus = 'TU_CHOI';
      isFinalRejection = true;
    }

    if (newStatus === 'TU_CHOI' && isFinalRejection && !confirmFinalStep2) {
      setLocalValidationMsg(
        'Vui lòng tích xác nhận bước 2 cho quyết định Từ chối vĩnh viễn.'
      );
      return;
    }

    const SUB_SECTION_LABELS = {
      MUC_III_CHA: 'Mục III.1 — Cha đẻ',
      MUC_III_ME: 'Mục III.2 — Mẹ đẻ',
      MUC_III_ONG: 'Mục III.3 — Ông nội',
      MUC_III_BA: 'Mục III.4 — Bà nội',
      MUC_III_VO_CHONG: 'Mục III.5 — Vợ / Chồng',
    };
    const cardLabelMap = {};
    reviewCards.forEach((card) => {
      cardLabelMap[card.id] = card.shortLabel || card.title;
    });
    const mappedSectionNotes = {};
    Object.entries(sectionNotes || {}).forEach(([key, rawVal]) => {
      const val = String(rawVal || '').trim();
      if (!val) return;
      const label = cardLabelMap[key] || SUB_SECTION_LABELS[key] || key;
      mappedSectionNotes[label] = val;
    });

    onSubmit({
      ...formState,
      newStatus,
      isFinalRejection,
      sectionNotes: mappedSectionNotes,
      confirmDistinctPerson: confirmDistinctPerson === true,
      approvedAnchorMemberId:
        anchorResolutionDecision === 'CONFIRMED_ANCHOR' && confirmedAnchorMember?.id
          ? confirmedAnchorMember.id
          : null,
      anchorResolutionStatus: anchorResolutionDecision || null,
      grantUnanchored:
        !isClanSetupCase && !isClaimEmCase ? Boolean(grantUnanchored) : false,
    });
  };

  return (
    <form
      onSubmit={handleLocalSubmit}
      noValidate
      className="space-y-4 text-slate-900 font-sans"
    >
      {/* CẢNH BÁO KHÓA QA 3 LẦN SAI [FUNC-03] */}
      {(userCore.qa_locked === true ||
        raw.qa_locked === true ||
        caseMetadata.qa_locked === true) && (
        <div
          role="alert"
          data-testid="user-approval-qa-locked-warning"
          className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-base font-bold text-amber-900">
              <Lock size={18} className="text-amber-700 shrink-0" />
              Cảnh báo: Khóa QA (3 lần sai) - Chờ duyệt thủ công
            </span>
            <ZoneVoiceButton
              visible
              text="Hồ sơ này đang bị khóa câu hỏi bảo mật do nhập sai 3 lần liên tiếp. Quản trị viên cần kiểm tra và duyệt thủ công."
              label="Nghe"
            />
          </div>
          <p className="text-base font-normal text-amber-900">
            Ứng viên đã nhập chưa khớp câu hỏi bảo mật 3 lần liên tiếp.
          </p>
        </div>
      )}

      {/* TÓM TẮT HỒ SƠ & TIẾN ĐỘ KIỂM SOÁT */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-black text-indigo-800 border border-indigo-200">
            {isClanSetupCase
              ? 'Lập dòng họ mới'
              : isMultiHomeCase
                ? 'Gia nhập thêm dòng họ khác'
                : isClaimEmCase
                  ? 'Nhận lại hồ sơ có sẵn trên cây'
                  : 'Đăng ký gia nhập dòng họ'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-black border ${
              allCardsVerified
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
          >
            {allCardsVerified ? (
              <CheckCircle2 size={14} />
            ) : (
              <CircleDashed size={14} />
            )}
            <span>
              Đã đọc kiểm tra: {verifiedCount}/{totalCardsCount} chỉ mục
            </span>
          </span>
        </div>

        <div>
          <h2 className="text-xl font-black text-slate-900">
            {cleanStr(
              regProfile.full_name || snapshot.full_name || userCore.name,
              'Hồ sơ đăng ký'
            )}
          </h2>
          {(() => {
            const rawCaseId =
              raw?.caseId ||
              raw?.joinRequestId ||
              userCore?.caseId ||
              userCore?.joinRequestId ||
              raw?.id ||
              userCore?.id ||
              "";
            const displayCaseId = rawCaseId
              ? String(rawCaseId).length > 16
                ? `#${String(rawCaseId).slice(0, 8)}...`
                : `#${String(rawCaseId)}`
              : "";
            return displayCaseId ? (
              <p className="mt-0.5 text-sm font-semibold text-slate-500">
                Mã hồ sơ: <strong className="font-bold text-slate-700">{displayCaseId}</strong>
              </p>
            ) : null;
          })()}
          <p className="mt-0.5 text-base font-normal text-slate-600">
            Dòng họ:{' '}
            <strong className="font-bold text-indigo-900">
              {cleanStr(
                tenant?.name || tenant?.clan_name,
                'Chưa phân bổ tộc hệ'
              )}
            </strong>
          </p>
        </div>

        {(raw.caseStatus === 'NEEDS_REVISION' ||
          userCore.caseStatus === 'NEEDS_REVISION') && (
          <div
            role="status"
            className="rounded-xl border-2 border-sky-300 bg-sky-50 p-3.5 text-sky-950 space-y-1"
          >
            <p className="text-base font-bold text-sky-900">
              Trạng thái hiện tại: Đã yêu cầu bổ sung (Đang chờ người đăng ký chỉnh sửa)
            </p>
            {(raw.reviewNote ||
              userCore.reviewNote ||
              caseMetadata.review_note) && (
              <p className="text-base font-normal text-sky-900">
                Nội dung đã yêu cầu:{' '}
                <strong className="font-semibold">
                  {raw.reviewNote ||
                    userCore.reviewNote ||
                    caseMetadata.review_note}
                </strong>
              </p>
            )}
          </div>
        )}

        {isMultiHomeCase && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-sm font-medium text-indigo-950">
            Tài khoản này đã là thành viên chính thức tại dòng họ gốc.
            Khi duyệt, hệ thống sẽ gắn thêm liên kết thành viên phụ tại{' '}
            <strong>{tenant?.name || tenant?.clan_name || 'dòng họ đích'}</strong>.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 size={18} className="text-emerald-700 shrink-0" />
            <span>Đã kiểm soát</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CircleDashed size={18} className="text-amber-600 shrink-0" />
            <span>Chưa kiểm soát</span>
          </span>
        </div>
      </div>

      {/* DANH SÁCH CHỈ MỤC THEO CẤU TRÚC NOP (MỤC I – MỤC IV) */}
      <div className="space-y-4">
        {reviewCards.map((card) => {
          const subCheckIds = card.hasSubChecks
            ? (card.subCheckIds || [])
            : [];
          const isSubAllChecked =
            card.hasSubChecks && subCheckIds.length > 0
              ? subCheckIds.every((sid) => Boolean(verifiedCards[sid]))
              : Boolean(verifiedCards[card.id]);
          const isChecked = card.hasSubChecks
            ? isSubAllChecked
            : Boolean(verifiedCards[card.id]);
          const currentSecNote = sectionNotes[card.id] || '';
          const hasSecNote = currentSecNote.trim().length > 0;
          const hasSubSecNote =
            card.hasSubChecks &&
            subCheckIds.some((sid) => Boolean(String(sectionNotes[sid] || '').trim()));
          const hasAnySecNote = hasSecNote || hasSubSecNote;
          const guestReplyMap =
            (caseMetadata.revision_section_responses && typeof caseMetadata.revision_section_responses === 'object'
              ? caseMetadata.revision_section_responses
              : null) ||
            (caseMetadata.applicant_section_replies && typeof caseMetadata.applicant_section_replies === 'object'
              ? caseMetadata.applicant_section_replies
              : {});
          const guestCardReply = String(
            guestReplyMap[card.id] ||
              (card.id === 'APPLICANT_MESSAGE' ? '' : '')
          ).trim();
          const isCardExpanded = expandedCards[card.id] !== undefined ? Boolean(expandedCards[card.id]) : true;
          return (
            <CollapsibleDetailCard
              key={card.id}
              title={hasAnySecNote ? `${card.title} [Có bút phê sửa]` : card.title}
              statusLabel={isChecked ? 'Đã đọc kiểm tra' : 'Chưa đọc kiểm tra'}
              statusVariant={isChecked ? 'complete' : 'pending'}
              voiceText={card.voiceText}
              expanded={isCardExpanded}
              onToggle={(nextExpanded) =>
                setExpandedCards((prev) => ({
                  ...prev,
                  [card.id]: nextExpanded,
                }))
              }
              disabled={loading}
            >
              <div className="space-y-4">
                <KeyValueDetailTable rows={card.rows} notes={card.notes} />

                {guestCardReply && (
                  <div className="rounded-xl border border-sky-300 bg-sky-50/80 p-3 space-y-1">
                    <div className="text-xs font-extrabold uppercase tracking-wide text-sky-900">
                      Phản hồi giải trình từ người đăng ký:
                    </div>
                    <p className="text-[15px] font-medium text-sky-950 whitespace-pre-wrap break-words leading-snug">
                      {guestCardReply}
                    </p>
                  </div>
                )}

                {card.extraContent}

                {/* [DPF-V2] Ẩn cặp nút ngoài cùng nếu Card đã có các thẻ con tự kiểm tra */}
                {!card.hasSubChecks && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        toggleCardVerification(card.id, true);
                        setOpenSectionNoteEditors((prev) => ({
                          ...prev,
                          [card.id]: false,
                        }));
                      }}
                      className={`min-h-[48px] px-3 rounded-xl border-2 font-bold text-base flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        isChecked && !openSectionNoteEditors[card.id]
                          ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span>{isChecked && !openSectionNoteEditors[card.id] ? '✓ ' : ''}Đã kiểm tra</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        const nextOpen = !openSectionNoteEditors[card.id];
                        setOpenSectionNoteEditors((prev) => ({
                          ...prev,
                          [card.id]: nextOpen,
                        }));
                        if (nextOpen) {
                          toggleCardVerification(card.id, false);
                        }
                      }}
                      className={`min-h-[48px] px-3 rounded-xl border-2 font-bold text-base flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        openSectionNoteEditors[card.id]
                          ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span>Cần giải trình</span>
                    </button>
                  </div>

                  {openSectionNoteEditors[card.id] && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`section-note-${card.id}`}
                          className="block text-sm font-extrabold text-amber-950"
                        >
                          Bút phê cần giải trình cho mục này:
                        </label>
                        {!hasSecNote && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              setOpenSectionNoteEditors((prev) => ({
                                ...prev,
                                [card.id]: false,
                              }))
                            }
                            className="text-sm font-bold text-slate-500 hover:text-slate-800 underline"
                          >
                            Thu gọn
                          </button>
                        )}
                      </div>
                      <textarea
                        id={`section-note-${card.id}`}
                        rows={2}
                        disabled={loading}
                        value={currentSecNote}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSectionNotes((prev) => ({
                            ...prev,
                            [card.id]: val,
                          }));
                          setLocalValidationMsg('');
                        }}
                        placeholder="Ghi rõ thông tin cần bổ sung hoặc đính chính tại mục này..."
                        className="w-full rounded-xl border-2 border-amber-400 bg-white p-3 text-base text-slate-900 outline-none focus:border-amber-600"
                      />
                    </div>
                  )}
                </div>
                )}
              </div>
            </CollapsibleDetailCard>
          );
        })}
      </div>

      {/* KHỐI CẢNH BÁO TRÙNG LẶP ĐA TÍN HIỆU >= 75 ĐIỂM [UNIFIED-E2E-V2.1 Mục 3.3] */}
      {dedupInfo.requiresConfirmation && !isActionLockedByStatus && (
        <div
          role="alert"
          data-testid="user-approval-dedup-warning"
          className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 text-rose-950 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={22} className="mt-0.5 shrink-0 text-rose-700" />
            <div className="space-y-1">
              <p className="text-base font-black text-rose-900">
                Cảnh báo nghi trùng nhân vật trên Sổ Họ ({dedupInfo.maxScore} điểm)
              </p>
              <p className="text-sm font-normal text-rose-900">
                Hệ thống phát hiện thành viên chính thức trên Cây Gia Phả trùng khớp nhiều tín hiệu (Họ tên, Năm sinh, Tên Cha/Mẹ hoặc Quê quán):
              </p>
            </div>
          </div>

          {dedupInfo.candidates.length > 0 && (
            <div className="space-y-2">
              {dedupInfo.candidates.map((cand) => (
                <div
                  key={cand.memberId}
                  className="rounded-xl border border-rose-200 bg-white p-3 text-sm space-y-1"
                >
                  <p className="font-bold text-slate-900">
                    {cand.fullName}
                    {cand.birthYear ? ` (Sinh năm ${cand.birthYear})` : ''} —{' '}
                    <span className="text-rose-700">{cand.score} điểm</span>
                  </p>
                  <p className="text-slate-600">
                    Cha/Mẹ: {[cand.fatherName, cand.motherName].filter(Boolean).join(' / ') || 'Chưa rõ'} ·{' '}
                    {cand.branchName || 'Chưa phân chi'}
                    {cand.generation ? ` · Đời ${cand.generation}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}

          <label className="flex items-start gap-3 rounded-xl border-2 border-rose-300 bg-white p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmDistinctPerson}
              disabled={loading}
              onChange={(e) => {
                setConfirmDistinctPerson(e.target.checked);
                setLocalValidationMsg('');
              }}
              data-testid="confirm-distinct-person-checkbox"
              className="mt-1 h-5 w-5 shrink-0 rounded border-rose-400 text-rose-600 focus:ring-rose-500"
            />
            <span className="text-base font-bold text-rose-950 leading-snug">
              Tôi đã kiểm tra và xác nhận đây là hai người khác nhau trùng tên (không phải 1 người lập 2 tài khoản)
            </span>
          </label>
        </div>
      )}

      {/* [DPF-V2] Đã gỡ Card thừa cấp quyền nhánh tạm; tự động cấp ngầm khi ANC-0 hoặc hạ về ANC-0 */}

      {/* MODAL XEM CHI TIẾT TIỀN NHÂN / VỢ CHỒNG GIỐNG HỆT LÚC NHẬP Ở NOP */}
      {inspectRelativeModal && (
        <StandardMemberForm
          isOpen={Boolean(inspectRelativeModal)}
          asModal={true}
          title={inspectRelativeModal.title}
          subtitle="Thông tin chi tiết ứng viên đã khai báo (Chế độ xem đối chiếu)"
          value={inspectRelativeModal.value}
          showExtendedSection={true}
          disabled={true}
          onClose={() => setInspectRelativeModal(null)}
          onConfirm={() => setInspectRelativeModal(null)}
        />
      )}

      {/* KHỐI QUYẾT ĐỊNH XỬ LÝ & APPROVAL GATE (Card tiêu chuẩn) */}
      <CollapsibleDetailCard
        title="Mục V. Quyết định xử lý hồ sơ & Bút phê tổng thể"
        statusLabel={allCardsVerified && formState.adminNote?.trim() ? 'Sẵn sàng lưu' : 'Chờ quyết định'}
        statusVariant={allCardsVerified && formState.adminNote?.trim() ? 'complete' : 'pending'}
        voiceText="Quản trị viên chọn quyết định phê duyệt, yêu cầu bổ sung hoặc từ chối hồ sơ, nhập bút phê bắt buộc rồi bấm nút lưu quyết định."
        expanded={expandedCards.MUC_V !== undefined ? Boolean(expandedCards.MUC_V) : true}
        onToggle={(nextExpanded) =>
          setExpandedCards((prev) => ({ ...prev, MUC_V: nextExpanded }))
        }
        disabled={loading}
      >
        <div className="space-y-4">

        {isFinalRejectionRecord && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-base font-bold text-rose-800">
            Hồ sơ đã từ chối lần cuối và khóa vĩnh viễn, không thể mở lại.
          </p>
        )}

        <div>
          <label className="block text-base font-normal text-slate-600 mb-1.5">
            Chọn quyết định xử lý <span className="font-bold text-rose-600">*</span>
          </label>
          <select
            className="min-h-[48px] h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100 disabled:text-slate-500"
            value={formState.newStatus}
            disabled={isActionLockedByStatus || loading}
            onChange={(e) => {
              const v = e.target.value;
              setLocalValidationMsg('');
              setFormState((p) => ({
                ...p,
                newStatus: v,
                isFinalRejection:
                  currentUserStatus === 'TU_CHOI' && v === 'TU_CHOI'
                    ? true
                    : v === 'TU_CHOI'
                      ? p.isFinalRejection
                      : false,
              }));
            }}
          >
            {currentUserStatus === 'CHO_DUYET' && (
              <>
                <option value="DA_DUYET">Phê duyệt hồ sơ (Chấp thuận)</option>
                <option value="RETURN_FOR_REVISION">
                  Yêu cầu bổ sung hồ sơ (Trả về sửa)
                </option>
                <option value="TU_CHOI">Từ chối hồ sơ</option>
              </>
            )}
            {currentUserStatus === 'TU_CHOI' && !isFinalRejectionRecord && (
              <>
                <option value="CHO_DUYET">Mở lại hồ sơ để xét duyệt</option>
                <option value="TU_CHOI">Từ chối lần cuối (Khóa vĩnh viễn)</option>
              </>
            )}
            {currentUserStatus === 'TU_CHOI' && isFinalRejectionRecord && (
              <option value="">Đã từ chối lần cuối — không thể thao tác</option>
            )}
            {currentUserStatus === 'DA_DUYET' && (
              <option value="">Hồ sơ đã được phê duyệt</option>
            )}
            {!['CHO_DUYET', 'TU_CHOI', 'DA_DUYET'].includes(
              currentUserStatus
            ) && (
              <option value="" disabled>
                Trạng thái {currentUserStatus} — không hỗ trợ tại đây
              </option>
            )}
          </select>
        </div>

        {formState.newStatus === 'TU_CHOI' && (
          <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                checked={formState.isFinalRejection === true}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setConfirmFinalStep2(false);
                  setFormState((p) => ({
                    ...p,
                    isFinalRejection: checked,
                  }));
                }}
              />
              <span className="text-base font-bold text-rose-800 leading-snug">
                Từ chối lần cuối — khóa vĩnh viễn hồ sơ, không cho mở lại.
              </span>
            </label>

            {formState.isFinalRejection === true && (
              <label className="ml-6 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-white p-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0"
                  checked={confirmFinalStep2}
                  onChange={(e) => setConfirmFinalStep2(e.target.checked)}
                />
                <span className="text-base font-bold text-rose-900 leading-snug">
                  Bước 2: Tôi xác nhận quyết định từ chối vĩnh viễn của Hội đồng gia tộc là không thể hoàn tác.
                </span>
              </label>
            )}
          </div>
        )}

        {formState.newStatus === 'DA_DUYET' && !isClanSetupCase && !isClaimEmCase && grantUnanchored && (
          <div className="rounded-xl border border-indigo-300 bg-indigo-50 p-3 text-base font-semibold text-indigo-950 leading-relaxed">
            Vì hồ sơ chưa xác định điểm nối trên Cây Chính (ANC-0), hệ thống sẽ{' '}
            <strong>tự động cấp quyền dựng nhánh gia phả tạm thời (tối đa 5 đời)</strong> khi phê duyệt.
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-base font-normal text-slate-600">
            Bút phê / Ghi chú của Ban Quản trị{' '}
            <span className="font-bold text-rose-600">*</span>
          </label>
          <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 space-y-1.5">
            <div className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
              Tổng hợp bút phê theo từng mục (Tự động):
            </div>
            <textarea
              readOnly
              rows={4}
              value={Object.entries(sectionNotes || {})
                .filter(([, v]) => String(v || '').trim())
                .map(([k, v]) => {
                  const map = {
                    DEDUP: 'Kiểm tra trùng lặp',
                    'DEDUP.1': 'Kiểm tra trùng lặp',
                    I: 'Mục I',
                    'I.1': 'Mục I',
                    II: 'Mục II',
                    'II.1': 'Mục II',
                    III: 'Mục III',
                    'III.1': 'Mục III.1 (Cha đẻ)',
                    'III.2': 'Mục III.2 (Mẹ đẻ)',
                    'III.3': 'Mục III.3 (Ông nội)',
                    'III.4': 'Mục III.4 (Bà nội)',
                    'III.5': 'Mục III.5 (Vợ/Chồng)',
                    IV: 'Mục IV',
                    'IV.1': 'Mục IV',
                  };
                  const label = map[k] || k;
                  return `• ${label}: ${String(v).trim()}`;
                })
                .join('\n')}
              placeholder="Chưa có bút phê mục con nào. Khi Admin chọn &quot;Cần giải trình&quot; ở các mục trên, hệ thống sẽ tự động liệt kê tại đây."
              className="min-h-[104px] w-full resize-y rounded-lg border border-amber-300 bg-white/90 p-2.5 text-sm font-semibold leading-snug text-amber-950 placeholder:font-normal placeholder:italic placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          <textarea
            rows={3}
            required
            disabled={isActionLockedByStatus || loading}
            placeholder="Admin có thể ghi chú / bút phê thêm tại đây (tùy nhu cầu)..."
            className="min-h-[92px] w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100"
            value={formState.adminNote}
            onChange={(e) => {
              setLocalValidationMsg('');
              setFormState((p) => ({
                ...p,
                adminNote: e.target.value,
              }));
            }}
          />
        </div>

        {isApproveBlockedByGate && !isActionLockedByStatus && (
          <p
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-base font-bold leading-relaxed text-amber-950"
          >
            {!allCardsVerified
              ? `Cần hoàn tất kiểm tra (bấm Đã kiểm tra) đủ ${totalCardsCount}/${totalCardsCount} chỉ mục thông tin phía trên (còn thiếu: ${unverifiedCards
                  .map((c) => c.shortLabel)
                  .join(', ')}) để mở khóa nút Phê duyệt hồ sơ.`
              : `Cần tích ô xác nhận "hai người khác nhau trùng tên" ở khối cảnh báo trùng lặp (${dedupInfo.maxScore} điểm) để mở khóa nút Phê duyệt hồ sơ.`}
          </p>
        )}

        {localValidationMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-base font-bold text-rose-800"
          >
            {localValidationMsg}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="min-h-[48px] h-12 px-4 rounded-xl border border-slate-300 bg-white text-base font-bold text-slate-700 whitespace-nowrap hover:bg-slate-50 transition inline-flex items-center justify-center gap-1.5 sm:flex-1"
          >
            <X size={18} />
            <span>Quay lại</span>
          </button>

          <button
            type="submit"
            disabled={
              loading || isActionLockedByStatus || isApproveBlockedByGate
            }
            className={`min-h-[48px] h-12 px-5 rounded-xl text-base font-bold whitespace-nowrap transition inline-flex items-center justify-center gap-2 sm:flex-[1.6] ${
              loading || isActionLockedByStatus || isApproveBlockedByGate
                ? 'cursor-not-allowed bg-slate-300 text-slate-600'
                : formState.newStatus === 'DA_DUYET'
                  ? 'bg-emerald-600 text-white shadow-md hover:bg-emerald-700'
                  : formState.newStatus === 'RETURN_FOR_REVISION'
                    ? 'bg-amber-600 text-white shadow-md hover:bg-amber-700'
                    : 'bg-rose-600 text-white shadow-md hover:bg-rose-700'
            }`}
          >
            <Save size={18} />
            <span>
              {loading
                ? 'Đang lưu quyết định...'
                : formState.newStatus === 'DA_DUYET'
                  ? 'Phê duyệt hồ sơ'
                  : formState.newStatus === 'RETURN_FOR_REVISION'
                    ? 'Gửi yêu cầu bổ sung'
                    : formState.newStatus === 'TU_CHOI'
                      ? 'Xác nhận từ chối'
                      : formState.newStatus === 'CHO_DUYET'
                        ? 'Mở lại hồ sơ'
                        : 'Lưu quyết định'}
            </span>
          </button>
        </div>
        </div>
      </CollapsibleDetailCard>
    </form>
  );
};

export default UserApprovalForm;
