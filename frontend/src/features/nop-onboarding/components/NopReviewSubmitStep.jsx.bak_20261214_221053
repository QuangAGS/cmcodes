/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopReviewSubmitStep.jsx
 * DATETIME   : 2026-12-14T17:45:00+07:00
 * VERSION    : 1.2.0-NOP-V3.1-CTX01-06
 * DESCRIPTION:
 * - Màn hình rà soát tổng thể (PR3) & Xác nhận tiếp nhận hồ sơ (PR4) đồng bộ
 *   đầy đủ 6 ngữ cảnh CTX-01..06 (dòng họ đích, thành viên nhận hồ sơ CTX-02,
 *   3 câu hỏi xác minh gia mật, người giới thiệu, 5 thân nhân trung tính).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:15:00+07:00: Khởi tạo NopReviewSubmitStep.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:50:00+07:00: Bổ sung thẻ rà soát Dòng họ & Quan hệ (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Hiển thị rà soát chi tiết CTX-01..06 (SELF_CLAIM / ANCHOR / REFERRER / CLAN_SETUP) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  X,
  Volume2,
  CheckCircle2,
  Send,
  Home,
} from 'lucide-react';
import { speakText } from '../../elder-doctrine/services/tts.service.js';
import PersistentMessageBanner from '../../../components/common/PersistentMessageBanner.jsx';
import { useNopOnboarding } from '../store/nopOnboardingStore.js';
import { useNopDraft } from '../hooks/useNopDraft.js';
import { submitNopRegistration } from '../api/nopApi.js';
import SamfSpafWrapper from './SamfSpafWrapper.jsx';
import {
  NEUTRAL_RELATIVE_ITEMS,
  ANCHOR_LEVEL_OPTIONS,
  mapNopErrorToNaturalText,
} from '../constants/nopTerminology.js';
import {
  NOP_SHELL_CONTAINER_CLASS,
  NOP_PRIMARY_CTA_CLASS,
  NOP_SECONDARY_BTN_CLASS,
  NOP_EXIT_BTN_CLASS,
} from '../constants/nopDesignTokens.js';

export default function NopReviewSubmitStep({
  onBackToFtbd,
  onExit,
  onGoHome,
}) {
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const { buildSpafDraftPayload } = useNopDraft();

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [isReadingBack, setIsReadingBack] = useState(false);

  const isClanSetup = derivedTriage.contextCode === 'CTX-05';
  const isSelfClaim = derivedTriage.mode === 'SELF_CLAIM';
  const isSubmitted = state.stage === 'SUBMITTED';

  const targetClanName = isClanSetup
    ? state.triage.clanSetupInfo?.clanName
    : state.triage.targetTenantName;

  const anchorLabel = useMemo(() => {
    const found = ANCHOR_LEVEL_OPTIONS.find(
      (a) => a.code === state.lineageAnchor.anchorLevel
    );
    return found ? found.label : '';
  }, [state.lineageAnchor.anchorLevel]);

  const readBackSpeechText = useMemo(() => {
    const m = state.spfMember || {};
    const parts = [
      'Bác đang rà soát hồ sơ ' + derivedTriage.naturalTitle + '.',
      targetClanName ? 'Dòng họ: ' + targetClanName + '.' : '',
      derivedTriage.relationLabel
        ? 'Quan hệ: ' + derivedTriage.relationLabel + '.'
        : '',
      isSelfClaim && state.claimTarget.member?.full_name
        ? 'Hồ sơ nhận lại trên cây: ' + state.claimTarget.member.full_name + '.'
        : '',
      'Họ và tên: ' + (m.full_name || 'chưa nhập') + '.',
      m.birth_year ? 'Năm sinh: ' + m.birth_year + '.' : '',
      m.phone ? 'Số điện thoại: ' + m.phone + '.' : '',
      m.email ? 'Email: ' + m.email + '.' : '',
    ];

    if (!isSelfClaim) {
      for (const item of NEUTRAL_RELATIVE_ITEMS) {
        const rel = state.relativesByRole[item.role];
        if (rel?.is_unknown) {
          const unknownLine = item.title + ': Không biết.';
          parts.push(unknownLine);
        } else if (rel?.member?.full_name) {
          const knownLine = item.title + ': ' + rel.member.full_name + '.';
          parts.push(knownLine);
        }
      }
    }

    parts.push(
      'Nếu thông tin đã chính xác, bác bấm nút Xác nhận và Gửi hồ sơ duyệt.'
    );
    return parts.filter(Boolean).join(' ');
  }, [state, derivedTriage, targetClanName, isSelfClaim]);

  const handleReadBack = () => {
    setIsReadingBack(true);
    if (typeof speakText === 'function') {
      speakText(readBackSpeechText);
    }
    window.setTimeout(() => setIsReadingBack(false), 2500);
  };

  const handleConfirmAndSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const spafPayload = buildSpafDraftPayload();
      await submitNopRegistration({
        identifier:
          state.identifier ||
          state.spfMember?.phone ||
          state.spfMember?.email ||
          '',
        password: state.password || undefined,
        isNewClan: isClanSetup,
        clanName: state.triage.clanSetupInfo?.clanName || undefined,
        description: state.triage.clanSetupInfo?.description || undefined,
        tenantId: state.triage.targetTenantId || undefined,
        claimed_member_id: isSelfClaim
          ? state.claimTarget.member?.id || undefined
          : undefined,
        draftToken: state.draftToken || undefined,
        isRevision: state.isRevision,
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
        agreed_rules_snapshot: state.triage.rulesAgreement?.agreed_rules_snapshot,
        registration_profile: spafPayload,
      });

      dispatch({ type: 'SET_STAGE', stage: 'SUBMITTED' });
    } catch (err) {
      setSubmitError(mapNopErrorToNaturalText(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="mx-auto max-w-[460px] md:max-w-[780px] space-y-6 py-6">
        <div className="rounded-3xl border-2 border-emerald-500 bg-white p-6 sm:p-8 text-center shadow-sm space-y-4">
          <CheckCircle2 size={60} className="mx-auto text-emerald-600" />
          <h1 className="text-[24px] font-black text-slate-900">
            Đã gửi hồ sơ thành công!
          </h1>
          <p className="text-[18px] leading-relaxed text-slate-700">
            Hồ sơ của bác đã được chuyển tới Ban Quản trị dòng họ để xem xét phê duyệt. Khi có kết quả, hệ thống sẽ báo tin qua số điện thoại hoặc email bác đã đăng ký.
          </p>

          <div className="pt-3">
            <button
              type="button"
              onClick={onGoHome || onExit}
              className={NOP_PRIMARY_CTA_CLASS}
            >
              <span className="inline-flex items-center justify-center gap-2">
                <Home size={22} />
                <span>Về trang chủ</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderTopBottomNav = (position) => (
    <div
      data-nav-position={position}
      className="flex items-center justify-between gap-3 py-2"
    >
      <button
        type="button"
        onClick={onBackToFtbd}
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

  return (
    <div className={NOP_SHELL_CONTAINER_CLASS}>
      {renderTopBottomNav('top')}

      {submitError && (
        <PersistentMessageBanner
          type="error"
          mode="inline"
          title={submitError.title}
          message={submitError.message}
          onClose={() => setSubmitError(null)}
        />
      )}

      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <span className="inline-block rounded-full bg-emerald-100 px-4 py-1.5 text-[17px] font-extrabold text-emerald-900">
          Bước cuối: Rà soát trước khi gửi
        </span>

        <h1 className="text-[22px] sm:text-[24px] font-black text-slate-900">
          Kiểm tra lại toàn bộ thông tin đã nhập
        </h1>

        <button
          type="button"
          onClick={handleReadBack}
          className="min-h-[54px] w-full inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-[18px] font-extrabold text-amber-950 transition hover:bg-amber-100"
        >
          <Volume2
            size={24}
            className={
              isReadingBack ? 'animate-pulse text-amber-700' : 'text-amber-700'
            }
          />
          <span>Nghe lại chi tiết kết quả đã nhập</span>
        </button>
      </div>

      {/* Mục I: Dòng họ đích & Ngữ cảnh */}
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-2.5">
        <h2 className="text-[19px] sm:text-[20px] font-extrabold text-slate-900">
          Mục I. Dòng họ &amp; Hình thức tham gia
        </h2>
        <p className="text-[18px] text-slate-800">
          <strong>Hình thức:</strong> {derivedTriage.naturalTitle}
        </p>
        <p className="text-[18px] text-slate-800">
          <strong>Dòng họ:</strong> {targetClanName || 'Chưa chọn'}
        </p>
        {derivedTriage.relationLabel && (
          <p className="text-[18px] text-slate-800">
            <strong>Quan hệ:</strong> {derivedTriage.relationLabel}
          </p>
        )}
        {isSelfClaim && state.claimTarget.member?.full_name && (
          <p className="text-[18px] text-emerald-900">
            <strong>Hồ sơ nhận lại trên cây:</strong>{' '}
            {state.claimTarget.member.full_name}
            {state.claimTarget.member.generation != null
              ? ` (Đời ${state.claimTarget.member.generation})`
              : ''}
          </p>
        )}
        {isClanSetup && state.triage.clanSetupInfo?.founderAncestorName && (
          <p className="text-[18px] text-slate-800">
            <strong>Thủy tổ đời 1:</strong>{' '}
            {state.triage.clanSetupInfo.founderAncestorName}
          </p>
        )}
      </div>

      {/* Mục II: Bảng rà soát thông tin bản thân */}
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-[19px] sm:text-[20px] font-extrabold text-slate-900">
          Mục II. Thông tin cá nhân
        </h2>
        <SamfSpafWrapper
          title="Hồ sơ cá nhân"
          mode="review"
          required={true}
          showExtendedSection={true}
          value={state.spfMember}
        />
      </div>

      {/* Mục III: Xác minh gia đình (CTX-02) hoặc Tiền nhân & Cách nối cây */}
      {isSelfClaim ? (
        <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-2.5">
          <h2 className="text-[19px] sm:text-[20px] font-extrabold text-slate-900">
            Mục III. Thông tin xác minh gia đình
          </h2>
          <p className="text-[18px] text-slate-800">
            <strong>Họ tên Cha:</strong>{' '}
            {state.claimTarget.securityAnswers.father_name_answer}
          </p>
          <p className="text-[18px] text-slate-800">
            <strong>Họ tên Mẹ:</strong>{' '}
            {state.claimTarget.securityAnswers.mother_name_answer}
          </p>
          <p className="text-[18px] text-slate-800">
            <strong>Chi / Năm sinh:</strong>{' '}
            {state.claimTarget.securityAnswers.birth_or_branch_answer}
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <h2 className="text-[19px] sm:text-[20px] font-extrabold text-slate-900">
            Mục III. Tiền nhân &amp; Cách nối cây gia phả
          </h2>
          {!isClanSetup && anchorLabel && (
            <p className="text-[18px] text-[#1E3A8A]">
              <strong>Cách nối cây:</strong> {anchorLabel}
            </p>
          )}
          <div className="space-y-4">
            {NEUTRAL_RELATIVE_ITEMS.map((item) => {
              const rel = state.relativesByRole[item.role];
              return (
                <SamfSpafWrapper
                  key={item.role}
                  title={item.title}
                  mode="review"
                  required={false}
                  showExtendedSection={false}
                  allowUnknown={true}
                  isUnknown={Boolean(rel?.is_unknown)}
                  value={rel?.member}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Mục IV: Người giới thiệu (nếu có) */}
      {state.lineageAnchor.referrerFullName && (
        <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-2">
          <h2 className="text-[19px] sm:text-[20px] font-extrabold text-slate-900">
            Mục IV. Người giới thiệu trong dòng họ
          </h2>
          <p className="text-[18px] text-slate-800">
            <strong>Họ tên:</strong> {state.lineageAnchor.referrerFullName}
          </p>
          <p className="text-[18px] text-slate-800">
            <strong>Số điện thoại:</strong> {state.lineageAnchor.referrerPhone}
          </p>
        </div>
      )}

      {/* Nút gửi duyệt chính thức */}
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <button
          type="button"
          disabled={submitting}
          onClick={handleConfirmAndSubmit}
          className={NOP_PRIMARY_CTA_CLASS}
        >
          <span className="inline-flex items-center justify-center gap-2">
            <Send size={22} />
            <span>
              {submitting ? 'Đang gửi hồ sơ...' : 'Xác nhận & Gửi hồ sơ duyệt'}
            </span>
          </span>
        </button>
      </div>

      {renderTopBottomNav('bottom')}
    </div>
  );
}
