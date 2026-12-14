/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopReviewSubmitStep.jsx
 * DATETIME   : 2026-12-14T12:20:00+07:00
 * VERSION    : 1.0.1-NOP-V3.1-SLICE4
 * DESCRIPTION:
 * - Màn hình rà soát tổng thể (PR3) & Xác nhận tiếp nhận hồ sơ (PR4):
 *   + Tích hợp nút 'Nghe lại chi tiết kết quả đã nhập' (TTS tiếng Việt chậm).
 *   + Tái sử dụng SamfSpafWrapper ở chế độ mode='review' để kiểm tra chi tiết.
 *   + Nút hành động chính gửi hồ sơ qua submitNopRegistration().
 *   + Cặp nút điều hướng '← Quay lại' & '✕ Thoát' ở đầu và cuối màn hình.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:15:00+07:00: Khởi tạo NopReviewSubmitStep.jsx cho NOP v3.1.0 Slice 4 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T12:20:00+07:00: Chuẩn hóa nối chuỗi readBackSpeechText tránh rủi ro mất ngoặc mở khi copy Markdown (Tuân thủ nghiêm ngặt QX Q1-Q4).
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
  mapNopErrorToNaturalText,
} from '../constants/nopTerminology.js';
import {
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
  const isSubmitted = state.stage === 'SUBMITTED';

  const readBackSpeechText = useMemo(() => {
    const m = state.spfMember || {};
    const targetName = isClanSetup
      ? state.triage.clanSetupInfo?.clanName
      : state.triage.targetTenantName;

    const parts = [
      'Bác đang rà soát hồ sơ ' + derivedTriage.naturalTitle + '.',
      targetName ? 'Dòng họ: ' + targetName + '.' : '',
      'Họ và tên: ' + (m.full_name || 'chưa nhập') + '.',
      m.birth_year ? 'Năm sinh: ' + m.birth_year + '.' : '',
      m.phone ? 'Số điện thoại: ' + m.phone + '.' : '',
      m.email ? 'Email: ' + m.email + '.' : '',
    ];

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

    parts.push(
      'Nếu thông tin đã chính xác, bác bấm nút Gửi hồ sơ để Ban Quản trị xét duyệt.'
    );
    return parts.filter(Boolean).join(' ');
  }, [state, derivedTriage, isClanSetup]);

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
        draftToken: state.draftToken || undefined,
        isRevision: state.isRevision,
        phone: state.spfMember?.phone || undefined,
        email: state.spfMember?.email || undefined,
        full_name: state.spfMember?.full_name || '',
        gender: state.spfMember?.gender || 'NAM',
        birth_year: state.spfMember?.birth_year || undefined,
        birth_month: state.spfMember?.birth_month || undefined,
        birth_day: state.spfMember?.birth_day || undefined,
        is_alive: state.spfMember?.is_alive !== false,
        alias: state.spfMember?.alias || undefined,
        agreed_rules: state.triage.rulesAgreement?.agreed,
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
      <div className="mx-auto max-w-2xl space-y-6 py-6">
        <div className="rounded-3xl border-2 border-emerald-500 bg-white p-6 sm:p-8 text-center shadow-sm space-y-4">
          <CheckCircle2 size={56} className="mx-auto text-emerald-600" />
          <h1 className="text-2xl font-black text-slate-900">
            Đã gửi hồ sơ thành công!
          </h1>
          <p className="text-base leading-relaxed text-slate-700">
            Hồ sơ của bác đã được chuyển tới Ban Quản trị dòng họ để xem xét phê duyệt. Khi có kết quả, hệ thống sẽ báo tin qua số điện thoại hoặc email bác đã đăng ký.
          </p>

          <div className="pt-3">
            <button
              type="button"
              onClick={onGoHome || onExit}
              className={NOP_PRIMARY_CTA_CLASS}
            >
              <span className="inline-flex items-center justify-center gap-2">
                <Home size={20} />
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
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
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

      {/* Header & Nút Nghe lại chi tiết kết quả đã nhập */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <span className="inline-block rounded-full bg-emerald-100 px-3.5 py-1 text-sm font-extrabold text-emerald-900">
          Bước cuối: Rà soát trước khi gửi
        </span>

        <h1 className="text-2xl font-black text-slate-900">
          Kiểm tra lại toàn bộ thông tin đã nhập
        </h1>

        <button
          type="button"
          onClick={handleReadBack}
          className="min-h-[50px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-base font-extrabold text-amber-950 transition hover:bg-amber-100"
        >
          <Volume2
            size={22}
            className={isReadingBack ? 'animate-pulse text-amber-700' : 'text-amber-700'}
          />
          <span>Nghe lại chi tiết kết quả đã nhập</span>
        </button>
      </div>

      {/* Bảng rà soát thông tin bản thân */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900">
          Mục I.1. Thông tin cá nhân của bác
        </h2>
        <SamfSpafWrapper
          title="Hồ sơ cá nhân"
          mode="review"
          required={true}
          showExtendedSection={true}
          value={state.spfMember}
        />
      </div>

      {/* Bảng rà soát 5 thân nhân trung tính */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900">
          Mục I.2. Thông tin người thân trong gia đình
        </h2>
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

      {/* Nút gửi duyệt chính thức */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <button
          type="button"
          disabled={submitting}
          onClick={handleConfirmAndSubmit}
          className={NOP_PRIMARY_CTA_CLASS}
        >
          <span className="inline-flex items-center justify-center gap-2">
            <Send size={20} />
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
