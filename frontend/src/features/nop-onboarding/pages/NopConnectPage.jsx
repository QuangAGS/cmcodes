/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/pages/NopConnectPage.jsx
 * DESCRIPTION:
 * - Trang kết nối trước với CLAN_ADMIN (/onboarding/connect) theo NOP-AMEND-003 v3.1.6.
 * - Hiển thị kênh liên hệ từ tenant_social_spaces nếu đã cấu hình.
 * - Fallback rõ ràng nếu dòng họ chưa cấu hình kênh liên hệ + nút tiếp tục /onboarding/nop.
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Loader2, MessageCircle, QrCode } from 'lucide-react';
import apiClient from '../../../lib/apiClient.js';

export default function NopConnectPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tenantId = searchParams.get('tenantId') || '';

  const [loading, setLoading] = useState(Boolean(tenantId));
  const [tenant, setTenant] = useState(null);
  const [socialSpaces, setSocialSpaces] = useState([]);

  useEffect(() => {
    if (!tenantId) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    apiClient
      .get(`/public/tenants/${encodeURIComponent(tenantId)}/connect-info`)
      .then((res) => {
        if (!active) return;
        const data = res?.data?.data || res?.data || {};
        setTenant(data.tenant || null);
        setSocialSpaces(Array.isArray(data.socialSpaces) ? data.socialSpaces : []);
      })
      .catch(() => {
        if (!active) return;
        setSocialSpaces([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantId]);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="space-y-1.5">
          <h1 className="text-[22px] font-black text-slate-900">
            Kết nối Ban Quản trị dòng họ
          </h1>
          <p className="text-[17px] text-slate-700 leading-relaxed">
            {tenant?.name
              ? `Trước khi khai hồ sơ gia nhập ${tenant.name}, bác có thể kết nối trực tiếp với Ban Quản trị để được hướng dẫn.`
              : 'Trước khi khai hồ sơ gia nhập, bác có thể kết nối trực tiếp với Ban Quản trị dòng họ để được hướng dẫn.'}
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-blue-200 bg-blue-50/60 px-5 py-10 text-center">
            <Loader2 size={44} className="animate-spin text-[#1D4ED8]" />
            <p className="text-[19px] font-extrabold text-[#1E3A8A]">
              Đang tải kênh liên hệ của dòng họ...
            </p>
            <p className="text-[16px] font-medium text-slate-600">
              Bác vui lòng chờ trong giây lát.
            </p>
          </div>
        ) : socialSpaces.length > 0 ? (
          <div className="space-y-3">
            {socialSpaces.map((sp, idx) => {
              const buildAppLaunchHref = (item) => {
                const raw = String(item.invite_url || item.description || '').trim();
                const platform = String(item.platform || '').toUpperCase();
                const digits = raw.replace(/\D+/g, '');
                if (item.qr_decoded_url) return item.qr_decoded_url;
                if (platform === 'ZALO' && digits.length >= 9) {
                  return `zalo://conversation?phone=${digits}`;
                }
                if (platform === 'TELEGRAM' && raw && !/^https?:\/\//i.test(raw)) {
                  return `tg://resolve?domain=${raw.replace(/^@/, '')}`;
                }
                if (platform === 'WHATSAPP' && digits.length >= 9) {
                  return `whatsapp://send?phone=${digits}`;
                }
                if (/^https?:\/\//i.test(raw)) return raw;
                if (platform === 'FACEBOOK' && raw) {
                  return `https://facebook.com/${raw.replace(/^@/, '')}`;
                }
                return '';
              };
              const launchHref = buildAppLaunchHref(sp);
              const qrSrc = sp.qr_url || '';

              return (
                <div
                  key={sp.id || idx}
                  className="rounded-2xl border-2 border-blue-200 bg-blue-50/50 p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 text-[18px] font-extrabold text-[#1E3A8A]">
                    <MessageCircle size={22} className="shrink-0" />
                    <span>{sp.name || sp.platform || 'Kênh liên hệ dòng họ'}</span>
                  </div>

                  {sp.description && (
                    <p className="text-[17px] font-medium text-slate-800">{sp.description}</p>
                  )}

                  <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                    {qrSrc ? (
                      <a
                        href={launchHref || qrSrc}
                        target="_blank"
                        rel="noreferrer"
                        title="Bấm để kết nối ứng dụng"
                        className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-emerald-400 bg-white shadow-sm block"
                      >
                        <img
                          src={qrSrc}
                          alt={`QR ${sp.platform || 'kết nối'}`}
                          className="h-full w-full object-contain"
                        />
                      </a>
                    ) : null}

                    <div className="flex flex-wrap gap-2">
                      {launchHref ? (
                        <a
                          href={launchHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-[15px] font-bold text-white hover:bg-indigo-700"
                        >
                          <QrCode size={18} />
                          <span>Kết nối</span>
                        </a>
                      ) : null}

                      {qrSrc ? (
                        <a
                          href={qrSrc}
                          download={`qr-${String(sp.platform || 'social').toLowerCase()}.png`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-bold text-slate-800 hover:bg-slate-100"
                        >
                          Tải về
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-[17px] leading-relaxed text-amber-950 font-medium">
            Dòng họ này chưa cấu hình kênh liên hệ. Bác có thể tiếp tục khai hồ sơ hoặc liên hệ qua email hỗ trợ.
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/onboarding/nop'))}
            className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-5 text-[17px] font-bold text-slate-800 hover:bg-slate-50"
          >
            <ArrowLeft size={20} />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/onboarding/nop')}
            className="min-h-[52px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-[17px] font-extrabold text-white hover:bg-[#1E3A8A]"
          >
            <span>Tiếp tục khai hồ sơ</span>
            <ArrowRight size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
