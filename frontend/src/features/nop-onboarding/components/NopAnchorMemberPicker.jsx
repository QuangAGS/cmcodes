/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopAnchorMemberPicker.jsx
 * DATETIME   : 2026-12-16T15:30:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-ANC234
 * DESCRIPTION:
 * - Thành phần Tìm & Chọn đích danh người thân đã có trên cây gia phả làm điểm
 *   neo (ANC-2 Vợ/Chồng, ANC-3 Cha/Mẹ, ANC-4 Ông/Bà) trong Mục III của FTBD.
 * - Tái sử dụng endpoint GET /api/public/tenants/:tenantId/members/claim-search?q=
 *   (cho phép chọn cả thành viên đã có tài khoản is_claimed === true vì mục đích
 *   là neo quan hệ phả hệ, không phải nhận trùng tài khoản).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 0 blocker patch, CODE-GAP-01 / G-01): Đồng bộ ANCHOR_SEARCH_COPY theo Baseline Hybrid G-01: ANC-2 = SPOUSE_ANCHOR (Vợ/Chồng), ANC-3 = PARENT_ANCHOR (Cha/Mẹ) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-16T15:30:00+07:00: Khởi tạo NopAnchorMemberPicker.jsx cho ANC-2/3/4 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Loader2, UserCheck, ShieldCheck, GitMerge } from 'lucide-react';
import PersistentMessageBanner from '../../../components/common/PersistentMessageBanner.jsx';
import { useTts } from '../../../shared/hooks/useTts.js';
import useTurnstileFailClosed, {
  isTurnstileChallengeError,
  extractApiErrorInfo,
} from '../../../shared/hooks/useTurnstileFailClosed.js';
import { getPhase2UserMessage } from '../../onboarding/constants/phase2MessageCatalog.js';
import { searchPublicClaimMembers } from '../api/nopApi.js';

const TURNSTILE_SDK_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function ensureTurnstileSdkLoaded() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.turnstile && typeof window.turnstile.render === 'function') return;
  if (document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]')) {
    return;
  }
  const script = document.createElement('script');
  script.src = TURNSTILE_SDK_SRC;
  script.async = true;
  script.defer = true;
  document.head.appendChild(script);
}

const ANCHOR_SEARCH_COPY = {
  'ANC-2': {
    title: 'Tìm & chọn Vợ hoặc Chồng đã có tên trên cây gia phả',
    placeholder: 'Gõ họ và tên Vợ hoặc Chồng (ít nhất 2 ký tự)...',
    helper:
      'Chọn đúng người Vợ hoặc Chồng đang có trong dòng họ để hệ thống ghim sẵn quan hệ hôn nhân.',
    badge: 'Điểm neo Vợ / Chồng trên cây',
  },
  'ANC-3': {
    title: 'Tìm & chọn Cha hoặc Mẹ đã có tên trên cây gia phả',
    placeholder: 'Gõ họ và tên Cha hoặc Mẹ (ít nhất 2 ký tự)...',
    helper:
      'Chọn đúng người Cha hoặc Mẹ đang có trên sổ họ để hệ thống ghim sẵn vị trí nối con ruột/con nuôi vào cây.',
    badge: 'Điểm neo Cha / Mẹ trên cây',
  },
  'ANC-4': {
    title: 'Tìm & chọn Ông hoặc Bà đời trên đã có tên trên cây gia phả',
    placeholder: 'Gõ họ và tên Ông hoặc Bà (ít nhất 2 ký tự)...',
    helper:
      'Chọn đúng Ông hoặc Bà đời trên trên sổ họ, sau đó khai báo thêm họ tên Cha/Mẹ trung gian ở bên dưới để bắc cầu nối.',
    badge: 'Điểm neo Ông / Bà đời trên',
  },
};

export default function NopAnchorMemberPicker({
  tenantId = '',
  anchorLevel = 'ANC-2',
  selectedMember = null,
  onSelectMember,
  onClearMember,
  disabled = false,
}) {
  const { speak } = useTts();
  const copy = ANCHOR_SEARCH_COPY[anchorLevel] || ANCHOR_SEARCH_COPY['ANC-2'];

  const [keyword, setKeyword] = useState(selectedMember?.full_name || '');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [banner, setBanner] = useState(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  const timerRef = useRef(null);
  const lastKeywordRef = useRef('');
  const executeRef = useRef(null);
  const challengeRef = useRef(null);

  useEffect(() => {
    ensureTurnstileSdkLoaded();
  }, []);

  useEffect(() => {
    setKeyword(selectedMember?.full_name || '');
    setResults([]);
    setHasSearched(false);
    setBanner(null);
  }, [anchorLevel, tenantId, selectedMember?.id, selectedMember?.full_name]);

  useEffect(() => {
    if (rateLimitSeconds <= 0) return undefined;
    const t = window.setInterval(() => {
      setRateLimitSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [rateLimitSeconds]);

  const turnstile = useTurnstileFailClosed({
    onVerifySuccess: (verifiedToken) => {
      if (lastKeywordRef.current && executeRef.current) {
        executeRef.current(lastKeywordRef.current, {
          turnstileToken: verifiedToken,
          isAutoRetry: true,
        });
      }
    },
    onVerifyError: (captchaErr) => {
      const msgObj = getPhase2UserMessage('TURNSTILE_FAILED', {
        message: captchaErr?.message,
      });
      setBanner({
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

  const executeSearch = useCallback(
    async (rawQ, options = {}) => {
      const { turnstileToken: overrideToken, isAutoRetry = false } = options;
      const q = String(rawQ || '').trim();
      if (!tenantId || q.length < 2) {
        setResults([]);
        setHasSearched(false);
        return;
      }

      if (rateLimitRef.current > 0 && !isAutoRetry) return;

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

      setLoading(true);
      setBanner(null);
      const activeToken = overrideToken || ctrl?.turnstileToken || '';

      try {
        const items = await searchPublicClaimMembers(tenantId, q, {
          turnstileToken: activeToken,
        });
        setResults(Array.isArray(items) ? items : []);
        setHasSearched(true);
        turnstileRef.current?.dismissChallenge?.();
      } catch (err) {
        const info = extractApiErrorInfo(err);
        if (isTurnstileChallengeError(err)) {
          ensureTurnstileSdkLoaded();
          turnstileRef.current?.triggerChallenge?.();
          setResults([]);
          window.setTimeout(() => {
            challengeRef.current?.scrollIntoView?.({
              behavior: 'smooth',
              block: 'center',
            });
          }, 120);
          speak?.(
            'Bác vui lòng tích vào ô vuông xác nhận bên dưới để hệ thống tìm người thân trên cây gia phả.',
            { rate: 0.85 }
          );
          return;
        }

        if (info.status === 429) {
          const retryAfter = Number(
            info.details?.retryAfter || info.details?.retry_after || 30
          );
          setRateLimitSeconds(retryAfter > 0 ? retryAfter : 30);
        }

        const msgObj = getPhase2UserMessage(info.code, {
          message: info.message,
        });
        setResults([]);
        setHasSearched(true);
        setBanner({
          type: msgObj.type,
          title: msgObj.title,
          message: msgObj.message,
        });
      } finally {
        setLoading(false);
      }
    },
    [tenantId, speak]
  );

  useEffect(() => {
    executeRef.current = executeSearch;
  }, [executeSearch]);

  useEffect(() => {
    if (!tenantId || selectedMember?.id || disabled) return undefined;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      executeSearch(keyword);
    }, 450);
    return () => clearTimeout(timerRef.current);
  }, [tenantId, keyword, selectedMember, disabled, executeSearch]);

  if (!tenantId) {
    return (
      <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-[17px] font-bold text-amber-950">
        Bác vui lòng chọn Dòng họ ở Mục I phía trên trước khi tìm người thân trên cây gia phả.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border-2 border-indigo-300 bg-white p-4 sm:p-5 space-y-3.5 shadow-sm">
      <div className="space-y-1">
        <label className="flex items-center gap-2 text-[18px] font-extrabold text-slate-900">
          <GitMerge size={22} className="shrink-0 text-[#1D4ED8]" />
          <span>
            {copy.title} <span className="text-rose-600">*</span>
          </span>
        </label>
        <p className="text-[17px] leading-relaxed text-slate-700">
          {copy.helper}
        </p>
      </div>

      {banner && (
        <PersistentMessageBanner
          type={banner.type}
          mode="inline"
          title={banner.title}
          message={banner.message}
          onClose={() => setBanner(null)}
        />
      )}

      {!selectedMember?.id ? (
        <>
          <div className="relative">
            <Search
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
              size={22}
            />
            <input
              type="text"
              disabled={disabled || rateLimitSeconds > 0}
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setBanner(null);
              }}
              placeholder={copy.placeholder}
              className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 bg-white pl-12 pr-11 text-[18px] font-bold text-slate-900 outline-none transition focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
            />
            {loading && (
              <Loader2
                className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-[#1D4ED8]"
                size={22}
              />
            )}
          </div>

          {rateLimitSeconds > 0 && (
            <p className="text-[17px] font-bold text-amber-900" role="status">
              Ô tìm kiếm tạm khóa do thao tác quá nhanh. Vui lòng thử lại sau {rateLimitSeconds} giây.
            </p>
          )}

          {turnstile.isChallengeVisible && (
            <div
              ref={challengeRef}
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <ShieldCheck size={24} className="mt-0.5 shrink-0 text-amber-800" />
                <p className="text-[17px] font-bold leading-relaxed text-amber-950">
                  Bác vui lòng tích vào ô vuông bên dưới để tìm người thân trên cây gia phả:
                </p>
              </div>
              <div ref={turnstile.containerRef} className="min-h-[65px]" />
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1 pt-1">
              {results.map((member) => {
                const genderLabel =
                  member.gender === 'NAM'
                    ? 'Nam'
                    : member.gender === 'NU'
                      ? 'Nữ'
                      : null;

                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      setKeyword(member.full_name || '');
                      onSelectMember?.(member);
                    }}
                    className="min-h-[64px] w-full rounded-2xl border-2 border-slate-300 bg-white p-4 text-left transition hover:border-[#1D4ED8] hover:bg-blue-50/70 shadow-sm"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                        <UserCheck size={24} />
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[18px] font-extrabold text-slate-900">
                            {member.full_name}
                          </span>
                          {genderLabel && (
                            <span className="rounded-lg bg-blue-100 px-2.5 py-0.5 text-[17px] font-bold text-[#1E3A8A]">
                              {genderLabel}
                            </span>
                          )}
                          {member.generation != null && (
                            <span className="rounded-lg bg-slate-200 px-2.5 py-0.5 text-[17px] font-bold text-slate-800">
                              Đời {member.generation}
                            </span>
                          )}
                        </div>
                        <p className="text-[17px] text-slate-700">
                          {member.branch_name ? `Chi/Phái: ${member.branch_name}` : ''}
                          {member.birth_year ? ` • Năm sinh: ${member.birth_year}` : ''}
                          {member.father_name ? ` • Cha: ${member.father_name}` : ''}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {hasSearched && !loading && results.length === 0 && (
            <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 p-4 text-[17px] leading-relaxed text-slate-800">
              Không tìm thấy người thân tên <strong>"{keyword.trim()}"</strong> trên cây gia phả của dòng họ này. Nếu người thân của bác chưa có trên sổ họ, bác hãy chọn mục <strong>"Chưa tìm thấy người thân trong sổ họ để nối vào cây gia phả"</strong> phía trên.
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 text-emerald-950 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-200/80 px-3 py-0.5 text-[17px] font-extrabold text-emerald-950">
              ✓ {copy.badge}
            </span>
            {selectedMember.generation != null && (
              <span className="rounded-lg bg-white px-2.5 py-0.5 text-[17px] font-extrabold text-slate-900 border border-emerald-300">
                Đời {selectedMember.generation}
              </span>
            )}
          </div>

          <p className="text-[20px] font-black text-slate-900">
            {selectedMember.full_name}
          </p>

          <p className="text-[17px] text-slate-800">
            {selectedMember.branch_name ? `Chi / Phái: ${selectedMember.branch_name}` : 'Sổ phả hệ chung'}
            {selectedMember.birth_year ? ` • Năm sinh: ${selectedMember.birth_year}` : ''}
            {selectedMember.father_name ? ` • Cha: ${selectedMember.father_name}` : ''}
          </p>

          {!disabled && (
            <button
              type="button"
              onClick={() => {
                setKeyword('');
                setResults([]);
                setHasSearched(false);
                onClearMember?.();
              }}
              className="mt-1 min-h-[48px] px-4 rounded-xl border-2 border-emerald-700 bg-white text-[17px] font-extrabold text-emerald-950 hover:bg-emerald-100"
            >
              Đổi người neo khác trên cây
            </button>
          )}
        </div>
      )}
    </div>
  );
}
