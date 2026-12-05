/**
 * =============================================================================
 * PATH        : src/features/mfo/components/shared/CollapsibleCard.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.0.1-PHASE15
 * DESCRIPTION : Component Collapsible Accordion Card chuẩn Mobile-First & Elder Support.
 *               Luôn có nút Đóng lại / Mở ra >= 44x44px, nút [Nghe] hướng dẫn TTS,
 *               và ép mở mặc định (defaultOpen=true) khi chứa cảnh báo lỗi/xung đột.
 * CHANGELOGS  :
 * - 2026-11-27T09:52:00+07:00 | v1.0.0-PHASE15 | Tạo mới theo chuẩn Mục 3.2 & 3.4 của
 *   PLAN-MFO-2026-SCREEN-DESIGN V2.0.
 * - 2026-11-27T10:02:00+07:00 | v1.0.1-PHASE15 | Xác nhận dependency lucide-react 0.363.0
 *   có sẵn trong package.json và đồng bộ gói bàn giao v2.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Không phỏng đoán.
 */

import React, { useState, useEffect, useId } from 'react';
import { ChevronDown, ChevronUp, Volume2 } from 'lucide-react';

const TONE_STYLES = {
  default: {
    wrapper: 'bg-white border-slate-200',
    header: 'text-slate-900',
  },
  warning: {
    wrapper: 'bg-amber-50 border-amber-300',
    header: 'text-amber-950',
  },
  info: {
    wrapper: 'bg-blue-50 border-blue-300',
    header: 'text-blue-950',
  },
  success: {
    wrapper: 'bg-emerald-50 border-emerald-300',
    header: 'text-emerald-950',
  },
  danger: {
    wrapper: 'bg-red-50 border-red-300',
    header: 'text-red-950',
  },
};

export function triggerVietnameseSpeech(text, onSpeak) {
  if (!text) return;
  if (typeof onSpeak === 'function') {
    onSpeak(text);
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(String(text));
    utterance.lang = 'vi-VN';
    utterance.rate = 0.92;
    const voice = synth
      .getVoices()
      .find((item) => item.lang === 'vi-VN' || item.lang.startsWith('vi'));
    if (voice) utterance.voice = voice;
    synth.cancel();
    synth.speak(utterance);
  }
}

export default function CollapsibleCard({
  title,
  summary,
  icon,
  badge,
  tone = 'default',
  defaultOpen = false,
  forceOpen = false,
  voiceText,
  onSpeak,
  className = '',
  children,
}) {
  const [isOpen, setIsOpen] = useState(Boolean(defaultOpen || forceOpen));
  const contentId = useId();
  const styles = TONE_STYLES[tone] || TONE_STYLES.default;

  useEffect(() => {
    if (forceOpen) {
      setIsOpen(true);
    }
  }, [forceOpen]);

  const effectiveVoiceText =
    voiceText || [title, summary].filter(Boolean).join('. ');

  return (
    <section
      className={`rounded-2xl border shadow-sm transition-colors ${styles.wrapper} ${className}`}
    >
      <div className="flex items-start justify-between gap-3 p-4">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls={contentId}
          className="flex min-h-[44px] flex-1 items-start gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-700"
        >
          {icon && (
            <span className="mt-0.5 shrink-0 text-current" aria-hidden="true">
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={`text-base sm:text-lg font-semibold leading-snug ${styles.header}`}
              >
                {title}
              </h3>
              {badge}
            </div>
            {!isOpen && summary && (
              <p className="mt-1 text-base text-slate-600 line-clamp-2">
                {summary}
              </p>
            )}
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-3">
          {effectiveVoiceText && (
            <button
              type="button"
              onClick={() => triggerVietnameseSpeech(effectiveVoiceText, onSpeak)}
              aria-label={`Nghe hướng dẫn mục ${title}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-[15px] font-medium text-slate-800 active:bg-slate-100"
            >
              <Volume2 className="h-5 w-5 shrink-0 text-blue-700" />
              <span className="hidden sm:inline">Nghe</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            aria-controls={contentId}
            aria-label={isOpen ? `Thu gọn ${title}` : `Mở rộng ${title}`}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-[15px] font-medium text-slate-700 active:bg-slate-100"
          >
            <span className="text-sm font-medium">
              {isOpen ? 'Thu gọn' : 'Mở ra'}
            </span>
            {isOpen ? (
              <ChevronUp className="h-5 w-5 shrink-0" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0" />
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          id={contentId}
          className="border-t border-slate-200/80 px-4 pb-4 pt-3 text-base text-slate-800"
        >
          {children}
        </div>
      )}
    </section>
  );
}
