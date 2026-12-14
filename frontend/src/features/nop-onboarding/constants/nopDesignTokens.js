/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/constants/nopDesignTokens.js
 * DATETIME   : 2026-12-14T12:05:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE3
 * DESCRIPTION:
 * - Token giao diện Elder-First cho luồng NOP v3.1.0-FINAL-FROZEN.
 * - Kế thừa trực tiếp elderMotionTokens.js (EGAL Foundation Layer), khóa chuẩn
 *   vùng chạm >= 48px-54px và cỡ chữ hướng dẫn >= 16px (text-base).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopDesignTokens.js kế thừa elderMotionTokens.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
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

export const NOP_TOUCH_TARGET_CLASS = 'min-h-[48px] sm:min-h-[52px]';
export const NOP_PRIMARY_CTA_CLASS =
  'min-h-[52px] w-full rounded-2xl bg-emerald-700 px-5 py-3 text-base sm:text-lg font-extrabold text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600';
export const NOP_SECONDARY_BTN_CLASS =
  'min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50';
export const NOP_EXIT_BTN_CLASS =
  'min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-rose-200 bg-rose-50 px-4 py-2.5 text-base font-bold text-rose-800 transition hover:bg-rose-100 active:scale-[0.99]';
export const NOP_HELPER_TEXT_CLASS =
  'mt-2 text-base font-semibold leading-relaxed text-slate-700';
export const NOP_LOCKED_REASON_CLASS =
  'mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-base font-bold leading-snug text-amber-950';

export const NOP_OPTION_CARD_BASE_CLASS =
  'min-h-[54px] w-full rounded-2xl border-2 p-4 text-left transition-all duration-300 cursor-pointer flex items-start gap-3.5';
export const NOP_OPTION_CARD_ACTIVE_CLASS =
  'border-emerald-600 bg-emerald-50/90 text-emerald-950 shadow-sm';
export const NOP_OPTION_CARD_IDLE_CLASS =
  'border-slate-300 bg-white text-slate-900 hover:border-emerald-400 hover:bg-slate-50';
export const NOP_OPTION_CARD_LOCKED_CLASS =
  'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed opacity-75';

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
