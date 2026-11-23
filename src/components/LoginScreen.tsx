import React, { useState, useRef } from 'react';
import { Eye, EyeOff, User as UserIcon, LogIn, Soup, Check, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { USERS, normalizeBranchName } from '../data/mockData';

export const LoginScreen: React.FC = () => {
  const { login, selectedBranch, branches, idleExpiredMessage, clearIdleExpiredMessage } = useApp();
  const [username, setUsername] = useState('nguyen.thi.mai');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const shortBranchName = normalizeBranchName(selectedBranch, branches);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!username.trim() || !password) {
      setError('Sai tên đăng nhập hoặc mật khẩu');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    clearIdleExpiredMessage();
    try {
      const result = await login(username, password);
      if (!result.success) {
        setError(result.error || 'Sai tên đăng nhập hoặc mật khẩu');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickSelect = (uName: string) => {
    if (isSubmitting) return;
    setUsername(uName);
    setPassword('');
    setError(null);
    clearIdleExpiredMessage();
    passwordInputRef.current?.focus();
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#FFF9F3]">
      {/* Left Branding & Illustration Section */}
      <div className="w-full md:w-[45%] lg:w-[42%] bg-gradient-to-br from-[#E85B0C] via-[#F36C21] to-[#F97316] p-8 md:p-12 flex flex-col justify-between relative overflow-hidden select-none text-white shadow-xl">
        {/* Subtle decorative background circles */}
        <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-20 -right-20 w-80 h-80 rounded-full bg-black/10 blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="flex items-center gap-3 z-10">
          <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shadow-xs">
            <Soup className="w-7 h-7 text-white" />
          </div>
          <div>
            <span className="text-2xl md:text-3xl font-extrabold tracking-tight text-white block leading-none">
              Lẩu Phan
            </span>
            <span className="text-[11px] text-white/80 font-medium tracking-wide">
              Hệ thống quản lý nhà hàng
            </span>
          </div>
        </div>

        {/* Hotpot Table Dining Illustration */}
        <div className="my-auto py-10 flex items-center justify-center z-10">
          <div className="relative w-64 h-64 md:w-72 md:h-72 flex items-center justify-center">
            {/* Table Surface */}
            <div className="w-52 h-52 md:w-60 md:h-60 rounded-full bg-white/15 backdrop-blur-xs border-4 border-white/30 shadow-2xl relative flex items-center justify-center">
              {/* Outer Burner ring */}
              <div className="w-32 h-32 md:w-36 md:h-36 rounded-full bg-white/25 p-3 shadow-inner flex items-center justify-center border border-white/40">
                {/* Hotpot Soup Pot */}
                <div className="w-24 h-24 md:w-26 md:h-26 rounded-full bg-[#E85B0C] border-2 border-white/60 flex flex-col items-center justify-center relative shadow-lg">
                  <Soup className="w-9 h-9 text-white" />
                  <span className="text-[9px] tracking-widest font-extrabold text-white/95 mt-1 uppercase">
                    BUFFET
                  </span>
                </div>
              </div>

              {/* Chopsticks and spoon set on the table side */}
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex gap-1.5 items-center opacity-85">
                <div className="w-1 h-16 bg-white/70 rounded-full"></div>
                <div className="w-1 h-16 bg-white/70 rounded-full"></div>
              </div>
            </div>

            {/* 4 Dining Seats */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full bg-white/20 border-2 border-white/40 shadow-sm flex items-center justify-center">
              <div className="w-8 h-8 rounded-full bg-white/30"></div>
            </div>
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full bg-white/20 border-2 border-white/40 shadow-sm flex items-center justify-center">
              <div className="w-8 h-8 rounded-full bg-white/30"></div>
            </div>
            <div className="absolute -left-2 top-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-white/20 border-2 border-white/40 shadow-sm flex items-center justify-center">
              <div className="w-8 h-8 rounded-full bg-white/30"></div>
            </div>
            <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-white/20 border-2 border-white/40 shadow-sm flex items-center justify-center">
              <div className="w-8 h-8 rounded-full bg-white/30"></div>
            </div>
          </div>
        </div>

        {/* Ambient branch info */}
        <div className="text-white/80 text-xs font-medium z-10 flex items-center justify-between">
          <span>{shortBranchName} · Vận hành nội bộ</span>
          <span className="text-[11px] bg-black/15 px-2 py-0.5 rounded-full">v2.4</span>
        </div>
      </div>

      {/* Right Login Form Section */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-12 md:px-16 lg:px-24 py-12 max-w-2xl mx-auto w-full">
        <div className="w-full bg-white p-8 md:p-10 rounded-3xl border border-[#E8DED5] shadow-xs">
          <div className="mb-6">
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#1F2937] tracking-tight">
              Đăng nhập hệ thống
            </h1>
            <p className="text-xs text-[#6B7280] mt-1.5">
              Nhập thông tin xác thực để bắt đầu ca làm việc tại nhà hàng
            </p>
          </div>

          {idleExpiredMessage && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900 flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{idleExpiredMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Username Input */}
            <div>
              <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                Tên đăng nhập
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                    clearIdleExpiredMessage();
                  }}
                  placeholder="Nhập tên đăng nhập"
                  className="w-full h-11 px-4 pr-11 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white transition-all font-medium"
                />
                <UserIcon className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  ref={passwordInputRef}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                    clearIdleExpiredMessage();
                  }}
                  placeholder="Nhập mật khẩu"
                  className={`w-full h-11 px-4 pr-11 bg-[#FFF9F3]/60 border ${
                    error ? 'border-red-500' : 'border-[#E8DED5]'
                  } rounded-xl text-sm text-[#1F2937] placeholder-[#6B7280] focus:outline-none focus:ring-2 ${
                    error ? 'focus:ring-red-400' : 'focus:ring-[#F36C21]'
                  } focus:bg-white transition-all font-medium`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] transition-colors p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {error && (
                <p className="mt-1.5 text-xs text-red-600 font-semibold">
                  {error}
                </p>
              )}
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-6 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-all shadow-xs hover:shadow-md cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{isSubmitting ? 'Đang xác thực...' : 'Đăng nhập'}</span>
              </button>
            </div>
          </form>

          {/* Quick Username Fillers */}
          <div className="mt-8 pt-6 border-t border-[#E8DED5]">
            <p className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider mb-3">
              Chọn nhanh tên đăng nhập (nhập mật khẩu để xác thực):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {USERS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleQuickSelect(u.username)}
                  className="flex items-center gap-3 p-2.5 bg-[#FFF9F3]/70 border border-[#E8DED5] rounded-xl hover:border-[#F36C21] hover:bg-[#FFF1E7] text-left transition-all group cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/30 font-extrabold text-xs flex items-center justify-center shrink-0 group-hover:bg-[#F36C21] group-hover:text-white transition-colors">
                    {u.avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#1F2937] group-hover:text-[#E85B0C] truncate transition-colors">
                      {u.role === 'owner' ? 'Phan Thanh Tùng' : u.roleTitle}
                    </p>
                    <p className="text-[11px] text-[#6B7280] truncate">
                      {u.role === 'owner' ? 'Chủ chuỗi' : shortBranchName}
                    </p>
                  </div>
                  <Check className="w-3.5 h-3.5 text-[#F36C21] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
