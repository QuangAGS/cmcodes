/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/mfo/components/MfoSeedModeBanner.jsx
 * DATETIME    : 2026-12-05T23:30:00+07:00
 * VERSION     : 1.0.0-WAVE5-UI
 * CHANGELOGS: 2026-12-29 (Phase 3 patch, CODE-GAP-18): Nâng cỡ chữ <14px (text-sm/text-sm) lên text-sm theo chuẩn Elder Support & Mobile-First (QX Q1-Q4).
 * DESCRIPTION : Banner hiển thị ngữ cảnh quyền & 1 trong 5 chế độ vẽ Canvas
 *               (NEW_EU_EP_LOCKED, NEW_EU_UN_EP, EEU_ANCHORED, ANCHORED_SUBTREE,
 *               MULTI_CLUSTER_UN_EP) và cờ Bypass Gate 1.
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 3)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-UI] (2026-12-05): Khởi tạo banner 5 Seed Modes.
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import { getMfoSeedContext } from '../../governance/api/governanceApi';

const MODE_META = {
  NEW_EU_EP_LOCKED: {
    title: 'Chế độ 1: Khai báo 5 đời gắn Điểm Neo (EP Locked)',
    desc: 'Hạt giống gốc EP đã được khóa cố định trên Canvas; không thể xóa hoặc đổi điểm neo.',
    cls: 'border-blue-300 bg-blue-50 text-blue-950',
  },
  NEW_EU_UN_EP: {
    title: 'Chế độ 2: Khai báo Cụm Dự Bị 5 Đời (Chưa rõ điểm nối Thủy tổ)',
    desc: 'Dữ liệu của bạn được lưu cô lập trong Kho Cụm Dự Bị; sẽ tự động ghép khi tìm thấy mắt xích nối.',
    cls: 'border-amber-300 bg-amber-50 text-amber-950',
  },
  EEU_ANCHORED: {
    title: 'Chế độ 3: Bổ sung nối tiếp từ hồ sơ đã duyệt (EEU Anchored)',
    desc: 'Bạn đang bổ sung thông tin hoặc con cháu từ hồ sơ gốc đã có trên Cây Chính.',
    cls: 'border-emerald-300 bg-emerald-50 text-emerald-950',
  },
  ANCHORED_SUBTREE: {
    title: 'Chế độ 4: Mở rộng Nhánh Dài Đời Cuốn Chiếu (Anchored Subtree)',
    desc: 'Cho phép vẽ nhiều tầng con cháu liên tiếp từ điểm neo được giao.',
    cls: 'border-teal-300 bg-teal-50 text-teal-950',
  },
  MULTI_CLUSTER_UN_EP: {
    title: 'Chế độ 5: Dựng Đa Cụm Phả Hệ Dự Bị (Multi-Cluster MX)',
    desc: 'Bạn được ủy quyền khởi tạo và đối chiếu nhiều cụm phả hệ dự bị độc lập.',
    cls: 'border-purple-300 bg-purple-50 text-purple-950',
  },
};

export default function MfoSeedModeBanner() {
  const [seedCtx, setSeedCtx] = useState(null);

  useEffect(() => {
    getMfoSeedContext()
      .then((data) => setSeedCtx(data))
      .catch(() => setSeedCtx(null));
  }, []);

  if (!seedCtx || !seedCtx.mode) return null;
  const meta = MODE_META[seedCtx.mode] || MODE_META.NEW_EU_UN_EP;

  return (
    <div className={`mb-4 rounded-xl border px-4 py-3 shadow-xs ${meta.cls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide">{meta.title}</span>
            {seedCtx.bypass_gate1 && (
              <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-sm font-bold text-white">
                Bypass Gate 1 (Trưởng chi / Trưởng họ)
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs opacity-90">{meta.desc}</p>
        </div>
        {seedCtx.anchor_member && (
          <div className="rounded-lg bg-white/80 px-3 py-1.5 text-xs">
            Điểm neo gốc: <strong>{seedCtx.anchor_member.full_name}</strong> (Đời {seedCtx.anchor_member.generation || '?'})
          </div>
        )}
      </div>
    </div>
  );
}
