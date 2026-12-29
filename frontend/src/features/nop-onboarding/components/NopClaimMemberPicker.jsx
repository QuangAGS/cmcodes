/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/NopClaimMemberPicker.jsx
 * DATETIME   : 2026-12-14T17:45:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-CTX02
 * DESCRIPTION:
 * - Thành phần Tìm & Chọn hồ sơ có sẵn trên cây gia phả (CTX-02 SELF_CLAIM)
 *   kế thừa nguyên tắc từ ClaimMemberWizard.jsx & publicSearch.routes.js:
 *   + Gọi GET /api/public/tenants/:tenantId/members/claim-search?q=<keyword>.
 *   + Hỗ trợ cả thành viên Nội tộc lẫn Con dâu / Con rể (is_clan === false).
 *   + Khóa chọn sớm nếu thành viên đã có tài khoản liên kết (is_claimed === true)
 *     kèm giải thích tiếng Việt đời thường >= 17px.
 *   + Tích hợp Cloudflare Turnstile Fail-Closed & Rate-Limit 429 giữ state.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T17:45:00+07:00: Khởi tạo NopClaimMemberPicker.jsx cho CTX-02 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Loader2, UserCheck, Lock, ShieldCheck } from 'lucide-react';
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

export default function NopClaimMemberPicker({
  tenantId = '',
  selectedMember = null,
  onSelectMember,
  onClearMember,
  disabled = false,
}) {
  const { speak } = useTts();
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
            'Bác vui lòng tích vào ô vuông xác nhận bên dưới để hệ thống tìm tên của bác trên cây gia phả.',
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
        Bác vui lòng tìm và chọn Dòng họ ở bước trên trước khi tìm tên mình trên cây gia phả.
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <label className="block text-[18px] font-extrabold text-slate-900">
        Tìm tên của bác trên cây gia phả <span className="text-rose-600">*</span>
      </label>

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
              placeholder="Gõ họ và tên của bác (ít nhất 2 ký tự)..."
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
                  Bác vui lòng tích vào ô vuông bên dưới để tìm tên trên cây gia phả:
                </p>
              </div>
              <div ref={turnstile.containerRef} className="min-h-[65px]" />
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1 pt-1">
              {results.map((member) => {
                const locked = Boolean(member.is_claimed);
                const nonClanBadge =
                  member.is_clan === false
                    ? String(member.gender || '').toUpperCase() === 'NU' || member.child_type === 'CON_DAU'
                      ? 'Con dâu'
                      : String(member.gender || '').toUpperCase() === 'NAM' || member.child_type === 'CON_RE'
                        ? 'Con rể'
                        : 'Ngoại tộc'
                    : null;

                return (
                  <div key={member.id} className="space-y-1.5">
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        if (locked) return;
                        setKeyword(member.full_name || '');
                        onSelectMember?.(member);
                      }}
                      className={`min-h-[64px] w-full rounded-2xl border-2 p-4 text-left transition ${
                        locked
                          ? 'border-slate-300 bg-slate-100 text-slate-500 cursor-not-allowed'
                          : 'border-slate-300 bg-white hover:border-[#1D4ED8] hover:bg-blue-50/60 shadow-sm'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                          {locked ? <Lock size={24} /> : <UserCheck size={24} />}
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[18px] font-extrabold text-slate-900">
                              {member.full_name}
                            </span>
                            {member.generation != null && (
                              <span className="rounded-lg bg-slate-200 px-2.5 py-0.5 text-[17px] font-bold text-slate-800">
                                Đời {member.generation}
                              </span>
                            )}
                            {nonClanBadge && (
                              <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-[17px] font-bold text-amber-900">
                                {nonClanBadge}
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

                    {locked && (
                      <p className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-[17px] font-bold text-amber-950">
                        Hồ sơ này đã có tài khoản thành viên liên kết chính thức nên không thể nhận trùng.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {hasSearched && !loading && results.length === 0 && (
            <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 p-4 text-[17px] leading-relaxed text-slate-800">
              Không tìm thấy tên <strong>"{keyword.trim()}"</strong> trên cây gia phả của dòng họ này. Nếu tên bác chưa có trên cây, bác bấm <strong>Quay lại</strong> và chọn mục <em>"Chưa thấy tên tôi trên cây, tôi muốn khai báo hồ sơ mới"</em>.
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-emerald-950 space-y-1.5">
          <p className="text-[17px] font-bold text-emerald-800">
            Đã chọn hồ sơ trên cây gia phả
          </p>
          <p className="text-[20px] font-black text-slate-900">
            {selectedMember.full_name}
            {selectedMember.generation != null ? ` (Đời ${selectedMember.generation})` : ''}
          </p>
          {selectedMember.branch_name && (
            <p className="text-[17px] text-slate-800">
              Chi / Phái: <strong>{selectedMember.branch_name}</strong>
            </p>
          )}

          {!disabled && (
            <button
              type="button"
              onClick={() => {
                setKeyword('');
                setResults([]);
                setHasSearched(false);
                onClearMember?.();
              }}
              className="mt-2 min-h-[50px] px-4 rounded-xl border-2 border-emerald-600 bg-white text-[17px] font-bold text-emerald-900 hover:bg-emerald-100"
            >
              Chọn lại người khác
            </button>
          )}
        </div>
      )}
    </div>
  );
}
