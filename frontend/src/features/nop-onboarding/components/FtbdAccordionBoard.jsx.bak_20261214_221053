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
 * - 2026-12-14T12:15:00+07:00: Khởi tạo FtbdAccordionBoard.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:50:00+07:00: Bổ sung Mục I (NopClanSearchPicker) & nâng cỡ chữ >= 17px (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Rẽ nhánh đầy đủ 6 ngữ cảnh CTX-01..06 trên FTBD (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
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
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import PersistentMessageBanner from '../../../components/common/PersistentMessageBanner.jsx';
import { useNopOnboarding } from '../store/nopOnboardingStore.js';
import { useNopDraft } from '../hooks/useNopDraft.js';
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
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const {
    isSaving,
    draftVersion,
    versionConflict,
    saveDraft,
    dismissVersionConflict,
  } = useNopDraft();

  const [expandedSections, setExpandedSections] = useState({
    MUC_1: true,
    MUC_2: true,
    MUC_3: true,
    MUC_4: true,
  });
  const [bannerState, setBannerState] = useState(null);

  const toggleSection = (key) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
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

  return (
    <div className={NOP_SHELL_CONTAINER_CLASS}>
      {renderTopBottomNav('top')}

      {bannerState && (
        <PersistentMessageBanner
          type={bannerState.type}
          mode={bannerState.mode}
          title={bannerState.title}
          message={bannerState.message}
          onClose={() => setBannerState(null)}
        />
      )}

      {/* Bút phê Ban Quản trị khi hồ sơ ở trạng thái NEEDS_REVISION (CTX-06) */}
      {isRevisionCtx && (
        <div className="rounded-3xl border-2 border-[#D97706] bg-amber-50 p-5 shadow-sm space-y-2">
          <div className="flex items-start gap-3">
            <FileWarning size={26} className="mt-0.5 shrink-0 text-amber-800" />
            <div className="space-y-1">
              <h2 className="text-[19px] font-extrabold text-amber-950">
                Góp ý bổ sung từ Ban Quản trị dòng họ
              </h2>
              <p className="text-[17px] leading-relaxed text-amber-950">
                {state.reviewNote ||
                  'Ban Quản trị đề nghị bác kiểm tra và bổ sung đầy đủ thông tin nhân thân, tiền nhân bên dưới rồi gửi lại hồ sơ.'}
              </p>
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

      {/* Header tổng quan FTBD */}
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-blue-100 px-4 py-1.5 text-[17px] font-extrabold text-[#1E3A8A]">
            {derivedTriage.naturalTitle}
          </span>
          <AudioHelpButton
            text="Đây là danh sách các mục công việc xếp theo từng hàng dọc. Bác chạm vào từng mục để mở rộng và điền thông tin."
            label="Nghe hướng dẫn"
            variant="soft"
          />
        </div>

        <h1 className="text-[22px] sm:text-[24px] font-black leading-tight text-slate-900">
          Danh sách các mục cần thực hiện
        </h1>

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

      {/* =====================================================================
          MỤC I: CHỌN DÒNG HỌ / TÌM HỒ SƠ SẴN / KHAI HỘ / KHỞI TẠO DÒNG HỌ MỚI
         ===================================================================== */}
      <section className="overflow-hidden rounded-3xl border-2 border-slate-300 bg-white shadow-sm">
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
                <NopClanSearchPicker
                  selectedTenant={selectedTenantObj}
                  onSelectTenant={(tenant) => {
                    dispatch({
                      type: 'UPDATE_TRIAGE',
                      patch: {
                        targetTenantId: String(tenant.id),
                        targetTenantName: tenant.name || '',
                      },
                    });
                    dispatch({
                      type: 'UPDATE_CLAIM_TARGET',
                      patch: { member: null },
                    });
                  }}
                  onClearTenant={() => {
                    dispatch({
                      type: 'UPDATE_TRIAGE',
                      patch: {
                        targetTenantId: '',
                        targetTenantName: '',
                      },
                    });
                    dispatch({
                      type: 'UPDATE_CLAIM_TARGET',
                      patch: { member: null },
                    });
                  }}
                />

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
          <div className="border-t-2 border-slate-200 p-5 sm:p-6">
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

                {!isClanSetup && (
                  <div className="space-y-3">
                    <label className="block text-[18px] font-extrabold text-slate-900">
                      Cách nối vị trí trên cây gia phả{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="space-y-2.5">
                      {ANCHOR_LEVEL_OPTIONS.map((opt) => {
                        const active =
                          state.lineageAnchor.anchorLevel === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() =>
                              dispatch({
                                type: 'UPDATE_LINEAGE_ANCHOR',
                                patch: { anchorLevel: opt.code },
                              })
                            }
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
                  </div>
                )}

                <div className="space-y-4 pt-2">
                  <p className="text-[17px] leading-relaxed text-slate-700">
                    Khai báo thông tin <strong>Cha, Mẹ, Ông, Bà, Vợ / Chồng</strong> giúp Ban Quản trị đối chiếu đúng vị trí trên cây gia phả. Nếu không nhớ, bác bấm nút <strong>Không biết</strong>.
                  </p>

                  {NEUTRAL_RELATIVE_ITEMS.map((item, idx) => {
                    const relState = state.relativesByRole[item.role];
                    const relFieldKey = 'muc_iii_' + item.role.toLowerCase();
                    const isRequiredFatherInSetup =
                      isClanSetup && item.role === 'CHA';
                    return (
                      <div
                        key={item.role}
                        className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="mb-2 text-[17px] font-extrabold text-[#1E3A8A]">
                          Mục III.{idx + 1}{' '}
                          {isRequiredFatherInSetup ? '(Bắt buộc)' : ''}
                        </div>
                        <SamfSpafWrapper
                          title={item.title}
                          subtitle="Hỗ trợ nhập năm sinh Con giáp hoặc ngày giỗ Âm lịch"
                          fieldKey={relFieldKey}
                          mode="edit"
                          required={isRequiredFatherInSetup}
                          requiredFields={['full_name']}
                          showExtendedSection={false}
                          allowUnknown={true}
                          isUnknown={Boolean(relState?.is_unknown)}
                          onToggleUnknown={(nextUnknown) =>
                            dispatch({
                              type: 'UPDATE_RELATIVE',
                              role: item.role,
                              isUnknown: nextUnknown,
                            })
                          }
                          value={relState?.member}
                          onChange={(updatedRelMember) =>
                            dispatch({
                              type: 'UPDATE_RELATIVE',
                              role: item.role,
                              memberPatch: updatedRelMember,
                            })
                          }
                        />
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
          </div>
        )}
      </section>

      {/* Nút hành động chính luôn hiển thị; khóa + giải thích >= 17px bên dưới khi thiếu thông tin */}
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <button
          type="button"
          disabled={!canProceedReview}
          onClick={() => {
            if (!canProceedReview) return;
            dispatch({ type: 'SET_STAGE', stage: 'REVIEW' });
            onProceedToReview?.();
          }}
          className={NOP_PRIMARY_CTA_CLASS}
        >
          ✓ Lưu &amp; Sang việc tiếp theo →
        </button>

        {!canProceedReview && (
          <p className={NOP_LOCKED_REASON_CLASS}>
            Nút tiếp tục đang tạm khóa vì bác chưa hoàn thành:{' '}
            {missingChecklist.join('; ')}.
          </p>
        )}
      </div>

      {renderTopBottomNav('bottom')}
    </div>
  );
}
