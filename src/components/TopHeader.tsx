import React, { useState } from 'react';
import { Store, Bell, Check, ChevronDown, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const TopHeader: React.FC = () => {
  const { selectedBranch, setSelectedBranch, notifications, clearNotifications } = useApp();
  const [showBranchMenu, setShowBranchMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const branches = [
    'Chi nhánh Nguyễn Trãi',
    'Chi nhánh Cầu Giấy',
    'Chi nhánh Thái Hà',
  ];

  return (
    <header className="h-14 border-b border-slate-200/80 bg-white/90 backdrop-blur-xs px-6 flex items-center justify-between z-20 shrink-0">
      {/* Branch selector / status */}
      <div className="relative">
        <button
          onClick={() => setShowBranchMenu(!showBranchMenu)}
          className="flex items-center gap-2 text-sm font-semibold text-slate-800 hover:text-[#134e42] transition-colors cursor-pointer"
        >
          <Lock className="w-4 h-4 text-slate-500" />
          <span>{selectedBranch}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {showBranchMenu && (
          <div className="absolute left-0 top-full mt-1.5 w-60 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-30">
            {branches.map((b) => (
              <button
                key={b}
                onClick={() => {
                  setSelectedBranch(b);
                  setShowBranchMenu(false);
                }}
                className={`w-full text-left px-4 py-2 text-xs font-medium flex items-center justify-between hover:bg-slate-50 transition-colors ${
                  selectedBranch === b ? 'text-[#134e42] font-semibold bg-emerald-50/50' : 'text-slate-700'
                }`}
              >
                <span>{b}</span>
                {selectedBranch === b && <Check className="w-3.5 h-3.5 text-[#134e42]" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Date, Time & Notifications */}
      <div className="flex items-center gap-5 text-xs text-slate-500 font-medium">
        <span className="tabular-nums text-slate-600">07/10/2026 · 11:30</span>

        {/* Notification Bell */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors relative cursor-pointer"
            aria-label="Thông báo"
          >
            <Bell className="w-4 h-4" />
            {notifications.length > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-100 p-3 z-30">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                <span className="font-semibold text-slate-800 text-xs">Thông báo ca trực</span>
                {notifications.length > 0 && (
                  <button
                    onClick={clearNotifications}
                    className="text-[11px] text-[#134e42] hover:underline cursor-pointer"
                  >
                    Đã đọc tất cả
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-slate-400 text-center py-4 text-xs">Không có thông báo mới</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {notifications.map((n, i) => (
                    <div key={i} className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      {n}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
