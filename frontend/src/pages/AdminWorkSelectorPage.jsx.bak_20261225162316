/**
 * =============================================================================
 * PATH        : src/pages/AdminWorkSelectorPage.jsx
 * DATETIME    : 2026-11-27T15:52:00+07:00
 * VERSION     : 1.7.0-WP-U5L-03-UNIFIED-5L-ADMIN-HUB
 * DESCRIPTION :
 * - Work Selector + elder (AudioHelp / ZoneVoice) + AppFooterNav SSOT.
 * - Titles: Phê duyệt người dùng (RP) · Phê duyệt thành viên (OP).
 * - [Phase 1.5 - V2.0 Mục 1]: Bổ sung điểm xuất phát điều hướng cho 2 chuỗi màn hình
 *   MFO 2 Cửa ngay tại bảng chọn việc /admin:
 *   1. Thẩm định & Ghép nhánh Cây nhỏ -> /op/mfo/small-trees
 *   2. Gộp hồ sơ trùng lặp (Entity Resolution) -> /admin/entity-resolution
 * CHANGELOGS  :
 * - 2026-08-26T08:55:00+07:00 | v1.5.0-ELDER-FOOTER | Bản chuẩn Work Selector.
 * - 2026-11-27T15:52:00+07:00 | v1.6.0-PHASE15-MFO-NAV-ENTRY | Gắn thẻ điều hướng
 *   Small Trees (/op/mfo/small-trees) và Entity Resolution (/admin/entity-resolution).
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Bảo toàn 100% danh sách công việc RP/OP cũ.
 */

import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Users,
  Building2,
  UserCheck,
  Settings,
  ChevronRight,
  AlertCircle,
  GitBranch,
  GitMerge,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  SYSTEM_ADMIN_WORK_ITEMS,
  CLAN_ADMIN_WORK_ITEMS,
} from '../features/admin/constants/adminWorkItems.js';
import TenantHeader from '../components/shell/TenantHeader.jsx';
import AppFooterNav from '../components/shell/AppFooterNav.jsx';
import { resolveTenant } from '../lib/resolveTenant.js';
import { resolveFooterNav } from '../lib/resolveFooterNav.js';
import AudioHelpButton from '../features/elder-doctrine/components/AudioHelpButton.jsx';
import ZoneVoiceButton from '../features/elder-doctrine/components/ZoneVoiceButton.jsx';
import {
  ADMIN_PAGE_HELP,
  ADMIN_ZONE_WORK,
} from '../features/admin/constants/adminMessages.js';

const ICON_MAP = {
  Users,
  Building2,
  UserCheck,
  ShieldCheck,
  Settings,
  GitBranch,
  GitMerge,
};

/** Danh sách các nghiệp vụ MFO 2 Cửa (Phase 1.5) gắn tại màn hình Chọn công việc /admin */
const MFO_TWO_GATE_WORK_ITEMS = [
  {
    id: 'mfo-unified-5l-plans',
    title: 'Thẩm định & Duyệt Nhánh Phả Đồ 5 Đời (2 Cửa)',
    description:
      'Cửa 1 (Trưởng chi/Elder thẩm định thế thứ & gợi ý điểm neo) & Cửa 2 (Admin chốt neo & ghi sổ chính thức).',
    path: '/admin/mfo/plans',
    icon: 'GitBranch',
    primary: true,
  },
  {
    id: 'mfo-entity-resolution',
    title: 'Gộp hồ sơ trùng lặp (Entity Resolution)',
    description:
      'Đối chiếu 2 hồ sơ thành viên trùng, xác nhận tham vấn Elder (Cửa 1) và hợp nhất bản chuẩn.',
    path: '/admin/entity-resolution',
    icon: 'GitMerge',
    primary: false,
  },
];

function getDisplayIdentity(user) {
  return user?.phone || user?.email || user?.name || 'Quản trị viên';
}

function WorkCard({ item, onClick }) {
  const Icon = ICON_MAP[item.icon] || Building2;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        flex min-h-[64px] w-full items-center gap-4 rounded-3xl border p-5 text-left shadow-sm transition active:scale-[0.98]
        ${
          item.primary
            ? 'border-indigo-300 bg-indigo-50 shadow-indigo-100'
            : 'border-slate-200 bg-white'
        }
      `}
    >
      <div
        className={`
          flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl
          ${item.primary ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}
        `}
      >
        <Icon className="h-6 w-6" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-black text-slate-800">{item.title}</p>
        <p className="mt-0.5 text-sm text-slate-500">{item.description}</p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
    </button>
  );
}

const AdminWorkSelectorPage = () => {
  const { user, activeContext, logout } = useAuth();
  const navigate = useNavigate();
  const sessionTenant = resolveTenant(user);
  const displayIdentity = getDisplayIdentity(user);
  const footerNav = resolveFooterNav({ user, activeContext });

  const handleLogout = () => {
    logout();
    navigate('/auth', { replace: true });
  };

  const effectiveRole = String(
    activeContext?.roleInTenant || user?.roleInTenant || user?.role || ''
  ).toUpperCase();
  const isSystemAdmin = effectiveRole === 'SYSTEM_ADMIN';
  const tenantStatus = user?.tenantStatus || user?.tenant_status || null;

  const clanItems = CLAN_ADMIN_WORK_ITEMS.filter((item) => {
    if (!item.when) return true;
    if (!tenantStatus) return true;
    return item.when.includes(tenantStatus);
  });

  if (isSystemAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
        <div className="mx-auto w-full max-w-[480px]">
          <TenantHeader tenant={sessionTenant} subtitle={displayIdentity} />

          <div className="mb-6 px-4 pt-6 text-center sm:px-6">
            <div className="mb-2 flex justify-end">
              <AudioHelpButton text={ADMIN_PAGE_HELP} />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-800">
              Quản trị hệ thống
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Xin chào,{' '}
              <span className="font-semibold text-slate-700">
                {displayIdentity}
              </span>
            </p>
          </div>

          <div className="mb-6 space-y-3 px-4 sm:px-6">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                Công việc hệ thống
              </h2>
              <ZoneVoiceButton visible text={ADMIN_ZONE_WORK} label="Nghe hướng dẫn" />
            </div>
            {SYSTEM_ADMIN_WORK_ITEMS.map((item) => (
              <WorkCard
                key={item.id}
                item={item}
                onClick={() => navigate(item.path)}
              />
            ))}
          </div>

          <div className="mb-6 space-y-3 px-4 sm:px-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
              Thẩm định &amp; Hợp nhất Phả đồ (2 Cửa)
            </h2>
            {MFO_TWO_GATE_WORK_ITEMS.map((item) => (
              <WorkCard
                key={item.id}
                item={item}
                onClick={() => navigate(item.path)}
              />
            ))}
          </div>

          <div className="mt-8 px-4 pb-6 sm:px-6">
            <AppFooterNav
              backTo="/op"
              homeTo="/op"
              homeLabel="Cổng tác nghiệp"
              onLogout={handleLogout}
            />
          </div>
        </div>
      </div>
    );
  }

  // CLAN_ADMIN / TRUONG_HO / TRUONG_CHI
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="mx-auto w-full max-w-[480px]">
        <TenantHeader tenant={sessionTenant} subtitle={displayIdentity} />

        <div className="mb-6 px-4 pt-6 text-center sm:px-6">
          <div className="mb-2 flex justify-end">
            <AudioHelpButton text={ADMIN_PAGE_HELP} />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-800">
            Chọn công việc
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Xin chào,{' '}
            <span className="font-semibold text-slate-700">
              {displayIdentity}
            </span>
          </p>

          {tenantStatus === 'TAM_NGUNG' ? (
            <div className="mt-4 flex items-start gap-2 rounded-3xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-800">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                Dòng họ đang ở trạng thái <strong>Tạm ngưng</strong>. Vui lòng
                kích hoạt trước khi dùng chức năng quản trị.
              </span>
            </div>
          ) : null}
        </div>

        <div className="space-y-3 px-4 sm:px-6">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
              Thẩm định &amp; Hợp nhất Phả đồ (2 Cửa)
            </h2>
            <ZoneVoiceButton visible text={ADMIN_ZONE_WORK} label="Nghe hướng dẫn" />
          </div>
          {MFO_TWO_GATE_WORK_ITEMS.map((item) => (
            <WorkCard
              key={item.id}
              item={item}
              onClick={() => navigate(item.path)}
            />
          ))}
        </div>

        <div className="mt-6 space-y-3 px-4 sm:px-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Quản trị dòng họ &amp; Duyệt hồ sơ
          </h2>
          {clanItems.map((item) => (
            <WorkCard
              key={item.id}
              item={item}
              onClick={() => navigate(item.path)}
            />
          ))}
        </div>

        <div className="mt-8 px-4 pb-6 sm:px-6">
          <AppFooterNav
            backTo="/op"
            homeTo="/op"
            homeLabel="Cổng tác nghiệp"
            onLogout={handleLogout}
          />
        </div>
      </div>
    </div>
  );
};

export default AdminWorkSelectorPage;
