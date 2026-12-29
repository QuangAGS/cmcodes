/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/FtbdAccordionBoard.jsx
 * DATETIME   : 2026-12-14T17:45:00+07:00
 * VERSION    : 1.2.0-NOP-V3.1-CTX01-06
 * DESCRIPTION:
 * - Bảng công việc cần làm (FTBD) dạng Vertical Row Accordion mở rộng tại chỗ
 *   rẽ nhánh chính xác 100% theo 6 ngữ cảnh CTX-01..06 (NOP-UXD-001 & Prototype v2.2):
 *   + CTX-01 (Gia nhập khai báo mới):
 *     Mục I: Chọn Dòng họ & Chi/Phái | Mục II: Nhân thân chuẩn (SPF) |
 *     Mục III: Tiền nhân (5 vai trò trung tính) & Cách nối cây (ANC-0/2/3/4) |
 *     Mục IV: Người giới thiệu (bắt buộc khi ANC-0) & Liên hệ (SĐT/Email).
 *   + CTX-02 (Nhận lại hồ sơ có sẵn trên cây — SELF_CLAIM / ANC-1):
 *     Mục I: Chọn Dòng họ & Tìm tên Bác có sẵn trên cây |
 *     Mục II: Đối chiếu & Cập nhật thông tin cá nhân trên sổ gốc |
 *     Mục III: Xác minh gia đình (3 câu hỏi gia mật) & Liên hệ.
 *   + CTX-03 (Khai hộ người thân cao tuổi — PROXY_REGISTER):
 *     Mục I: Xác nhận tư cách thành viên khai hộ (EEU) & Chọn Dòng họ |
 *     Mục II: Nhân thân người được khai hộ (SPF) |
 *     Mục III: Quan hệ với người khai hộ & Tiền nhân / Cách nối cây |
 *     Mục IV: Người giới thiệu (nếu ANC-0) & Liên hệ.
 *   + CTX-04 (Thành viên xin gia nhập thêm dòng họ khác — MULTI_HOME_JOIN):
 *     Hiển thị khung kế thừa hồ sơ thành viên hiện có + chọn dòng họ mới,
 *     đối chiếu nhân thân, tiền nhân/cách nối cây và liên hệ.
 *   + CTX-05 (Sáng lập dòng họ mới — CLAN_SETUP / ANC-ROOT):
 *     Mục I: Khởi tạo Dòng họ Mới (Tên dòng họ, Nhà thờ Tổ, Thủy tổ đời 1) |
 *     Mục II: Nhân thân Quản trị viên sáng lập (bắt buộc đủ cả SĐT và Email) |
 *     Mục III: Nhánh gốc đời đầu (Cha, Mẹ người sáng lập).
 *   + CTX-06 (Bổ sung hồ sơ NEEDS_REVISION):
 *     Hiển thị khung Bút phê Ban Quản trị ở đầu trang + mở toàn bộ mục để sửa.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 2 patch, CODE-GAP-08): Bổ sung chốt chặn Fail-Closed trên FE kiểm tra đủ guest_section_replies cho mọi mục bị bút phê trong revisionSectionNotes trước khi nộp lại hồ sơ NEEDS_REVISION (QX Q1-Q4).
 * - 2026-12-14T12:15:00+07:00: Khởi tạo FtbdAccordionBoard.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:50:00+07:00: Bổ sung Mục I (NopClanSearchPicker) & nâng cỡ chữ >= 17px (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Rẽ nhánh đầy đủ 6 ngữ cảnh CTX-01..06 trên FTBD (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Quote,
  MapPin,
  Hash,
  Landmark,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  Save,
  AlertTriangle,
  ShieldCheck,
  FileWarning,
} from 'lucide-react';
import { Eye, EyeOff, Send, Home, Lock } from 'lucide-react';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import ZoneVoiceButton from '../../elder-doctrine/components/ZoneVoiceButton.jsx';
import BlockingLoadingOverlay from '../../../components/common/BlockingLoadingOverlay.jsx';
import MfoAlarmOverlay from '../../mfo/components/MfoAlarmOverlay.jsx';
import { enqueueMfoAlarm } from '../../mfo/lib/mfoAlarmStore.js';
import CaptchaAttentionField from '../../elder-doctrine/components/CaptchaAttentionField.jsx';
import useCaptchaZone from '../../elder-doctrine/hooks/useCaptchaZone.js';
import {
  useNopOnboarding,
  clearLocalSessionDraft,
} from '../store/nopOnboardingStore.js';
import { useNopDraft } from '../hooks/useNopDraft.js';
import { submitNopRegistration } from '../api/nopApi.js';
import NopClanSearchPicker from './NopClanSearchPicker.jsx';
import NopClaimMemberPicker from './NopClaimMemberPicker.jsx';
import SamfSpafWrapper from './SamfSpafWrapper.jsx';
import {
  NEUTRAL_RELATIVE_ITEMS,
  ANCHOR_LEVEL_OPTIONS,
} from '../constants/nopTerminology.js';
import {
  NOP_SHELL_CONTAINER_CLASS,
  NOP_PRIMARY_CTA_CLASS,
  NOP_SECONDARY_BTN_CLASS,
  NOP_EXIT_BTN_CLASS,
  NOP_LOCKED_REASON_CLASS,
  NOP_OPTION_CARD_BASE_CLASS,
  NOP_OPTION_CARD_ACTIVE_CLASS,
  NOP_OPTION_CARD_IDLE_CLASS,
} from '../constants/nopDesignTokens.js';

export default function FtbdAccordionBoard({
  onBackToTriage,
  onExit,
  onProceedToReview,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const topBoardRef = useRef(null);
  const muc1SectionRef = useRef(null);
  const captchaZone = useCaptchaZone({
    zoneId: 'nop-pr3-gate-captcha',
    nextZone: 'submit',
    debugName: 'NOP_PR3_GATE',
  });
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState(null);
  const [newPassword, setNewPassword] = useState(state.password || '');
  const [confirmPassword, setConfirmPassword] = useState(state.password || '');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [hpField, setHpField] = useState('');

  useEffect(() => {
    if (location.state?.focusSection === 'MUC_1') {
      setExpandedSections((prev) => ({ ...prev, MUC_1: true }));
      window.setTimeout(() => {
        muc1SectionRef.current?.scrollIntoView?.({
          behavior: 'smooth',
          block: 'start',
        });
      }, 80);
    }
  }, [location.state?.focusSection]);

  const handleOpenFullscreenClanSearch = () => {
    navigate('/onboarding/nop/select-clan', {
      state: {
        selectedTenantId: state.triage.targetTenantId || '',
        initialKeyword: '',
        preservedLocationState: location.state || {},
      },
    });
  };
  const {
    isSaving,
    draftVersion,
    versionConflict,
    buildSpafDraftPayload,
    saveDraft,
    dismissVersionConflict,
  } = useNopDraft();

  const [expandedRelatives, setExpandedRelatives] = useState({
    CHA: false,
    ME: false,
    ONG: false,
    BA: false,
    VO_CHONG: false,
  });
  const [anchorSelectorExpanded, setAnchorSelectorExpanded] = useState(
    !Boolean(state.lineageAnchor?.anchorLevel)
  );
  const toggleRelativeCard = (roleKey) => {
    setExpandedRelatives((prev) => ({ ...prev, [roleKey]: !prev[roleKey] }));
  };

  const [expandedSections, setExpandedSections] = useState({
    MUC_1: false,
    MUC_2: false,
    MUC_3: false,
    MUC_4: false,
  });
  const [bannerState, setBannerState] = useState(null);

  const spouseQualityWarnings = useMemo(() => {
    const spouseRel = state.relativesByRole?.VO_CHONG;
    if (!spouseRel || spouseRel.is_unknown) return [];
    const spMember = spouseRel.member || {};
    const spName = String(spMember.full_name || '').trim();
    if (!spName) return [];

    const warnings = [];
    const selfGender = String(state.spfMember?.gender || 'NAM').toUpperCase();
    const spouseGender = String(spMember.gender || '').toUpperCase();

    if (
      (selfGender === 'NAM' || selfGender === 'NU') &&
      spouseGender === selfGender
    ) {
      const genderText = selfGender === 'NAM' ? 'Nam' : 'Nữ';
      warnings.push(
        `Lưu ý kiểm tra giới tính: Người khai báo và Vợ/Chồng (${spName}) đang cùng được khai báo là giới tính ${genderText}. Nếu đúng thực tế gia đình thì bác giữ nguyên; nếu chọn nhầm, bác vui lòng bấm Sửa để điều chỉnh lại.`
      );
    }

    const selfIsClan =
      state.spfMember?.is_clan === true ||
      (state.spfMember?.is_clan !== false && state.triage?.clanRelation === 'noi');
    const spouseIsClan = spMember.is_clan === true;

    if (selfIsClan && spouseIsClan) {
      warnings.push(
        `Lưu ý kiểm tra huyết thống Nội tộc: Cả người khai báo và Vợ/Chồng (${spName}) đều đang được đánh dấu là Nội tộc của dòng họ này. Nếu hai người cùng thuộc dòng họ này thì bác giữ nguyên; nếu Vợ/Chồng là dâu/rể từ họ khác vào, bác vui lòng sửa lại mục Huyết thống của Vợ/Chồng thành Ngoại tộc.`
      );
    }

    return warnings;
  }, [state.relativesByRole, state.spfMember, state.triage]);

  const toggleSection = (key) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const revisionNotesMap = useMemo(() => {
    const raw = state.revisionSectionNotes || {};
    const byKey = { MUC_1: [], MUC_2: [], MUC_3: [], MUC_4: [] };
    for (const [label, msg] of Object.entries(raw)) {
      const text = String(msg || '').trim();
      if (!text) continue;
      const upper = String(label || '').toUpperCase();
      if (upper.includes('IV') || upper.includes('MỤC 4')) {
        byKey.MUC_4.push({ label, msg: text });
      } else if (upper.includes('III') || upper.includes('MỤC 3')) {
        byKey.MUC_3.push({ label, msg: text });
      } else if (upper.includes('II') || upper.includes('MỤC 2')) {
        byKey.MUC_2.push({ label, msg: text });
      } else if (upper.includes('I') || upper.includes('MỤC 1')) {
        byKey.MUC_1.push({ label, msg: text });
      }
    }
    return byKey;
  }, [state.revisionSectionNotes]);

  const jumpToSection = (secKey, subRole = '') => {
    setExpandedSections((prev) => ({ ...prev, [secKey]: true }));
    if (subRole) {
      setExpandedRelatives((prev) => ({ ...prev, [subRole]: true }));
    }
    window.setTimeout(() => {
      const targetId = subRole
        ? `nop-ftbd-rel-${subRole.toLowerCase()}`
        : `nop-ftbd-${secKey.toLowerCase().replace('_', '-')}`;
      const el = document.getElementById(targetId);
      el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const isSubNoteOfRole = (label, idx) => {
    const upper = String(label || '').toUpperCase();
    return upper.includes(`III.${idx + 1}`) || upper.includes(`MỤC 3.${idx + 1}`);
  };

  const renderRelativeRevisionBox = (roleIdx) => {
    if (!isRevisionCtx) return null;
    const notes = (revisionNotesMap.MUC_3 || []).filter((n) => isSubNoteOfRole(n.label, roleIdx));
    if (notes.length === 0) return null;
    return (
      <div className="space-y-2.5">
        {notes.map((n, i) => {
          const subKey = `MUC_3__${n.label}`;
          const subVal = state.guestSectionReplies?.[subKey] || '';
          const subDone = subVal.trim().length >= 2;
          return (
            <div
              key={subKey || i}
              className={`rounded-2xl border-2 p-3.5 space-y-2 ${subDone ? 'border-emerald-400 bg-emerald-50/60' : 'border-amber-400 bg-amber-50'}`}
            >
              <div className="text-[16px] font-extrabold text-amber-950 flex items-center gap-2">
                <FileWarning size={18} className="shrink-0 text-amber-700" />
                <span>Bút phê — {n.label}</span>
              </div>
              <p className="text-[16px] font-semibold text-slate-900">{n.msg}</p>
              <textarea
                rows={2}
                value={subVal}
                onChange={(e) => {
                  const nextSubVal = e.target.value;
                  dispatch({
                    type: 'UPDATE_GUEST_SECTION_REPLY',
                    sectionKey: subKey,
                    value: nextSubVal,
                  });
                }}
                placeholder={`Nhập nội dung giải trình cho ${n.label}...`}
                className="w-full rounded-xl border-2 border-amber-400 focus:border-[#1D4ED8] focus:outline-none bg-white p-3 text-[16px] text-slate-900"
              />
            </div>
          );
        })}
      </div>
    );
  };

  const renderRevisionFeedbackBox = (secKey) => {
    if (!isRevisionCtx) return null;
    const rawNotes = revisionNotesMap[secKey] || [];
    // Với Mục III, ẩn các bút phê con (III.1..III.5) ở đầu Card vì đã hiển thị riêng trong từng thẻ con
    const notes = secKey === 'MUC_3'
      ? rawNotes.filter((n) => ![0, 1, 2, 3, 4].some((i) => isSubNoteOfRole(n.label, i)))
      : rawNotes;
    if (notes.length === 0) return null;
    const replyVal = state.guestSectionReplies?.[secKey] || '';
    const hasReply = replyVal.trim().length >= 2;
    return (
      <div className={`rounded-2xl border-2 p-4 space-y-3 ${hasReply ? 'border-emerald-400 bg-emerald-50/60' : 'border-amber-400 bg-amber-50'}`}>
        <div className="space-y-1">
          <div className="text-[17px] font-extrabold text-amber-950 flex items-center gap-2">
            <FileWarning size={20} className="shrink-0 text-amber-700" />
            <span>Bút phê Ban Quản trị tại mục này</span>
          </div>
          {notes.map((n, i) => (
            <p key={i} className="text-[17px] font-semibold text-slate-900">
              • <strong>{n.label}:</strong> {n.msg}
            </p>
          ))}
        </div>
        <div className="space-y-1.5">
          <label className="block text-[17px] font-extrabold text-slate-900">
            Giải trình / Phản hồi của bác <span className="text-rose-600">*</span>
          </label>
          <textarea
            rows={2}
            value={replyVal}
            onChange={(e) =>
              dispatch({
                type: 'UPDATE_GUEST_SECTION_REPLY',
                sectionKey: secKey,
                value: e.target.value,
              })
            }
            placeholder="Nhập nội dung đã chỉnh sửa hoặc giải trình gửi Ban Quản trị..."
            className="w-full rounded-xl border-2 border-amber-400 focus:border-[#1D4ED8] focus:outline-none bg-white p-3 text-[17px] text-slate-900"
          />
        </div>
      </div>
    );
  };

  const ctx = derivedTriage.contextCode; // 'CTX-01' | 'CTX-02' | 'CTX-03' | 'CTX-04' | 'CTX-05' | 'CTX-06'
  const isSelfClaim = derivedTriage.mode === 'SELF_CLAIM';
  const isProxy = ctx === 'CTX-03';
  const isMultiHome = ctx === 'CTX-04';
  const isClanSetup = ctx === 'CTX-05';
  const isRevisionCtx = ctx === 'CTX-06' || state.isRevision;

  const selectedTenantObj = state.triage.targetTenantId
    ? {
        id: state.triage.targetTenantId,
        name: state.triage.targetTenantName || 'Dòng họ đã chọn',
      }
    : null;

  // Kiểm tra hoàn thành từng mục theo đúng ngữ cảnh CTX-01..06
  const isStep1Complete = useMemo(() => {
    if (isClanSetup) {
      return (
        String(state.triage.clanSetupInfo?.clanName || '').trim().length >= 2 &&
        String(state.triage.clanSetupInfo?.founderAncestorName || '').trim()
          .length >= 2
      );
    }
    if (isSelfClaim) {
      return Boolean(
        state.triage.targetTenantId && state.claimTarget.member?.id
      );
    }
    if (isProxy) {
      return Boolean(
        state.triage.targetTenantId && state.lineageAnchor.proxyConfirmed
      );
    }
    return Boolean(state.triage.targetTenantId);
  }, [
    isClanSetup,
    isSelfClaim,
    isProxy,
    state.triage,
    state.claimTarget.member,
    state.lineageAnchor.proxyConfirmed,
  ]);

  const effectiveFullName = isSelfClaim
    ? String(state.spfMember?.full_name || '').trim() ||
      String(state.claimTarget.member?.full_name || '').trim()
    : String(state.spfMember?.full_name || '').trim();

  const isStep2Complete = effectiveFullName.length >= 2;

  const anchorLvl = state.lineageAnchor.anchorLevel;
  const requiresDeclaredAnchor =
    !isClanSetup &&
    !isSelfClaim &&
    ['ANC-2', 'ANC-3', 'ANC-4'].includes(anchorLvl);

  const effectiveDeclaredAnchorRole = useMemo(() => {
    if (!requiresDeclaredAnchor) return '';
    if (anchorLvl === 'ANC-2') return 'VO_CHONG';
    const cur = state.lineageAnchor.declaredAnchorRole || '';
    if (anchorLvl === 'ANC-3' && ['CHA', 'ME'].includes(cur)) return cur;
    if (anchorLvl === 'ANC-4' && ['ONG', 'BA'].includes(cur)) return cur;
    return '';
  }, [requiresDeclaredAnchor, anchorLvl, state.lineageAnchor.declaredAnchorRole]);

  const declaredAnchorMissingFields = useMemo(() => {
    if (!requiresDeclaredAnchor) return [];
    if (!effectiveDeclaredAnchorRole) {
      return [
        anchorLvl === 'ANC-3'
          ? 'Chọn người nối cụ thể là Cha hoặc Mẹ'
          : 'Chọn người nối cụ thể là Ông hoặc Bà',
      ];
    }
    const relEntry = state.relativesByRole[effectiveDeclaredAnchorRole];
    const m = relEntry?.member || {};
    const missing = [];
    if (relEntry?.is_unknown) {
      missing.push('Không được chọn "Không biết" cho người làm điểm nối cây');
    }
    if (String(m.full_name || '').trim().length < 2) {
      missing.push('Họ và tên');
    }
    if (typeof m.is_alive !== 'boolean') {
      missing.push('Tình trạng sống / chết');
    }
    if (typeof m.is_clan !== 'boolean') {
      missing.push('Nội tộc / Ngoại tộc');
    }
    if (!String(m.child_type || '').trim()) {
      missing.push('Thân phận con');
    }
    const originObj = m.origin_address_obj || {};
    const hasOrigin =
      String(originObj.full_address || '').trim().length >= 2 ||
      String(originObj.admin_area || '').trim().length >= 2 ||
      String(m.birth_place || '').trim().length >= 2;
    if (!hasOrigin) {
      missing.push('Quê quán');
    }
    if (String(m.note || '').trim().length < 2) {
      missing.push('Ghi chú nhận diện');
    }
    return missing;
  }, [
    requiresDeclaredAnchor,
    effectiveDeclaredAnchorRole,
    anchorLvl,
    state.relativesByRole,
  ]);

  const isStep3Complete = useMemo(() => {
    if (isSelfClaim) {
      const sa = state.claimTarget.securityAnswers;
      return (
        String(sa.father_name_answer || '').trim().length >= 2 &&
        String(sa.mother_name_answer || '').trim().length >= 2 &&
        String(sa.birth_or_branch_answer || '').trim().length >= 2
      );
    }
    if (isClanSetup) {
      const cha = state.relativesByRole.CHA;
      return (
        cha?.is_unknown === true ||
        String(cha?.member?.full_name || '').trim().length >= 2
      );
    }
    if (requiresDeclaredAnchor && declaredAnchorMissingFields.length > 0) {
      return false;
    }
    if (isProxy) {
      return (
        String(state.lineageAnchor.proxyRelationToApplicant || '').trim()
          .length >= 2 && Boolean(state.lineageAnchor.anchorLevel)
      );
    }
    return Boolean(state.lineageAnchor.anchorLevel);
  }, [
    isSelfClaim,
    isClanSetup,
    isProxy,
    requiresDeclaredAnchor,
    declaredAnchorMissingFields,
    state.claimTarget.securityAnswers,
    state.relativesByRole,
    state.lineageAnchor,
  ]);

  const requiresReferrer =
    !isClanSetup &&
    !isSelfClaim &&
    state.lineageAnchor.anchorLevel === 'ANC-0';

  const hasPhone = String(state.spfMember?.phone || '').trim().length >= 9;
  const hasEmail = String(state.spfMember?.email || '').trim().includes('@');
  const hasReferrerInfo =
    String(state.lineageAnchor.referrerFullName || '').trim().length >= 2 &&
    String(state.lineageAnchor.referrerPhone || '').trim().length >= 9;

  const isStep4Complete = useMemo(() => {
    if (requiresReferrer && !hasReferrerInfo) return false;
    if (isClanSetup) return hasPhone && hasEmail;
    return hasPhone || hasEmail;
  }, [requiresReferrer, hasReferrerInfo, isClanSetup, hasPhone, hasEmail]);

  const missingChecklist = useMemo(() => {
    const list = [];
    if (!isStep1Complete) {
      if (isClanSetup) {
        list.push('Mục I (Tên dòng họ mới và tên Thủy tổ đời 1)');
      } else if (isSelfClaim) {
        list.push('Mục I (Chọn Dòng họ và chọn đúng tên bác trên cây gia phả)');
      } else if (isProxy) {
        list.push('Mục I (Xác nhận tư cách khai hộ và chọn Dòng họ)');
      } else {
        list.push('Mục I (Tìm và chọn Dòng họ muốn tham gia)');
      }
    }
    if (!isStep2Complete) {
      list.push(
        isProxy
          ? 'Mục II (Họ và tên đầy đủ của người thân được khai hộ)'
          : 'Mục II (Họ và tên khai sinh đầy đủ)'
      );
    }
    if (!isStep3Complete) {
      if (isSelfClaim) {
        list.push('Mục III (Trả lời đủ 3 câu hỏi xác minh gia đình)');
      } else if (isClanSetup) {
        list.push('Mục III (Khai báo thông tin Cha hoặc bấm Không biết)');
      } else if (isProxy) {
        list.push('Mục III (Ghi rõ quan hệ với người thân được khai hộ)');
      } else if (requiresDeclaredAnchor && declaredAnchorMissingFields.length > 0) {
        const roleLabelMap = {
          CHA: 'Cha (Mục III.1)',
          ME: 'Mẹ (Mục III.2)',
          ONG: 'Ông (Mục III.3)',
          BA: 'Bà (Mục III.4)',
          VO_CHONG: 'Vợ / Chồng (Mục III.5)',
        };
        const targetLabel = roleLabelMap[effectiveDeclaredAnchorRole] || 'người thân nối cây';
        list.push(
          `Mục III (${targetLabel} còn thiếu: ${declaredAnchorMissingFields.join(', ')})`
        );
      } else {
        list.push('Mục III (Chọn cách nối cây gia phả)');
      }
    }
    if (!isStep4Complete) {
      if (requiresReferrer && !hasReferrerInfo) {
        list.push(
          'Mục IV (Họ tên và Số điện thoại Người giới thiệu trong họ — bắt buộc khi chưa thấy người thân trên cây)'
        );
      } else if (isClanSetup) {
        list.push('Mục IV (Đủ cả Số điện thoại và Email của Quản trị viên sáng lập)');
      } else {
        list.push('Mục IV (Ít nhất Số điện thoại hoặc Email liên hệ)');
      }
    }
    if (isRevisionCtx) {
      const labelMap = { MUC_1: 'Mục I', MUC_2: 'Mục II', MUC_3: 'Mục III', MUC_4: 'Mục IV' };
      for (const secKey of ['MUC_1', 'MUC_2', 'MUC_3', 'MUC_4']) {
        const notes = revisionNotesMap[secKey] || [];
        for (const n of notes) {
          const isSubNote =
            secKey === 'MUC_3' &&
            /III\.[1-5]|MỤC 3\.[1-5]/i.test(String(n.label || ''));
          if (isSubNote) {
            const subKey = `${secKey}__${n.label}`;
            const subReply = String(state.guestSectionReplies?.[subKey] || '').trim();
            if (subReply.length < 2) {
              list.push(`${n.label} (Chưa nhập giải trình phản hồi bút phê của Ban Quản trị)`);
            }
          } else {
            const reply = String(
              state.guestSectionReplies?.[`${secKey}__${n.label}`] ||
                state.guestSectionReplies?.[secKey] ||
                ''
            ).trim();
            if (reply.length < 2) {
              list.push(`${labelMap[secKey]} (Chưa nhập giải trình phản hồi bút phê của Ban Quản trị)`);
            }
          }
        }
      }
    }
    return list;
  }, [
    isStep1Complete,
    isStep2Complete,
    isStep3Complete,
    isStep4Complete,
    isClanSetup,
    isSelfClaim,
    isProxy,
    requiresReferrer,
    hasReferrerInfo,
    isRevisionCtx,
    revisionNotesMap,
    state.guestSectionReplies,
  ]);

  const canProceedReview = missingChecklist.length === 0;

  const handleSaveDraftClick = async (forceOverwrite = false) => {
    setBannerState(null);
    const res = await saveDraft({ forceOverwrite });
    if (res.ok) {
      const savedCount = draftVersion + 1;
      setBannerState({
        type: 'success',
        mode: 'inline',
        title: 'Đã lưu tạm hồ sơ',
        message:
          'Tiến độ khai báo của bác đã được lưu an toàn (lần lưu thứ ' +
          savedCount +
          ').',
      });
    } else if (res.error && !res.error.isVersionConflict) {
      setBannerState({
        type: 'error',
        mode: 'inline',
        title: res.error.title,
        message: res.error.message,
      });
    }
  };

  const renderTopBottomNav = (position) => (
    <div
      data-nav-position={position}
      className="flex items-center justify-between gap-3 py-2"
    >
      <button
        type="button"
        onClick={onBackToTriage}
        className={NOP_SECONDARY_BTN_CLASS}
      >
        <ArrowLeft size={20} />
        <span>Quay lại</span>
      </button>

      <button
        type="button"
        onClick={onExit}
        className={NOP_EXIT_BTN_CLASS}
      >
        <X size={20} />
        <span>Thoát</span>
      </button>
    </div>
  );

  // Tiêu đề phân cấp theo đúng từng ngữ cảnh CTX-01..06 (Prototype v2.2)
  const sectionTitles = useMemo(() => {
    if (isClanSetup) {
      return {
        m1: 'Mục I. Khởi tạo Dòng họ Mới',
        m1Sub: 'Đặt tên dòng họ chính thức, Nhà thờ Tổ và Thủy tổ đời 1',
        m2: 'Mục II. Nhân thân Quản trị viên sáng lập',
        m2Sub: 'Khai báo thông tin người đứng đầu lập gia phả (bắt buộc SĐT & Email)',
        m3: 'Mục III. Nhánh gốc Đời đầu (Cha, Mẹ & Thân nhân)',
        m3Sub: 'Khai báo Cha và Mẹ người sáng lập để dựng nhánh đầu tiên',
        m4: 'Mục IV. Liên hệ Quản trị viên & Lưu tạm',
        m4Sub: 'Bắt buộc nhập đủ cả Số điện thoại và Email',
      };
    }
    if (isSelfClaim) {
      return {
        m1: 'Mục I. Chọn Dòng họ & Tên Bác trên cây',
        m1Sub: 'Tìm đúng tên của bác đang có sẵn trên cây gia phả (kể cả Dâu/Rể)',
        m2: 'Mục II. Đối chiếu & Cập nhật Thông tin Cá nhân',
        m2Sub: 'Kiểm tra thông tin trên sổ gốc và cập nhật nơi ở hiện tại',
        m3: 'Mục III. Xác minh Gia đình (3 câu hỏi gia mật)',
        m3Sub: 'Trả lời tên Cha, tên Mẹ và Chi/Năm sinh để Ban Quản trị đối chiếu',
        m4: 'Mục IV. Số điện thoại & Email nhận thông báo',
        m4Sub: 'Dùng để nhận kết quả phê duyệt từ Ban Quản trị dòng họ',
      };
    }
    if (isProxy) {
      return {
        m1: 'Mục I. Xác nhận Tư cách Khai hộ & Chọn Dòng họ',
        m1Sub: 'Xác nhận tài khoản thành viên của bác đứng ra khai hộ cho người thân',
        m2: 'Mục II. Nhân thân Người thân được khai hộ',
        m2Sub: 'Nhập họ tên, năm sinh và tình trạng của ông/bà/cha/mẹ được khai hộ',
        m3: 'Mục III. Quan hệ Khai hộ & Vị trí nối trên cây',
        m3Sub: 'Nêu rõ mối quan hệ với bác và chọn cách nối trên cây gia phả',
        m4: 'Mục IV. Người giới thiệu & Thông tin liên hệ',
        m4Sub: 'Bắt buộc người giới thiệu nếu chưa tìm thấy người thân trên cây',
      };
    }
    return {
      m1: 'Mục I. Chọn Dòng họ & Chi/Phái',
      m1Sub: isMultiHome
        ? 'Chọn dòng họ thứ hai mà bác muốn xin tham gia thêm'
        : 'Tìm và chọn dòng họ bác xin gia nhập theo quan hệ đã xác định',
      m2: 'Mục II. Nhân thân chuẩn của Bác',
      m2Sub: isMultiHome
        ? 'Kế thừa thông tin sẵn có của bác; bác có thể kiểm tra và bổ sung'
        : 'Khai báo họ tên, ngày sinh Âm/Dương lịch và địa chỉ 3 cấp',
      m3: 'Mục III. Tiền nhân & Cách nối cây gia phả',
      m3Sub: 'Khai báo Cha, Mẹ, Ông, Bà, Vợ/Chồng và chọn vị trí nối cây',
      m4: 'Mục IV. Người giới thiệu & Thông tin liên hệ',
      m4Sub: 'Điền người giới thiệu trong họ (bắt buộc nếu chưa thấy người thân trên cây)',
    };
  }, [isClanSetup, isSelfClaim, isProxy, isMultiHome]);

  if (state.stage === 'SUBMITTED' || submittedReceipt) {
    const receiptIdentifier =
      submittedReceipt?.identifier ||
      state.identifier ||
      state.spfMember?.phone ||
      state.spfMember?.email ||
      '';
    const receiptClanName =
      submittedReceipt?.clanName ||
      (isClanSetup
        ? state.triage.clanSetupInfo?.clanName
        : state.triage.targetTenantName) ||
      'Dòng họ đã chọn';
    const receiptFullName =
      submittedReceipt?.fullName || state.spfMember?.full_name || '';

    return (
      <div ref={topBoardRef} className={NOP_SHELL_CONTAINER_CLASS}>
        <div className="rounded-3xl border-2 border-emerald-500 bg-white p-6 sm:p-8 text-center shadow-sm space-y-5">
          <CheckCircle2 size={68} className="mx-auto text-emerald-600" />
          <div className="space-y-2">
            <span className="inline-block rounded-full bg-emerald-100 px-4 py-1 text-[17px] font-extrabold text-emerald-900">
              Hoàn tất gửi hồ sơ
            </span>
            <h1 className="text-[24px] sm:text-[28px] font-black text-slate-900">
              Đã nộp hồ sơ thành công!
            </h1>
            <p className="text-[18px] leading-relaxed text-slate-800">
              Xin chúc mừng! Hồ sơ của bác đã nộp thành công. Từ nay trở đi bác sử dụng tài khoản{' '}
              <strong className="font-black text-[#1E3A8A]">
                {receiptIdentifier || 'đã đăng ký'}
              </strong>{' '}
              đã đăng ký và mật khẩu của bác để truy cập vào hệ thống và biết kết quả phê duyệt hồ sơ.
            </p>
          </div>

          <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 text-left text-[17px] space-y-2 text-slate-900">
            {receiptFullName && (
              <div>
                <strong>Người khai báo:</strong> {receiptFullName}
              </div>
            )}
            <div>
              <strong>Dòng họ tiếp nhận:</strong> {receiptClanName}
            </div>
            {receiptIdentifier && (
              <div>
                <strong>Tài khoản đăng nhập:</strong>{' '}
                <strong className="font-black text-[#1E3A8A]">
                  {receiptIdentifier}
                </strong>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={() =>
                navigate('/auth', {
                  state: {
                    prefillIdentifier: receiptIdentifier,
                    justSubmittedNop: true,
                  },
                })
              }
              className={NOP_PRIMARY_CTA_CLASS}
            >
              Đăng nhập để theo dõi trạng thái hồ sơ →
            </button>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[54px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-5 text-[18px] font-bold text-slate-800 hover:bg-slate-50"
            >
              <Home size={20} />
              <span>Về trang chủ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={topBoardRef} className={NOP_SHELL_CONTAINER_CLASS}>
      <BlockingLoadingOverlay
        isOpen={submitting}
        message="Đang gửi hồ sơ đăng ký của bác lên hệ thống, xin vui lòng chờ trong giây lát..."
      />
      {renderTopBottomNav('top')}
      {/* [QX-Q1-ANCHOR] PersistentMessageBanner được thay thế hoàn toàn bằng MfoAlarmOverlay */}



      {/* Bút phê Ban Quản trị khi hồ sơ ở trạng thái NEEDS_REVISION (CTX-06) */}
      {isRevisionCtx && (
        <div className="rounded-3xl border-2 border-[#D97706] bg-amber-50 p-5 shadow-sm space-y-2.5">
          <div className="flex items-start gap-3">
            <FileWarning size={26} className="mt-0.5 shrink-0 text-amber-800" />
            <div className="space-y-1.5">
              <h2 className="text-[19px] font-extrabold text-amber-950">
                Góp ý bổ sung từ Ban Quản trị dòng họ (Hồ sơ cần chỉnh sửa)
              </h2>
              <div className="space-y-1.5 text-[17px] leading-relaxed text-amber-950">
                {state.reviewNote ? (
                  state.reviewNote.split(' | ').map((part, idx) => (
                    <p key={idx} className="font-semibold">
                      • {part}
                    </p>
                  ))
                ) : (
                  <p>
                    Ban Quản trị đề nghị bác kiểm tra và bổ sung đầy đủ thông tin tại các chỉ mục bên dưới rồi gửi lại hồ sơ.
                  </p>
                )}
              </div>
              {state.revisionSectionNotes &&
                Object.keys(state.revisionSectionNotes).length > 0 && (
                  <div className="mt-2 rounded-2xl border border-amber-300 bg-white/90 p-3.5 space-y-1">
                    <p className="text-[17px] font-extrabold text-amber-900">
                      Các chỉ mục cần tập trung chỉnh sửa:
                    </p>
                    {Object.entries(state.revisionSectionNotes).map(([secLabel, secMsg]) => {
                      const upper = String(secLabel || '').toUpperCase();
                      const targetKey = upper.includes('IV') || upper.includes('MỤC 4')
                        ? 'MUC_4'
                        : upper.includes('III') || upper.includes('MỤC 3')
                          ? 'MUC_3'
                          : upper.includes('II') || upper.includes('MỤC 2')
                            ? 'MUC_2'
                            : 'MUC_1';
                      const subRole =
                        targetKey === 'MUC_3'
                          ? upper.includes('III.1') || upper.includes('MỤC 3.1')
                            ? 'CHA'
                            : upper.includes('III.2') || upper.includes('MỤC 3.2')
                              ? 'ME'
                              : upper.includes('III.3') || upper.includes('MỤC 3.3')
                                ? 'ONG'
                                : upper.includes('III.4') || upper.includes('MỤC 3.4')
                                  ? 'BA'
                                  : upper.includes('III.5') || upper.includes('MỤC 3.5')
                                    ? 'VO_CHONG'
                                    : ''
                          : '';
                      return (
                        <button
                          key={secLabel}
                          type="button"
                          onClick={() => jumpToSection(targetKey, subRole)}
                          className="w-full text-left rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-2 text-[17px] font-bold text-rose-800 transition cursor-pointer"
                        >
                          → {secLabel}: <span className="font-semibold text-slate-900">{secMsg}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {versionConflict && (
        <div className="rounded-3xl border-2 border-amber-400 bg-amber-50 p-5 shadow-sm space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle size={26} className="mt-0.5 shrink-0 text-amber-800" />
            <div className="space-y-1">
              <h3 className="text-[19px] font-extrabold text-amber-950">
                {versionConflict.title}
              </h3>
              <p className="text-[17px] font-medium leading-relaxed text-amber-900">
                {versionConflict.message}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSaveDraftClick(true)}
              className="min-h-[52px] flex-1 rounded-xl bg-amber-700 px-4 text-[17px] font-extrabold text-white hover:bg-amber-800"
            >
              Xác nhận ghi đè bằng nội dung hiện tại
            </button>
            <button
              type="button"
              onClick={dismissVersionConflict}
              className={NOP_SECONDARY_BTN_CLASS}
            >
              Đóng thông báo
            </button>
          </div>
        </div>
      )}

      {/* Header tổng quan FTBD — ẩn khi đang ở chế độ bổ sung để gộp còn 1 khung duy nhất */}
      {!isRevisionCtx && (
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-[22px] sm:text-[24px] font-black leading-tight text-slate-900">
            Danh sách các mục cần thực hiện
          </h1>
          <AudioHelpButton
            text="Đây là danh sách các mục công việc xếp theo từng hàng dọc. Bác chạm vào từng mục để mở rộng và điền thông tin."
            label="Nghe hướng dẫn"
            variant="soft"
          />
        </div>

        {derivedTriage.relationLabel && (
          <p className="text-[17px] font-bold text-[#1E3A8A]">
            Quan hệ: {derivedTriage.relationLabel}
          </p>
        )}

        {isMultiHome && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-[17px] font-semibold text-emerald-950">
            Tài khoản của bác đã được phê duyệt tại dòng họ trước đó: hệ thống tự động kế thừa thông tin nhân thân sẵn có và <strong>bỏ qua bước xác thực OTP</strong>.
          </div>
        )}
      </div>
      )}

      {/* =====================================================================
          MỤC I: CHỌN DÒNG HỌ / TÌM HỒ SƠ SẴN / KHAI HỘ / KHỞI TẠO DÒNG HỌ MỚI
         ===================================================================== */}
      <section
        ref={muc1SectionRef}
        id="nop-ftbd-muc-1"
        className="scroll-mt-4 overflow-hidden rounded-3xl border-2 border-slate-300 bg-white shadow-sm"
      >
        <button
          type="button"
          onClick={() => toggleSection('MUC_1')}
          className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3">
            {isStep1Complete ? (
              <CheckCircle2 size={26} className="shrink-0 text-emerald-700" />
            ) : (
              <Clock size={26} className="shrink-0 text-amber-600" />
            )}
            <div>
              <div className="text-[19px] sm:text-[20px] font-black text-slate-900">
                {sectionTitles.m1}
              </div>
              <div className="text-[17px] font-medium text-slate-700">
                {sectionTitles.m1Sub}
              </div>
            </div>
          </div>
          {expandedSections.MUC_1 ? (
            <ChevronUp size={24} className="shrink-0 text-slate-700" />
          ) : (
            <ChevronDown size={24} className="shrink-0 text-slate-700" />
          )}
        </button>

        {expandedSections.MUC_1 && (
          <div className="border-t-2 border-slate-200 p-5 sm:p-6 space-y-5">
            {renderRevisionFeedbackBox('MUC_1')}
            {isProxy && (
              <label className="flex items-start gap-3.5 rounded-2xl border-2 border-[#1D4ED8] bg-blue-50 p-4 cursor-pointer text-[17px] font-bold text-slate-900">
                <input
                  type="checkbox"
                  checked={Boolean(state.lineageAnchor.proxyConfirmed)}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_LINEAGE_ANCHOR',
                      patch: { proxyConfirmed: e.target.checked },
                    })
                  }
                  className="mt-1 h-[32px] w-[32px] shrink-0 accent-[#1E3A8A]"
                />
                <span>
                  Tôi xác nhận dùng tài khoản thành viên hiện tại để đứng ra khai báo trung thực thay cho người thân cao tuổi.{' '}
                  <span className="text-rose-600">*</span>
                </span>
              </label>
            )}

            {isClanSetup ? (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[18px] font-extrabold text-slate-900">
                    Mục I.1. Tên dòng họ mới cần lập gia phả{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={state.triage.clanSetupInfo?.clanName || ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_CLAN_SETUP_INFO',
                        patch: { clanName: e.target.value },
                      })
                    }
                    placeholder="Ví dụ: Họ Nguyễn Văn - Chi 2"
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[18px] font-extrabold text-slate-900">
                    Mục I.2. Họ tên Thủy tổ đời thứ nhất{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={state.triage.clanSetupInfo?.founderAncestorName || ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_CLAN_SETUP_INFO',
                        patch: { founderAncestorName: e.target.value },
                      })
                    }
                    placeholder="Ví dụ: Cụ Nguyễn Quý Công"
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[18px] font-extrabold text-slate-900">
                    Mục I.3. Địa danh Nhà thờ Tổ / Quê gốc dòng họ
                  </label>
                  <input
                    type="text"
                    value={state.triage.clanSetupInfo?.ancestralHallPlace || ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_CLAN_SETUP_INFO',
                        patch: { ancestralHallPlace: e.target.value },
                      })
                    }
                    placeholder="Ví dụ: Xã Hải Anh, Huyện Hải Hậu, Nam Định"
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <>
                {!selectedTenantObj?.id ? (
                  <div className="rounded-2xl border-2 border-dashed border-[#1D4ED8] bg-blue-50/50 p-5 space-y-3">
                    <p className="text-[17px] leading-relaxed text-slate-800">
                      Bác bấm nút bên dưới để mở trang tìm kiếm dòng họ toàn màn hình (hỗ trợ tìm theo tên dòng họ, mã dòng họ, gia huấn và địa chỉ quê gốc):
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenFullscreenClanSearch}
                      className={NOP_PRIMARY_CTA_CLASS}
                    >
                      <span className="inline-flex items-center justify-center gap-2.5">
                        <Search size={22} />
                        <span>Tìm &amp; Chọn Dòng họ tham gia →</span>
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/70 p-4 sm:p-5 text-emerald-950 space-y-4">
                    <div className="flex items-start gap-3.5">
                      {selectedTenantObj.logo_url ? (
                        <img
                          src={selectedTenantObj.logo_url}
                          alt={selectedTenantObj.name}
                          className="h-14 w-14 shrink-0 rounded-xl border border-emerald-300 object-cover bg-white"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 border border-emerald-300">
                          <Landmark size={26} />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[17px] font-bold text-emerald-800">
                          Dòng họ đã chọn
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[20px] font-black text-slate-900">
                            {selectedTenantObj.name}
                          </p>
                          {selectedTenantObj.slug && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-0.5 text-[17px] font-extrabold text-slate-800 border border-emerald-300">
                              <Hash size={15} />
                              {selectedTenantObj.slug}
                            </span>
                          )}
                        </div>
                        {selectedTenantObj.origin_address_text && (
                          <p className="flex items-start gap-1.5 text-[17px] font-semibold text-slate-800">
                            <MapPin size={18} className="mt-1 shrink-0 text-rose-600" />
                            <span>Quê gốc: {selectedTenantObj.origin_address_text}</span>
                          </p>
                        )}
                        {selectedTenantObj.slogan && (
                          <p className="flex items-start gap-1.5 text-[17px] italic font-semibold text-[#1E3A8A]">
                            <Quote size={18} className="mt-1 shrink-0 text-[#1D4ED8]" />
                            <span>Gia huấn: “{selectedTenantObj.slogan}”</span>
                          </p>
                        )}
                        {selectedTenantObj.description && (
                          <p className="text-[17px] text-slate-700">
                            {selectedTenantObj.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-emerald-300 bg-white p-4 space-y-2.5">
                      <label
                        htmlFor="nop-muc1-branch-select"
                        className="block text-[18px] font-extrabold text-slate-900"
                      >
                        Chọn Chi / Phái trong dòng họ (nếu bác biết)
                      </label>
                      {Array.isArray(selectedTenantObj.branches) &&
                      selectedTenantObj.branches.length > 0 ? (
                        <select
                          id="nop-muc1-branch-select"
                          value={state.triage.targetBranchId || ''}
                          onChange={(e) => {
                            const bId = e.target.value;
                            const found = selectedTenantObj.branches.find(
                              (b) => String(b.id) === String(bId)
                            );
                            dispatch({
                              type: 'UPDATE_TRIAGE',
                              patch: {
                                targetBranchId: bId || '',
                                targetBranchName: found ? found.name : '',
                              },
                            });
                          }}
                          className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-3.5 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                        >
                          <option value="">
                            — Chưa rõ chi / phái (Ban Quản trị sẽ xếp chi sau) —
                          </option>
                          {selectedTenantObj.branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                              {b.description ? ` — ${b.description}` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="text-[17px] text-slate-700">
                          Dòng họ này hiện dùng sổ phả hệ chung (chưa chia chi/phái riêng).
                          {state.triage.targetBranchName
                            ? ` (Đã ghi nhận: ${state.triage.targetBranchName})`
                            : ''}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenFullscreenClanSearch}
                      className="min-h-[52px] w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-emerald-700 bg-white px-4 text-[17px] font-extrabold text-emerald-950 hover:bg-emerald-100"
                    >
                      <Search size={20} />
                      <span>Đổi dòng họ khác (Mở trang tìm kiếm)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/onboarding/connect?tenantId=${encodeURIComponent(selectedTenantObj.id)}`
                        )
                      }
                      className="min-h-[52px] w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#1D4ED8] bg-blue-50 px-4 text-[17px] font-extrabold text-[#1E3A8A] hover:bg-blue-100"
                    >
                      <span>Kết nối Zalo / Ban Quản trị dòng họ này →</span>
                    </button>
                  </div>
                )}

                {isSelfClaim && state.triage.targetTenantId && (
                  <div className="pt-4 border-t-2 border-slate-200">
                    <NopClaimMemberPicker
                      tenantId={state.triage.targetTenantId}
                      selectedMember={state.claimTarget.member}
                      onSelectMember={(member) => {
                        dispatch({
                          type: 'UPDATE_CLAIM_TARGET',
                          patch: { member },
                        });
                        if (
                          !String(state.spfMember?.full_name || '').trim() &&
                          member?.full_name
                        ) {
                          dispatch({
                            type: 'UPDATE_SPF_MEMBER',
                            patch: {
                              full_name: member.full_name,
                              alias: member.alias || '',
                              birth_year: member.birth_year || '',
                            },
                          });
                        }
                      }}
                      onClearMember={() =>
                        dispatch({
                          type: 'UPDATE_CLAIM_TARGET',
                          patch: { member: null },
                        })
                      }
                    />
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          MỤC II: NHÂN THÂN CHUẨN (BỌC QUA SAMF)
         ===================================================================== */}
      <section className="overflow-hidden rounded-3xl border-2 border-slate-300 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection('MUC_2')}
          className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3">
            {isStep2Complete ? (
              <CheckCircle2 size={26} className="shrink-0 text-emerald-700" />
            ) : (
              <Clock size={26} className="shrink-0 text-amber-600" />
            )}
            <div>
              <div className="text-[19px] sm:text-[20px] font-black text-slate-900">
                {sectionTitles.m2}
              </div>
              <div className="text-[17px] font-medium text-slate-700">
                {sectionTitles.m2Sub}
              </div>
            </div>
          </div>
          {expandedSections.MUC_2 ? (
            <ChevronUp size={24} className="shrink-0 text-slate-700" />
          ) : (
            <ChevronDown size={24} className="shrink-0 text-slate-700" />
          )}
        </button>

        {expandedSections.MUC_2 && (
          <div className="border-t-2 border-slate-200 p-5 sm:p-6 space-y-5">
            {renderRevisionFeedbackBox('MUC_2')}
            <SamfSpafWrapper
              title={
                isProxy
                  ? 'Hồ sơ người thân được khai hộ'
                  : 'Hồ sơ cá nhân của bác'
              }
              subtitle="Điền họ tên, ngày sinh Âm/Dương, quê quán và nơi ở"
              fieldKey="muc_ii_self"
              mode="edit"
              required={true}
              requiredFields={['full_name']}
              showExtendedSection={true}
              value={state.spfMember}
              onChange={(updatedMember) =>
                dispatch({
                  type: 'UPDATE_SPF_MEMBER',
                  patch: updatedMember,
                })
              }
            />
          </div>
        )}
      </section>

      {/* =====================================================================
          MỤC III: RẼ NHÁNH THEO NGỮ CẢNH (XÁC MINH GIA MẬT vs TIỀN NHÂN & NỐI CÂY)
         ===================================================================== */}
      <section className="overflow-hidden rounded-3xl border-2 border-slate-300 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection('MUC_3')}
          className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3">
            {isStep3Complete ? (
              <CheckCircle2 size={26} className="shrink-0 text-emerald-700" />
            ) : (
              <Clock size={26} className="shrink-0 text-amber-600" />
            )}
            <div>
              <div className="text-[19px] sm:text-[20px] font-black text-slate-900">
                {sectionTitles.m3}
              </div>
              <div className="text-[17px] font-medium text-slate-700">
                {sectionTitles.m3Sub}
              </div>
            </div>
          </div>
          {expandedSections.MUC_3 ? (
            <ChevronUp size={24} className="shrink-0 text-slate-700" />
          ) : (
            <ChevronDown size={24} className="shrink-0 text-slate-700" />
          )}
        </button>

        {expandedSections.MUC_3 && (
          <div className="border-t-2 border-slate-200 p-5 sm:p-6 space-y-5">
            {renderRevisionFeedbackBox('MUC_3')}
            {isSelfClaim ? (
              /* CTX-02: 3 câu hỏi xác minh gia mật (NOP-DA-001 Mục 1) */
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-[17px] text-[#1E3A8A]">
                  <ShieldCheck size={24} className="mt-0.5 shrink-0" />
                  <span>
                    Để bảo vệ hồ sơ trên cây gia phả không bị người khác nhận nhầm, bác vui lòng trả lời 3 câu hỏi gia đình bên dưới:
                  </span>
                </div>

                <div>
                  <label className="mb-1.5 block text-[18px] font-extrabold text-slate-900">
                    Câu 1. Họ và tên đầy đủ của Cha bác là gì?{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={
                      state.claimTarget.securityAnswers.father_name_answer || ''
                    }
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_CLAIM_TARGET',
                        patch: {
                          securityAnswers: { father_name_answer: e.target.value },
                        },
                      })
                    }
                    placeholder="Nhập họ tên Cha để đối chiếu..."
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[18px] font-extrabold text-slate-900">
                    Câu 2. Họ và tên đầy đủ của Mẹ bác là gì?{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={
                      state.claimTarget.securityAnswers.mother_name_answer || ''
                    }
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_CLAIM_TARGET',
                        patch: {
                          securityAnswers: { mother_name_answer: e.target.value },
                        },
                      })
                    }
                    placeholder="Nhập họ tên Mẹ để đối chiếu..."
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[18px] font-extrabold text-slate-900">
                    Câu 3. Bác thuộc Chi / Phái nào hoặc sinh năm bao nhiêu?{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={
                      state.claimTarget.securityAnswers.birth_or_branch_answer ||
                      ''
                    }
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_CLAIM_TARGET',
                        patch: {
                          securityAnswers: {
                            birth_or_branch_answer: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="Ví dụ: Chi 2, sinh năm 1965..."
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              /* CTX-01, CTX-03, CTX-04, CTX-05: Tiền nhân + Cách nối cây ANC-0..4 */
              <div className="space-y-5">
                {isProxy && (
                  <div>
                    <label className="mb-1.5 block text-[18px] font-extrabold text-slate-900">
                      Quan hệ của người được khai hộ với bác{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={state.lineageAnchor.proxyRelationToApplicant || ''}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_LINEAGE_ANCHOR',
                          patch: { proxyRelationToApplicant: e.target.value },
                        })
                      }
                      placeholder="Ví dụ: Bà nội ruột, Bố đẻ, Bác ruột..."
                      className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                )}

                {!isClanSetup && (() => {
                  const selectedAnchorOpt =
                    ANCHOR_LEVEL_OPTIONS.find(
                      (o) => o.code === state.lineageAnchor.anchorLevel
                    ) || null;
                  const showAllAnchorOptions =
                    anchorSelectorExpanded || !selectedAnchorOpt;

                  return (
                    <div className="rounded-2xl border-2 border-[#1D4ED8] bg-blue-50/50 p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="block text-[18px] font-extrabold text-slate-900">
                            Chọn người đã có tên trong sổ họ để nối vào cây gia phả{' '}
                            <span className="text-rose-600">*</span>
                          </label>
                          <ZoneVoiceButton
                            helperText="Bác bấm vào nút Mở rộng / Đổi lựa chọn để chọn được phương án phù hợp."
                            text="Bác bấm vào nút Mở rộng / Đổi lựa chọn để chọn được phương án phù hợp."
                          />
                        </div>
                        {!showAllAnchorOptions && (
                          <button
                            type="button"
                            onClick={() => setAnchorSelectorExpanded(true)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1D4ED8] bg-white px-3.5 py-1.5 text-[17px] font-extrabold text-[#1E3A8A] hover:bg-blue-100"
                          >
                            <span>Mở rộng / Đổi lựa chọn</span>
                            <ChevronDown size={20} />
                          </button>
                        )}
                      </div>

                      {showAllAnchorOptions ? (
                        <div className="space-y-2.5">
                          {ANCHOR_LEVEL_OPTIONS.map((opt) => {
                            const active =
                              state.lineageAnchor.anchorLevel === opt.code;
                            return (
                              <button
                                key={opt.code}
                                type="button"
                                onClick={() => {
                                  const nextRole =
                                    opt.code === 'ANC-2'
                                      ? 'VO_CHONG'
                                      : opt.code === 'ANC-3'
                                        ? 'CHA'
                                        : opt.code === 'ANC-4'
                                          ? 'ONG'
                                          : '';
                                  dispatch({
                                    type: 'UPDATE_LINEAGE_ANCHOR',
                                    patch: {
                                      anchorLevel: opt.code,
                                      declaredAnchorRole: nextRole,
                                    },
                                  });
                                  if (nextRole) {
                                    dispatch({
                                      type: 'UPDATE_RELATIVE',
                                      role: nextRole,
                                      isUnknown: false,
                                    });
                                    setExpandedRelatives((prev) => ({
                                      ...prev,
                                      [nextRole]: true,
                                    }));
                                  }
                                  setAnchorSelectorExpanded(false);
                                }}
                                className={`${NOP_OPTION_CARD_BASE_CLASS} ${
                                  active
                                    ? NOP_OPTION_CARD_ACTIVE_CLASS
                                    : NOP_OPTION_CARD_IDLE_CLASS
                                }`}
                              >
                                <div className="space-y-1">
                                  <div>{opt.label}</div>
                                  <div
                                    className={`text-[17px] font-normal ${
                                      active ? 'text-blue-100' : 'text-slate-600'
                                    }`}
                                  >
                                    {opt.description}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className={`${NOP_OPTION_CARD_BASE_CLASS} ${NOP_OPTION_CARD_ACTIVE_CLASS}`}>
                          <div className="space-y-1">
                            <div>{selectedAnchorOpt.label}</div>
                            <div className="text-[17px] font-normal text-blue-100">
                              {selectedAnchorOpt.description}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Rẽ nhánh chỉ định vai trò điểm neo (Zero Guest DB Search — INV-NOP-07) */}
                      {['ANC-3', 'ANC-4'].includes(
                        state.lineageAnchor.anchorLevel
                      ) && (
                        <div className="rounded-2xl border-2 border-indigo-300 bg-white p-4 space-y-3">
                          <div className="text-[18px] font-extrabold text-slate-900">
                            {state.lineageAnchor.anchorLevel === 'ANC-3'
                              ? 'Bác muốn chỉ định nối dưới Cha hay Mẹ trên cây gia phả?'
                              : 'Bác muốn chỉ định nối qua Ông hay Bà đời trên?'}{' '}
                            <span className="text-rose-600">*</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(state.lineageAnchor.anchorLevel === 'ANC-3'
                              ? [
                                  { role: 'CHA', label: 'Nối dưới Cha (Mục III.1)' },
                                  { role: 'ME', label: 'Nối dưới Mẹ (Mục III.2)' },
                                ]
                              : [
                                  { role: 'ONG', label: 'Nối qua Ông (Mục III.3)' },
                                  { role: 'BA', label: 'Nối qua Bà (Mục III.4)' },
                                ]
                            ).map((choice) => {
                              const isPicked =
                                effectiveDeclaredAnchorRole === choice.role;
                              return (
                                <button
                                  key={choice.role}
                                  type="button"
                                  onClick={() => {
                                    dispatch({
                                      type: 'UPDATE_LINEAGE_ANCHOR',
                                      patch: { declaredAnchorRole: choice.role },
                                    });
                                    dispatch({
                                      type: 'UPDATE_RELATIVE',
                                      role: choice.role,
                                      isUnknown: false,
                                    });
                                    setExpandedRelatives((prev) => ({
                                      ...prev,
                                      [choice.role]: true,
                                    }));
                                  }}
                                  className={`min-h-[52px] rounded-xl border-2 px-4 py-2.5 text-[17px] font-extrabold transition text-left ${
                                    isPicked
                                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white shadow-sm'
                                      : 'border-slate-300 bg-slate-50 text-slate-900 hover:border-[#1D4ED8]'
                                  }`}
                                >
                                  {isPicked ? '✓ ' : ''}
                                  {choice.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {['ANC-2', 'ANC-3', 'ANC-4'].includes(
                        state.lineageAnchor.anchorLevel
                      ) ? (
                        <div className="rounded-2xl border-2 border-indigo-200 bg-white p-4 text-[17px] leading-relaxed text-slate-900 space-y-1.5">
                          <p className="font-extrabold text-[#1E3A8A]">
                            Hướng dẫn khai báo điểm nối cây gia phả:
                          </p>
                          <p>
                            Để bảo vệ an toàn thông tin thành viên trong họ, bác vui lòng khai báo đầy đủ <strong>6 thông tin cốt lõi</strong> (Họ tên, Tình trạng sống/chết, Nội/Ngoại tộc, Thân phận con, Quê quán và Ghi chú nhận diện) vào thẻ người thân được chỉ định ở bên dưới để Ban Quản trị đối chiếu với sổ gốc.
                          </p>
                          {state.lineageAnchor.anchorLevel === 'ANC-4' && (
                            <p className="font-semibold text-amber-900">
                              • Lưu ý nối qua Ông / Bà: Bác nhớ điền thêm họ tên <strong>Cha (Mục III.1)</strong> hoặc <strong>Mẹ (Mục III.2)</strong> để làm cầu nối trung gian.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-[17px] leading-relaxed text-amber-950 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <p>
                              <strong>Chế độ cụm gia đình độc lập (ANC-0):</strong> Vì chưa xác định được người thân trên cây gốc, hệ thống sẽ tạo cụm gia đình độc lập tối đa 5 đời để bác và Ban Quản trị nối vào cây sau. Bác nhớ điền <strong>Người giới thiệu trong họ</strong> ở <strong>Mục IV</strong> bên dưới.
                            </p>
                            <div className="shrink-0">
                              <ZoneVoiceButton
                                helperText="Chế độ cụm gia đình độc lập. Vì chưa xác định được người thân trên cây gốc, hệ thống sẽ tạo cụm gia đình độc lập tối đa 5 đời để bác và Ban Quản trị nối vào cây sau. Bác nhớ điền Người giới thiệu trong họ ở Mục 4 bên dưới."
                                text="Chế độ cụm gia đình độc lập. Vì chưa xác định được người thân trên cây gốc, hệ thống sẽ tạo cụm gia đình độc lập tối đa 5 đời để bác và Ban Quản trị nối vào cây sau. Bác nhớ điền Người giới thiệu trong họ ở Mục 4 bên dưới."
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="space-y-4 pt-2">
                  <p className="text-[17px] leading-relaxed text-slate-700">
                    Khai báo thông tin <strong>Cha, Mẹ, Ông, Bà, Vợ / Chồng</strong> giúp Ban Quản trị đối chiếu đúng vị trí trên cây gia phả. Nếu không nhớ, bác bấm nút <strong>Không biết</strong>.
                  </p>

                  {NEUTRAL_RELATIVE_ITEMS.map((item, idx) => {
                    const relState = state.relativesByRole[item.role];
                    const relFieldKey = 'muc_iii_' + item.role.toLowerCase();
                    const isRequiredFatherInSetup =
                      isClanSetup && item.role === 'CHA';
                    const isDesignatedAnchorCard =
                      requiresDeclaredAnchor &&
                      effectiveDeclaredAnchorRole === item.role;
                    const isMandatoryRelativeCard =
                      isRequiredFatherInSetup || isDesignatedAnchorCard;
                    const isRelExpanded =
                      expandedRelatives[item.role] !== undefined
                        ? Boolean(expandedRelatives[item.role])
                        : true;
                    const relSummaryStatus = relState?.is_unknown
                      ? 'Đã chọn Không biết'
                      : String(relState?.member?.full_name || '').trim()
                        ? relState.member.full_name
                        : 'Chưa nhập';

                    return (
                      <div
                        key={item.role}
                        id={`nop-ftbd-rel-${item.role.toLowerCase()}`}
                        className={`scroll-mt-4 overflow-hidden rounded-2xl border-2 ${
                          isDesignatedAnchorCard
                            ? 'border-[#1D4ED8] bg-blue-50/40 shadow-sm'
                            : 'border-slate-300 bg-slate-50/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleRelativeCard(item.role)}
                          className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3.5 text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[17px] font-extrabold text-[#1E3A8A]">
                              <span>
                                Mục III.{idx + 1} — {item.title}{' '}
                                {isMandatoryRelativeCard ? '(Bắt buộc)' : ''}
                              </span>
                              {isDesignatedAnchorCard && (
                                <span className="inline-flex items-center rounded-lg bg-blue-100 px-2.5 py-0.5 text-[17px] font-extrabold text-[#1E3A8A] border border-blue-300">
                                  ★ Điểm nối cây (Đủ 6 mục)
                                </span>
                              )}
                            </div>
                            <div className="text-[17px] font-semibold text-slate-700 truncate">
                              {relSummaryStatus}
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-[17px] font-bold text-slate-800">
                            <span>{isRelExpanded ? 'Thu gọn' : 'Mở rộng'}</span>
                            {isRelExpanded ? (
                              <ChevronUp size={20} />
                            ) : (
                              <ChevronDown size={20} />
                            )}
                          </span>
                        </button>

                        {isRelExpanded && (
                          <div className="border-t border-slate-200 p-4 space-y-3">
                            {renderRelativeRevisionBox(idx)}
                            <SamfSpafWrapper
                              title={item.title}
                              subtitle={
                                isDesignatedAnchorCard
                                  ? 'Bắt buộc khai báo đủ 6 thông tin: Họ tên, Sống/chết, Nội/Ngoại tộc, Thân phận con, Quê quán và Ghi chú'
                                  : 'Biểu mẫu chuẩn đầy đủ (bao gồm phần mở rộng: ngày sinh/mất Âm lịch, mộ phần, quê quán, nơi ở, ghi chú)'
                              }
                              fieldKey={relFieldKey}
                              mode="edit"
                              required={isMandatoryRelativeCard}
                              requiredFields={
                                isDesignatedAnchorCard
                                  ? [
                                      'full_name',
                                      'is_alive',
                                      'is_clan',
                                      'child_type',
                                      'origin_address',
                                      'note',
                                    ]
                                  : ['full_name']
                              }
                              showExtendedSection={true}
                              allowUnknown={!isDesignatedAnchorCard}
                              isUnknown={
                                isDesignatedAnchorCard
                                  ? false
                                  : Boolean(relState?.is_unknown)
                              }
                              onToggleUnknown={(nextUnknown) =>
                                dispatch({
                                  type: 'UPDATE_RELATIVE',
                                  role: item.role,
                                  isUnknown: nextUnknown,
                                })
                              }
                              value={relState?.member}
                              onChange={(updatedRelMember) => {
                                dispatch({
                                  type: 'UPDATE_RELATIVE',
                                  role: item.role,
                                  memberPatch: updatedRelMember,
                                });
                                if (item.role === 'VO_CHONG') {
                                  const spName = String(updatedRelMember?.full_name || '').trim();
                                  const selfGender = String(state.spfMember?.gender || 'NAM').toUpperCase();
                                  const spGender = String(updatedRelMember?.gender || '').toUpperCase();
                                  const selfIsClan =
                                    state.spfMember?.is_clan === true ||
                                    (state.spfMember?.is_clan !== false && state.triage?.clanRelation === 'noi');
                                  const spIsClan = updatedRelMember?.is_clan === true;
                                  const alarmMsgs = [];
                                  if (spName && (selfGender === 'NAM' || selfGender === 'NU') && spGender === selfGender) {
                                    alarmMsgs.push(
                                      `Người khai báo và Vợ/Chồng (${spName}) đang cùng được khai báo là giới tính ${selfGender === 'NAM' ? 'Nam' : 'Nữ'}.`
                                    );
                                  }
                                  if (spName && selfIsClan && spIsClan) {
                                    alarmMsgs.push(
                                      `Cả người khai báo và Vợ/Chồng (${spName}) đều đang được đánh dấu thuộc Nội tộc của dòng họ này.`
                                    );
                                  }
                                  if (alarmMsgs.length > 0) {
                                    enqueueMfoAlarm(
                                      'Lưu ý kiểm tra thông tin Vợ / Chồng: ' +
                                        alarmMsgs.join(' ') +
                                        ' Nếu đúng thực tế gia đình thì bác giữ nguyên; nếu chọn nhầm, bác vui lòng bấm Sửa để điều chỉnh lại.',
                                      { type: 'WARN', code: 'SPOUSE_DATA_QUALITY_WARN' }
                                    );
                                  }
                                }
                              }}
                            />

                            {item.role === 'VO_CHONG' && spouseQualityWarnings.length > 0 && (
                              <div
                                role="status"
                                className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-[17px] leading-relaxed text-amber-950 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 font-extrabold text-amber-900">
                                    <AlertTriangle size={22} className="shrink-0 text-amber-700" />
                                    <span>Cảnh báo kiểm tra thông tin Vợ / Chồng</span>
                                  </div>
                                  <AudioHelpButton
                                    text={spouseQualityWarnings.join(' ')}
                                    label="Nghe lưu ý"
                                    variant="soft"
                                  />
                                </div>
                                <ul className="list-disc pl-5 space-y-1.5 font-semibold">
                                  {spouseQualityWarnings.map((w, wIdx) => (
                                    <li key={wIdx}>{w}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          MỤC IV: NGƯỜI GIỚI THIỆU (BẮT BUỘC KHI ANC-0) & THÔNG TIN LIÊN HỆ
         ===================================================================== */}
      <section className="overflow-hidden rounded-3xl border-2 border-slate-300 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection('MUC_4')}
          className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3">
            {isStep4Complete ? (
              <CheckCircle2 size={26} className="shrink-0 text-emerald-700" />
            ) : (
              <Clock size={26} className="shrink-0 text-amber-600" />
            )}
            <div>
              <div className="text-[19px] sm:text-[20px] font-black text-slate-900">
                {sectionTitles.m4}
              </div>
              <div className="text-[17px] font-medium text-slate-700">
                {sectionTitles.m4Sub}
              </div>
            </div>
          </div>
          {expandedSections.MUC_4 ? (
            <ChevronUp size={24} className="shrink-0 text-slate-700" />
          ) : (
            <ChevronDown size={24} className="shrink-0 text-slate-700" />
          )}
        </button>

        {expandedSections.MUC_4 && (
          <div className="space-y-4 border-t-2 border-slate-200 p-5 sm:p-6">
            {renderRevisionFeedbackBox('MUC_4')}
            {!isClanSetup && !isSelfClaim && (
              <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 space-y-3.5">
                <div className="text-[18px] font-extrabold text-slate-900">
                  Người giới thiệu trong dòng họ{' '}
                  {requiresReferrer ? (
                    <span className="text-rose-600">* (Bắt buộc)</span>
                  ) : (
                    '(Khuyến khích điền)'
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-[17px] font-bold text-slate-900">
                    Họ và tên người giới thiệu trong họ{' '}
                    {requiresReferrer && <span className="text-rose-600">*</span>}
                  </label>
                  <input
                    type="text"
                    value={state.lineageAnchor.referrerFullName || ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_LINEAGE_ANCHOR',
                        patch: { referrerFullName: e.target.value },
                      })
                    }
                    placeholder="Ví dụ: Ông Nguyễn Văn D (Trưởng chi 2)"
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[17px] font-bold text-slate-900">
                    Số điện thoại người giới thiệu{' '}
                    {requiresReferrer && <span className="text-rose-600">*</span>}
                  </label>
                  <input
                    type="tel"
                    value={state.lineageAnchor.referrerPhone || ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_LINEAGE_ANCHOR',
                        patch: { referrerPhone: e.target.value },
                      })
                    }
                    placeholder="Ví dụ: 0912 345 678"
                    className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[18px] font-bold text-slate-900">
                Số điện thoại liên hệ{' '}
                {isClanSetup && <span className="text-rose-600">*</span>}
              </label>
              <input
                type="tel"
                value={state.spfMember?.phone || ''}
                onChange={(e) =>
                  dispatch({
                    type: 'UPDATE_SPF_MEMBER',
                    patch: { phone: e.target.value },
                  })
                }
                placeholder="Ví dụ: 0912 345 678"
                className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[18px] font-bold text-slate-900">
                Địa chỉ Email liên hệ{' '}
                {isClanSetup && <span className="text-rose-600">*</span>}
              </label>
              <input
                type="email"
                value={state.spfMember?.email || ''}
                onChange={(e) =>
                  dispatch({
                    type: 'UPDATE_SPF_MEMBER',
                    patch: { email: e.target.value },
                  })
                }
                placeholder="Ví dụ: bac.nguyen@gmail.com"
                className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            {state.isAuthenticatedEeu && (
              <div className="pt-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveDraftClick(false)}
                  className="min-h-[54px] w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#1D4ED8] bg-blue-50 px-4 text-[18px] font-extrabold text-[#1E3A8A] transition hover:bg-blue-100 disabled:opacity-50"
                >
                  <Save size={22} />
                  <span>
                    {isSaving ? 'Đang lưu tạm...' : 'Lưu tạm tiến độ khai báo'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          MỤC V: XÁC NHẬN TÀI KHOẢN & LỜI NHẮN GỬI BAN QUẢN TRỊ (TRƯỚC KHI NỘP)
         ===================================================================== */}
      {(() => {
        const isRevisionAuthenticated = Boolean(state.isRevision && state.password);
        const isEeuBypass = Boolean(state.isAuthenticatedEeu || isRevisionAuthenticated);
        const turnstileRequired = import.meta.env.VITE_TURNSTILE_REQUIRED !== 'false';
        const domTurnstileToken =
          typeof document !== 'undefined'
            ? String(
                document.querySelector('input[name="cf-turnstile-response"]')?.value || ''
              ).trim()
            : '';
        const effectiveCaptchaToken =
          captchaZone.getToken?.() || captchaZone.captchaToken || domTurnstileToken;
        const hasVerifiedCaptcha = Boolean(effectiveCaptchaToken);

        const accountMissingReasons = [];
        if (!isEeuBypass) {
          if (!newPassword || newPassword.trim().length < 6) {
            accountMissingReasons.push('Mục V (Tạo mật khẩu đăng nhập từ 6 ký tự trở lên)');
          } else if (newPassword !== confirmPassword) {
            accountMissingReasons.push('Mục V (Mật khẩu nhập lại chưa khớp)');
          }
          if (turnstileRequired && !hasVerifiedCaptcha) {
            accountMissingReasons.push('Mục V (Tích vào ô vuông xác nhận an toàn)');
          }
        }

        const allMissingItems = [...missingChecklist, ...accountMissingReasons];
        const canSubmitNow = !submitting && allMissingItems.length === 0;

        const handleReviewAllInPlace = () => {
          setExpandedSections({
            MUC_1: true,
            MUC_2: true,
            MUC_3: true,
            MUC_4: true,
          });
          setExpandedRelatives({
            CHA: true,
            ME: true,
            ONG: true,
            BA: true,
            VO_CHONG: true,
          });
          window.setTimeout(() => {
            topBoardRef.current?.scrollIntoView?.({
              behavior: 'smooth',
              block: 'start',
            });
          }, 80);
          enqueueMfoAlarm(
            'Hệ thống đã mở toàn bộ các mục từ Mục I đến Mục V. Mời bác đọc rà soát lại thông tin từ đầu trang; nếu cần chỉnh sửa mục nào, bác bấm sửa ngay tại mục đó.',
            { type: 'INFO', code: 'NOP_INPLACE_REVIEW' }
          );
        };

        const handleOpenSubmitConfirm = () => {
          if (!canSubmitNow) {
            enqueueMfoAlarm(
              'Bác vui lòng hoàn thành các mục còn thiếu trước khi nộp hồ sơ: ' +
                allMissingItems.join('; ') +
                '.',
              { kind: 'warn', type: 'WARN', code: 'NOP_MISSING_FIELDS' }
            );
            return;
          }
          setConfirmSubmitOpen(true);
        };

        const handleExecuteFinalSubmit = async () => {
          if (!canSubmitNow) return;
          // [PHASE-2 / CODE-GAP-08] Fail-Closed guard trên FE: mọi khóa bị bút phê trong revisionSectionNotes bắt buộc có giải trình
          if (state.isRevision && state.revisionSectionNotes && typeof state.revisionSectionNotes === 'object') {
            const replies = state.guestSectionReplies || {};
            const missingRawKeys = Object.entries(state.revisionSectionNotes)
              .filter(([, noteVal]) => String(noteVal || '').trim().length > 0)
              .map(([secKey]) => secKey)
              .filter((secKey) => {
                if (String(replies[secKey] || '').trim().length > 0) return false;
                return !Object.keys(replies).some(
                  (rk) =>
                    (rk === secKey || rk.startsWith(`${secKey}__`) || rk.endsWith(`__${secKey}`)) &&
                    String(replies[rk] || '').trim().length > 0
                );
              });
            if (missingRawKeys.length > 0) {
              setConfirmSubmitOpen(false);
              enqueueMfoAlarm(
                'Bác vui lòng nhập đầy đủ giải trình phản hồi theo từng mục cho các bút phê của Ban Quản trị: ' +
                  missingRawKeys.join(', ') +
                  '.',
                { kind: 'warn', type: 'WARN', code: 'GUEST_SECTION_REPLIES_REQUIRED' }
              );
              return;
            }
          }
          setConfirmSubmitOpen(false);
          setSubmitting(true);
          try {
            const spafPayload = buildSpafDraftPayload();
            const effectivePassword = isEeuBypass
              ? state.password || undefined
              : newPassword.trim();

            await submitNopRegistration({
              identifier:
                state.identifier ||
                state.spfMember?.phone ||
                state.spfMember?.email ||
                '',
              password: effectivePassword,
              turnstileToken: isEeuBypass
                ? undefined
                : effectiveCaptchaToken || undefined,
              hp_field: hpField || undefined,
              isNewClan: isClanSetup,
              clanName: state.triage.clanSetupInfo?.clanName || undefined,
              description: state.triage.clanSetupInfo?.description || undefined,
              tenantId: state.triage.targetTenantId || undefined,
              claimed_member_id: isSelfClaim
                ? state.claimTarget.member?.id || undefined
                : undefined,
              draftToken: state.draftToken || undefined,
              isRevision: state.isRevision,
              guest_section_replies: state.guestSectionReplies || {},
              guest_overall_reply: String(state.spfMember?.note || '').trim() || undefined,
              phone: state.spfMember?.phone || undefined,
              email: state.spfMember?.email || undefined,
              full_name: spafPayload.applicant?.full_name || '',
              gender: state.spfMember?.gender || 'NAM',
              birth_year: state.spfMember?.birth_year || undefined,
              birth_month: state.spfMember?.birth_month || undefined,
              birth_day: state.spfMember?.birth_day || undefined,
              is_alive: state.spfMember?.is_alive !== false,
              alias: state.spfMember?.alias || undefined,
              referrer_name: state.lineageAnchor.referrerFullName || undefined,
              referrer_phone: state.lineageAnchor.referrerPhone || undefined,
              agreed_rules: Boolean(
                state.triage.platformTermsConsented ||
                  state.triage.rulesAgreement?.agreed
              ),
              agreed_rules_snapshot:
                state.triage.rulesAgreement?.agreed_rules_snapshot,
              note: String(state.spfMember?.note || '').trim() || undefined,
              registration_profile: {
                ...spafPayload,
                note: String(state.spfMember?.note || '').trim() || null,
                applicant: {
                  ...(spafPayload.applicant || {}),
                  biography: String(state.spfMember?.note || '').trim() || null,
                },
              },
            });

            const finalIdentifier =
              state.identifier ||
              state.spfMember?.phone ||
              state.spfMember?.email ||
              '';
            const finalClanName = isClanSetup
              ? state.triage.clanSetupInfo?.clanName
              : state.triage.targetTenantName;
            const finalFullName = spafPayload.applicant?.full_name || '';

            setSubmittedReceipt({
              identifier: finalIdentifier,
              clanName: finalClanName,
              fullName: finalFullName,
              submittedAt: new Date().toISOString(),
            });
            clearLocalSessionDraft();
            dispatch({ type: 'SET_STAGE', stage: 'SUBMITTED' });
            enqueueMfoAlarm(
              `Xin chúc mừng! Hồ sơ của bác đã nộp thành công. Từ nay trở đi bác sử dụng tài khoản ${
                finalIdentifier || 'đã đăng ký'
              } đã đăng ký và mật khẩu của bác để truy cập vào hệ thống và biết kết quả phê duyệt hồ sơ.`,
              { kind: 'success', type: 'SUCCESS', code: 'NOP_SUBMIT_SUCCESS' }
            );
            window.setTimeout(() => {
              topBoardRef.current?.scrollIntoView?.({
                behavior: 'smooth',
                block: 'start',
              });
            }, 50);
          } catch (err) {
            if (!isEeuBypass) {
              captchaZone.handleExpire?.();
            }
            const respData = err?.response?.data;
            const errMsg =
              (typeof respData?.error === 'string' ? respData.error : respData?.error?.message) ||
              respData?.message ||
              err?.message ||
              'Hệ thống chưa thể gửi hồ sơ lúc này. Bác vui lòng kiểm tra lại kết nối và bấm thử lại.';
            enqueueMfoAlarm(errMsg, {
              type: 'ERROR',
              code: 'NOP_SUBMIT_ERROR',
            });
          } finally {
            setSubmitting(false);
          }
        };

return (
          <>
            <section className="overflow-hidden rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="text-[19px] sm:text-[20px] font-black text-slate-900">
                Mục V. Hoàn tất tài khoản &amp; Lời nhắn gửi Ban Quản trị
              </div>

              {isEeuBypass ? (
                <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 text-[17px] font-bold leading-relaxed text-emerald-950 flex items-start gap-3">
                  <ShieldCheck size={24} className="shrink-0 text-emerald-700 mt-0.5" />
                  <span>
                    Bác đã đăng nhập bằng tài khoản thành viên hiện tại: hệ thống giữ nguyên xác thực và <strong>miễn nhập lại mật khẩu hay mã xác nhận</strong>.
                  </span>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-[#1D4ED8] bg-blue-50/50 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2 text-[18px] font-extrabold text-[#1E3A8A]">
                    <Lock size={22} className="shrink-0" />
                    <span>Tạo mật khẩu đăng nhập &amp; Xác nhận an toàn</span>
                  </div>

                  <div className="hidden" aria-hidden="true">
                    <input
                      type="text"
                      name="hp_field"
                      tabIndex={-1}
                      autoComplete="off"
                      value={hpField}
                      onChange={(e) => setHpField(e.target.value)}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="nop-inline-new-password"
                      className="mb-1.5 block text-[18px] font-bold text-slate-900"
                    >
                      Tạo mật khẩu đăng nhập (ít nhất 6 ký tự){' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="nop-inline-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Nhập mật khẩu để sau này bác đăng nhập xem cây gia phả..."
                        className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white pl-4 pr-28 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-1.5 min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 text-[17px] font-extrabold text-slate-800 hover:bg-slate-200"
                      >
                        {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        <span>{showNewPassword ? 'Ẩn' : 'Hiện'}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="nop-inline-confirm-password"
                      className="mb-1.5 block text-[18px] font-bold text-slate-900"
                    >
                      Nhập lại mật khẩu phía trên{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="nop-inline-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Gõ lại đúng mật khẩu vừa tạo..."
                        className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white pl-4 pr-28 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                        className="absolute right-1.5 min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 text-[17px] font-extrabold text-slate-800 hover:bg-slate-200"
                      >
                        {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        <span>{showConfirmPassword ? 'Ẩn' : 'Hiện'}</span>
                      </button>
                    </div>
                  </div>

                  {turnstileRequired && (
                    <CaptchaAttentionField
                      captchaZone={captchaZone}
                      label="Xác nhận an toàn trước khi nộp hồ sơ"
                      required={true}
                    />
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="nop-inline-note"
                  className="mb-1.5 block text-[18px] font-bold text-slate-900"
                >
                  Lời nhắn gửi Ban Quản trị dòng họ (nếu có)
                </label>
                <textarea
                  id="nop-inline-note"
                  rows={3}
                  value={state.spfMember?.note || ''}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_SPF_MEMBER',
                      patch: { note: e.target.value },
                    })
                  }
                  placeholder="Ví dụ: Cháu là con ông Nguyễn Văn A, đời thứ 8 chi 2, xin được gia nhập sổ gia phả..."
                  className="w-full rounded-xl border-2 border-slate-400 bg-white p-3.5 text-[18px] font-medium text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </section>

            {/* Cụm 2 nút hành động chính: Rà soát tại chỗ + Lưu & Nộp hồ sơ */}
            <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleReviewAllInPlace}
                  className="min-h-[56px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#1D4ED8] bg-blue-50 px-5 text-[18px] font-extrabold text-[#1E3A8A] transition hover:bg-blue-100"
                >
                  <Eye size={22} />
                  <span>Rà soát</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleOpenSubmitConfirm}
                  className={NOP_PRIMARY_CTA_CLASS}
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <Send size={22} />
                    <span>
                      {submitting ? 'Đang nộp hồ sơ...' : 'Lưu & Nộp hồ sơ'}
                    </span>
                  </span>
                </button>
              </div>
            </div>

            {/* Hộp thoại xác nhận chuẩn MfoAlarmOverlay với 2 nút "Nộp" và "Quay lại" */}
            <MfoAlarmOverlay
              host={true}
              open={confirmSubmitOpen}
              hideDefaultClose={true}
              type="WARN"
              code="NOP_CONFIRM_SUBMIT"
              message={
                '1) Nếu bác chắc chắn muốn nộp hồ sơ, xin bấm nút "Nộp".\n2) Nếu bác chưa chắc chắn, xin bấm nút "Quay lại".'
              }
              onClose={() => setConfirmSubmitOpen(false)}
            >
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="min-h-[52px] rounded-2xl border-2 border-slate-400 bg-white px-4 text-base font-black text-slate-900 hover:bg-slate-100"
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleExecuteFinalSubmit}
                  className="min-h-[52px] rounded-2xl bg-emerald-600 px-4 text-base font-black text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting ? 'Đang nộp...' : 'Nộp'}
                </button>
              </div>
            </MfoAlarmOverlay>
          </>
        );
      })()}

      {renderTopBottomNav('bottom')}
    </div>
  );
}
