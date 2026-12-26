/**
 * =============================================================================
 * PATH        : src/features/op/components/OpShellLayout.jsx
 * DATETIME    : 2026-12-26T10:47:34+07:00
 * VERSION     : 1.0.0-OP-SHELL-SSOT
 * DESCRIPTION : Khung chuẩn Mobile-First & Tablet/Notebook dùng chung cho toàn bộ /op/*.
 *               - Chiều rộng chuẩn: max-w-2xl (mặc định) hoặc max-w-4xl (khi wide=true).
 *               - Điều hướng theo cấp độ dẫn xuất:
 *                 + level=0 (/op): Chỉ hiện nút Đăng xuất.
 *                 + level=1 (/op/*): Nút "Quay lại" (về /op) + Đăng xuất.
 *                 + level>=2: Nút "Quay lại" (về backTo) + "Trang chủ thành viên" (/op) + Đăng xuất.
 *               - Hiển thị thanh điều hướng ở CẢ đầu trang (dưới TenantHeader) và chân trang.
 * =============================================================================
 */

import React from 'react';
import { OpShellContext } from '../context/OpShellContext.jsx';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext.jsx';
import TenantHeader from '../../../components/shell/TenantHeader.jsx';
import AppFooterNav from '../../../components/shell/AppFooterNav.jsx';
import { resolveTenant } from '../../../lib/resolveTenant.js';

export default function OpShellLayout({
  subtitle = 'Cổng thành viên',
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
  const resolvedBackTo = isRoot ? null : backTo || '/op';
  const resolvedShowBack = !isRoot && Boolean(resolvedBackTo);
  const resolvedShowHome = isDeep;

  const widthClass = wide ? 'max-w-4xl' : 'max-w-2xl';

  return (
    <div className="min-h-screen bg-slate-50">
      <div className={`mx-auto flex min-h-screen w-full flex-col ${widthClass}`}>
        <TenantHeader tenant={sessionTenant} subtitle={subtitle} />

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
                onClick={() => navigate('/op')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-sm font-bold text-indigo-800 hover:bg-indigo-100 transition cursor-pointer"
              >
                <Home className="h-4 w-4 shrink-0" aria-hidden />
                <span>Trang chủ thành viên</span>
              </button>
            )}
          </div>
        )}

        <main className="flex-1 px-4 py-5 sm:px-6">
          <OpShellContext.Provider value={true}>
            {children}
          </OpShellContext.Provider>
        </main>

        <div className="px-4 pb-6 sm:px-6">
          <AppFooterNav
            showBack={resolvedShowBack}
            backTo={resolvedBackTo}
            backLabel="Quay lại"
            showHome={resolvedShowHome}
            homeTo="/op"
            homeLabel="Trang chủ thành viên"
            showLogout={true}
            onLogout={handleLogout}
          />
        </div>
      </div>
    </div>
  );
}
