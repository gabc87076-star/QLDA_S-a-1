import React from 'react';
import {
  LayoutGrid,
  UtensilsCrossed,
  TrendingUp,
  FilePlus2,
  Soup,
  LogOut,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ActiveView } from '../types';

export const Sidebar: React.FC = () => {
  const {
    currentUser,
    activeView,
    setActiveView,
    logout,
    selectedBranch,
    canViewRevenue,
    canCreateOrder,
  } = useApp();

  if (!currentUser) return null;

  const shortBranchName = (selectedBranch || 'Chi nhánh Nguyễn Trãi').replace(
    /^Chi nhánh\s+/i,
    ''
  );

  const navItems: { id: ActiveView; label: string; icon: React.ReactNode }[] = [
    {
      id: 'tables',
      label: 'Sơ đồ bàn',
      icon: <LayoutGrid className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'sets',
      label: 'Set ăn',
      icon: <UtensilsCrossed className="w-5 h-5 shrink-0" />,
    },
    ...(canCreateOrder
      ? [
          {
            id: 'create-order' as ActiveView,
            label: 'Tạo đơn',
            icon: <FilePlus2 className="w-5 h-5 shrink-0" />,
          },
        ]
      : []),
    ...(canViewRevenue
      ? [
          {
            id: 'revenue' as ActiveView,
            label: 'Báo cáo doanh thu',
            icon: <TrendingUp className="w-5 h-5 shrink-0" />,
          },
        ]
      : []),
  ];

  return (
    <aside className="w-64 bg-[#0f3b2f] text-white flex flex-col justify-between shrink-0 select-none border-r border-[#164c3d]">
      {/* Brand Header */}
      <div>
        <div className="p-6 pb-6 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1a4f40] border border-white/10 flex items-center justify-center shadow-xs">
            <Soup className="w-6 h-6 text-[#fae1b8]" />
          </div>
          <span className="text-xl font-bold tracking-tight text-white">Lẩu Phan</span>
        </div>

        {/* Navigation List */}
        <nav className="px-3 space-y-1">
          {navItems.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'tables' &&
                (activeView === 'order-detail' ||
                  activeView === 'checkout')) ||
              (item.id === 'revenue' && activeView === 'payment-success');

            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#184e40] text-white shadow-xs'
                    : 'text-[#9cb5ab] hover:text-white hover:bg-[#144537]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Profile & Logout */}
      <div className="p-4 border-t border-[#164c3d]/60 bg-[#0d3429]/40">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-full bg-[#1e5849] border border-white/10 text-white font-bold text-sm flex items-center justify-center shadow-inner">
            {currentUser.avatar}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">
              {currentUser.role === 'owner' ? 'Phan Thanh Tùng' : currentUser.roleTitle}
            </p>
            <p className="text-xs text-[#9cb5ab] truncate">
              {currentUser.role === 'owner' ? 'Chủ chuỗi' : shortBranchName}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-1">
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-[#9cb5ab] hover:text-white transition-colors cursor-pointer"
          >
            <span>Đăng xuất</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
