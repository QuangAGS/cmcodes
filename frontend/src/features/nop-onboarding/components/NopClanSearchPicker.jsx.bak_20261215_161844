/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopClanSearchPicker.jsx
 * DATETIME   : 2026-12-14T15:50:00+07:00
 * VERSION    : 1.3.0-NOP-V3.1-SMOKEBUG1-FIX
 * DESCRIPTION:
 * - Thành phần Tìm & Chọn dòng họ chuẩn Elder-First (>= 17px-18px):
 *   + Chủ động nạp Cloudflare Turnstile SDK (api.js?render=explicit).
 *   + Debounce 450ms gọi GET /api/public/tenants/search?q=<keyword>.
 *   + Tích hợp useTurnstileFailClosed & Rate-Limit 429 giữ state.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T14:25:00+07:00: Khởi tạo NopClanSearchPicker.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T14:50:00+07:00: Bổ sung ensureTurnstileSdkLoaded() (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:50:00+07:00: Nâng cỡ chữ chuẩn Elder-First >= 17px-18px (Smoke-Bug1 Fix) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Loader2, Landmark, ShieldCheck } from 'lucide-react';
import PersistentMessageBanner from '../../../components/common/PersistentMessageBanner.jsx';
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
  onSelectTenant,
  onClearTenant,
  disabled = false,
}) {
  const { speak } = useTts();
  const [searchKeyword, setSearchKeyword] = useState(selectedTenant?.name || '');
  const [tenantResults, setTenantResults] = useState([]);
  const [tenantLoading, setTenantLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchBanner, setSearchBanner] = useState(null);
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
      setSearchBanner({
        type: msgObj.type,
        title: msgObj.title,
        message: msgObj.message,
      });
    },
  });

  const turnstileRef = useRef(turnstile);
  turnstileRef.current = turnstile;
  const rateLimitRef = useRef(rateLimitSeconds);
  rateLimitRef.current = rateLimitSeconds;

  const executeSearch = useCallback(async (keyword, options = {}) => {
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
    setSearchBanner(null);
    const activeToken = overrideToken || ctrl?.turnstileToken || '';

    try {
      const items = await searchPublicTenants(q, { turnstileToken: activeToken });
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
        setSearchBanner({
          type: msgObj.type,
          title: msgObj.title,
          message: msgObj.message,
        });
        return;
      }

      const msgObj = getPhase2UserMessage(info.code, {
        message: info.message,
      });
      setTenantResults([]);
      setHasSearched(true);
      setSearchBanner({
        type: msgObj.type,
        title: msgObj.title,
        message: msgObj.message,
      });
    } finally {
      setTenantLoading(false);
    }
  }, [speak]);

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

  return (
    <div className="space-y-3.5">
      <label className="block text-[18px] font-extrabold text-slate-900">
        Tìm dòng họ bác muốn tham gia <span className="text-rose-600">*</span>
      </label>

      {searchBanner && (
        <PersistentMessageBanner
          type={searchBanner.type}
          mode="inline"
          title={searchBanner.title}
          message={searchBanner.message}
          onClose={() => setSearchBanner(null)}
        />
      )}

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
              onChange={(e) => {
                setSearchKeyword(e.target.value);
                setSearchBanner(null);
              }}
              placeholder="Gõ tên dòng họ cần tìm (ít nhất 2 ký tự)..."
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
            Ví dụ: gõ <strong>Nguyễn</strong>, <strong>Trần</strong>, <strong>Lê</strong> hoặc tên chi họ để tìm kiếm.
          </p>

          {rateLimitSeconds > 0 && (
            <p className="text-[17px] font-bold text-amber-900" role="status">
              Ô tìm kiếm tạm khóa do thao tác quá nhanh. Vui lòng thử lại sau {rateLimitSeconds} giây.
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
                <ShieldCheck size={24} className="mt-0.5 shrink-0 text-amber-800" />
                <p className="text-[17px] font-bold leading-relaxed text-amber-950">
                  Bác vui lòng tích vào ô vuông bên dưới — danh sách dòng họ sẽ tự động hiện ra ngay sau khi có dấu tích xanh:
                </p>
              </div>
              <div ref={turnstile.containerRef} className="min-h-[65px]" />
            </div>
          )}

          {tenantResults.length > 0 && (
            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1 pt-1">
              {tenantResults.map((tenant) => (
                <button
                  key={tenant.id}
                  type="button"
                  onClick={() => {
                    setSearchKeyword(tenant.name || '');
                    onSelectTenant?.(tenant);
                  }}
                  className="min-h-[62px] w-full rounded-2xl border-2 border-slate-300 bg-white p-4 text-left shadow-sm transition hover:border-[#1D4ED8] hover:bg-blue-50/60"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                      <Landmark size={24} />
                    </div>
                    <div>
                      <p className="text-[18px] font-extrabold text-slate-900">
                        {tenant.name}
                      </p>
                      <p className="mt-0.5 text-[17px] font-semibold text-slate-600">
                        Bấm để chọn dòng họ này
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {hasSearched && !tenantLoading && tenantResults.length === 0 && (
            <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 p-4 text-[17px] leading-relaxed text-slate-800">
              Không tìm thấy dòng họ nào phù hợp với từ khóa <strong>"{searchKeyword.trim()}"</strong>. Bác hãy thử gõ ngắn gọn hơn (chỉ họ chính).
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-emerald-950">
          <p className="text-[17px] font-bold text-emerald-800">
            Đã chọn dòng họ
          </p>
          <p className="mt-1 text-[20px] font-black text-slate-900">
            {selectedTenant.name}
          </p>

          {!disabled && (
            <button
              type="button"
              onClick={() => {
                setSearchKeyword('');
                setTenantResults([]);
                setHasSearched(false);
                onClearTenant?.();
              }}
              className="mt-3 min-h-[50px] px-4 rounded-xl border-2 border-emerald-600 bg-white text-[17px] font-bold text-emerald-900 hover:bg-emerald-100"
            >
              Chọn lại dòng họ
            </button>
          )}
        </div>
      )}
    </div>
  );
}
