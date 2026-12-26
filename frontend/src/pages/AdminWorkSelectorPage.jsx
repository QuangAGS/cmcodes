/**
 * =============================================================================
 * PATH        : src/pages/AdminWorkSelectorPage.jsx
 * DATETIME    : 2026-12-25T19:12:29+07:00
 * VERSION     : 2.0.0-ELDER-FIRST-ADMIN-HUB
 * DESCRIPTION :
 * - Thiết kế lại /admin chuẩn Mobile-first, Elder-support & Card chuẩn 2 dòng:
 *   + AudioHelpButton ở đầu trang hướng dẫn tổng quan mục đích trang quản trị.
 *   + Mỗi nhóm công việc là 1 Card Accordion (Dòng 1: Tiêu đề; Dòng 2: ZoneVoiceButton + Đóng/Mở).
 *   + Nhóm 1: "Quản lý hồ sơ" (Hồ sơ gia nhập, Hồ sơ nhánh phả đồ 5 đời, Gộp hồ sơ trùng lặp).
 *   + Nhóm 2: "Quản lý dòng họ" (các công việc còn lại).
 *   + Bỏ icon box, giữ cỡ chữ to rõ, nút chạm >= 48px.
 * CHANGELOGS  :
 * - 2026-12-25T19:12:29+07:00 | v2.0.0-ELDER-FIRST-ADMIN-HUB | Tái thiết kế /admin thành 2 nhóm Card chuẩn Elder-First.
 * - 2026-12-25T16:21:00+07:00 | v1.8.0-SMOKE-IMP11 | Bỏ toàn bộ icon box trên WorkCard và chuẩn hóa card trắng.
 * - 2026-11-27T15:52:00+07:00 | v1.6.0-PHASE15-MFO-NAV-ENTRY | Gắn thẻ điều hướng Small Trees & Entity Resolution.
 * - 2026-08-26T08:55:00+07:00 | v1.5.0-ELDER-FOOTER | Bản chuẩn Work Selector.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  ChevronUp,
  ChevronDown,
  AlertCircle,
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

/** Nhóm 1: Quản lý hồ sơ (dùng chung cho cả SYSTEM_ADMIN & CLAN_ADMIN) */
const PROFILE_MANAGEMENT_ITEMS = [
  {
    id: 'approval',
    title: 'Hồ sơ gia nhập',
    description: 'Duyệt, từ chối hoặc yêu cầu bổ sung hồ sơ đăng ký vào dòng họ.',
    path: '/admin/approval',
  },
  {
    id: 'mfo-unified-5l-plans',
    title: 'Hồ sơ nhánh phả đồ 5 đời',
    description: 'Thẩm định thế thứ, gợi ý điểm neo và duyệt ghi sổ chính thức.',
    path: '/admin/mfo/plans',
  },
  {
    id: 'mfo-entity-resolution',
    title: 'Gộp hồ sơ trùng lặp',
    description: 'Đối chiếu 2 hồ sơ thành viên trùng, xác nhận và hợp nhất bản chuẩn.',
    path: '/admin/entity-resolution',
  },
];

const EXCLUDED_CLAN_IDS = new Set([
  'approval',
  'mfo-plan',
  'op-approval-join',
]);

const GROUP_1_VOICE =
  'Nhóm 1: Quản lý hồ sơ. Gồm duyệt hồ sơ gia nhập, thẩm định và duyệt nhánh phả đồ 5 đời, và gộp các hồ sơ thành viên bị trùng lặp.';

const GROUP_2_VOICE =
  'Nhóm 2: Quản lý dòng họ. Gồm quản lý chi ngành, cài đặt thông tin dòng họ, tình trạng sống hoặc đã mất, và xem cây gia phả.';

function getDisplayIdentity(user) {
  return user?.phone || user?.email || user?.name || 'Quản trị viên';
}

function WorkCard({ item, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white px-4 py-4 text-left shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/40 active:scale-[0.99] cursor-pointer"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[18px] font-extrabold text-slate-900 leading-snug">
          {item.title}
        </p>
        {item.description ? (
          <p className="mt-1 text-[15px] leading-relaxed text-slate-600">
            {item.description}
          </p>
        ) : null}
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
    </button>
  );
}

/** Card nhóm tiêu chuẩn Elder-First: Dòng 1 Tiêu đề · Dòng 2 Nút Nghe + Nút Đóng/Mở */
function StandardGroupCard({
  title,
  voiceText,
  isOpen,
  onToggle,
  children,
}) {
  return (
    <section className="rounded-3xl border-2 border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
      {/* Dòng 1: Tiêu đề nhóm */}
      <h2 className="text-[20px] font-black tracking-tight text-slate-900 leading-snug">
        {title}
      </h2>

      {/* Dòng 2: Nút Nghe + Nút Đóng/Mở */}
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <ZoneVoiceButton
          visible
          text={voiceText}
          helperText={voiceText}
          label="Nghe"
        />
        <button
          type="button"
          onClick={onToggle}
          className="min-h-[48px] h-12 inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-slate-300 bg-slate-50 px-4 text-[16px] font-extrabold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
        >
          <span>{isOpen ? 'Đóng lại' : 'Mở ra'}</span>
          {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      </div>

      {/* Nội dung các item bên trong nhóm */}
      {isOpen ? (
        <div className="mt-4 space-y-3 border-t-2 border-slate-100 pt-4">
          {children}
        </div>
      ) : null}
    </section>
  );
}

const AdminWorkSelectorPage = () => {
  const { user, activeContext, logout } = useAuth();
  const navigate = useNavigate();
  const sessionTenant = resolveTenant(user);
  const displayIdentity = getDisplayIdentity(user);
  const footerNav = resolveFooterNav({ user, activeContext });

  const [openGroup1, setOpenGroup1] = useState(true);
  const [openGroup2, setOpenGroup2] = useState(true);

  const handleLogout = () => {
    logout();
    navigate('/auth', { replace: true });
  };

  const effectiveRole = String(
    activeContext?.roleInTenant || user?.roleInTenant || user?.role || ''
  ).toUpperCase();
  const isSystemAdmin = effectiveRole === 'SYSTEM_ADMIN';
  const tenantStatus = user?.tenantStatus || user?.tenant_status || null;

  const baseClanItems = isSystemAdmin
    ? SYSTEM_ADMIN_WORK_ITEMS
    : CLAN_ADMIN_WORK_ITEMS.filter((item) => {
        if (!item.when) return true;
        if (!tenantStatus) return true;
        return item.when.includes(tenantStatus);
      });

  const clanManagementItems = baseClanItems.filter(
    (item) => !EXCLUDED_CLAN_IDS.has(item.id)
  );

  const overviewHelpText = isSystemAdmin
    ? 'Đây là trang quản trị hệ thống. Gồm hai nhóm: Quản lý hồ sơ và Quản lý dòng họ. Bác bấm vào từng thẻ để mở công việc tương ứng.'
    : 'Đây là trang quản trị dòng họ. Gồm hai nhóm: Quản lý hồ sơ và Quản lý dòng họ. Bác bấm vào từng thẻ để mở công việc tương ứng.';

  return (
    <div className="bg-slate-50">
      <div className="mx-auto w-full max-w-2xl">
        <TenantHeader tenant={sessionTenant} subtitle={displayIdentity} />

        <div className="px-4 py-6 sm:px-6 space-y-5">
          {/* Đầu trang: Tiêu đề + AudioHelpButton tổng quan */}
          <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 text-center shadow-sm space-y-3">
            <h1 className="text-[26px] font-black tracking-tight text-slate-900">
              {isSystemAdmin ? 'Quản trị hệ thống' : 'Trang quản trị'}
            </h1>
            <p className="text-[16px] text-slate-600">
              Xin chào,{' '}
              <span className="font-extrabold text-slate-900">
                {displayIdentity}
              </span>
            </p>
            <div className="flex justify-center pt-1">
              <AudioHelpButton
                text={overviewHelpText || ADMIN_PAGE_HELP}
                label="Nghe hướng dẫn"
                variant="soft"
              />
            </div>

            {!isSystemAdmin && tenantStatus === 'TAM_NGUNG' ? (
              <div className="mt-2 flex items-start gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-left text-[15px] text-amber-950">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <span>
                  Dòng họ đang ở trạng thái <strong>Tạm ngưng</strong>. Vui lòng
                  kích hoạt trước khi dùng chức năng quản trị.
                </span>
              </div>
            ) : null}
          </div>

          {/* Nhóm 1: Quản lý hồ sơ */}
          <StandardGroupCard
            title="1. Quản lý hồ sơ"
            voiceText={GROUP_1_VOICE}
            isOpen={openGroup1}
            onToggle={() => setOpenGroup1((prev) => !prev)}
          >
            {PROFILE_MANAGEMENT_ITEMS.map((item) => (
              <WorkCard
                key={item.id}
                item={item}
                onClick={() => navigate(item.path)}
              />
            ))}
          </StandardGroupCard>

          {/* Nhóm 2: Quản lý dòng họ */}
          <StandardGroupCard
            title="2. Quản lý dòng họ"
            voiceText={GROUP_2_VOICE || ADMIN_ZONE_WORK}
            isOpen={openGroup2}
            onToggle={() => setOpenGroup2((prev) => !prev)}
          >
            {clanManagementItems.map((item) => (
              <WorkCard
                key={item.id}
                item={item}
                onClick={() => navigate(item.path)}
              />
            ))}
          </StandardGroupCard>

          <div className="pt-2">
            <AppFooterNav onLogout={handleLogout} showBack={false} showHome={false} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminWorkSelectorPage;
