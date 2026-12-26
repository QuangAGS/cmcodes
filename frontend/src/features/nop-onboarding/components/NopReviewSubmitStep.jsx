/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopReviewSubmitStep.jsx
 * DATETIME   : 2026-12-14T22:15:00+07:00
 * VERSION    : 1.3.0-NOP-V3.1.3-AMEND001
 * DESCRIPTION:
 * - Màn hình rà soát tổng thể (PR3) & Xác nhận tiếp nhận hồ sơ (PR4) triển
 *   khai NOP-AMEND-001 v3.1.3:
 *   + Nhánh (a) EEU đã Login: Miễn xác thực lại danh tính, ẩn khung tạo mật
 *     khẩu / OTP / Turnstile tạo tài khoản.
 *   + Nhánh (c) Tài khoản mới (Guest): Chốt PR3-Gate với Tạo mật khẩu +
 *     Cloudflare Turnstile (CaptchaAttentionField + useCaptchaZone) + Honeypot
 *     hp_field trước khi gọi POST /api/auth/register.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:15:00+07:00: Khởi tạo NopReviewSubmitStep.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:50:00+07:00: Bổ sung thẻ rà soát Dòng họ & Quan hệ (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Hiển thị rà soát chi tiết CTX-01..06 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T22:15:00+07:00: Triển khai PR3-Gate (Turnstile + hp_field + Mật khẩu) cho Nhánh (c) & Miễn xác thực lại cho Nhánh (a) EEU theo NOP-AMEND-001 v3.1.3 (Tuân thủ nghiêm ngặt QX Q1-Q4).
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
  ShieldCheck,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import { speakText } from '../../elder-doctrine/services/tts.service.js';
import CaptchaAttentionField from '../../elder-doctrine/components/CaptchaAttentionField.jsx';
import useCaptchaZone from '../../elder-doctrine/hooks/useCaptchaZone.js';
import PersistentMessageBanner from '../../../components/common/PersistentMessageBanner.jsx';
import {
  useNopOnboarding,
  clearLocalSessionDraft,
} from '../store/nopOnboardingStore.js';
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
  NOP_LOCKED_REASON_CLASS,
} from '../constants/nopDesignTokens.js';

export default function NopReviewSubmitStep({
  onBackToFtbd,
  onExit,
  onGoHome,
}) {
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const { buildSpafDraftPayload } = useNopDraft();

  const captchaZone = useCaptchaZone({
    zoneId: 'nop-pr3-gate-captcha',
    nextZone: 'submit',
    debugName: 'NOP_PR3_GATE',
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [isReadingBack, setIsReadingBack] = useState(false);
  const [newPassword, setNewPassword] = useState(state.password || '');
  const [confirmPassword, setConfirmPassword] = useState(state.password || '');
  const [hpField, setHpField] = useState('');

  const isClanSetup = derivedTriage.contextCode === 'CTX-05';
  const isSelfClaim = derivedTriage.mode === 'SELF_CLAIM';
  const isSubmitted = state.stage === 'SUBMITTED';
  const isRevisionAuthenticated = Boolean(state.isRevision && state.password);
  const isEeuBypass = Boolean(state.isAuthenticatedEeu || isRevisionAuthenticated);

  const turnstileRequired = import.meta.env.VITE_TURNSTILE_REQUIRED !== 'false';
  const hasVerifiedCaptcha = Boolean(captchaZone.captchaToken);

  const pr3GateMissingReason = useMemo(() => {
    if (isEeuBypass) return '';
    if (!newPassword || newPassword.trim().length < 6) {
      return 'Bác vui lòng tạo mật khẩu đăng nhập từ 6 ký tự trở lên';
    }
    if (newPassword !== confirmPassword) {
      return 'Mật khẩu nhập lại chưa khớp với mật khẩu phía trên';
    }
    if (turnstileRequired && !hasVerifiedCaptcha) {
      return 'Bác vui lòng bấm vào ô vuông xác nhận an toàn (hiển thị dấu tích màu xanh)';
    }
    return '';
  }, [
    isEeuBypass,
    newPassword,
    confirmPassword,
    turnstileRequired,
    hasVerifiedCaptcha,
  ]);

  const canSubmit = !submitting && !pr3GateMissingReason;

  const targetClanName = isClanSetup
    ? state.triage.clanSetupInfo?.clanName
    : state.triage.targetTenantName;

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
        `Lưu ý kiểm tra giới tính: Người khai báo và Vợ/Chồng (${spName}) đang cùng là giới tính ${genderText}. Nếu đúng thực tế gia đình thì bác giữ nguyên; nếu chọn nhầm, bác có thể bấm Quay lại để sửa.`
      );
    }

    const selfIsClan =
      state.spfMember?.is_clan === true ||
      (state.spfMember?.is_clan !== false && state.triage?.clanRelation === 'noi');
    const spouseIsClan = spMember.is_clan === true;

    if (selfIsClan && spouseIsClan) {
      warnings.push(
        `Lưu ý kiểm tra huyết thống Nội tộc: Cả người khai báo và Vợ/Chồng (${spName}) đều đang được đánh dấu là Nội tộc. Nếu đúng thực tế thì bác giữ nguyên; nếu Vợ/Chồng là dâu/rể họ khác vào, bác có thể bấm Quay lại để sửa thành Ngoại tộc.`
      );
    }

    return warnings;
  }, [state.relativesByRole, state.spfMember, state.triage]);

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
          parts.push(item.title + ': Không biết.');
        } else if (rel?.member?.full_name) {
          parts.push(item.title + ': ' + rel.member.full_name + '.');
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
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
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
        turnstileToken: isEeuBypass ? undefined : captchaZone.captchaToken || undefined,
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

      clearLocalSessionDraft();
      dispatch({ type: 'SET_STAGE', stage: 'SUBMITTED' });
    } catch (err) {
      if (!isEeuBypass) {
        captchaZone.handleExpire?.();
      }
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
          <p className="text-[18px] leading-relaxed text-slate-800">
            Xin chúc mừng! Hồ sơ của bác đã nộp thành công. Từ nay trở đi bác sử dụng tài khoản{' '}
            <strong className="font-black text-[#1E3A8A]">
              {state.identifier || state.spfMember?.phone || state.spfMember?.email || 'đã đăng ký'}
            </strong>{' '}
            đã đăng ký và mật khẩu của bác để truy cập vào hệ thống và biết kết quả phê duyệt hồ sơ.
          </p>

          {!isEeuBypass && (
            <div className="rounded-2xl border-2 border-[#1D4ED8] bg-blue-50 p-4 sm:p-5 text-left text-[18px] font-bold leading-relaxed text-[#1E3A8A]">
              Bác đã có tài khoản đăng nhập vào hệ thống với mật khẩu của bác đã khai báo. Từ nay trở đi, Bác sử dụng tài khoản đó để theo dõi kết quả xử lý hồ sơ!
            </div>
          )}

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

      {/* Mục III */}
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
                <div key={item.role} className="space-y-2.5">
                  <SamfSpafWrapper
                    title={item.title}
                    mode="review"
                    required={false}
                    showExtendedSection={true}
                    allowUnknown={true}
                    isUnknown={Boolean(rel?.is_unknown)}
                    value={rel?.member}
                  />
                  {item.role === 'VO_CHONG' && spouseQualityWarnings.length > 0 && (
                    <div
                      role="status"
                      className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-[17px] leading-relaxed text-amber-950 space-y-1.5"
                    >
                      <div className="flex items-center gap-2 font-extrabold text-amber-900">
                        <AlertTriangle size={22} className="shrink-0 text-amber-700" />
                        <span>Lưu ý kiểm tra quan hệ Vợ / Chồng trước khi gửi</span>
                      </div>
                      <ul className="list-disc pl-5 space-y-1 font-semibold">
                        {spouseQualityWarnings.map((w, wIdx) => (
                          <li key={wIdx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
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

      {/* Card riêng: Lời nhắn cho Ban Quản trị dòng họ để trình phê duyệt */}
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <label
          htmlFor="nop-applicant-admin-note"
          className="block text-[19px] sm:text-[20px] font-extrabold text-slate-900"
        >
          Lời nhắn gửi Ban Quản trị dòng họ để trình phê duyệt (không bắt buộc)
        </label>
        <p className="text-[17px] leading-relaxed text-slate-700">
          Bác có thể ghi thêm đôi lời giới thiệu về gia đình, chi phái hoặc mốc gia phả để Ban Quản trị thuận tiện đối chiếu và phê duyệt nhanh hơn:
        </p>
        <textarea
          id="nop-applicant-admin-note"
          rows={3}
          value={state.spfMember?.note || ''}
          onChange={(e) =>
            dispatch({
              type: 'UPDATE_SPF_MEMBER',
              patch: { note: e.target.value },
            })
          }
          placeholder="Ví dụ: Kính gửi Ban Quản trị dòng họ, tôi là con thứ hai của ông Đỗ Trọng Nghê (Chi 2), xin đăng ký bổ sung thông tin gia đình vào sổ họ..."
          className="w-full rounded-2xl border-2 border-slate-400 bg-white p-4 text-[18px] leading-relaxed text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
        />
      </div>

      {/* CHỐT XÁC THỰC PR3-GATE (Nhánh c) vs MIỄN XÁC THỰC LẠI (Nhánh a EEU) */}
      {isEeuBypass ? (
        <div className="rounded-3xl border-2 border-emerald-500 bg-emerald-50 p-5 sm:p-6 shadow-sm space-y-2 text-emerald-950">
          <div className="flex items-center gap-2.5 text-[19px] font-extrabold">
            <ShieldCheck size={26} className="text-emerald-700 shrink-0" />
            <span>
              {isRevisionAuthenticated
                ? 'Đã xác thực tài khoản nộp bổ sung hồ sơ'
                : 'Đã xác thực danh tính qua tài khoản thành viên hiện tại'}
            </span>
          </div>
          <p className="text-[17px] leading-relaxed">
            {isRevisionAuthenticated
              ? 'Hệ thống giữ nguyên mật khẩu đăng nhập hiện tại của bác. Bác có thể bấm gửi lại hồ sơ bổ sung ngay bên dưới.'
              : 'Hệ thống miễn xác thực lại danh tính và bỏ qua bước tạo mật khẩu / mã xác nhận OTP. Bác có thể bấm gửi hồ sơ xét duyệt ngay bên dưới.'}
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border-2 border-[#1D4ED8] bg-blue-50/70 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 text-[19px] sm:text-[20px] font-extrabold text-[#1E3A8A]">
            <Lock size={24} className="shrink-0" />
            <span>Bước xác nhận bảo mật &amp; Tạo mật khẩu đăng nhập</span>
          </div>

          <p className="text-[17px] leading-relaxed text-slate-800">
            Bác đặt mật khẩu để dùng cho những lần đăng nhập sau và tích vào ô xác nhận an toàn bên dưới trước khi gửi hồ sơ:
          </p>

          {/* Trường bẫy chống bot Honeypot */}
          <input
            type="text"
            name="hp_field"
            value={hpField}
            onChange={(e) => setHpField(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="sr-only"
          />

          <div>
            <label className="mb-1.5 block text-[18px] font-bold text-slate-900">
              Tạo mật khẩu đăng nhập mới (tối thiểu 6 ký tự){' '}
              <span className="text-rose-600">*</span>
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nhập mật khẩu của bác..."
              className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[18px] font-bold text-slate-900">
              Nhập lại mật khẩu đăng nhập{' '}
              <span className="text-rose-600">*</span>
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Gõ lại đúng mật khẩu vừa nhập..."
              className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          {turnstileRequired && (
            <div className="pt-1">
              <CaptchaAttentionField
                captchaZone={captchaZone}
                fieldKey="nop-pr3-captcha"
                elderAssistMode={true}
                helperText="Bác hãy bấm vào ô vuông bên dưới. Khi thấy dấu tích màu xanh là đã xác nhận an toàn xong."
              />
            </div>
          )}
        </div>
      )}

      {/* Nút gửi duyệt chính thức */}
      <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <button
          type="button"
          disabled={!canSubmit}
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

        {pr3GateMissingReason && (
          <p className={NOP_LOCKED_REASON_CLASS}>
            Nút gửi hồ sơ đang tạm khóa: {pr3GateMissingReason}.
          </p>
        )}
      </div>

      {renderTopBottomNav('bottom')}
    </div>
  );
}
