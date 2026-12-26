import { createContext, useContext } from 'react';

/**
 * Khi true: component đang render bên trong `{children}` của AdminShellLayout.
 * TenantHeader và AppFooterNav cũ bên trong trang con sẽ tự ẩn để tránh trùng lặp.
 */
export const AdminShellContext = createContext(false);

export function useInsideAdminShell() {
  return useContext(AdminShellContext);
}
