import React, { useState } from 'react';
import { Lock, Eye, EyeOff, KeyRound, LogOut, Soup, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ChangePasswordScreen: React.FC = () => {
  const { currentUser, changePassword, logout } = useApp();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!currentUser) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!currentPassword) {
      setError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await changePassword(currentPassword, newPassword);
      if (!result.success) {
        setError(result.error || 'Không thể đổi mật khẩu.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FFF9F3] p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E8DED5] shadow-sm p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF1E7] border border-[#F36C21]/20 flex items-center justify-center text-[#F36C21]">
              <Soup className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-[#1F2937] leading-tight">
                Đổi mật khẩu lần đầu
              </h1>
              <p className="text-xs text-[#6B7280]">
                {currentUser.name} ({currentUser.username})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#6B7280] hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Tài khoản đang sử dụng mật khẩu mặc định. Vui lòng đổi sang mật khẩu mới (tối thiểu 6 ký tự) trước khi vào hệ thống.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
              Mật khẩu hiện tại
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Nhập mật khẩu hiện tại"
                className="w-full h-11 px-4 pr-11 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] p-1 cursor-pointer"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Ít nhất 6 ký tự"
                className="w-full h-11 px-4 pr-11 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] p-1 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
              Xác nhận mật khẩu mới
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Nhập lại mật khẩu mới"
                className="w-full h-11 px-4 pr-11 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] p-1 cursor-pointer"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600 flex items-center gap-2"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-6 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-all shadow-xs cursor-pointer"
          >
            {isSubmitting ? (
              <span>Đang lưu mật khẩu...</span>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>Xác nhận đổi mật khẩu</span>
                <CheckCircle2 className="w-4 h-4 opacity-80" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
