/**
 * =============================================================================
 * PATH        : src/features/mfo/components/shared/ElderAlertOverlay.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.0.1-PHASE15
 * DESCRIPTION : Hệ thống thông báo & cảnh báo trọng yếu thay thế Toast (No Toast Policy):
 *               - InlineNoticeBanner: Banner cố định trên trang có nút [Nghe] và [X].
 *               - ElderAlertOverlay: Modal chiếm ~3/4 màn hình, làm mờ nền phía sau,
 *                 luôn ở mức cao nhất (z-50), có nút [Nghe] và nút [Đã hiểu].
 * CHANGELOGS  :
 * - 2026-11-27T09:52:00+07:00 | v1.0.0-PHASE15 | Tạo mới theo quy chuẩn Elder Support & No Toast.
 * - 2026-11-27T10:02:00+07:00 | v1.0.1-PHASE15 | Đồng bộ gói bàn giao v2.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Không phỏng đoán.
 */

import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, Volume2, X } from 'lucide-react';
import { triggerVietnameseSpeech } from './CollapsibleCard';

const VARIANT_CONFIG = {
  info: {
    icon: Info,
    box: 'bg-blue-50 border-blue-300 text-blue-950',
    iconColor: 'text-blue-700',
    cta: 'bg-slate-800 text-white active:bg-slate-900',
  },
  warning: {
    icon: AlertTriangle,
    box: 'bg-amber-50 border-amber-300 text-amber-950',
    iconColor: 'text-amber-700',
    cta: 'bg-amber-600 text-white active:bg-amber-700',
  },
  success: {
    icon: CheckCircle2,
    box: 'bg-emerald-50 border-emerald-300 text-emerald-950',
    iconColor: 'text-emerald-700',
    cta: 'bg-emerald-600 text-white active:bg-emerald-700',
  },
  danger: {
    icon: AlertTriangle,
    box: 'bg-red-50 border-red-300 text-red-950',
    iconColor: 'text-red-700',
    cta: 'bg-red-700 text-white active:bg-red-800',
  },
};

export function InlineNoticeBanner({
  variant = 'info',
  message,
  onSpeak,
  onClose,
  actionNode,
  className = '',
}) {
  if (!message) return null;
  const cfg = VARIANT_CONFIG[variant] || VARIANT_CONFIG.info;
  const IconComp = cfg.icon;

  return (
    <div
      role="status"
      className={`rounded-2xl border p-3.5 sm:p-4 ${cfg.box} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <IconComp className={`mt-0.5 h-6 w-6 shrink-0 ${cfg.iconColor}`} />
          <div className="min-w-0 flex-1 text-base font-medium leading-relaxed">
            <p>{message}</p>
            {actionNode && <div className="mt-3">{actionNode}</div>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => triggerVietnameseSpeech(message, onSpeak)}
            aria-label="Nghe nội dung thông báo"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-[15px] font-medium text-slate-800 active:bg-slate-100"
          >
            <Volume2 className="h-5 w-5 shrink-0 text-blue-700" />
            <span>Nghe</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng thông báo"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 active:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ElderAlertOverlay({
  open,
  variant = 'info',
  title,
  message,
  onSpeak,
  onAcknowledge,
  acknowledgeLabel = 'Đã hiểu',
  secondaryAction,
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const cfg = VARIANT_CONFIG[variant] || VARIANT_CONFIG.info;
  const IconComp = cfg.icon;
  const fullSpeechText = [title, message].filter(Boolean).join('. ');

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="elder-alert-title"
      aria-describedby="elder-alert-desc"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div className="flex min-h-[70vh] max-h-[85vh] w-full max-w-lg flex-col justify-between rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div
            className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 ${cfg.box}`}
          >
            <IconComp className={`h-6 w-6 shrink-0 ${cfg.iconColor}`} />
            <span className="text-base font-semibold">Thông báo quan trọng</span>
          </div>

          <button
            type="button"
            onClick={() => triggerVietnameseSpeech(fullSpeechText, onSpeak)}
            aria-label="Nghe nội dung thông báo"
            className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-blue-300 bg-blue-50 px-4 text-base font-semibold text-blue-950 active:bg-blue-100"
          >
            <Volume2 className="h-6 w-6 shrink-0 text-blue-700" />
            <span>Nghe</span>
          </button>
        </div>

        <div className="my-6 space-y-3 overflow-y-auto">
          <h2
            id="elder-alert-title"
            className="text-xl sm:text-2xl font-bold leading-snug text-slate-900"
          >
            {title}
          </h2>
          <p
            id="elder-alert-desc"
            className="whitespace-pre-line text-base sm:text-lg leading-relaxed text-slate-700"
          >
            {message}
          </p>
        </div>

        <div className="flex flex-col items-stretch justify-end gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
          {secondaryAction}
          <button
            type="button"
            onClick={onAcknowledge}
            className={`min-h-[52px] w-full rounded-2xl px-6 text-lg font-semibold shadow-sm sm:w-auto sm:min-w-[160px] ${cfg.cta}`}
          >
            {acknowledgeLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
