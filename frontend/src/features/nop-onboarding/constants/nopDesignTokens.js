/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/constants/nopDesignTokens.js
 * DATETIME   : 2026-12-14T15:50:00+07:00
 * VERSION    : 1.2.0-NOP-V3.1-SMOKEBUG1-FIX
 * DESCRIPTION:
 * - Design Tokens SSOT chuẩn Elder-First & Mobile-First (NOP-UXD-001 v3.1.0):
 *   + Cỡ chữ thân bài >= 17px-18px, nhãn & nút bấm >= 17px Bold, tiêu đề >= 20px-24px.
 *   + Chiều cao vùng chạm tối thiểu >= 50px-56px cho ngón tay người cao tuổi.
 *   + Màu chủ đạo #1D4ED8 / #1E3A8A, nền khóa #F1F5F9, viền mở sửa #D97706.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopDesignTokens.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:30:00+07:00: Đồng bộ bảng màu #1D4ED8 / #1E3A8A (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:50:00+07:00: Nâng toàn bộ thang cỡ chữ & vùng chạm chuẩn người cao tuổi (Smoke-Bug1 Fix) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import {
  guidedFieldBaseClass,
  guidedFieldActiveClass,
  guidedHelperClass,
  elderButtonFocusClass,
  elderSoftTransitionClass,
  elderReadableTextClass,
  elderStrongTextClass,
  elderDisabledClass,
  elderLowMotionPulseClass,
} from '../../elder-doctrine/constants/elderMotionTokens.js';

export const NOP_SHELL_CONTAINER_CLASS =
  'mx-auto w-full max-w-[460px] md:max-w-[780px] space-y-5 pb-12';

export const NOP_TOUCH_TARGET_CLASS = 'min-h-[52px] sm:min-h-[56px]';

export const NOP_PRIMARY_CTA_CLASS =
  'min-h-[56px] w-full rounded-2xl bg-[#1D4ED8] px-5 py-3.5 text-[18px] font-extrabold text-white shadow-sm transition hover:bg-[#1E3A8A] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600';

export const NOP_SUCCESS_CTA_CLASS =
  'min-h-[56px] w-full rounded-2xl bg-[#047857] px-5 py-3.5 text-[18px] font-extrabold text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600';

export const NOP_SECONDARY_BTN_CLASS =
  'min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-400 bg-white px-4 py-2.5 text-[17px] font-bold text-slate-900 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50';

export const NOP_EXIT_BTN_CLASS =
  'min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-2.5 text-[17px] font-bold text-rose-800 transition hover:bg-rose-100 active:scale-[0.99]';

export const NOP_HELPER_TEXT_CLASS =
  'mt-2 text-[17px] font-medium leading-relaxed text-slate-700';

export const NOP_LOCKED_REASON_CLASS =
  'mt-2.5 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-[17px] font-bold leading-relaxed text-amber-950';

export const NOP_OPTION_CARD_BASE_CLASS =
  'min-h-[64px] w-full rounded-2xl border-2 p-4 text-left transition-all duration-200 cursor-pointer flex items-center gap-3.5 text-[17px] sm:text-[18px] font-bold leading-snug';

export const NOP_OPTION_CARD_ACTIVE_CLASS =
  'border-[#1E3A8A] bg-[#1E3A8A] text-white shadow-sm';

export const NOP_OPTION_CARD_IDLE_CLASS =
  'border-slate-400 bg-white text-slate-900 hover:border-[#1D4ED8] hover:bg-blue-50/40';

export const NOP_OPTION_CARD_LOCKED_CLASS =
  'border-slate-300 bg-[#F1F5F9] text-slate-500 cursor-not-allowed opacity-75';

export {
  guidedFieldBaseClass,
  guidedFieldActiveClass,
  guidedHelperClass,
  elderButtonFocusClass,
  elderSoftTransitionClass,
  elderReadableTextClass,
  elderStrongTextClass,
  elderDisabledClass,
  elderLowMotionPulseClass,
};
