import React, { useState, useRef, useEffect } from 'react';
import {
  Soup,
  LayoutGrid,
  FilePlus2,
  TrendingUp,
  MapPin,
  ChevronDown,
  LogOut,
  Check,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ActiveView, User } from '../types';
import { normalizeBranchName } from '../data/mockData';

export const TopNavbar: React.FC = () => {
  const {
    currentUser,
    activeView,
    setActiveView,
    logout,
    selectedBranch,
    setSelectedBranch,
    branches: branchInfos,
    canViewRevenue,
    canCreateOrder,
  } = useApp();

  const [showBranchDropdown, setShowBranchDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const branchRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const branchNames = branchInfos.map((b) => b.name);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(event.target as Node)) {
        setShowBranchDropdown(false);
      }
      if (userRef.current && !userRef.current.contains(event.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!currentUser) return null;

  // Build navigation items
  const navItems: { id: ActiveView; label: string; icon: React.ReactNode }[] = [
    {
      id: 'tables',
      label: 'Sơ đồ bàn',
      icon: <LayoutGrid className="w-4 h-4" />,
    },
    {
      id: 'sets',
      label: 'Set ăn',
      icon: <Soup className="w-4 h-4" />,
    },
    ...(canCreateOrder
      ? [
          {
            id: 'create-order' as ActiveView,
            label: 'Tạo đơn',
            icon: <FilePlus2 className="w-4 h-4" />,
          },
        ]
      : []),
    ...(canViewRevenue
      ? [
          {
            id: 'revenue' as ActiveView,
            label: 'Báo cáo doanh thu',
            icon: <TrendingUp className="w-4 h-4" />,
          },
        ]
      : []),
  ];

  const handleNavClick = (viewId: ActiveView) => {
    setActiveView(viewId);
    setMobileMenuOpen(false);
  };

  const isOwner = currentUser.role === 'owner';
  const shortBranchName = normalizeBranchName(selectedBranch, branchInfos);

  const getUserPrimaryLabel = (user: User) => {
    if (user.role === 'owner') return 'Phan Thanh Tùng';
    if (user.role === 'manager') return 'Quản lý cửa hàng';
    return 'Nhân viên';
  };

  const getUserSecondaryLabel = (user: User) => {
    if (user.role === 'owner') return 'Chủ chuỗi';
    return shortBranchName;
  };

  const isViewActive = (itemId: ActiveView) => {
    if (activeView === itemId) return true;
    if (
      itemId === 'tables' &&
      (activeView === 'order-detail' || activeView === 'checkout')
    ) {
      return true;
    }
    if (itemId === 'revenue' && activeView === 'payment-success') {
      return true;
    }
    return false;
  };

  return (
    <header className="sticky top-0 z-40 h-16 md:h-[68px] bg-white border-b border-[#E8DED5] px-4 md:px-8 flex items-center justify-between shadow-2xs select-none">
      {/* KHU VỰC 1 – LOGO + CHI NHÁNH (Bên trái) */}
      <div className="flex items-center gap-3 shrink-0" ref={branchRef}>
        <div className="w-10 h-10 rounded-xl bg-[#FFF1E7] border border-[#F36C21]/20 flex items-center justify-center shadow-xs text-[#F36C21]">
          <Soup className="w-6 h-6" />
        </div>

        <div className="relative">
          <div className="flex items-baseline gap-1">
            <span className="text-xl md:text-2xl font-extrabold text-[#F36C21] tracking-tight leading-none">
              Lẩu Phan
            </span>
          </div>

          {isOwner ? (
            <button
              type="button"
              onClick={() => {
                setShowBranchDropdown(!showBranchDropdown);
              }}
              className="flex items-center gap-1 text-xs md:text-[13px] text-[#6B7280] font-medium transition-colors mt-0.5 group hover:text-[#E85B0C] cursor-pointer"
            >
              <MapPin className="w-3 h-3 text-[#F36C21] shrink-0" />
              <span className="truncate max-w-[140px] md:max-w-[200px]">
                {shortBranchName}
              </span>
              <ChevronDown className="w-3 h-3 text-[#6B7280] group-hover:text-[#E85B0C] transition-transform" />
            </button>
          ) : (
            <div className="flex items-center gap-1 text-xs md:text-[13px] text-[#6B7280] font-medium mt-0.5">
              <MapPin className="w-3 h-3 text-[#F36C21] shrink-0" />
              <span className="truncate max-w-[140px] md:max-w-[200px]">
                {shortBranchName}
              </span>
            </div>
          )}

          {/* Branch Dropdown (Owner only) */}
          {isOwner && showBranchDropdown && (
            <div className="absolute left-0 top-full mt-2 w-56 bg-white rounded-xl shadow-lg border border-[#E8DED5] py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-1.5 border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Chọn chi nhánh
              </div>
              {branchNames.map((b) => {
                const isSelected = shortBranchName === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      setSelectedBranch(b);
                      setShowBranchDropdown(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFF1E7] text-[#E85B0C] font-semibold'
                        : 'text-[#1F2937] hover:bg-slate-50'
                    }`}
                  >
                    <span>{b}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#F36C21]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* KHU VỰC 2 – MENU CHÍNH (Đặt giữa navbar trên desktop) */}
      <nav className="hidden md:flex items-center gap-1.5 lg:gap-2">
        {navItems.map((item) => {
          const active = isViewActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#FFF1E7] text-[#E85B0C] shadow-2xs font-bold'
                  : 'text-[#4B5563] hover:text-[#1F2937] hover:bg-slate-50'
              }`}
            >
              <span className={active ? 'text-[#F36C21]' : 'text-[#6B7280]'}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* KHU VỰC 3 – TÀI KHOẢN (Bên phải navbar) */}
      <div className="flex items-center gap-2" ref={userRef}>
        {/* User Profile trigger */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className="flex items-center gap-2.5 p-1.5 pl-2 rounded-xl hover:bg-slate-50 border border-transparent hover:border-[#E8DED5] transition-all cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-full bg-[#FFF1E7] border border-[#F36C21]/30 text-[#E85B0C] font-extrabold text-xs flex items-center justify-center shrink-0 shadow-2xs">
              {currentUser.avatar}
            </div>

            <div className="hidden sm:block text-left min-w-0">
              <div className="text-xs font-bold text-[#1F2937] group-hover:text-[#E85B0C] transition-colors leading-tight truncate">
                {getUserPrimaryLabel(currentUser)}
              </div>
              <div className="text-[11px] text-[#6B7280] leading-tight truncate">
                {getUserSecondaryLabel(currentUser)}
              </div>
            </div>

            <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] group-hover:text-[#1F2937] transition-transform ml-0.5" />
          </button>

          {/* User Profile Dropdown */}
          {showUserDropdown && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#E8DED5] py-2 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-4 py-2.5 border-b border-[#E8DED5]/60 bg-[#FFF9F3]/60 rounded-t-2xl">
                <p className="text-xs font-bold text-[#1F2937]">
                  {getUserPrimaryLabel(currentUser)}
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  {getUserSecondaryLabel(currentUser)}
                </p>
              </div>

              {/* Logout button only (switching account requires logout + re-login) */}
              <div className="p-1 pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserDropdown(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2 rounded-xl text-[#1F2937] hover:bg-[#FFF1E7] transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed top-16 left-0 right-0 bg-white border-b border-[#E8DED5] p-4 shadow-xl z-50 animate-in slide-in-from-top-2 duration-150 space-y-2">
          {navItems.map((item) => {
            const active = isViewActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#FFF1E7] text-[#E85B0C] font-bold'
                    : 'text-[#4B5563] hover:bg-slate-50'
                }`}
              >
                <span className={active ? 'text-[#F36C21]' : 'text-[#6B7280]'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};
