/**
 * PATH       : src/components/common/BlockingLoadingOverlay.jsx
 * DATETIME   : 2026-12-16T10:40:00+07:00
 * VERSION    : 1.1.0-ISO29148-PORTAL
 * DESCRIPTION: Vòng quay chặn màn hình chuyên dụng cho các thao tác có transaction khóa hàng.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import AudioHelpButton from '../../features/elder-doctrine/components/AudioHelpButton';

export default function BlockingLoadingOverlay({
  isOpen,
  message = 'Đang xử lý, bác vui lòng chờ giây lát...',
}) {
  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2147483646] flex items-center justify-center bg-slate-950/55 backdrop-blur-sm transition-opacity p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loading-message"
    >
      <div className="bg-white rounded-2xl shadow-2xl border-2 border-blue-200 p-6 md:p-8 flex flex-col items-center max-w-md w-full text-center animate-in fade-in zoom-in-95 duration-200">
        <Loader2 className="w-14 h-14 text-blue-600 animate-spin mb-4" aria-hidden="true" />

        <div className="flex items-center justify-center gap-2 mb-2">
          <h3 id="loading-message" className="text-lg md:text-xl font-black text-slate-900 leading-snug">
            {message}
          </h3>
          <AudioHelpButton text={message} ariaLabel="Nghe thông báo trạng thái" />
        </div>

        <p className="text-slate-600 text-base mt-2">
          Hệ thống đang lưu dữ liệu an toàn. Bác vui lòng không đóng trang này.
        </p>
      </div>
    </div>,
    document.body
  );
}
