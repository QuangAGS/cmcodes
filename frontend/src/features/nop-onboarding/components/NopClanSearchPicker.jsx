/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopClanSearchPicker.jsx
 * DATETIME   : 2026-12-14T14:25:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE4-HOTFIX1
 * DESCRIPTION:
 * - Thành phần Tìm & Chọn dòng họ chuẩn Elder-First kế thừa nguyên bản UX
 *   của JoinClanForm.jsx:
 *   + Ô tìm kiếm debounce 450ms gọi GET /api/public/tenants/search?q=<keyword>.
 *   + Tích hợp useTurnstileFailClosed (tự mở xác nhận khi 403 TURNSTILE_REQUIRED
 *     và tự thử lại 1 lần sau khi tick xanh) và xử lý 429 Rate Limit giữ state.
 *   + Thẻ kết quả rõ ràng (icon Landmark, tên dòng họ đậm, vùng chạm >= 48px)
 *     và hộp xác nhận "Đã chọn dòng họ" + nút "Chọn lại dòng họ".
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T14:25:00+07:00: Khởi tạo NopClanSearchPicker.jsx tái sử dụng cơ chế tìm kiếm dòng họ từ JoinClanForm.jsx (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Loader2, Landmark } from 'lucide-react';
import PersistentMessageBanner from '../../../components/common/PersistentMessageBanner.jsx';
import useTurnstileFailClosed, {
  isTurnstileChallengeError,
  extractApiErrorInfo,
} from '../../../shared/hooks/useTurnstileFailClosed.js';
import { getPhase2UserMessage } from '../../onboarding/constants/phase2MessageCatalog.js';
import { searchPublicTenants } from '../api/nopApi.js';

export default function NopClanSearchPicker({
  selectedTenant = null,
  onSelectTenant,
  onClearTenant,
  disabled = false,
}) {
  const [searchKeyword, setSearchKeyword] = useState(selectedTenant?.name || '');
  const [tenantResults, setTenantResults] = useState([]);
  const [tenantLoading, setTenantLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchBanner, setSearchBanner] = useState(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  const searchTimerRef = useRef(null);
  const lastKeywordRef = useRef('');
  const executeSearchRef = useRef(null);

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
        const msgObj = getPhase2UserMessage('TURNSTILE_REQUIRED', {
          message: info.message,
        });
        turnstileRef.current?.triggerChallenge?.();
        setSearchBanner({
          type: msgObj.type,
          title: msgObj.title,
          message: msgObj.message,
        });
        setTenantResults([]);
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
  }, []);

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
    <div className="space-y-3">
      <label className="block text-base font-extrabold text-slate-900">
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
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              size={20}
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
              className="min-h-[50px] w-full rounded-xl border-2 border-slate-300 bg-white pl-12 pr-11 text-base font-bold text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100 disabled:text-slate-500"
            />
            {tenantLoading && (
              <Loader2
                className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-emerald-600"
                size={20}
              />
            )}
          </div>

          <p className="text-base text-slate-600">
            Ví dụ: gõ <strong>Nguyễn</strong>, <strong>Trần</strong>, <strong>Lê</strong> hoặc tên chi họ để tìm kiếm.
          </p>

          {rateLimitSeconds > 0 && (
            <p className="text-base font-semibold text-amber-800" role="status">
              Ô tìm kiếm tạm khóa do thao tác quá nhanh. Vui lòng thử lại sau {rateLimitSeconds} giây.
            </p>
          )}

          {turnstile.isChallengeVisible && (
            <div
              className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4"
              role="region"
              aria-label="Xác nhận an toàn tìm kiếm dòng họ"
            >
              <p className="mb-2 text-base font-bold text-amber-950">
                Bác vui lòng tích vào ô xác nhận bên dưới để tiếp tục tìm kiếm dòng họ:
              </p>
              <div ref={turnstile.containerRef} className="min-h-[65px]" />
            </div>
          )}

          {tenantResults.length > 0 && (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1 pt-1">
              {tenantResults.map((tenant) => (
                <button
                  key={tenant.id}
                  type="button"
                  onClick={() => {
                    setSearchKeyword(tenant.name || '');
                    onSelectTenant?.(tenant);
                  }}
                  className="min-h-[54px] w-full rounded-2xl border-2 border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-400 hover:bg-emerald-50"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Landmark size={22} />
                    </div>
                    <div>
                      <p className="text-base font-extrabold text-slate-900">
                        {tenant.name}
                      </p>
                      <p className="mt-0.5 text-base text-slate-600">
                        Bấm để chọn dòng họ này
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {hasSearched && !tenantLoading && tenantResults.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-base text-slate-700">
              Không tìm thấy dòng họ nào phù hợp với từ khóa <strong>"{searchKeyword.trim()}"</strong>. Bác hãy thử gõ ngắn gọn hơn (chỉ họ chính) hoặc chọn mục <strong>Khởi tạo không gian gia phả cho dòng họ mới</strong> ở trên nếu dòng họ chưa tham gia hệ thống.
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 text-emerald-950">
          <p className="text-sm font-bold text-emerald-800">
            Đã chọn dòng họ
          </p>
          <p className="mt-1 text-lg font-black text-slate-900">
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
              className="mt-3 min-h-[48px] px-4 rounded-xl border-2 border-emerald-500 bg-white text-base font-bold text-emerald-900 hover:bg-emerald-100"
            >
              Chọn lại dòng họ
            </button>
          )}
        </div>
      )}
    </div>
  );
}
