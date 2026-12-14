/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/FtbdAccordionBoard.jsx
 * DATETIME   : 2026-12-14T12:20:00+07:00
 * VERSION    : 1.0.1-NOP-V3.1-SLICE4
 * DESCRIPTION:
 * - Bảng công việc cần làm (FTBD) dạng Vertical Row Accordion mở rộng tại chỗ:
 *   + Đánh số phân cấp: Mục I -> Mục I.1 -> Mục I.2 -> Mục II (tuyệt đối không dùng từ "Nhóm").
 *   + Mục I.1: Thông tin cá nhân (12 trường SPF bọc qua SamfSpafWrapper.jsx).
 *   + Mục I.2: Thông tin thân nhân (5 vai trò trung tính: Cha, Mẹ, Ông, Bà, Vợ / Chồng).
 *   + Mục II : Thông tin liên hệ (Phone + Email, bắt buộc đủ cả 2 với lập dòng họ mới)
 *              và Lưu nháp an toàn (Optimistic Lock + xác nhận phụ force_overwrite).
 * - Tuân thủ chuẩn Elder-First: AudioHelpButton, PersistentMessageBanner, nút hành động
 *   chính luôn hiển thị (disabled + giải thích >= 16px bên dưới khi khóa), cặp nút
 *   '← Quay lại' & '✕ Thoát' nhân đôi ở cả đầu và cuối trang.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:15:00+07:00: Khởi tạo FtbdAccordionBoard.jsx cho NOP v3.1.0 Slice 4 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T12:20:00+07:00: Chuẩn hóa nối chuỗi fieldKey & message tránh rủi ro mất dấu ngoặc khi copy Markdown (Tuân thủ nghiêm ngặt QX Q1-Q4).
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
} from 'lucide-react';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import PersistentMessageBanner from '../../../components/common/PersistentMessageBanner.jsx';
import { useNopOnboarding } from '../store/nopOnboardingStore.js';
import { useNopDraft } from '../hooks/useNopDraft.js';
import SamfSpafWrapper from './SamfSpafWrapper.jsx';
import { NEUTRAL_RELATIVE_ITEMS } from '../constants/nopTerminology.js';
import {
  NOP_PRIMARY_CTA_CLASS,
  NOP_SECONDARY_BTN_CLASS,
  NOP_EXIT_BTN_CLASS,
  NOP_LOCKED_REASON_CLASS,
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
    MUC_I: true,
    MUC_I_1: true,
    MUC_I_2: true,
    MUC_II: true,
  });
  const [bannerState, setBannerState] = useState(null);

  const toggleSection = (key) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isClanSetup = derivedTriage.contextCode === 'CTX-05';
  const hasFullName = String(state.spfMember?.full_name || '').trim().length >= 2;
  const hasPhone = String(state.spfMember?.phone || '').trim().length >= 9;
  const hasEmail = String(state.spfMember?.email || '').trim().includes('@');

  const isMucI1Complete = hasFullName;
  const isMucI2Complete = useMemo(() => {
    return NEUTRAL_RELATIVE_ITEMS.some((item) => {
      const rel = state.relativesByRole[item.role];
      return (
        rel?.is_unknown === true ||
        String(rel?.member?.full_name || '').trim().length >= 2
      );
    });
  }, [state.relativesByRole]);

  const isMucIIComplete = useMemo(() => {
    if (isClanSetup) {
      return hasPhone && hasEmail;
    }
    return hasPhone || hasEmail;
  }, [isClanSetup, hasPhone, hasEmail]);

  const missingChecklist = useMemo(() => {
    const list = [];
    if (!isMucI1Complete) {
      list.push('Mục I.1 (Họ và tên khai sinh đầy đủ)');
    }
    if (!isMucIIComplete) {
      list.push(
        isClanSetup
          ? 'Mục II (Đủ cả Số điện thoại và Email cho người sáng lập dòng họ)'
          : 'Mục II (Ít nhất Số điện thoại hoặc Email liên hệ)'
      );
    }
    return list;
  }, [isMucI1Complete, isMucIIComplete, isClanSetup]);

  const canProceedReview = missingChecklist.length === 0;

  const pageVoiceHelp =
    'Bác đang ở bảng danh sách các mục cần điền. Mục một chấm một là thông tin cá nhân của bác. Mục một chấm hai là thông tin cha mẹ, ông bà và vợ hoặc chồng; nếu không nhớ thông tin người thân nào, bác chỉ cần bấm nút Không biết. Mục hai là số điện thoại và email liên hệ.';

  const handleSaveDraftClick = async (forceOverwrite = false) => {
    setBannerState(null);
    const res = await saveDraft({ forceOverwrite });
    if (res.ok) {
      const savedCount = draftVersion + 1;
      setBannerState({
        type: 'success',
        mode: 'inline',
        title: 'Đã lưu tạm hồ sơ',
        message: 'Tiến độ khai báo của bác đã được lưu an toàn (lần lưu thứ ' + savedCount + ').',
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

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      {/* Thanh điều hướng trên cùng */}
      {renderTopBottomNav('top')}

      {/* Thông báo tập trung (không tự biến mất) */}
      {bannerState && (
        <PersistentMessageBanner
          type={bannerState.type}
          mode={bannerState.mode}
          title={bannerState.title}
          message={bannerState.message}
          onClose={() => setBannerState(null)}
        />
      )}

      {/* Cảnh báo xung đột phiên bản nháp + Xác nhận phụ ghi đè */}
      {versionConflict && (
        <div className="rounded-3xl border-2 border-amber-400 bg-amber-50 p-5 shadow-sm space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle size={24} className="mt-0.5 shrink-0 text-amber-800" />
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-amber-950">
                {versionConflict.title}
              </h3>
              <p className="text-base font-medium leading-relaxed text-amber-900">
                {versionConflict.message}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSaveDraftClick(true)}
              className="min-h-[48px] flex-1 rounded-xl bg-amber-700 px-4 text-base font-extrabold text-white hover:bg-amber-800"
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
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-indigo-100 px-3.5 py-1 text-sm font-extrabold text-indigo-900">
            {derivedTriage.naturalTitle}
          </span>
          <AudioHelpButton
            text={pageVoiceHelp}
            label="Nghe hướng dẫn"
            variant="soft"
          />
        </div>

        <h1 className="text-2xl font-black text-slate-900">
          Danh sách các mục cần thực hiện
        </h1>
        <p className="text-base leading-relaxed text-slate-700">
          Bác chạm vào từng mục dưới đây để mở rộng và nhập thông tin. Bác có thể bấm <strong>Lưu tạm</strong> bất cứ lúc nào.
        </p>
      </div>

      {/* =====================================================================
          MỤC I: THÔNG TIN HỒ SƠ THÀNH VIÊN & GIA ĐÌNH (VERTICAL ACCORDION)
         ===================================================================== */}
      <section className="overflow-hidden rounded-3xl border-2 border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection('MUC_I')}
          className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3">
            {isMucI1Complete ? (
              <CheckCircle2 size={24} className="shrink-0 text-emerald-700" />
            ) : (
              <Clock size={24} className="shrink-0 text-amber-600" />
            )}
            <div>
              <div className="text-lg font-black text-slate-900">
                Mục I. Thông tin thành viên &amp; gia đình
              </div>
              <div className="text-base font-medium text-slate-600">
                Gồm Mục I.1 (Bản thân) và Mục I.2 (Người thân trực hệ)
              </div>
            </div>
          </div>
          {expandedSections.MUC_I ? (
            <ChevronUp size={22} className="shrink-0 text-slate-700" />
          ) : (
            <ChevronDown size={22} className="shrink-0 text-slate-700" />
          )}
        </button>

        {expandedSections.MUC_I && (
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {/* MỤC I.1: THÔNG TIN CÁ NHÂN (12 TRƯỜNG SPF QUA SAMF) */}
            <div className="p-5 sm:p-6 space-y-4">
              <button
                type="button"
                onClick={() => toggleSection('MUC_I_1')}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-7 items-center rounded-lg bg-emerald-100 px-2.5 text-sm font-black text-emerald-900">
                    Mục I.1
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Thông tin cá nhân (Bắt buộc)
                  </h2>
                </div>
                {expandedSections.MUC_I_1 ? (
                  <ChevronUp size={20} className="text-slate-600" />
                ) : (
                  <ChevronDown size={20} className="text-slate-600" />
                )}
              </button>

              {expandedSections.MUC_I_1 && (
                <div className="pt-1">
                  <SamfSpafWrapper
                    title="Hồ sơ cá nhân của bác"
                    subtitle="Điền họ tên, ngày sinh Âm/Dương, quê quán và nơi ở"
                    fieldKey="muc_i_1_self"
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
            </div>

            {/* MỤC I.2: THÔNG TIN NGƯỜI THÂN (5 VAI TRÒ TRUNG TÍNH) */}
            <div className="p-5 sm:p-6 space-y-4">
              <button
                type="button"
                onClick={() => toggleSection('MUC_I_2')}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-7 items-center rounded-lg bg-indigo-100 px-2.5 text-sm font-black text-indigo-900">
                    Mục I.2
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Thông tin người thân trong gia đình{' '}
                    {isMucI2Complete ? '(Đã ghi nhận)' : '(Tùy chọn)'}
                  </h2>
                </div>
                {expandedSections.MUC_I_2 ? (
                  <ChevronUp size={20} className="text-slate-600" />
                ) : (
                  <ChevronDown size={20} className="text-slate-600" />
                )}
              </button>

              {expandedSections.MUC_I_2 && (
                <div className="space-y-5 pt-1">
                  <p className="text-base text-slate-700">
                    Khai báo thông tin <strong>Cha, Mẹ, Ông, Bà, Vợ / Chồng</strong> giúp Ban Quản trị đối chiếu đúng vị trí trên cây gia phả. Nếu không nhớ, bác bấm nút <strong>Không biết</strong>.
                  </p>

                  {NEUTRAL_RELATIVE_ITEMS.map((item, idx) => {
                    const relState = state.relativesByRole[item.role];
                    const relFieldKey = 'muc_i_2_' + item.role.toLowerCase();
                    return (
                      <div
                        key={item.role}
                        className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                      >
                        <div className="mb-2 text-sm font-extrabold text-indigo-800">
                          Mục I.2.{idx + 1}
                        </div>
                        <SamfSpafWrapper
                          title={item.title}
                          subtitle="Hỗ trợ nhập năm sinh Con giáp hoặc ngày giỗ Âm lịch"
                          fieldKey={relFieldKey}
                          mode="edit"
                          required={false}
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
              )}
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          MỤC II: THÔNG TIN LIÊN HỆ & LƯU NHÁP
         ===================================================================== */}
      <section className="overflow-hidden rounded-3xl border-2 border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection('MUC_II')}
          className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3">
            {isMucIIComplete ? (
              <CheckCircle2 size={24} className="shrink-0 text-emerald-700" />
            ) : (
              <Clock size={24} className="shrink-0 text-amber-600" />
            )}
            <div>
              <div className="text-lg font-black text-slate-900">
                Mục II. Số điện thoại &amp; Email liên hệ
              </div>
              <div className="text-base font-medium text-slate-600">
                {isClanSetup
                  ? 'Bắt buộc đủ cả Số điện thoại và Email cho người lập dòng họ'
                  : 'Dùng để nhận thông báo kết quả phê duyệt từ dòng họ'}
              </div>
            </div>
          </div>
          {expandedSections.MUC_II ? (
            <ChevronUp size={22} className="shrink-0 text-slate-700" />
          ) : (
            <ChevronDown size={22} className="shrink-0 text-slate-700" />
          )}
        </button>

        {expandedSections.MUC_II && (
          <div className="space-y-4 border-t border-slate-200 p-5 sm:p-6">
            <div>
              <label className="mb-1.5 block text-base font-bold text-slate-900">
                Mục II.1. Số điện thoại liên hệ{' '}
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
                className="min-h-[50px] w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-base font-bold text-slate-900">
                Mục II.2. Địa chỉ Email liên hệ{' '}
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
                className="min-h-[50px] w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveDraftClick(false)}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-indigo-600 bg-indigo-50 px-4 text-base font-extrabold text-indigo-900 transition hover:bg-indigo-100 disabled:opacity-50"
              >
                <Save size={20} />
                <span>
                  {isSaving ? 'Đang lưu tạm...' : 'Lưu tạm tiến độ khai báo'}
                </span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Nút hành động chính luôn hiển thị; khóa + giải thích >= 16px bên dưới khi thiếu thông tin */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3">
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

      {/* Thanh điều hướng dưới cùng */}
      {renderTopBottomNav('bottom')}
    </div>
  );
}
