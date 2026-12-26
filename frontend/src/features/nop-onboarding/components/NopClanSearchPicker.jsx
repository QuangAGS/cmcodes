/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopClanSearchPicker.jsx
 * DATETIME   : 2026-12-15T16:15:00+07:00
 * VERSION    : 2.0.0-SMOKE-IMP5-CLAN-BRANCH-PICKER
 * DESCRIPTION:
 * - Form tìm kiếm & nhận diện Dòng họ (slug, logo_url, slogan, mô tả, địa chỉ
 *   gốc origin_address_text) kết hợp chọn Chi / Phái (branches) cho Mục I NOP.
 * - Hiển thị thông báo/cảnh báo chuẩn hóa qua MfoAlarmOverlay (enqueueMfoAlarm).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Loader2,
  Landmark,
  ShieldCheck,
  MapPin,
  Quote,
  Hash,
  GitFork,
} from 'lucide-react';
import { enqueueMfoAlarm } from '../../mfo/lib/mfoAlarmStore.js';
import { useTts } from '../../../shared/hooks/useTts.js';
import useTurnstileFailClosed, {
  isTurnstileChallengeError,
  extractApiErrorInfo,
} from '../../../shared/hooks/useTurnstileFailClosed.js';
import { getPhase2UserMessage } from '../../onboarding/constants/phase2MessageCatalog.js';
import { searchPublicTenants } from '../api/nopApi.js';

const TURNSTILE_SDK_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function ensureTurnstileSdkLoaded() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.turnstile && typeof window.turnstile.render === 'function') return;

  const existing = document.querySelector(
    'script[src*="challenges.cloudflare.com/turnstile"]'
  );
  if (existing) return;

  const script = document.createElement('script');
  script.src = TURNSTILE_SDK_SRC;
  script.async = true;
  script.defer = true;
  document.head.appendChild(script);
}

export default function NopClanSearchPicker({
  selectedTenant = null,
  selectedBranchId = '',
  selectedBranchName = '',
  onSelectTenant,
  onSelectBranch,
  onClearTenant,
  disabled = false,
}) {
  const { speak } = useTts();
  const [searchKeyword, setSearchKeyword] = useState(selectedTenant?.name || '');
  const [tenantResults, setTenantResults] = useState([]);
  const [tenantLoading, setTenantLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  const searchTimerRef = useRef(null);
  const lastKeywordRef = useRef('');
  const executeSearchRef = useRef(null);
  const challengeBoxRef = useRef(null);

  useEffect(() => {
    ensureTurnstileSdkLoaded();
  }, []);

  useEffect(() => {
    if (selectedTenant?.name && !searchKeyword) {
      setSearchKeyword(selectedTenant.name);
    }
  }, [selectedTenant, searchKeyword]);

  useEffect(() => {
    if (rateLimitSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setRateLimitSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitSeconds]);

  const turnstile = useTurnstileFailClosed({
    onVerifySuccess: (verifiedToken) => {
      if (lastKeywordRef.current && executeSearchRef.current) {
        executeSearchRef.current(lastKeywordRef.current, {
          turnstileToken: verifiedToken,
          isAutoRetry: true,
        });
      }
    },
    onVerifyError: (captchaErr) => {
      const msgObj = getPhase2UserMessage('TURNSTILE_FAILED', {
        message: captchaErr?.message,
      });
      enqueueMfoAlarm(`${msgObj.title}: ${msgObj.message}`, {
        type: 'ERROR',
        code: 'TURNSTILE_FAILED',
      });
    },
  });

  const turnstileRef = useRef(turnstile);
  turnstileRef.current = turnstile;
  const rateLimitRef = useRef(rateLimitSeconds);
  rateLimitRef.current = rateLimitSeconds;

  const executeSearch = useCallback(
    async (keyword, options = {}) => {
      const { turnstileToken: overrideToken, isAutoRetry = false } = options;
      const q = String(keyword || '').trim();

      if (q.length < 2) {
        setTenantResults([]);
        setHasSearched(false);
        return;
      }

      if (rateLimitRef.current > 0 && !isAutoRetry) {
        return;
      }

      lastKeywordRef.current = q;
      const ctrl = turnstileRef.current;

      if (
        !isAutoRetry &&
        ctrl?.isChallengeVisible &&
        !overrideToken &&
        !ctrl?.turnstileToken
      ) {
        return;
      }

      if (!isAutoRetry) {
        ctrl?.resetRetryBudget?.();
      }

      setTenantLoading(true);
      const activeToken = overrideToken || ctrl?.turnstileToken || '';

      try {
        const items = await searchPublicTenants(q, {
          turnstileToken: activeToken,
        });
        setTenantResults(Array.isArray(items) ? items : []);
        setHasSearched(true);
        turnstileRef.current?.dismissChallenge?.();
      } catch (err) {
        const info = extractApiErrorInfo(err);

        if (isTurnstileChallengeError(err)) {
          ensureTurnstileSdkLoaded();
          turnstileRef.current?.triggerChallenge?.();
          setTenantResults([]);
          window.setTimeout(() => {
            challengeBoxRef.current?.scrollIntoView?.({
              behavior: 'smooth',
              block: 'center',
            });
          }, 120);
          speak?.(
            'Bác vui lòng tích vào ô vuông xác nhận bên dưới để hệ thống hiển thị danh sách dòng họ.',
            { rate: 0.85 }
          );
          return;
        }

        if (info.status === 429) {
          const retryAfter = Number(
            info.details?.retryAfter || info.details?.retry_after || 30
          );
          const msgObj = getPhase2UserMessage('PUBLIC_SEARCH_RATE_LIMITED', {
            message: info.message,
          });
          setRateLimitSeconds(retryAfter > 0 ? retryAfter : 30);
          enqueueMfoAlarm(`${msgObj.title}: ${msgObj.message}`, {
            type: 'WARN',
            code: 'RATE_LIMITED',
          });
          return;
        }

        const msgObj = getPhase2UserMessage(info.code, {
          message: info.message,
        });
        setTenantResults([]);
        setHasSearched(true);
        enqueueMfoAlarm(`${msgObj.title}: ${msgObj.message}`, {
          type: 'ERROR',
          code: info.code,
        });
      } finally {
        setTenantLoading(false);
      }
    },
    [speak]
  );

  useEffect(() => {
    executeSearchRef.current = executeSearch;
  }, [executeSearch]);

  useEffect(() => {
    if (selectedTenant?.id || disabled) return undefined;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    searchTimerRef.current = window.setTimeout(() => {
      executeSearch(searchKeyword);
    }, 450);

    return () => clearTimeout(searchTimerRef.current);
  }, [searchKeyword, selectedTenant, disabled, executeSearch]);

  const branches = Array.isArray(selectedTenant?.branches)
    ? selectedTenant.branches
    : [];

  return (
    <div className="space-y-4">
      <label className="block text-[18px] font-extrabold text-slate-900">
        Tìm &amp; chọn đúng Dòng họ bác muốn tham gia{' '}
        <span className="text-rose-600">*</span>
      </label>

      {!selectedTenant?.id ? (
        <>
          <div className="relative">
            <Search
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
              size={22}
            />
            <input
              type="text"
              disabled={disabled || rateLimitSeconds > 0}
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="Gõ tên dòng họ, mã dòng họ hoặc quê gốc (ít nhất 2 ký tự)..."
              className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white pl-12 pr-11 text-[18px] font-bold text-slate-900 outline-none transition focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
            />
            {tenantLoading && (
              <Loader2
                className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-[#1D4ED8]"
                size={22}
              />
            )}
          </div>

          <p className="text-[17px] leading-relaxed text-slate-700">
            Nhiều dòng họ có thể trùng tên (ví dụ họ Nguyễn). Bác có thể tìm theo{' '}
            <strong>tên dòng họ</strong>, <strong>mã dòng họ</strong> hoặc{' '}
            <strong>địa danh quê gốc</strong> để nhận diện chính xác.
          </p>

          {rateLimitSeconds > 0 && (
            <p className="text-[17px] font-bold text-amber-900" role="status">
              Ô tìm kiếm tạm khóa do thao tác quá nhanh. Vui lòng thử lại sau{' '}
              {rateLimitSeconds} giây.
            </p>
          )}

          {turnstile.isChallengeVisible && (
            <div
              ref={challengeBoxRef}
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 space-y-3"
              role="region"
              aria-label="Xác nhận an toàn tìm kiếm dòng họ"
            >
              <div className="flex items-start gap-3">
                <ShieldCheck
                  size={24}
                  className="mt-0.5 shrink-0 text-amber-800"
                />
                <p className="text-[17px] font-bold leading-relaxed text-amber-950">
                  Bác vui lòng tích vào ô vuông bên dưới — danh sách dòng họ sẽ tự động hiện ra ngay sau khi có dấu tích xanh:
                </p>
              </div>
              <div ref={turnstile.containerRef} className="min-h-[65px]" />
            </div>
          )}

          {tenantResults.length > 0 && (
            <div className="space-y-3.5 max-h-[480px] overflow-y-auto pr-1 pt-1">
              {tenantResults.map((tenant) => (
                <button
                  key={tenant.id}
                  type="button"
                  onClick={() => {
                    setSearchKeyword(tenant.name || '');
                    onSelectTenant?.(tenant);
                  }}
                  className="w-full rounded-2xl border-2 border-slate-300 bg-white p-4 sm:p-5 text-left shadow-sm transition hover:border-[#1D4ED8] hover:bg-blue-50/50 space-y-2.5"
                >
                  <div className="flex items-start gap-3.5">
                    {tenant.logo_url ? (
                      <img
                        src={tenant.logo_url}
                        alt={tenant.name}
                        className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover bg-white"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8] border border-blue-200">
                        <Landmark size={26} />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[19px] font-black text-slate-900">
                          {tenant.name}
                        </p>
                        {tenant.slug && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[17px] font-extrabold text-slate-700 border border-slate-300">
                            <Hash size={15} />
                            {tenant.slug}
                          </span>
                        )}
                      </div>

                      {tenant.origin_address_text && (
                        <p className="flex items-start gap-1.5 text-[17px] font-semibold text-slate-700">
                          <MapPin
                            size={18}
                            className="mt-1 shrink-0 text-rose-600"
                          />
                          <span>Quê gốc: {tenant.origin_address_text}</span>
                        </p>
                      )}

                      {tenant.slogan && (
                        <p className="flex items-start gap-1.5 text-[17px] italic font-semibold text-[#1E3A8A]">
                          <Quote
                            size={18}
                            className="mt-1 shrink-0 text-[#1D4ED8]"
                          />
                          <span>Gia huấn: “{tenant.slogan}”</span>
                        </p>
                      )}

                      {tenant.description && (
                        <p className="text-[17px] text-slate-700 line-clamp-2">
                          {tenant.description}
                        </p>
                      )}

                      {Array.isArray(tenant.branches) &&
                        tenant.branches.length > 0 && (
                          <p className="flex items-center gap-1.5 text-[17px] font-bold text-emerald-800">
                            <GitFork size={17} className="shrink-0" />
                            <span>
                              Có {tenant.branches.length} chi / phái đã lập trên sổ họ
                            </span>
                          </p>
                        )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {hasSearched && !tenantLoading && tenantResults.length === 0 && (
            <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 p-4 text-[17px] leading-relaxed text-slate-800">
              Không tìm thấy dòng họ nào phù hợp với từ khóa{' '}
              <strong>"{searchKeyword.trim()}"</strong>. Bác hãy thử gõ ngắn gọn hơn (chỉ họ chính hoặc địa danh).
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/70 p-4 sm:p-5 text-emerald-950 space-y-4">
          <div className="flex items-start gap-3.5">
            {selectedTenant.logo_url ? (
              <img
                src={selectedTenant.logo_url}
                alt={selectedTenant.name}
                className="h-14 w-14 shrink-0 rounded-xl border border-emerald-300 object-cover bg-white"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 border border-emerald-300">
                <Landmark size={26} />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[17px] font-bold text-emerald-800">
                Đã chọn dòng họ
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[20px] font-black text-slate-900">
                  {selectedTenant.name}
                </p>
                {selectedTenant.slug && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-0.5 text-[17px] font-extrabold text-slate-800 border border-emerald-300">
                    <Hash size={15} />
                    {selectedTenant.slug}
                  </span>
                )}
              </div>
              {selectedTenant.origin_address_text && (
                <p className="text-[17px] font-semibold text-slate-800">
                  Quê gốc: {selectedTenant.origin_address_text}
                </p>
              )}
              {selectedTenant.slogan && (
                <p className="text-[17px] italic font-semibold text-[#1E3A8A]">
                  Gia huấn: “{selectedTenant.slogan}”
                </p>
              )}
              {selectedTenant.description && (
                <p className="text-[17px] text-slate-700">
                  {selectedTenant.description}
                </p>
              )}
            </div>
          </div>

          {/* Chọn Chi / Phái thuộc dòng họ đã chọn */}
          <div className="rounded-xl border border-emerald-300 bg-white p-4 space-y-2.5">
            <label
              htmlFor="nop-branch-select"
              className="block text-[18px] font-extrabold text-slate-900"
            >
              Chọn Chi / Phái trong dòng họ (nếu bác biết)
            </label>
            {branches.length > 0 ? (
              <select
                id="nop-branch-select"
                disabled={disabled}
                value={selectedBranchId || ''}
                onChange={(e) => {
                  const bId = e.target.value;
                  const found = branches.find((b) => String(b.id) === String(bId));
                  onSelectBranch?.({
                    branchId: bId,
                    branchName: found ? found.name : '',
                  });
                }}
                className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white px-3.5 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="">
                  — Chưa rõ chi / phái (Ban Quản trị sẽ xếp chi sau) —
                </option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                    {b.description ? ` — ${b.description}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[17px] text-slate-700">
                Dòng họ này hiện dùng sổ phả hệ chung (chưa chia chi/phái riêng).
                {selectedBranchName ? ` (Đã ghi nhận: ${selectedBranchName})` : ''}
              </p>
            )}
          </div>

          {!disabled && (
            <button
              type="button"
              onClick={() => {
                setSearchKeyword('');
                setTenantResults([]);
                setHasSearched(false);
                onClearTenant?.();
              }}
              className="min-h-[50px] px-4 rounded-xl border-2 border-emerald-600 bg-white text-[17px] font-bold text-emerald-900 hover:bg-emerald-100"
            >
              Chọn lại dòng họ khác
            </button>
          )}
        </div>
      )}
    </div>
  );
}
