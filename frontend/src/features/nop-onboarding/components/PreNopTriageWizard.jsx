/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/PreNopTriageWizard.jsx
 * DATETIME   : 2026-12-14T14:25:00+07:00
 * VERSION    : 1.1.0-NOP-V3.1-SLICE4-HOTFIX1
 * DESCRIPTION:
 * - Wizard phân loại Pre-NOP Triage (Câu 0 -> Câu n) chuẩn Elder-First:
 *   + Câu 0: Nguồn kênh biết tới hệ thống (a / b / c / d).
 *   + Câu 1: Mục đích thực hiện (Xin gia nhập / Lập dòng họ mới / Khai hộ).
 *            Khóa chặt lựa chọn Khai hộ nếu tài khoản chưa có >= 1 liên kết
 *            thành viên chính thức (INV-NOP-02).
 *   + Tích hợp NopClanSearchPicker (kế thừa giao diện tìm kiếm dòng họ của
 *     JoinClanForm.jsx với /public/tenants/search?q= & Turnstile Fail-Closed).
 *   + Câu 2: Quan hệ với dòng họ (Nội tộc / Ngoại tộc / Vợ-Chồng / Con Dâu-Rể).
 *   + Câu 3: Hiện trạng tên trên cây gia phả (Đã có trên cây / Chưa có trên cây).
 *   + Câu n: Cam kết vô điều kiện Nội quy nền tảng & Nội quy dòng họ (tái sử
 *            dụng trực tiếp RulesAgreementCard.jsx).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo PreNopTriageWizard.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T14:25:00+07:00: Thay thế dropdown chọn dòng họ bằng NopClanSearchPicker kế thừa JoinClanForm.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useMemo } from 'react';
import { ArrowLeft, X, CheckCircle2, Lock } from 'lucide-react';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import RulesAgreementCard from '../../onboarding/components/RulesAgreementCard.jsx';
import { useNopOnboarding } from '../store/nopOnboardingStore.js';
import NopClanSearchPicker from './NopClanSearchPicker.jsx';
import {
  PRE_NOP_Q0_CHANNEL_OPTIONS,
  PRE_NOP_Q1_PURPOSE_OPTIONS,
  PRE_NOP_Q2_RELATION_OPTIONS,
  PRE_NOP_Q3_TREE_PRESENCE_OPTIONS,
  NOP_NATURAL_ERROR_MESSAGES,
} from '../constants/nopTerminology.js';
import {
  NOP_PRIMARY_CTA_CLASS,
  NOP_SECONDARY_BTN_CLASS,
  NOP_EXIT_BTN_CLASS,
  NOP_LOCKED_REASON_CLASS,
  NOP_OPTION_CARD_BASE_CLASS,
  NOP_OPTION_CARD_ACTIVE_CLASS,
  NOP_OPTION_CARD_IDLE_CLASS,
  NOP_OPTION_CARD_LOCKED_CLASS,
} from '../constants/nopDesignTokens.js';

export default function PreNopTriageWizard({
  onBack,
  onExit,
  onCompleteTriage,
}) {
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const { triage } = state;

  const canUseProxy =
    state.isAuthenticatedEeu && state.activeMemberLinksCount >= 1;
  const isClanSetup = triage.purpose === 'setup';

  const selectedTenantObj = triage.targetTenantId
    ? {
        id: triage.targetTenantId,
        name: triage.targetTenantName || 'Dòng họ đã chọn',
      }
    : null;

  const missingSteps = useMemo(() => {
    const missing = [];
    if (!triage.channelSource) missing.push('Câu 0 (Nguồn biết tới hệ thống)');
    if (!triage.purpose) missing.push('Câu 1 (Mục đích đăng ký)');
    if (isClanSetup) {
      if (!String(triage.clanSetupInfo?.clanName || '').trim()) {
        missing.push('Tên dòng họ mới cần khởi tạo');
      }
    } else {
      if (!triage.targetTenantId) missing.push('Tìm và chọn dòng họ muốn tham gia');
      if (!triage.clanRelation) missing.push('Câu 2 (Quan hệ với dòng họ)');
      if (!triage.treePresence) missing.push('Câu 3 (Hiện trạng trên cây gia phả)');
    }
    if (!triage.rulesAgreement?.agreed) {
      missing.push('Câu cuối (Tích đồng ý Nội quy nền tảng & dòng họ)');
    }
    return missing;
  }, [triage, isClanSetup]);

  const isTriageComplete = missingSteps.length === 0;

  const pageAudioGuidance =
    'Chào bác. Trước khi mở các mục khai báo hồ sơ, bác vui lòng chọn lần lượt các câu hỏi ngắn gọn bên dưới và tích đồng ý nội quy để hệ thống sắp xếp đúng danh sách công việc phù hợp nhất cho bác.';

  const renderTopBottomNav = (position) => (
    <div
      data-nav-position={position}
      className="flex items-center justify-between gap-3 py-2"
    >
      <button
        type="button"
        onClick={onBack}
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
      {/* Thanh điều hướng trên cùng */}
      {renderTopBottomNav('top')}

      {/* Tiêu đề & Nút nghe hướng dẫn */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-emerald-100 px-3.5 py-1 text-sm font-extrabold text-emerald-900">
            Bước chuẩn bị hồ sơ
          </span>
          <AudioHelpButton
            text={pageAudioGuidance}
            label="Nghe hướng dẫn"
            variant="soft"
          />
        </div>

        <h1 className="text-2xl font-black text-slate-900">
          Xác định nhu cầu tham gia gia phả
        </h1>
        <p className="text-base leading-relaxed text-slate-700">
          Bác chỉ cần chạm chọn câu trả lời phù hợp với hoàn cảnh của mình. Hệ thống sẽ tự động chuẩn bị đúng các mục cần điền ở bước sau.
        </p>
      </div>

      {/* CÂU 0: Nguồn kênh biết tới hệ thống */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3.5">
        <h2 className="text-lg font-extrabold text-slate-900">
          Câu 0. Bác biết tới hệ thống Gia Phả Số qua kênh nào?{' '}
          <span className="text-rose-600">*</span>
        </h2>

        <div className="space-y-2.5">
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
                  active ? NOP_OPTION_CARD_ACTIVE_CLASS : NOP_OPTION_CARD_IDLE_CLASS
                }`}
              >
                <CheckCircle2
                  size={22}
                  className={`mt-0.5 shrink-0 ${
                    active ? 'text-emerald-700' : 'text-slate-300'
                  }`}
                />
                <div className="space-y-1">
                  <div className="text-base font-extrabold">{opt.label}</div>
                  <div className="text-base font-normal text-slate-600">
                    {opt.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* CÂU 1: Mục đích thực hiện */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3.5">
        <h2 className="text-lg font-extrabold text-slate-900">
          Câu 1. Bác muốn thực hiện việc gì hôm nay?{' '}
          <span className="text-rose-600">*</span>
        </h2>

        <div className="space-y-2.5">
          {PRE_NOP_Q1_PURPOSE_OPTIONS.map((opt) => {
            const isProxyOption = opt.code === 'proxy';
            const locked = isProxyOption && !canUseProxy;
            const active = triage.purpose === opt.code;

            return (
              <div key={opt.code} className="space-y-1.5">
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    if (locked) return;
                    dispatch({
                      type: 'UPDATE_TRIAGE',
                      patch: { purpose: opt.code },
                    });
                  }}
                  className={`${NOP_OPTION_CARD_BASE_CLASS} ${
                    locked
                      ? NOP_OPTION_CARD_LOCKED_CLASS
                      : active
                        ? NOP_OPTION_CARD_ACTIVE_CLASS
                        : NOP_OPTION_CARD_IDLE_CLASS
                  }`}
                >
                  {locked ? (
                    <Lock size={22} className="mt-0.5 shrink-0 text-slate-400" />
                  ) : (
                    <CheckCircle2
                      size={22}
                      className={`mt-0.5 shrink-0 ${
                        active ? 'text-emerald-700' : 'text-slate-300'
                      }`}
                    />
                  )}
                  <div className="space-y-1">
                    <div className="text-base font-extrabold">{opt.label}</div>
                    <div className="text-base font-normal text-slate-600">
                      {opt.description}
                    </div>
                  </div>
                </button>

                {locked && (
                  <p className={NOP_LOCKED_REASON_CLASS}>
                    {NOP_NATURAL_ERROR_MESSAGES.PROXY_REQUIRES_ACTIVE_EEU.message}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Tìm & Chọn dòng họ (giao diện cũ JoinClanForm) hoặc Nhập tên dòng họ mới */}
        {triage.purpose && (
          <div className="pt-4 border-t border-slate-200 space-y-3">
            {isClanSetup ? (
              <div className="space-y-3">
                <label className="block text-base font-extrabold text-slate-900">
                  Tên dòng họ mới cần lập sổ gia phả{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={triage.clanSetupInfo?.clanName || ''}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_CLAN_SETUP_INFO',
                      patch: { clanName: e.target.value },
                    })
                  }
                  placeholder="Ví dụ: Họ Nguyễn Văn - Chi Dương Nội"
                  className="min-h-[50px] w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            ) : (
              <NopClanSearchPicker
                selectedTenant={selectedTenantObj}
                onSelectTenant={(tenant) =>
                  dispatch({
                    type: 'UPDATE_TRIAGE',
                    patch: {
                      targetTenantId: String(tenant.id),
                      targetTenantName: tenant.name || '',
                    },
                  })
                }
                onClearTenant={() =>
                  dispatch({
                    type: 'UPDATE_TRIAGE',
                    patch: {
                      targetTenantId: '',
                      targetTenantName: '',
                    },
                  })
                }
              />
            )}
          </div>
        )}
      </section>

      {/* CÂU 2 & CÂU 3 (Hiển thị khi không phải lập dòng họ mới) */}
      {triage.purpose && !isClanSetup && (
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3.5">
            <h2 className="text-lg font-extrabold text-slate-900">
              Câu 2. Quan hệ của bác với dòng họ này là gì?{' '}
              <span className="text-rose-600">*</span>
            </h2>

            <div className="space-y-2.5">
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
                    <CheckCircle2
                      size={22}
                      className={`mt-0.5 shrink-0 ${
                        active ? 'text-emerald-700' : 'text-slate-300'
                      }`}
                    />
                    <div className="space-y-1">
                      <div className="text-base font-extrabold">{opt.label}</div>
                      <div className="text-base font-normal text-slate-600">
                        {opt.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3.5">
            <h2 className="text-lg font-extrabold text-slate-900">
              Câu 3. Tên của bác đã có trên cây gia phả của dòng họ chưa?{' '}
              <span className="text-rose-600">*</span>
            </h2>

            <div className="space-y-2.5">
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
                    <CheckCircle2
                      size={22}
                      className={`mt-0.5 shrink-0 ${
                        active ? 'text-emerald-700' : 'text-slate-300'
                      }`}
                    />
                    <div className="space-y-1">
                      <div className="text-base font-extrabold">{opt.label}</div>
                      <div className="text-base font-normal text-slate-600">
                        {opt.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* CÂU n: Cam kết tuân thủ Nội quy nền tảng & Nội quy dòng họ */}
      <section className="space-y-2">
        <RulesAgreementCard
          mode={isClanSetup ? 'CLAN_SETUP' : 'MEMBER_JOIN'}
          tenantId={triage.targetTenantId}
          clanName={
            isClanSetup
              ? triage.clanSetupInfo?.clanName
              : triage.targetTenantName
          }
          agreed={triage.rulesAgreement?.agreed}
          onChange={(agreementPayload) =>
            dispatch({
              type: 'SET_RULES_AGREEMENT',
              payload: agreementPayload,
            })
          }
          title="Câu cuối. Cam kết tuân thủ Nội quy nền tảng & Nội quy dòng họ"
        />
      </section>

      {/* Nút hành động chính luôn hiển thị; khóa + giải thích >= 16px bên dưới khi thiếu thông tin */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <button
          type="button"
          disabled={!isTriageComplete}
          onClick={() => {
            if (!isTriageComplete) return;
            dispatch({ type: 'SET_STAGE', stage: 'FTBD' });
            onCompleteTriage?.(derivedTriage);
          }}
          className={NOP_PRIMARY_CTA_CLASS}
        >
          ✓ Lưu &amp; Sang việc tiếp theo →
        </button>

        {!isTriageComplete && (
          <p className={NOP_LOCKED_REASON_CLASS}>
            Nút tiếp tục đang tạm khóa vì bác chưa hoàn thành:{' '}
            {missingSteps.join('; ')}.
          </p>
        )}
      </div>

      {/* Thanh điều hướng dưới cùng */}
      {renderTopBottomNav('bottom')}
    </div>
  );
}
