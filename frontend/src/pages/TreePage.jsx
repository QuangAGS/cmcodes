/**
 * =============================================================================
 * PATH        : src/pages/TreePage.jsx
 * DATETIME    : 2026-11-27T15:52:00+07:00
 * VERSION     : 1.2.0-WP-U5L-03-UNIFIED-5L-TREE
 * DESCRIPTION : Trang hiển thị Sơ đồ Phả hệ chính thức (/tree).
 *               - Bảo toàn nguyên trạng header, tìm kiếm, nút cài đặt và ReactFlow canvas.
 *               - [Phase 1.5 - V2.0 Mục 1]: Bổ sung nút "+ Đóng góp nhánh" trên thanh công cụ
 *                 để thành viên điều hướng trực tiếp sang /op/mfo/small-trees.
 * CHANGELOGS  :
 * - 2026-04-07T17:40:00+07:00 | v1.0.0 | Khởi tạo TreePage.
 * - 2026-11-27T15:52:00+07:00 | v1.1.0-PHASE15-NAV-CONNECTED | Gắn nút điều hướng
 *   "+ Đóng góp nhánh" -> /op/mfo/small-trees.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogOut, Settings, Share2, Search, GitBranch } from 'lucide-react';

const TreePage = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="h-screen w-full bg-slate-50 flex flex-col font-sans overflow-hidden">
      {/* Header điều khiển */}
      <header className="min-h-[80px] bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 py-2 z-10 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black italic">
            GP
          </div>
          <div>
            <h1 className="text-lg font-black uppercase italic tracking-tighter text-slate-800 leading-none">
              Dòng họ {user?.tenants?.name || 'Gia Phả'}
            </h1>
            <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mt-1">
              Admin: {user?.name} [Duyệt: OK]
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative hidden md:block mr-2">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
            <input 
              placeholder="Tìm thành viên..." 
              className="pl-10 pr-4 py-2 bg-slate-100 border-none rounded-xl text-sm font-medium w-64 focus:ring-2 focus:ring-blue-500 transition-all"
            />
          </div>

          {/* [Phase 1.5 - V2.0 Mục 1] Nút xuất phát điều hướng sang màn hình Đóng góp nhánh Cây nhỏ */}
          <button
            type="button"
            onClick={() => navigate('/op/mfo/plan')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
          >
            <GitBranch size={18} />
            <span>+ Đóng góp nhánh</span>
          </button>
          
          <button
            type="button"
            aria-label="Chia sẻ phả đồ"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <Share2 size={20} />
          </button>
          <button
            type="button"
            aria-label="Cài đặt phả đồ"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <Settings size={20} />
          </button>
          <div className="w-px h-6 bg-slate-200 mx-1 hidden sm:block" />
          <button 
            type="button"
            onClick={logout}
            className="min-h-[44px] flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-600 rounded-xl font-bold text-sm hover:bg-rose-100 transition-all"
          >
            <LogOut size={16} /> Thoát
          </button>
        </div>
      </header>

      {/* Canvas Hiển thị Cây (Placeholder cho ReactFlow logic) */}
      <main className="flex-1 relative bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:20px_20px]">
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
          <h2 className="text-6xl font-black uppercase italic tracking-tighter text-slate-300">
            Genealogy Canvas
          </h2>
        </div>
        
        {/* Nơi render ReactFlow Component trong các bước tiếp theo */}
      </main>
    </div>
  );
};

export default TreePage;
