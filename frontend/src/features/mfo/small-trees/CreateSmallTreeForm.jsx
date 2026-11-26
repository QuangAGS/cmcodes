/**
 * PATH       : features/mfo/small-trees/CreateSmallTreeForm.jsx
 * DATETIME   : 2026-11-26T17:10:00+07:00
 * VERSION    : 1.2.0-FE02-SEARCH
 * DESCRIPTION:
 * - Form tạo Small Tree mới với tìm kiếm thành viên.
 * - Dùng searchMembers từ features/member/api/memberSearchApi.
 * - tenantId và ownerUserId lấy từ props (context).
 * CHANGE LOGS:
 * - 2026-11-26: Tạo mới CreateSmallTreeForm.jsx với chức năng tìm kiếm thành viên và tạo cây nhỏ.
 * - 2026-11-27: Cập nhật chức năng tìm kiếm thành viên và tạo cây nhỏ.
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useCreateSmallTree } from './hooks/useSmallTrees';
import { searchMembers, unwrapMembers } from '../../member/api/memberSearchApi';

export function CreateSmallTreeForm({ tenantId, ownerUserId, onCreated }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [searching, setSearching] = useState(false);
  const createMutation = useCreateSmallTree();
  const timerRef = useRef(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    timerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchMembers({ q: q.trim(), limit: 10 });
        setResults(unwrapMembers(res));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timerRef.current);
  }, [q]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const rootMemberId = selected?.id;
    if (!rootMemberId) {
      toast.error('Vui lòng chọn thành viên gốc từ kết quả tìm kiếm.');
      return;
    }
    if (!tenantId || !ownerUserId) {
      toast.error('Thiếu thông tin dòng họ hoặc người dùng.');
      return;
    }

    try {
      const result = await createMutation.mutateAsync({
        tenantId,
        ownerUserId,
        rootMemberId,
      });
      toast.success('Đã tạo cây nhỏ.');
      setQ('');
      setSelected(null);
      setResults([]);
      onCreated?.(result);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Lỗi khi tạo.';
      toast.error(msg);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded border border-slate-200 p-4">
      <h3 className="text-sm font-medium">Tạo cây nhỏ mới</h3>

      <div>
        <label className="block text-sm text-slate-700">Thành viên gốc của cây nhỏ</label>
        <input
          type="text"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSelected(null);
          }}
          placeholder="Gõ tên để tìm trên sổ"
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        {searching && <p className="mt-1 text-xs text-slate-500">Đang tìm...</p>}

        {results.length > 0 && !selected && (
          <ul className="mt-2 max-h-40 overflow-auto rounded border border-slate-200 bg-white text-sm">
            {results.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(m);
                    setQ(m.full_name || m.name || m.id);
                    setResults([]);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50"
                >
                  {m.full_name || m.name || m.id}
                  {m.birth_year ? ` (${m.birth_year})` : ''}
                </button>
              </li>
            ))}
          </ul>
        )}

        {selected && (
          <p className="mt-1 text-xs text-emerald-700">
            Đã chọn: {selected.full_name || selected.name || selected.id}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={createMutation.isPending || !selected}
        className="rounded bg-slate-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
      >
        {createMutation.isPending ? 'Đang tạo...' : 'Tạo'}
      </button>
    </form>
  );
}

export default CreateSmallTreeForm;
