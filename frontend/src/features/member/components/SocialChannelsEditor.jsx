/**
 * ============================================================================
 * PATH       : src/features/member/components/SocialChannelsEditor.jsx
 * DATE       : 2026-12-23T11:26:00+07:00
 * DESCRIPTION:
 * - Component dùng chung (SSOT) cho Kênh mạng xã hội & Mã QR kết nối (R2).
 * - Tái sử dụng trên OpHubPage.jsx (/op) và MemberProfilePage.jsx (/me/profile).
 * - Sử dụng API Media sẵn có:
 *   + POST /api/media/upload (entity_type='MEMBER', purpose='OTHER', có tenant_id).
 *   + GET  /api/media/:id/url (lấy presigned URL thật từ private R2 bucket).
 *   + DELETE /api/media/:id (xóa ảnh QR cũ khi Đổi ảnh hoặc Xóa kênh).
 * - Mọi thông báo lỗi đều đi qua MfoAlarmOverlay (enqueueMfoAlarm).
 * ============================================================================
 */

import React, { useEffect, useRef, useState } from 'react';
import apiClient from '../../../lib/apiClient.js';
import { enqueueMfoAlarm } from '../../mfo/lib/mfoAlarmStore.js';

const inputCls =
  'w-full rounded-2xl border border-slate-200 px-4 py-3 text-base font-semibold text-slate-800 outline-none focus:border-indigo-400';

async function decodeQrFromImage(fileOrUrl) {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return '';
  try {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const srcUrl =
      typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = srcUrl;
    });
    const codes = await detector.detect(img);
    if (typeof fileOrUrl !== 'string') URL.revokeObjectURL(srcUrl);
    return codes?.[0]?.rawValue ? String(codes[0].rawValue).trim() : '';
  } catch {
    return '';
  }
}

export default function SocialChannelsEditor({
  channels = [],
  onChange,
  memberId = '',
  tenantId = '',
  memberName = '',
  allowQrUpload = true,
}) {
  const [uploadingChannelId, setUploadingChannelId] = useState(null);
  const resolvedIdsRef = useRef(new Set());

  // Tự động lấy presigned URL thật từ R2 cho các kênh có qr_media_id nhưng chưa có qr_url
  useEffect(() => {
    const missing = (channels || []).filter(
      (c) =>
        c &&
        c.qr_media_id &&
        (!c.qr_url || String(c.qr_url).startsWith('blob:')) &&
        !resolvedIdsRef.current.has(c.qr_media_id)
    );
    if (missing.length === 0) return;

    missing.forEach((c) => resolvedIdsRef.current.add(c.qr_media_id));

    let cancelled = false;
    Promise.all(
      missing.map(async (c) => {
        try {
          const r = await apiClient.get(`/media/${encodeURIComponent(c.qr_media_id)}/url`);
          const url = r?.data?.data?.url || r?.data?.url || '';
          if (!url) resolvedIdsRef.current.delete(c.qr_media_id);
          return { id: c.id, url };
        } catch {
          resolvedIdsRef.current.delete(c.qr_media_id);
          return { id: c.id, url: '' };
        }
      })
    ).then((pairs) => {
      if (cancelled) return;
      const urlMap = new Map(pairs.filter((p) => p.url).map((p) => [p.id, p.url]));
      if (urlMap.size === 0) return;
      onChange(
        (channels || []).map((ch) =>
          urlMap.has(ch.id) ? { ...ch, qr_url: urlMap.get(ch.id) } : ch
        )
      );
    });

    return () => {
      cancelled = true;
    };
  }, [channels, onChange]);

  const handleAddChannel = () => {
    const newCh = {
      id: `ch_${Date.now()}`,
      platform: '',
      label: '',
      value: '',
      qr_media_id: '',
      qr_url: '',
      is_contact_public: true,
    };
    onChange([...(channels || []), newCh]);
  };

  return (
    <div className="space-y-3 pt-2 border-t border-slate-100">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-black text-slate-800">
          Kênh mạng xã hội &amp; Mã QR kết nối
        </span>
        <button
          type="button"
          onClick={handleAddChannel}
          className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100"
        >
          + Thêm kênh
        </button>
      </div>

      {(channels || []).length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-500">
          Chưa có kênh mạng xã hội nào. Bấm &quot;+ Thêm kênh&quot; để khai báo Zalo, Telegram, Facebook, WhatsApp... kèm ảnh QR.
        </p>
      ) : (
        (channels || []).map((ch, idx) => {
          const updateCh = (patch) => {
            onChange(
              (channels || []).map((item) =>
                item.id === ch.id ? { ...item, ...patch } : item
              )
            );
          };

          const removeCh = () => {
            if (ch.qr_media_id) {
              apiClient.delete(`/media/${encodeURIComponent(ch.qr_media_id)}`).catch(() => {});
            }
            onChange((channels || []).filter((item) => item.id !== ch.id));
          };

          const handleQrUpload = async (e) => {
            const file = e.target.files?.[0];
            if (!file || !memberId) return;
            setUploadingChannelId(ch.id);
            try {
              const fd = new FormData();
              fd.append('file', file);
              fd.append('entity_type', 'MEMBER');
              fd.append('entity_id', memberId);
              if (tenantId) {
                fd.append('tenant_id', tenantId);
              }
              fd.append('purpose', 'OTHER');
              fd.append('caption', `QR ${ch.platform || 'SOCIAL'} - ${memberName || ''}`);

              const res = await apiClient.post('/media/upload', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
              });
              const uploaded = res?.data?.data || res?.data || {};
              const prevMediaId = ch.qr_media_id || '';
              const mediaId = uploaded.id || uploaded.media_id || '';
              let previewUrl = uploaded.read_url || uploaded.file_url || uploaded.url || '';

              if (!previewUrl && mediaId) {
                try {
                  const urlRes = await apiClient.get(`/media/${encodeURIComponent(mediaId)}/url`);
                  previewUrl = urlRes?.data?.data?.url || urlRes?.data?.url || '';
                } catch {
                  previewUrl = '';
                }
              }
              if (!previewUrl) previewUrl = URL.createObjectURL(file);

              updateCh({ qr_media_id: mediaId, qr_url: previewUrl });

              // Không lưu version cho QR: xóa file cũ trên R2 để tiết kiệm dung lượng
              if (prevMediaId && prevMediaId !== mediaId) {
                apiClient.delete(`/media/${encodeURIComponent(prevMediaId)}`).catch(() => {});
              }
            } catch (err) {
              enqueueMfoAlarm(
                err?.response?.data?.message || 'Không tải lên được ảnh QR. Vui lòng thử lại.',
                { type: 'ERROR', code: 'QR_UPLOAD_ERROR' }
              );
            } finally {
              setUploadingChannelId(null);
              e.target.value = '';
            }
          };

          const rawVal = String(ch.value || '').trim();
          const digits = rawVal.replace(/\D+/g, '');
          let appHref = '';
          if (/^https?:\/\//i.test(rawVal)) {
            appHref = rawVal;
          } else if (ch.platform === 'ZALO' && digits.length >= 9) {
            appHref = `zalo://conversation?phone=${digits}`;
          } else if (ch.platform === 'TELEGRAM' && rawVal) {
            appHref = `tg://resolve?domain=${rawVal.replace(/^@/, '')}`;
          } else if (ch.platform === 'WHATSAPP' && digits.length >= 9) {
            appHref = `whatsapp://send?phone=${digits}`;
          } else if (ch.platform === 'FACEBOOK' && rawVal) {
            appHref = `https://facebook.com/${rawVal.replace(/^@/, '')}`;
          }

          return (
            <div key={ch.id || idx} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <select
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800"
                  value={ch.platform || ''}
                  onChange={(e) => updateCh({ platform: e.target.value })}
                >
                  <option value="">Bấm để chọn</option>
            <option value="ZALO">Zalo</option>
                  <option value="TELEGRAM">Telegram</option>
                  <option value="FACEBOOK">Facebook / Messenger</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="VIBER">Viber</option>
                  <option value="WEBSITE">Website</option>
                  <option value="OTHER">Khác</option>
                </select>
                <button
                  type="button"
                  onClick={removeCh}
                  className="rounded-xl border border-rose-200 bg-white px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  Xóa
                </button>
              </div>

              <input
                className={inputCls}
                placeholder="SĐT / Username / Đường dẫn mời..."
                value={ch.value || ''}
                onChange={(e) => updateCh({ value: e.target.value })}
              />

              {(!allowQrUpload || !memberId) ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    Ảnh QR kết nối có thể tải lên sau khi hồ sơ được Ban Quản trị duyệt.
                  </span>
                  {(ch.qr_decoded_url || appHref) ? (
                    <a
                      href={ch.qr_decoded_url || appHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      Kết nối
                    </a>
                  ) : null}
                </div>
              ) : (
                <div data-qr-frame="true" className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5">
                <div className="flex items-start gap-3">
                  {ch.qr_url ? (
                    <a
                      href={appHref || ch.qr_url}
                      target="_blank"
                      rel="noreferrer"
                      title="Bấm để mở ứng dụng / xem ảnh QR"
                      className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-emerald-400 bg-white shadow-sm block"
                    >
                      <img
                        src={ch.qr_url}
                        alt={`QR ${ch.platform}`}
                        className="h-full w-full object-contain"
                      />
                    </a>
                  ) : (
                    <label className="flex h-24 w-24 shrink-0 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/60 px-1 text-center text-[11px] font-bold text-indigo-800 hover:bg-indigo-100">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingChannelId === ch.id}
                        onChange={handleQrUpload}
                      />
                      <span>
                        {uploadingChannelId === ch.id ? 'Đang tải...' : 'Bấm tải\nảnh QR'}
                      </span>
                    </label>
                  )}

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {appHref ? (
                        <a
                          href={ch.qr_decoded_url || appHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                        >
                          Kết nối
                        </a>
                      ) : null}

                      {ch.qr_url ? (
                        <a
                          href={ch.qr_url}
                          download={`qr-${(ch.platform || 'social').toLowerCase()}.png`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          Tải về
                        </a>
                      ) : null}

                      <label className="inline-flex cursor-pointer items-center rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingChannelId === ch.id}
                          onChange={handleQrUpload}
                        />
                        <span>
                          {uploadingChannelId === ch.id
                            ? 'Đang tải...'
                            : ch.qr_url
                              ? 'Đổi ảnh'
                              : 'Tải lên'}
                        </span>
                      </label>
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-indigo-600"
                        checked={ch.is_contact_public !== false}
                        onChange={(e) => updateCh({ is_contact_public: e.target.checked })}
                      />
                      <span>Công khai kết nối</span>
                    </label>
                  </div>
                </div>
              </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}