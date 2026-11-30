/**
 * =============================================================================
 * PATH        : src/features/mfo/components/shared/StickyActionLayout.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.0.1-PHASE15
 * DESCRIPTION : Khung bố cục 1 cột dọc Mobile-First (360px-390px) có thanh hành động cố định
 *               dưới đáy (sticky bottom-0) và đệm đáy bắt buộc pb-28 để chống che khuất nội dung.
 * CHANGELOGS  :
 * - 2026-11-27T09:52:00+07:00 | v1.0.0-PHASE15 | Tạo mới theo quy chuẩn Thumb-Zone Action Bar.
 * - 2026-11-27T10:02:00+07:00 | v1.0.1-PHASE15 | Đồng bộ gói bàn giao v2.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Không phỏng đoán.
 */

import React from 'react';
import { ArrowLeft, Volume2 } from 'lucide-react';
import { triggerVietnameseSpeech } from './CollapsibleCard';

export default function StickyActionLayout({
  title,
  subtitle,
  onBack,
  backLabel = 'Quay lại',
  pageVoiceText,
  onSpeak,
  topBanner,
  footerActions,
  children,
}) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {topBanner && <div className="w-full">{topBanner}</div>}

      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-[15px] font-medium text-slate-700 active:bg-slate-100"
              >
                <ArrowLeft className="h-5 w-5 shrink-0" />
                <span className="hidden sm:inline">{backLabel}</span>
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold leading-tight text-slate-900">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-0.5 text-sm sm:text-base text-slate-600">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {pageVoiceText && (
            <button
              type="button"
              onClick={() => triggerVietnameseSpeech(pageVoiceText, onSpeak)}
              aria-label="Nghe hướng dẫn sử dụng màn hình này"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] font-medium text-slate-800 active:bg-slate-100"
            >
              <Volume2 className="h-5 w-5 shrink-0 text-blue-700" />
              <span>Nghe</span>
            </button>
          )}
        </div>
      </header>

      <main
        className={`mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 pt-4 ${
          footerActions ? 'pb-28' : 'pb-10'
        }`}
      >
        {children}
      </main>

      {footerActions && (
        <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur-sm">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3">
            {footerActions}
          </div>
        </div>
      )}
    </div>
  );
}
