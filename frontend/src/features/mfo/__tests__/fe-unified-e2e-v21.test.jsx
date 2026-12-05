/** @vitest-environment jsdom */
/**
 * ============================================================================
 * PATH       : frontend/src/features/mfo/__tests__/fe-unified-e2e-v21.test.jsx
 * DATETIME   : 2026-12-02T14:48:00+07:00
 * VERSION    : 1.1.2-UNIFIED-E2E-V2.1-FIX
 * DESCRIPTION:
 * - Bộ kiểm thử Frontend (Vitest + RTL) cho Hợp nhất E2E V2.1:
 *   + QA-E2E-05 & QA-E2E-09 (FE): UserApprovalForm hiển thị Pre-checked Grant (tích sẵn,
 *     cho phép bỏ tích) và khóa nút Phê duyệt khi dedupCheck >= 75 điểm cho đến khi xác nhận.
 *   + QA-E2E-11 (FE): AdminMfoPlanPage & MfoReviewForm mở Modal nhập lý do bắt buộc (>= 10 ký tự)
 *     khi bấm "Trả về Cửa 1" và gọi API POST /mfo/plans/:id/result/return-to-gate1.
 * ============================================================================
 */

import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
  };
});

vi.mock('../../../shared/hooks/useTts.js', () => ({
  useTts: () => ({
    speak: vi.fn(),
    stop: vi.fn(),
    isSpeaking: false,
  }),
  default: () => ({
    speak: vi.fn(),
    stop: vi.fn(),
    isSpeaking: false,
  }),
}));

vi.mock('../../elder-doctrine/components/AudioHelpButton.jsx', () => ({
  default: () => <button type="button">Nghe hướng dẫn</button>,
}));

vi.mock('../../elder-doctrine/components/ZoneVoiceButton.jsx', () => ({
  default: () => null,
}));

vi.mock('../../../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', role: 'CLAN_ADMIN', tenantId: 'tenant-1' },
  }),
}));

const mockReturnToGate1 = vi.fn().mockResolvedValue({ status: 'success' });
const mockAdminGetReviewQueue = vi.fn().mockResolvedValue({
  data: [
    {
      id: 'ticket-gate2-11',
      status: 'UNDER_REVIEW',
      plan_ok: true,
      result_submitted: true,
      result_ok: false,
      created_at: new Date().toISOString(),
    },
  ],
});
const mockGetDraftPayload = vi.fn().mockResolvedValue({
  data: {
    ticket_id: 'ticket-gate2-11',
    status: 'UNDER_REVIEW',
    plan_ok: true,
    result_submitted: true,
    result_ok: false,
    lot_mode: 'UNANCHORED',
    proposed_anchor_member_id: 'dotted-anchor-11',
    granted_generation: 5,
    graph_snapshot: { nodes: [], edges: [] },
    smp_staging_data: {},
  },
});

vi.mock('../api/mfoApi.js', () => ({
  adminGetReviewQueue: (...args) => mockAdminGetReviewQueue(...args),
  getDraftPayload: (...args) => mockGetDraftPayload(...args),
  adminApprovePlan: vi.fn(),
  adminReturnPlanForRevision: vi.fn(),
  approveResult: vi.fn(),
  rejectResult: vi.fn(),
  returnResultForRevision: vi.fn(),
  returnToGate1: (...args) => mockReturnToGate1(...args),
}));

import UserApprovalForm from '../../admin/components/UserApprovalForm.jsx';
import AdminMfoPlanPage from '../../../pages/AdminMfoPlanPage.jsx';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Unified E2E V2.1 Frontend Acceptance & Hardening Tests', () => {
  it('QA-E2E-05 & QA-E2E-09: Hiển thị Pre-checked Grant (cho phép bỏ tích) và khóa duyệt khi trùng >= 75 điểm', () => {
    const onSubmit = vi.fn();
    const mockUserData = {
      id: 'user-e2e-05',
      caseId: 'case-e2e-05',
      status: 'CHO_DUYET',
      caseType: 'MEMBER_JOIN',
      rapSeed: {
        rap_version: '2.1',
        intent: 'CLAN_JOIN',
        needs_unanchored_grant: true,
        anchor_discovery_status: 'UNKNOWN_EP',
        suggested_lot_title: 'Nhánh Cụ Lê Văn Tổ',
      },
      dedupCheck: {
        maxScore: 90,
        requiresConfirmation: true,
        candidates: [
          {
            memberId: 'mem-dup-1',
            fullName: 'Lê Văn Minh',
            birthYear: 1978,
            fatherName: 'Lê Văn Hùng',
            branchName: 'Chi 1',
            score: 90,
          },
        ],
      },
      temp_snapshot: {
        full_name: 'Lê Văn Minh',
        gender: 'NAM',
        birth_year: 1978,
        father_name: 'Lê Văn Hùng',
        referrer_name: 'Lê Văn Bảo',
        referrer_phone: '0912345678',
        note: 'Xin gia nhập dòng họ để lập phả đồ nhánh 2',
      },
      tenant: { id: 'tenant-1', name: 'Lê Tộc' },
    };

    render(
      <UserApprovalForm
        userData={mockUserData}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
        loading={false}
      />
    );

    // 1. Pre-checked Grant được tích sẵn và Admin có thể bỏ tích
    const grantCheckbox = screen.getByTestId('prechecked-grant-checkbox');
    expect(grantCheckbox.checked).toBe(true);
    fireEvent.click(grantCheckbox);
    expect(grantCheckbox.checked).toBe(false);

    // 2. Nút Phê duyệt bị khóa ban đầu
    const submitBtn = screen.getByRole('button', { name: /Phê duyệt hồ sơ/i });
    expect(submitBtn.disabled).toBe(true);

    // 3. Mở rộng các nhóm thông tin đang thu gọn mặc định (Mục 2..5) và tích kiểm soát toàn bộ 5 nhóm
    const expandButtons = screen.queryAllByRole('button', { name: /Mở ra/i });
    expandButtons.forEach((btn) => fireEvent.click(btn));

    const allCheckboxes = screen.getAllByRole('checkbox');
    allCheckboxes.forEach((cb) => {
      if (
        cb !== grantCheckbox &&
        cb.getAttribute('data-testid') !== 'confirm-distinct-person-checkbox' &&
        !cb.checked
      ) {
        fireEvent.click(cb);
      }
    });

    // Vẫn bị khóa do chưa tích xác nhận trùng >= 75 điểm
    expect(submitBtn.disabled).toBe(true);

    // 4. Tích xác nhận 2 người khác nhau trùng tên -> Mở khóa nút Phê duyệt
    const dedupCheckbox = screen.getByTestId('confirm-distinct-person-checkbox');
    fireEvent.click(dedupCheckbox);
    expect(submitBtn.disabled).toBe(false);

    // Nhập bút phê & submit
    const noteInput = screen.getByPlaceholderText(/Nhập lý do phê duyệt/i);
    fireEvent.change(noteInput, { target: { value: 'Đã xác minh qua người giới thiệu' } });
    fireEvent.click(submitBtn);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      newStatus: 'DA_DUYET',
      confirmDistinctPerson: true,
      grantUnanchored: false,
    });
  });

  it('QA-E2E-11: AdminMfoPlanPage mở Modal nhập lý do (>= 10 ký tự) khi bấm "Trả về Cửa 1" và gọi returnToGate1', async () => {
    render(
      <MemoryRouter>
        <AdminMfoPlanPage />
      </MemoryRouter>
    );

    // Chọn trạng thái "Tất cả" và chọn tờ trình Cửa 2 trong hàng đợi
    await waitFor(() => expect(mockAdminGetReviewQueue).toHaveBeenCalled());
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'Tất cả' } });
    fireEvent.change(selects[1], { target: { value: 'ticket-gate2-11' } });

    await waitFor(() => expect(mockGetDraftPayload).toHaveBeenCalledWith('ticket-gate2-11'));

    // Bấm nút "Trả về Cửa 1" -> mở Modal chuyên biệt
    const btnOpenModal = await screen.findByTestId('btn-return-to-gate1');
    fireEvent.click(btnOpenModal);

    const modal = await screen.findByTestId('modal-return-to-gate1');
    expect(modal).toBeTruthy();

    const confirmBtn = screen.getByTestId('confirm-return-to-gate1-btn');
    expect(confirmBtn.disabled).toBe(true);

    // Nhập lý do >= 10 ký tự -> mở khóa nút xác nhận và gọi API
    const reasonInput = screen.getByTestId('input-return-gate1-reason');
    fireEvent.change(reasonInput, {
      target: { value: 'Điểm neo Dotted Box cần Trưởng chi đối chiếu lại với chi Giáp' },
    });
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(mockReturnToGate1).toHaveBeenCalledWith('ticket-gate2-11', {
        reason: 'Điểm neo Dotted Box cần Trưởng chi đối chiếu lại với chi Giáp',
      });
    });
  });
});
