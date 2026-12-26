/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/pages/NopClanSearchPage.jsx
 * DATETIME   : 2026-12-16T07:45:00+07:00
 * VERSION    : 1.0.0-SMOKE-IMP5-FULLSCREEN-CLAN-SEARCH
 * DESCRIPTION:
 * - Trang tìm kiếm & nhận diện Dòng họ toàn màn hình (/onboarding/nop/select-clan).
 * - Hiển thị đầy đủ metadata dòng họ (logo_url, name, slug, origin_address_text,
 *   slogan, description, branches) giúp phân biệt chính xác các dòng họ trùng tên.
 * - Khi Guest/EEU chọn một dòng họ, tự động lưu vào NOP_LOCAL_SESSION_KEY và
 *   quay lại /onboarding/nop ngay lập tức mà không mất dữ liệu đang khai.
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Search,
  Loader2,
  Landmark,
  ShieldCheck,
  MapPin,
  Quote,
  Hash,
  GitFork,
  CheckCircle2,
} from 'lucide-react';
import MfoAlarmOverlay from '../../mfo/components/MfoAlarmOverlay.jsx';
import { enqueueMfoAlarm } from '../../mfo/lib/mfoAlarmStore.js';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import { useTts } from '../../../shared/hooks/useTts.js';
import useTurnstileFailClosed, {
  isTurnstileChallengeError,
  extractApiErrorInfo,
} from '../../../shared/hooks/useTurnstileFailClosed.js';
import { getPhase2UserMessage } from '../../onboarding/constants/phase2MessageCatalog.js';
import { searchPublicTenants } from '../api/nopApi.js';
import { NOP_LOCAL_SESSION_KEY } from '../store/nopOnboardingStore.js';
import {
  NOP_SHELL_CONTAINER_CLASS,
  NOP_SECONDARY_BTN_CLASS,
} from '../constants/nopDesignTokens.js';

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

export default function NopClanSearchPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { speak } = useTts();

  const returnState = location.state || {};
  const currentSelectedId = returnState.selectedTenantId || '';

  const [searchKeyword, setSearchKeyword] = useState(
    returnState.initialKeyword || ''
  );
  const [tenantResults, setTenantResults] = useState([]);
  const [tenantLoading, setTenantLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  const searchTimerRef = useRef(null);
  const lastKeywordRef = useRef('');
  const executeSearchRef = useRef(null);
  const challengeBoxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    ensureTurnstileSdkLoaded();
    window.setTimeout(() => {
      inputRef.current?.focus?.();
    }, 100);
  }, []);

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
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    searchTimerRef.current = window.setTimeout(() => {
      executeSearch(searchKeyword);
    }, 450);

    return () => clearTimeout(searchTimerRef.current);
  }, [searchKeyword, executeSearch]);

  const handleReturnToNop = (pickedTenant = null) => {
    try {
      const raw = window.localStorage.getItem(NOP_LOCAL_SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const updatedCache = {
        ...parsed,
        _savedAt: Date.now(),
        stage: 'FTBD',
        ...(pickedTenant && pickedTenant.id
          ? {
              triage: {
                ...(parsed.triage || {}),
                targetTenantId: String(pickedTenant.id),
                targetTenantName: pickedTenant.name || '',
                targetTenantMeta: pickedTenant,
                targetBranchId: '',
                targetBranchName: '',
              },
              claimTarget: {
                ...(parsed.claimTarget || {}),
                member: null,
              },
            }
          : {}),
      };
      window.localStorage.setItem(
        NOP_LOCAL_SESSION_KEY,
        JSON.stringify(updatedCache)
      );
    } catch {
      // ignore storage errors
    }

    navigate('/onboarding/nop', {
      replace: true,
      state: {
        ...(returnState.preservedLocationState || {}),
        returnToStage: 'FTBD',
        focusSection: 'MUC_1',
        selectedTenantFromSearch: pickedTenant || undefined,
      },
    });
  };

  const renderNavBar = (position) => (
    <div
      data-nav-position={position}
      className="flex items-center justify-between gap-3 py-2"
    >
      <button
        type="button"
        onClick={() => handleReturnToNop(null)}
        className={NOP_SECONDARY_BTN_CLASS}
      >
        <ArrowLeft size={20} />
        <span>Quay lại danh sách công việc</span>
      </button>

      <AudioHelpButton
        text="Bác gõ tên dòng họ, mã dòng họ hoặc tên xã, huyện, tỉnh quê gốc vào ô tìm kiếm. Sau đó chạm vào đúng dòng họ của mình để quay lại màn hình khai báo."
        label="Nghe hướng dẫn"
        variant="soft"
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6">
      <MfoAlarmOverlay host={true} />

      <div className={NOP_SHELL_CONTAINER_CLASS}>
        {renderNavBar('top')}

        <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <span className="inline-block rounded-full bg-blue-100 px-4 py-1.5 text-[17px] font-extrabold text-[#1E3A8A]">
            Mục I — Tìm &amp; Nhận diện Dòng họ
          </span>

          <h1 className="text-[22px] sm:text-[26px] font-black leading-tight text-slate-900">
            Tìm đúng Dòng họ bác muốn tham gia
          </h1>

          <p className="text-[17px] leading-relaxed text-slate-700">
            Các dòng họ có thể trùng tên (ví dụ họ Nguyễn). Bác có thể tìm theo{' '}
            <strong>tên dòng họ</strong>, <strong>mã dễ nhớ</strong>,{' '}
            <strong>gia huấn</strong> hoặc <strong>địa chỉ quê gốc</strong>{' '}
            để nhận biết chính xác dòng họ của mình.
          </p>

          <div className="relative pt-1">
            <Search
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
              size={24}
            />
            <input
              ref={inputRef}
              type="text"
              disabled={rateLimitSeconds > 0}
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="Gõ tên dòng họ, mã dòng họ hoặc quê gốc (ít nhất 2 ký tự)..."
              className="min-h-[58px] w-full rounded-2xl border-2 border-[#1D4ED8] bg-white pl-12 pr-12 text-[19px] font-bold text-slate-900 shadow-sm outline-none transition focus:ring-4 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
            />
            {tenantLoading && (
              <Loader2
                className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-[#1D4ED8]"
                size={24}
              />
            )}
          </div>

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
        </div>

        {/* Danh sách kết quả dòng họ toàn màn hình */}
        {tenantResults.length > 0 && (
          <div className="space-y-3.5">
            <div className="px-1 text-[18px] font-extrabold text-slate-800">
              Tìm thấy {tenantResults.length} dòng họ phù hợp (chạm vào dòng họ để chọn):
            </div>

            {tenantResults.map((tenant) => {
              const isCurrent =
                currentSelectedId &&
                String(tenant.id) === String(currentSelectedId);
              return (
                <button
                  key={tenant.id}
                  type="button"
                  onClick={() => handleReturnToNop(tenant)}
                  className={`w-full rounded-3xl border-2 p-5 text-left shadow-sm transition space-y-3 ${
                    isCurrent
                      ? 'border-emerald-500 bg-emerald-50/70'
                      : 'border-slate-300 bg-white hover:border-[#1D4ED8] hover:bg-blue-50/50'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {tenant.logo_url ? (
                      <img
                        src={tenant.logo_url}
                        alt={tenant.name}
                        className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover bg-white"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8] border border-blue-200">
                        <Landmark size={30} />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[20px] font-black text-slate-900">
                          {tenant.name}
                        </p>
                        {tenant.slug && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[17px] font-extrabold text-slate-800 border border-slate-300">
                            <Hash size={15} />
                            {tenant.slug}
                          </span>
                        )}
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-[17px] font-extrabold text-emerald-900">
                            <CheckCircle2 size={17} />
                            Đang chọn
                          </span>
                        )}
                      </div>

                      {tenant.origin_address_text && (
                        <p className="flex items-start gap-2 text-[17px] font-semibold text-slate-800">
                          <MapPin
                            size={19}
                            className="mt-1 shrink-0 text-rose-600"
                          />
                          <span>Quê gốc: {tenant.origin_address_text}</span>
                        </p>
                      )}

                      {tenant.slogan && (
                        <p className="flex items-start gap-2 text-[17px] italic font-semibold text-[#1E3A8A]">
                          <Quote
                            size={19}
                            className="mt-1 shrink-0 text-[#1D4ED8]"
                          />
                          <span>Gia huấn: “{tenant.slogan}”</span>
                        </p>
                      )}

                      {tenant.description && (
                        <p className="text-[17px] leading-relaxed text-slate-700">
                          {tenant.description}
                        </p>
                      )}

                      {Array.isArray(tenant.branches) &&
                        tenant.branches.length > 0 && (
                          <div className="pt-1 flex flex-wrap items-center gap-2 text-[17px] font-bold text-emerald-900">
                            <GitFork size={18} className="shrink-0" />
                            <span>
                              Các chi / phái:{' '}
                              {tenant.branches.map((b) => b.name).join(', ')}
                            </span>
                          </div>
                        )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {hasSearched && !tenantLoading && tenantResults.length === 0 && (
          <div className="rounded-3xl border-2 border-slate-300 bg-white p-5 text-[18px] leading-relaxed text-slate-800 shadow-sm">
            Không tìm thấy dòng họ nào phù hợp với từ khóa{' '}
            <strong>"{searchKeyword.trim()}"</strong>. Bác hãy thử gõ ngắn gọn hơn (chỉ tên họ chính hoặc tên xã/huyện/tỉnh quê gốc).
          </div>
        )}

        {renderNavBar('bottom')}
      </div>
    </div>
  );
}
