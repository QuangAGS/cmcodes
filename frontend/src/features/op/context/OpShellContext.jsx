/**
 * =============================================================================
 * PATH        : src/features/op/context/OpShellContext.jsx
 * DATETIME    : 2026-12-26T10:47:34+07:00
 * VERSION     : 1.0.0-OP-SHELL-SSOT
 * DESCRIPTION : Context cho OpShellLayout giúp các trang con /op/* tự động
 *               khử lặp TenantHeader và AppFooterNav khi chạy trong Shell.
 * =============================================================================
 */

import { createContext, useContext } from 'react';

export const OpShellContext = createContext(false);

export function useOpShell() {
  return useContext(OpShellContext);
}
