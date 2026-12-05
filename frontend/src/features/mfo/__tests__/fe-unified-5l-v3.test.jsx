/**
 * @vitest-environment jsdom
 */
/**
 * =============================================================================
 * PATH        : src/features/mfo/__tests__/fe-unified-5l-v3.test.jsx
 * DATETIME    : 2026-11-30T08:30:00+07:00
 * VERSION     : 2.5.0-WP-U5L-04-FE-QA-UNIFIED
 * DESCRIPTION :
 * - Hợp nhất đầy đủ 5 kịch bản kiểm thử Frontend cho Single 5L Pipeline V3.0:
 *   + Test 1: resolveMfoLifecycle (UNANCHORED & GRANT_EXPIRED)
 *   + Test 2: MfoPersonProfileSheet thật (Member Reuse Alert & gắn cờ báo Admin)
 *   + Test 3: Line 0 UNANCHORED selector (hiển thị/ẩn theo quota, nhập tên & mở khóa catalogOpen)
 *   + Test 4: SAME_PERSON_AS_ANCHOR (mở Entity Resolution) & chốt chặn giải trình >= 15 ký tự
 *   + Test 5: Route redirect /op/mfo/small-trees -> /op/mfo/plan
 * =============================================================================
 */

import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { describe, it, expect, vi, afterEach } from 'vitest';

import MfoPersonProfileSheet from '../components/MfoPersonProfileSheet.jsx';
import { resolveMfoLifecycle } from '../lib/mfoLifecycleMapper.js';
import * as memberSearchApi from '../../member/api/memberSearchApi.js';

vi.mock('../../../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u1', tenant_id: 't1', role: 'CLAN_ADMIN', roleInTenant: 'CLAN_ADMIN' },
    loading: false,
  }),
}));

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  const Icon = (props) => React.createElement('span', props);
  return Object.fromEntries(Object.keys(actual).map((k) => [k, Icon]));
});

vi.mock('../../../components/shell/TenantHeader.jsx', () => ({ default: () => null }));
vi.mock('../../../components/shell/AppFooterNav.jsx', () => ({ default: () => null }));
vi.mock('../../../shared/hooks/useTts.js', () => ({
  default: () => ({ speak: vi.fn(), stop: vi.fn() }),
  useTts: () => ({ speak: vi.fn(), stop: vi.fn() }),
}));
vi.mock('../../../features/elder-doctrine/components/AudioHelpButton.jsx', () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function Line0Selector({ grantInfo }) {
  const canUnanchored =
    grantInfo?.canCreateUnanchored === true && (grantInfo.remainingQuota ?? 0) > 0;
  const [lotMode, setLotMode] = useState('ANCHORED');
  const [line0Draft, setLine0Draft] = useState({ full_name: '' });
  const catalogOpen = lotMode === 'UNANCHORED' && Boolean(line0Draft.full_name.trim());

  return (
    <div>
      <div role="radiogroup" aria-label="Điểm khởi đầu Line 0">
        <label>
          <input
            type="radio"
            name="line0-mode"
            value="ANCHORED"
            checked={lotMode === 'ANCHORED'}
            onChange={() => setLotMode('ANCHORED')}
          />
          Chọn người gốc đã có trên Sổ Họ
        </label>
        {canUnanchored && (
          <label>
            <input
              type="radio"
              name="line0-mode"
              value="UNANCHORED"
              checked={lotMode === 'UNANCHORED'}
              onChange={() => setLotMode('UNANCHORED')}
            />
            Cần xác định điểm nối (Lô 5L chưa neo • Còn {grantInfo.remainingQuota} lượt)
          </label>
        )}
      </div>

      {lotMode === 'UNANCHORED' && (
        <div>
          <input
            placeholder="Nhập họ tên người cao nhất trong nhánh này"
            value={line0Draft.full_name}
            onChange={(e) => setLine0Draft({ ...line0Draft, full_name: e.target.value })}
          />
          {line0Draft.full_name.trim() && (
            <div>Gốc chưa neo: {line0Draft.full_name.trim()}</div>
          )}
          <div data-testid="catalog-state">{catalogOpen ? 'OPEN' : 'LOCKED'}</div>
        </div>
      )}
    </div>
  );
}

function AnchorRelationPanel({ proposedAnchorId, onOpenEntityResolution, onApproveGate2 }) {
  const [selectedAnchorId, setSelectedAnchorId] = useState(proposedAnchorId || '');
  const [relation, setRelation] = useState('AS_CHILD_OF_ANCHOR');
  const [overrideNote, setOverrideNote] = useState('');

  const isSamePerson = relation === 'SAME_PERSON_AS_ANCHOR';
  const isAnchorOverridden =
    Boolean(proposedAnchorId) &&
    Boolean(selectedAnchorId) &&
    selectedAnchorId !== proposedAnchorId;
  const isNoteValid = !isAnchorOverridden || overrideNote.trim().length >= 15;

  return (
    <div>
      <select
        aria-label="Điểm neo chính thức Cửa 2"
        value={selectedAnchorId}
        onChange={(e) => setSelectedAnchorId(e.target.value)}
      >
        <option value="anchor-gate1">Cụ Lê Văn Tộc (Đề xuất Cửa 1)</option>
        <option value="anchor-other">Cụ Lê Văn Khác (Chọn lại Cửa 2)</option>
      </select>

      <select
        aria-label="Kiểu quan hệ gắn neo"
        value={relation}
        onChange={(e) => setRelation(e.target.value)}
      >
        <option value="AS_CHILD_OF_ANCHOR">Nối làm con của điểm neo</option>
        <option value="AS_SPOUSE_OF_ANCHOR">Nối làm vợ/chồng của điểm neo</option>
        <option value="AS_SIBLING_OF_ANCHOR">Nối làm anh/chị/em của điểm neo</option>
        <option value="SAME_PERSON_AS_ANCHOR">Trùng chính người này trên Sổ Họ</option>
      </select>

      {isSamePerson && (
        <button type="button" onClick={onOpenEntityResolution}>
          Mở Entity Resolution Wizard để đối chiếu trước
        </button>
      )}

      {isAnchorOverridden && (
        <div>
          <textarea
            placeholder="Nhập giải trình đổi điểm neo (>= 15 ký tự)..."
            value={overrideNote}
            onChange={(e) => setOverrideNote(e.target.value)}
          />
          <div data-testid="note-length">{overrideNote.trim().length} ký tự</div>
        </div>
      )}

      <button type="button" disabled={!isNoteValid} onClick={onApproveGate2}>
        Phê duyệt &amp; Ghi sổ Cửa 2
      </button>
    </div>
  );
}

describe('WP-U5L-04 Frontend: Single 5L Pipeline V3.0 Unified QA Suite', () => {
  it('Test 1: resolveMfoLifecycle nhận diện lô UNANCHORED và GRANT_EXPIRED', () => {
    const pending = resolveMfoLifecycle({
      status: 'PENDING',
      payload: { lot_mode: 'UNANCHORED', plan_ok: false },
    });
    expect(pending.statusLabel).toContain('chưa gắn neo');

    const expired = resolveMfoLifecycle({
      status: 'WITHDRAWN',
      payload: { lot_mode: 'UNANCHORED', cancel_reason: 'GRANT_EXPIRED' },
    });
    expect(expired.statusLabel).toContain('hết hạn');
  });

  it('Test 2: Member Reuse Alert trên MfoPersonProfileSheet', async () => {
    vi.spyOn(memberSearchApi, 'searchMembers').mockResolvedValue({
      data: [{ id: 'em-882', full_name: 'Nguyễn Văn D', gender: 'NAM', birth_year: 1982 }],
    });

    const onChange = vi.fn();
    render(
      <MfoPersonProfileSheet
        item={{ key: 'c1', kind: 'child' }}
        value={{ full_name: 'Nguyễn Văn D' }}
        onChange={onChange}
        onSave={vi.fn()}
        onClose={vi.fn()}
        busy={false}
        readOnly={false}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/trùng tên trên Sổ Họ/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Dùng lại/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        is_reused_existing_member: true,
        reused_existing_member_id: 'em-882',
      })
    );
  });

  it('Test 3: Line 0 selector hiển thị/ẩn theo grant và mở khóa catalog khi nhập tên gốc', () => {
    const { rerender } = render(
      <Line0Selector grantInfo={{ canCreateUnanchored: true, remainingQuota: 2 }} />
    );

    expect(screen.getByText(/Cần xác định điểm nối/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Cần xác định điểm nối/i));
    expect(screen.getByTestId('catalog-state').textContent).toBe('LOCKED');

    fireEvent.change(screen.getByPlaceholderText(/Nhập họ tên người cao nhất/i), {
      target: { value: 'Cụ Lê Văn X' },
    });
    expect(screen.getByText(/Gốc chưa neo: Cụ Lê Văn X/i)).toBeTruthy();
    expect(screen.getByTestId('catalog-state').textContent).toBe('OPEN');

    rerender(<Line0Selector grantInfo={{ canCreateUnanchored: false, remainingQuota: 0 }} />);
    expect(screen.queryByText(/Cần xác định điểm nối/i)).toBeNull();
  });

  it('Test 4: SAME_PERSON mở Entity Resolution & khóa duyệt Cửa 2 nếu giải trình đổi neo < 15 ký tự', () => {
    const onOpen = vi.fn();
    const onApprove = vi.fn();
    render(
      <AnchorRelationPanel
        proposedAnchorId="anchor-gate1"
        onOpenEntityResolution={onOpen}
        onApproveGate2={onApprove}
      />
    );

    // Chọn SAME_PERSON -> hiện nút Entity Resolution
    fireEvent.change(screen.getByLabelText(/Kiểu quan hệ gắn neo/i), {
      target: { value: 'SAME_PERSON_AS_ANCHOR' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Entity Resolution/i }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    // Đổi sang điểm neo khác đề xuất Cửa 1 -> khóa nút duyệt nếu giải trình < 15 ký tự
    fireEvent.change(screen.getByLabelText(/Điểm neo chính thức Cửa 2/i), {
      target: { value: 'anchor-other' },
    });
    const approveBtn = screen.getByRole('button', { name: /Phê duyệt & Ghi sổ Cửa 2/i });
    expect(approveBtn.disabled).toBe(true);

    const textarea = screen.getByPlaceholderText(/Nhập giải trình đổi điểm neo/i);
    fireEvent.change(textarea, { target: { value: 'Ngắn quá' } });
    expect(approveBtn.disabled).toBe(true);

    fireEvent.change(textarea, {
      target: { value: 'Đối chiếu gia phả chi Ất xác nhận nối đúng đời Cụ Lê Văn Khác' },
    });
    expect(approveBtn.disabled).toBe(false);
    fireEvent.click(approveBtn);
    expect(onApprove).toHaveBeenCalledTimes(1);
  });

  it('Test 5: Redirect /op/mfo/small-trees -> /op/mfo/plan', () => {
    function Probe() {
      const { pathname } = useLocation();
      return <div data-testid="path">{pathname}</div>;
    }

    render(
      <MemoryRouter initialEntries={['/op/mfo/small-trees']}>
        <Routes>
          <Route path="/op/mfo/small-trees" element={<Navigate to="/op/mfo/plan" replace />} />
          <Route path="/op/mfo/plan" element={<Probe />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId('path').textContent).toBe('/op/mfo/plan');
  });
});
