/**
 * =============================================================================
 * PATH        : src/features/mfo/components/CanonicalRedirectBanner.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.1-PHASE15-HARDENED
 * DESCRIPTION : Banner thông báo chuyển hướng hồ sơ chuẩn (FE-03) tinh chỉnh theo
 *               PLAN-MFO-2026-SCREEN-DESIGN V2.0 Mục 2.5 & Mục 4:
 *               - Vị trí Static Top-of-Content (không dùng fixed hay sticky đè phả đồ).
 *               - Câu chữ 1 dòng thân thiện với người cao tuổi:
 *                 "Hồ sơ cũ đã được gộp vào bản chuẩn của [Họ Tên] — Bạn đang xem hồ sơ chính thức."
 *               - Tích hợp nút đọc thành tiếng [Nghe] và nút đóng [X] (>= 44x44px) theo phiên xem.
 * CHANGELOGS  :
 * - 2026-11-26T08:20:00+07:00 | v1.0.0-FE03 | Khởi tạo CanonicalRedirectBanner.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED | Chuẩn hóa câu 1 dòng, nút [Nghe] & [X].
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info, Volume2, X } from 'lucide-react';
import { formatDisplayValue } from '../utils/formatDisplayValue';
import { triggerVietnameseSpeech } from './shared/CollapsibleCard';

export function CanonicalRedirectBanner({ redirect, canonicalName, onSpeak }) {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(false);
  }, [redirect?.to, redirect?.from]);

  if (!redirect?.to || dismissed) return null;

  const resolvedName = formatDisplayValue(
    canonicalName ||
      redirect.targetName ||
      redirect.target_name ||
      redirect.canonicalName ||
      redirect.fullName,
    'short',
    'thành viên chính thức'
  );

  const bannerMessage = `Hồ sơ cũ đã được gộp vào bản chuẩn của ${resolvedName} — Bạn đang xem hồ sơ chính thức.`;

  return (
    <div
      role="status"
      className="border-b border-blue-200 bg-blue-50 px-3 py-2.5 sm:px-4 text-blue-950"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Info className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm sm:text-base font-medium leading-snug text-blue-950">
            Hồ sơ cũ đã được gộp vào bản chuẩn của{' '}
            <strong className="font-bold">{resolvedName}</strong> — Bạn đang
            xem hồ sơ chính thức.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {redirect.isPreviewNotice && (
            <button
              type="button"
              onClick={() => navigate(`/members/${redirect.to}/profile`)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-700 px-3 text-sm font-medium text-white active:bg-blue-800"
            >
              Xem hồ sơ chuẩn
            </button>
          )}

          <button
            type="button"
            onClick={() => triggerVietnameseSpeech(bannerMessage, onSpeak)}
            aria-label="Nghe thông báo gộp hồ sơ"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-white px-3 text-sm font-medium text-blue-900 active:bg-blue-100"
          >
            <Volume2 className="h-5 w-5 shrink-0 text-blue-700" />
            <span className="hidden sm:inline">Nghe</span>
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Đóng thông báo này"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-blue-300 bg-white text-blue-900 active:bg-blue-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default CanonicalRedirectBanner;
