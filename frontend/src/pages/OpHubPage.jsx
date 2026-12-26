/**
 * PATH       : src/pages/OpHubPage.jsx
 * DATETIME   : 2026-12-26T18:15:00+07:00
 * VERSION    : 2.0.0-ISO29148-SSOT-HUB
 * DESCRIPTION: Hub /op. DU_BI / chưa đủ field → /op/base-profile.
 *              Chỉ giữ vai trò điều phối (Banner tóm tắt + Card 1 MFO + Card 2 điều hướng SSOT /me/profile).
 *              Toàn bộ form hồ sơ cá nhân (11 mục) dùng duy nhất SSOT tại MemberProfilePage.jsx (/me/profile).
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import apiClient from '../lib/apiClient.js';
import TenantHeader from '../components/shell/TenantHeader.jsx';
import AppFooterNav from '../components/shell/AppFooterNav.jsx';
import { resolveTenant } from '../lib/resolveTenant.js';
import { resolveFooterNav } from '../lib/resolveFooterNav.js';
import { useOpShell } from '../features/op/context/OpShellContext.jsx';
import AudioHelpButton from '../features/elder-doctrine/components/AudioHelpButton.jsx';
import { PROFILE_PAGE_HELP } from '../features/member/constants/memberProfileMessages.js';
import CollapsibleDetailCard from '../components/common/CollapsibleDetailCard.jsx';
import { OP_HUB_CARDS } from '../features/member/constants/opHubMessages.js';
import MyMfoPlans from '../features/mfo/components/MyMfoPlans.jsx';
import { memberAvatarUrl } from '../features/mfo/lib/memberAvatarUrl.js';
import { enqueueMfoAlarm } from '../features/mfo/lib/mfoAlarmStore.js';
import { getOpErrorMessage } from '../features/op/utils/opErrorMessages.js';

const hubFlight = new Map();

async function loadHubBundle() {
  const hit = hubFlight.get('bundle');
  if (hit && hit.data && Date.now() - hit.at < 8000) return hit.data;
  if (hit && hit.job) return hit.job;
  const job = (async () => {
    let op = null;
    try {
      const opRes = await apiClient.get('/onboarding/my-op');
      op = opRes.data?.data ?? opRes.data ?? null;
    } catch {
      op = null;
    }

    const addrRes = await apiClient.get('/me/profile', { params: { section: 'address' } });
    const profile = addrRes.data?.data || {};

    const data = { op, profile };
    hubFlight.set('bundle', { at: Date.now(), data, job: null });
    return data;
  })().catch((error) => {
    hubFlight.delete('bundle');
    throw error;
  });
  hubFlight.set('bundle', { at: Date.now(), data: null, job });
  return job;
}

/** Danh sách 11 mục hồ sơ đồng bộ 100% với MemberProfilePage.jsx (SSOT) */
const SECTIONS = [
  { key: 'identity', label: 'Họ tên' },
  { key: 'birth', label: 'Ngày sinh' },
  { key: 'death', label: 'Ngày mất / ngày giỗ' },
  { key: 'contact', label: 'Liên lạc' },
  { key: 'address', label: 'Địa chỉ' },
  { key: 'bio', label: 'Tiểu sử' },
  { key: 'bio_read', label: 'Đọc toàn bộ tiểu sử' },
  { key: 'ach', label: 'Thành tựu' },
  { key: 'ach_read', label: 'Đọc toàn bộ thành tựu' },
  { key: 'docs', label: 'Tài liệu khác' },
  { key: 'privacy', label: 'Ai được xem' },
];

const selectCls =
  'w-full rounded-2xl border border-slate-200 px-4 py-3 text-base font-semibold text-slate-800 outline-none focus:border-indigo-400';

function formatDob(summary) {
  const parts = [summary.birth_day, summary.birth_month, summary.birth_year].filter(
    (x) => x !== '' && x != null
  );
  if (!parts.length) return 'Chưa có';
  const s = parts.join('/');
  return summary.is_birth_lunar ? `${s} (âm lịch)` : s;
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function OpHubPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const inOpShell = useOpShell();
  const sessionTenant = resolveTenant(user);
  const footerNav = resolveFooterNav(user, {
    pageKey: 'public',
    backTo: '/',
    showBack: true,
  });

  const [summary, setSummary] = useState({
    full_name: '',
    birth_year: '',
    birth_month: '',
    birth_day: '',
    is_birth_lunar: false,
    gender: '',
    generation: null,
    hint: null,
  });
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const apply = async () => {
      try {
        const bundle = await loadHubBundle();
        if (cancelled || !bundle) return;

        const op = bundle.op;
        const primaryStatus = op?.primary?.status;
        const complete = op?.completeness?.complete === true;
        const isAlreadyApprovedUser = String(user?.status || '').toUpperCase() === 'DA_DUYET';
        if (!isAlreadyApprovedUser && op?.hasOpen === true && (primaryStatus === 'DU_BI' || !complete)) {
          navigate('/op/base-profile', { replace: true });
          return;
        }

        const d = bundle.profile || {};
        const m = d.member || {};

        setSummary({
          full_name: m.full_name || '',
          birth_year: m.birth_year ?? '',
          birth_month: m.birth_month ?? '',
          birth_day: m.birth_day ?? '',
          is_birth_lunar: !!m.is_birth_lunar,
          gender: m.gender || '',
          generation: m.generation ?? null,
          hint: d.login_contact_hint || null,
        });

        try {
          const fromProfile =
            (d.avatar && (d.avatar.url || d.avatar.read_url)) ||
            m.avatar_url ||
            m.photo_url ||
            (m.avatar && (m.avatar.url || m.avatar.read_url)) ||
            '';
          const src = fromProfile || (m.id ? await memberAvatarUrl(m.id) : '');
          if (!cancelled && src) setAvatarUrl(src);
        } catch {
          /* fallback initials */
        }
      } catch (e) {
        if (!cancelled) {
          enqueueMfoAlarm(getOpErrorMessage(e, 'Không tải được thông tin hồ sơ.'), {
            kind: 'error',
            type: 'ERROR',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void apply();
    return () => {
      cancelled = true;
    };
  }, [navigate, user?.role, user?.status]);

  const isAdminRole = [
    'SYSTEM_ADMIN',
    'CLAN_ADMIN',
    'TRUONG_HO',
    'TRUONG_TOC',
    'TRUONG_NGANH',
    'TRUONG_CHI',
    'ELDER',
    'BRANCH_HEAD',
  ].includes(String(user?.roleInTenant || user?.role || '').toUpperCase());

  const profileComplete = Boolean(summary.full_name && summary.birth_year);

  return (
    <div className="mx-auto flex w-full flex-col bg-slate-50">
      {!inOpShell && <TenantHeader tenant={sessionTenant} subtitle="Hồ sơ dòng họ" />}

      {loading ? (
        <div className="flex flex-1 items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4 px-4 py-4 pb-10">
          {/* BANNER TÓM TẮT THÔNG TIN THÀNH VIÊN */}
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex gap-4">
              <button
                type="button"
                className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-lg font-black text-indigo-700 cursor-pointer"
                onClick={() => navigate('/me/profile')}
                aria-label="Ảnh đại diện"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(summary.full_name)
                )}
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-black text-slate-800">{summary.full_name || 'Chưa có tên'}</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Giới tính:{' '}
                  <span className="font-semibold">
                    {String(summary.gender).toUpperCase() === 'NAM'
                      ? 'Nam'
                      : String(summary.gender).toUpperCase() === 'NU'
                        ? 'Nữ'
                        : summary.gender || '—'}
                  </span>
                </p>
                <p className="text-sm text-slate-600">
                  Ngày sinh: <span className="font-semibold">{formatDob(summary)}</span>
                </p>
                <p className="text-sm text-slate-600">
                  Đời thứ:{' '}
                  <span className="font-semibold">
                    {summary.generation != null ? summary.generation : 'Chưa có'}
                  </span>
                </p>
              </div>
            </div>
            <div className="mt-3">
              <AudioHelpButton text={PROFILE_PAGE_HELP} label="Nghe hướng dẫn trang" />
            </div>
            {summary.hint ? (
              <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {summary.hint}
              </p>
            ) : null}
          </section>

          {/* CARD 1: Hồ sơ nhánh phả hệ & Lập/đóng góp nhánh 5 đời */}
          <CollapsibleDetailCard
            title={OP_HUB_CARDS.MFO_CONTRIBUTION.title}
            statusLabel={OP_HUB_CARDS.MFO_CONTRIBUTION.statusReadyLabel}
            statusVariant="pending"
            voiceText={OP_HUB_CARDS.MFO_CONTRIBUTION.voiceText}
            defaultExpanded={false}
          >
            <div className="space-y-3">
              <MyMfoPlans declarantName={summary.full_name} embedded />

              {isAdminRole && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="min-h-[44px] w-full rounded-2xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-bold text-indigo-800 hover:bg-indigo-50 transition cursor-pointer"
                >
                  {OP_HUB_CARDS.MFO_CONTRIBUTION.adminShortcutLabel}
                </button>
              )}
            </div>
          </CollapsibleDetailCard>

          {/* CARD 2: Điều hướng sang SSOT duy nhất /me/profile (MemberProfilePage.jsx) */}
          <CollapsibleDetailCard
            title={OP_HUB_CARDS.PERSONAL_PROFILE.title}
            statusLabel={
              profileComplete
                ? OP_HUB_CARDS.PERSONAL_PROFILE.statusCompleteLabel
                : OP_HUB_CARDS.PERSONAL_PROFILE.statusIncompleteLabel
            }
            statusVariant={profileComplete ? 'complete' : 'pending'}
            voiceText={OP_HUB_CARDS.PERSONAL_PROFILE.voiceText}
            defaultExpanded={false}
          >
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1 block text-base font-black text-slate-800">
                  {OP_HUB_CARDS.PERSONAL_PROFILE.selectLabel}
                </span>
                <select
                  className={selectCls}
                  value=""
                  onChange={(e) => {
                    const key = e.target.value;
                    if (key) {
                      navigate(`/me/profile?section=${encodeURIComponent(key)}`);
                    }
                  }}
                >
                  <option value="">{OP_HUB_CARDS.PERSONAL_PROFILE.selectPlaceholder}</option>
                  {SECTIONS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => navigate('/me/profile')}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-base font-black text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition cursor-pointer"
              >
                <span>Mở hồ sơ cá nhân đầy đủ</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </CollapsibleDetailCard>
        </div>
      )}

      {!inOpShell && (
        <div className="px-4 pb-6">
          <AppFooterNav
            {...footerNav}
            onLogout={() => {
              logout();
              navigate('/auth', { replace: true });
            }}
          />
        </div>
      )}
    </div>
  );
}
