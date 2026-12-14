/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/PreNopTriageWizard.jsx
 * DATETIME   : 2026-12-14T15:50:00+07:00
 * VERSION    : 1.3.0-NOP-V3.1-SMOKEBUG1-FIX
 * DESCRIPTION:
 * - Wizard Pre-NOP Triage chuẩn nguyên văn NOP-UXD-001 Prototype v2.2 &
 *   thang cỡ chữ Elder-First (>= 17px-24px cho mọi nhãn, nút bấm & nội dung).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo PreNopTriageWizard.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:30:00+07:00: Đồng bộ 100% nguyên văn Câu 0 -> Câu n theo Prototype v2.2 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:50:00+07:00: Nâng toàn bộ cỡ chữ lên chuẩn Elder-First >= 17px-24px (Smoke-Bug1 Fix) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import { useNopOnboarding } from '../store/nopOnboardingStore.js';
import {
  PRE_NOP_Q0_QUESTION,
  PRE_NOP_Q0_CHANNEL_OPTIONS,
  PRE_NOP_Q1_QUESTION,
  PRE_NOP_Q1_PURPOSE_OPTIONS,
  PRE_NOP_Q1_PROXY_LOCKED_NOTICE,
  PRE_NOP_Q2_QUESTION,
  PRE_NOP_Q2_SUBTITLE,
  PRE_NOP_Q2_RELATION_OPTIONS,
  PRE_NOP_Q3_QUESTION,
  PRE_NOP_Q3_TREE_PRESENCE_OPTIONS,
  PRE_NOP_QN_TITLE,
  PRE_NOP_QN_CHECKBOX_LABEL,
  PRE_NOP_QN_TERMS_SUMMARY,
} from '../constants/nopTerminology.js';
import {
  NOP_SHELL_CONTAINER_CLASS,
  NOP_PRIMARY_CTA_CLASS,
  NOP_SUCCESS_CTA_CLASS,
  NOP_SECONDARY_BTN_CLASS,
  NOP_EXIT_BTN_CLASS,
  NOP_LOCKED_REASON_CLASS,
  NOP_OPTION_CARD_BASE_CLASS,
  NOP_OPTION_CARD_ACTIVE_CLASS,
  NOP_OPTION_CARD_IDLE_CLASS,
} from '../constants/nopDesignTokens.js';

export default function PreNopTriageWizard({
  onBack,
  onExit,
  onCompleteTriage,
}) {
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const { triage } = state;

  const [step, setStep] = useState('Q0'); // 'Q0' | 'Q1' | 'Q2' | 'Q3' | 'QN'

  const canUseProxy =
    state.isAuthenticatedEeu && state.activeMemberLinksCount >= 1;

  const handlePrevStep = () => {
    if (step === 'QN') {
      setStep(triage.purpose === 'join' ? 'Q3' : 'Q2');
    } else if (step === 'Q3') {
      setStep('Q2');
    } else if (step === 'Q2') {
      setStep('Q1');
    } else if (step === 'Q1') {
      setStep('Q0');
    } else {
      onBack?.();
    }
  };

  const stepBadgeLabel =
    step === 'Q0'
      ? 'Câu mở đầu (0)'
      : step === 'Q1'
        ? 'Câu 1 / 4'
        : step === 'Q2'
          ? 'Câu 2 / 4'
          : step === 'Q3'
            ? 'Câu 3 / 4'
            : 'Bước cam kết';

  const renderTopBar = () => (
    <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-slate-300">
      <button
        type="button"
        onClick={handlePrevStep}
        className={NOP_SECONDARY_BTN_CLASS}
      >
        <ArrowLeft size={20} />
        <span>Quay lại</span>
      </button>

      <span className="text-center text-[17px] font-extrabold text-[#1E3A8A]">
        {stepBadgeLabel}
      </span>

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

  const renderBottomNav = () => (
    <div className="grid grid-cols-2 gap-3 pt-4 border-t-2 border-dashed border-slate-300">
      <button
        type="button"
        onClick={handlePrevStep}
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

  const renderOptionLetter = (letter, active) => (
    <span
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[17px] font-extrabold ${
        active
          ? 'bg-white text-[#1E3A8A]'
          : 'bg-slate-200 text-slate-900'
      }`}
    >
      {letter}
    </span>
  );

  return (
    <div className={NOP_SHELL_CONTAINER_CLASS}>
      {renderTopBar()}

      {/* CÂU MỞ ĐẦU (0) */}
      {step === 'Q0' && (
        <div className="space-y-4">
          <div className="text-center space-y-3 py-1">
            <h1 className="text-[22px] sm:text-[24px] font-extrabold leading-[1.3] text-slate-900">
              {PRE_NOP_Q0_QUESTION}
            </h1>
            <div className="flex justify-center">
              <AudioHelpButton
                text={PRE_NOP_Q0_QUESTION}
                label="Nghe hướng dẫn"
                variant="soft"
              />
            </div>
          </div>

          <div className="space-y-3">
            {PRE_NOP_Q0_CHANNEL_OPTIONS.map((opt) => {
              const active = triage.channelSource === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_TRIAGE',
                      patch: { channelSource: opt.code },
                    })
                  }
                  className={`${NOP_OPTION_CARD_BASE_CLASS} ${
                    active
                      ? NOP_OPTION_CARD_ACTIVE_CLASS
                      : NOP_OPTION_CARD_IDLE_CLASS
                  }`}
                >
                  {renderOptionLetter(opt.letter, active)}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border-2 border-slate-300 bg-white p-4 space-y-2.5">
            <button
              type="button"
              disabled={!triage.channelSource}
              onClick={() => setStep('Q1')}
              className={NOP_PRIMARY_CTA_CLASS}
            >
              Tiếp tục sang Câu 1 →
            </button>
            {!triage.channelSource && (
              <p className={NOP_LOCKED_REASON_CLASS}>
                Bác vui lòng chọn một phương án phía trên để tiếp tục sang Câu 1.
              </p>
            )}
          </div>
        </div>
      )}

      {/* CÂU 1 */}
      {step === 'Q1' && (
        <div className="space-y-4">
          <div className="text-center space-y-3 py-1">
            <h1 className="text-[22px] sm:text-[24px] font-extrabold leading-[1.3] text-slate-900">
              {PRE_NOP_Q1_QUESTION}
            </h1>
            <div className="flex justify-center">
              <AudioHelpButton
                text={PRE_NOP_Q1_QUESTION}
                label="Nghe hướng dẫn"
                variant="soft"
              />
            </div>
          </div>

          <div className="space-y-3">
            {PRE_NOP_Q1_PURPOSE_OPTIONS.map((opt) => {
              const isProxyOption = opt.code === 'proxy';
              if (isProxyOption && !canUseProxy) {
                return (
                  <div
                    key={opt.code}
                    className="rounded-2xl border border-slate-300 bg-slate-200/80 px-4 py-3 text-[17px] font-medium leading-relaxed text-slate-800"
                  >
                    {PRE_NOP_Q1_PROXY_LOCKED_NOTICE}
                  </div>
                );
              }

              const active = triage.purpose === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_TRIAGE',
                      patch: { purpose: opt.code },
                    })
                  }
                  className={`${NOP_OPTION_CARD_BASE_CLASS} ${
                    active
                      ? NOP_OPTION_CARD_ACTIVE_CLASS
                      : NOP_OPTION_CARD_IDLE_CLASS
                  }`}
                >
                  {renderOptionLetter(opt.letter, active)}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border-2 border-slate-300 bg-white p-4 space-y-2.5">
            <button
              type="button"
              disabled={!triage.purpose}
              onClick={() => setStep('Q2')}
              className={NOP_PRIMARY_CTA_CLASS}
            >
              Tiếp tục sang Câu 2 →
            </button>
            {!triage.purpose && (
              <p className={NOP_LOCKED_REASON_CLASS}>
                Bác vui lòng chọn mục đích thực hiện phía trên để tiếp tục sang Câu 2.
              </p>
            )}
          </div>
        </div>
      )}

      {/* CÂU 2 */}
      {step === 'Q2' && (
        <div className="space-y-4">
          <div className="text-center space-y-2.5 py-1">
            <h1 className="text-[22px] sm:text-[24px] font-extrabold leading-[1.3] text-slate-900">
              {PRE_NOP_Q2_QUESTION}
            </h1>
            <p className="text-[17px] leading-relaxed text-slate-700">
              {PRE_NOP_Q2_SUBTITLE}
            </p>
            <div className="pt-1 flex justify-center">
              <AudioHelpButton
                text={PRE_NOP_Q2_QUESTION}
                label="Nghe hướng dẫn"
                variant="soft"
              />
            </div>
          </div>

          <div className="space-y-3">
            {PRE_NOP_Q2_RELATION_OPTIONS.map((opt) => {
              const active = triage.clanRelation === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_TRIAGE',
                      patch: { clanRelation: opt.code },
                    })
                  }
                  className={`${NOP_OPTION_CARD_BASE_CLASS} ${
                    active
                      ? NOP_OPTION_CARD_ACTIVE_CLASS
                      : NOP_OPTION_CARD_IDLE_CLASS
                  }`}
                >
                  {renderOptionLetter(opt.letter, active)}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border-2 border-slate-300 bg-white p-4 space-y-2.5">
            <button
              type="button"
              disabled={!triage.clanRelation}
              onClick={() => {
                if (triage.purpose === 'setup' || triage.purpose === 'proxy') {
                  setStep('QN');
                } else {
                  setStep('Q3');
                }
              }}
              className={NOP_PRIMARY_CTA_CLASS}
            >
              Tiếp tục →
            </button>
            {!triage.clanRelation && (
              <p className={NOP_LOCKED_REASON_CLASS}>
                Bác vui lòng chọn quan hệ với dòng họ phía trên để tiếp tục.
              </p>
            )}
          </div>
        </div>
      )}

      {/* CÂU 3 */}
      {step === 'Q3' && (
        <div className="space-y-4">
          <div className="text-center space-y-3 py-1">
            <h1 className="text-[22px] sm:text-[24px] font-extrabold leading-[1.3] text-slate-900">
              {PRE_NOP_Q3_QUESTION}
            </h1>
            <div className="flex justify-center">
              <AudioHelpButton
                text={PRE_NOP_Q3_QUESTION}
                label="Nghe hướng dẫn"
                variant="soft"
              />
            </div>
          </div>

          <div className="space-y-3">
            {PRE_NOP_Q3_TREE_PRESENCE_OPTIONS.map((opt) => {
              const active = triage.treePresence === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_TRIAGE',
                      patch: { treePresence: opt.code },
                    })
                  }
                  className={`${NOP_OPTION_CARD_BASE_CLASS} ${
                    active
                      ? NOP_OPTION_CARD_ACTIVE_CLASS
                      : NOP_OPTION_CARD_IDLE_CLASS
                  }`}
                >
                  {renderOptionLetter(opt.letter, active)}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border-2 border-slate-300 bg-white p-4 space-y-2.5">
            <button
              type="button"
              disabled={!triage.treePresence}
              onClick={() => setStep('QN')}
              className={NOP_PRIMARY_CTA_CLASS}
            >
              Tiếp tục sang bước cuối →
            </button>
            {!triage.treePresence && (
              <p className={NOP_LOCKED_REASON_CLASS}>
                Bác vui lòng chọn một phương án phía trên để tiếp tục sang bước cuối.
              </p>
            )}
          </div>
        </div>
      )}

      {/* CÂU CUỐI (n) */}
      {step === 'QN' && (
        <div className="space-y-4">
          <div className="text-center space-y-3 py-1">
            <h1 className="text-[22px] sm:text-[24px] font-extrabold leading-[1.3] text-slate-900">
              {PRE_NOP_QN_TITLE}
            </h1>
            <div className="flex justify-center">
              <AudioHelpButton
                text="Bác vui lòng đọc và đánh dấu xác nhận đã đọc Quy chế của hệ thống, đã hiểu và cam kết tuân thủ vô điều kiện."
                label="Nghe hướng dẫn"
                variant="soft"
              />
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-400 bg-white p-4 text-[17px] leading-relaxed text-slate-800 space-y-2">
            <div className="text-[18px] font-extrabold text-slate-900">
              Tóm tắt Quy chế Hệ thống Gia phả số myclan.com.vn:
            </div>
            {PRE_NOP_QN_TERMS_SUMMARY.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>

          <label className="flex items-start gap-3.5 rounded-2xl border-2 border-[#D97706] bg-amber-50 p-4 cursor-pointer text-[17px] sm:text-[18px] font-bold leading-relaxed text-slate-900">
            <input
              type="checkbox"
              checked={Boolean(triage.platformTermsConsented)}
              onChange={(e) => {
                const checked = e.target.checked;
                const consentedAt = checked ? new Date().toISOString() : '';
                dispatch({
                  type: 'UPDATE_TRIAGE',
                  patch: {
                    platformTermsConsented: checked,
                    platformTermsConsentedAt: consentedAt,
                  },
                });
                dispatch({
                  type: 'SET_RULES_AGREEMENT',
                  payload: {
                    agreed: checked,
                    agreed_rules: checked,
                    agreed_rules_snapshot: PRE_NOP_QN_TERMS_SUMMARY.join(' | '),
                  },
                });
              }}
              className="mt-1 h-[34px] w-[34px] shrink-0 accent-[#1E3A8A]"
            />
            <span>
              {PRE_NOP_QN_CHECKBOX_LABEL}{' '}
              <span className="text-rose-700">*</span>
            </span>
          </label>

          <div className="rounded-2xl border-2 border-slate-300 bg-white p-4 space-y-2.5">
            <button
              type="button"
              disabled={!triage.platformTermsConsented}
              onClick={() => {
                if (!triage.platformTermsConsented) return;
                dispatch({ type: 'SET_STAGE', stage: 'FTBD' });
                onCompleteTriage?.(derivedTriage);
              }}
              className={NOP_SUCCESS_CTA_CLASS}
            >
              Bắt đầu thực hiện công việc →
            </button>

            {!triage.platformTermsConsented && (
              <p className={NOP_LOCKED_REASON_CLASS}>
                Bác vui lòng tích vào ô xác nhận Quy chế của hệ thống phía trên để bắt đầu.
              </p>
            )}
          </div>
        </div>
      )}

      {renderBottomNav()}
    </div>
  );
}
