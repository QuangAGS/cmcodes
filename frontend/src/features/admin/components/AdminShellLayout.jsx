/**
 * =============================================================================
 * PATH        : src/features/admin/components/AdminShellLayout.jsx
 * DATETIME    : 2026-12-25T20:12:07+07:00
 * VERSION     : 1.0.0-ADMIN-SHELL-SSOT
 * DESCRIPTION : Khung chuẩn Mobile-First & Tablet/Notebook dùng chung cho toàn bộ /admin/*.
 *               - Chiều rộng chuẩn: max-w-2xl (mặc định) hoặc max-w-4xl (khi wide=true).
 *               - Điều hướng theo cấp độ dẫn xuất:
 *                 + level=0 (/admin): Chỉ hiện nút Đăng xuất.
 *                 + level=1 (/admin/*): Nút "Quay lại" (về /admin) + Đăng xuất.
 *                 + level>=2: Nút "Quay lại" (về backTo) + "Trung tâm quản trị" (/admin) + Đăng xuất.
 *               - Hiển thị thanh điều hướng ở CẢ đầu trang (dưới TenantHeader) và chân trang.
 * =============================================================================
 */

import React from 'react';
import { AdminShellContext } from '../context/AdminShellContext.jsx';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext.jsx';
import TenantHeader from '../../../components/shell/TenantHeader.jsx';
import AppFooterNav from '../../../components/shell/AppFooterNav.jsx';
import { resolveTenant } from '../../../lib/resolveTenant.js';

export default function AdminShellLayout({
  subtitle = 'Trang quản trị',
  backTo = null,
  level = 1,
  wide = false,
  onLogout = null,
  children,
}) {
  const { user, logout } = useAuth() || {};
  const navigate = useNavigate();
  const sessionTenant = resolveTenant(user);

  const handleLogout = () => {
    if (typeof onLogout === 'function') return onLogout();
    logout?.();
    navigate('/auth', { replace: true });
  };

  const isRoot = level === 0;
  const isDeep = level >= 2;
  const resolvedBackTo = isRoot ? null : backTo || '/admin';
  const resolvedShowBack = !isRoot && Boolean(resolvedBackTo);
  const resolvedShowHome = isDeep;

  const widthClass = wide ? 'max-w-4xl' : 'max-w-2xl';

  return (
    <div className="min-h-screen bg-slate-50">
      <div className={`mx-auto flex min-h-screen w-full flex-col ${widthClass}`}>
        <TenantHeader tenant={sessionTenant} subtitle={subtitle} />

        {/* Thanh điều hướng ĐẦU TRANG cho mobile (không phải cuộn dài xuống đáy) */}
        {!isRoot && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white/90 px-4 py-2.5 sm:px-6">
            {resolvedShowBack && (
              <button
                type="button"
                onClick={() => navigate(resolvedBackTo)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-bold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
                <span>Quay lại</span>
              </button>
            )}
            {resolvedShowHome && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-sm font-bold text-indigo-800 hover:bg-indigo-100 transition cursor-pointer"
              >
                <Home className="h-4 w-4 shrink-0" aria-hidden />
                <span>Trung tâm quản trị</span>
              </button>
            )}
          </div>
        )}

        {/* Nội dung chính của trang */}
        <main className="flex-1 px-4 py-5 sm:px-6">
          <AdminShellContext.Provider value={true}>
            {children}
          </AdminShellContext.Provider>
        </main>

        {/* Chân trang chuẩn theo cấp độ dẫn xuất */}
        <div className="px-4 pb-6 sm:px-6">
          <AppFooterNav
            showBack={resolvedShowBack}
            backTo={resolvedBackTo}
            backLabel="Quay lại"
            showHome={resolvedShowHome}
            homeTo="/admin"
            homeLabel="Trung tâm quản trị"
            showLogout={true}
            onLogout={handleLogout}
          />
        </div>
      </div>
    </div>
  );
}
