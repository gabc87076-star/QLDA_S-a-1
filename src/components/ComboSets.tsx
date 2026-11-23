import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  UtensilsCrossed,
  Soup,
  Flame,
  ArrowRight,
  Check,
  X,
  Sparkles,
  Info,
  DollarSign,
  Layers,
  Heart,
  Edit3,
  Scale,
  History,
  Lock,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ComboSet } from '../types';
import {
  SetEditorModal,
  extractDishesFromSet,
  ALL_DISH_CATEGORIES,
} from './SetEditorModal';

export const ComboSets: React.FC = () => {
  const {
    currentUser,
    sets,
    masterDishes,
    saveSet,
    addSet,
    toggleSetStatus,
    wastePenaltyConfig,
    wastePenaltyHistory,
    setStatusHistory,
    updateWastePenaltyConfig,
    formatVND,
    formatNumberVN,
    formatWastePenalty,
    canAddSet,
    canEditSets,
    canEditPrices,
    canToggleSetStatus,
    canEditWastePenalty,
    canCreateOrder,
    setActiveView,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'buffet' | 'drink'>('all');

  // Set Detail & Editor Modal states
  const [viewingDetailSet, setViewingDetailSet] = useState<ComboSet | null>(null);
  const [editingSet, setEditingSet] = useState<ComboSet | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // Toast notification state
  const [toastNotification, setToastNotification] = useState<{
    type: 'success' | 'error';
    title: string;
    subtitle?: string;
  } | null>(null);

  // Waste Penalty Editor Modal states (Part I: Sections 6, 7, 8)
  const [isPenaltyModalOpen, setIsPenaltyModalOpen] = useState(false);
  const [penaltyAmountInput, setPenaltyAmountInput] = useState<string>('100.000');
  const [unitGramsInput, setUnitGramsInput] = useState<string>('100');
  const [penaltyError, setPenaltyError] = useState<string | null>(null);
  const [isConfirmPenaltyOpen, setIsConfirmPenaltyOpen] = useState(false);

  // Set Status Toggle Confirmation Modal state (Part II: Section 14)
  const [setToToggleStatus, setSetToToggleStatus] = useState<{
    set: ComboSet;
    targetStatus: boolean;
  } | null>(null);

  // History & Permissions Modal state (Part III, IV, V)
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<'penalty' | 'set-status' | 'permissions'>('penalty');

  const showToast = (title: string, subtitle?: string, type: 'success' | 'error' = 'success') => {
    setToastNotification({ type, title, subtitle });
    setTimeout(() => {
      setToastNotification(null);
    }, 3800);
  };

  // Parse numeric value from VNĐ formatted input string (e.g. "150.000" -> 150000)
  const parseCurrencyInput = (raw: string): number => {
    const cleaned = raw.replace(/\./g, '').replace(/,/g, '').trim();
    if (!cleaned) return NaN;
    if (!/^\d+$/.test(cleaned)) return NaN;
    return Number(cleaned);
  };

  const parseGramsInput = (raw: string): number => {
    const cleaned = raw.trim();
    if (!cleaned) return NaN;
    if (!/^\d+$/.test(cleaned)) return NaN;
    return Number(cleaned);
  };

  // Open Waste Penalty Editor Modal
  const handleOpenPenaltyEditor = () => {
    if (!canEditWastePenalty) {
      showToast(
        'Bạn không có quyền thay đổi mức phạt. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.',
        undefined,
        'error'
      );
      return;
    }
    setPenaltyAmountInput(formatNumberVN(wastePenaltyConfig.penaltyAmount));
    setUnitGramsInput(String(wastePenaltyConfig.unitGrams));
    setPenaltyError(null);
    setIsPenaltyModalOpen(true);
  };

  // Handle formatting price input while typing
  const handlePenaltyPriceChange = (val: string) => {
    setPenaltyError(null);
    const digitsOnly = val.replace(/\./g, '').replace(/,/g, '');
    if (digitsOnly === '') {
      setPenaltyAmountInput('');
      return;
    }
    if (/^\d+$/.test(digitsOnly)) {
      setPenaltyAmountInput(formatNumberVN(Number(digitsOnly)));
    } else {
      setPenaltyAmountInput(val);
    }
  };

  // Validate and open confirmation modal (Sections 7 & 8)
  const handleValidateAndAskConfirmPenalty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditWastePenalty) {
      setPenaltyError(
        'Bạn không có quyền thay đổi mức phạt. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.'
      );
      return;
    }

    const parsedPrice = parseCurrencyInput(penaltyAmountInput);
    const parsedGrams = parseGramsInput(unitGramsInput);

    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      setPenaltyError('Giá phạt phải lớn hơn 0.');
      return;
    }

    if (isNaN(parsedGrams) || parsedGrams <= 0) {
      setPenaltyError('Khối lượng phải lớn hơn 0g.');
      return;
    }

    setPenaltyError(null);
    setIsConfirmPenaltyOpen(true);
  };

  // Execute confirmed waste penalty update (Section 8)
  const handleConfirmPenaltyUpdate = async () => {
    const parsedPrice = parseCurrencyInput(penaltyAmountInput);
    const parsedGrams = parseGramsInput(unitGramsInput);

    const result = await updateWastePenaltyConfig(parsedPrice, parsedGrams);
    if (!result.success) {
      setPenaltyError(result.message);
      setIsConfirmPenaltyOpen(false);
      showToast(result.message, undefined, 'error');
      return;
    }

    setIsConfirmPenaltyOpen(false);
    setIsPenaltyModalOpen(false);
    showToast(
      'Đã cập nhật mức phạt thức ăn thừa.',
      `Mức phạt mới: ${formatWastePenalty(parsedPrice, parsedGrams)} áp dụng cho các đơn mới toàn hệ thống.`
    );
  };

  // Request to toggle set selling status (Section 14 & 19)
  const handleRequestToggleSetStatus = (set: ComboSet, targetStatus: boolean) => {
    if (!canToggleSetStatus) {
      showToast(
        'Bạn không có quyền thay đổi trạng thái Set. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.',
        undefined,
        'error'
      );
      return;
    }
    setSetToToggleStatus({ set, targetStatus });
  };

  // Execute confirmed set status toggle
  const handleConfirmToggleSetStatus = async () => {
    if (!setToToggleStatus) return;
    const { set, targetStatus } = setToToggleStatus;
    const result = await toggleSetStatus(set.id, targetStatus);

    if (!result.success) {
      showToast(result.message, undefined, 'error');
      setSetToToggleStatus(null);
      return;
    }

    // Also update viewingDetailSet if currently open
    if (viewingDetailSet && viewingDetailSet.id === set.id) {
      setViewingDetailSet({ ...viewingDetailSet, isSelling: targetStatus });
    }

    setSetToToggleStatus(null);
    showToast(
      result.message,
      targetStatus
        ? 'Set ăn đã được mở bán cho các đơn hàng mới.'
        : 'Set ăn đã ngừng bán cho đơn mới. Các đơn hàng cũ không bị ảnh hưởng.'
    );
  };

  // Filter sets
  const filteredSets = useMemo(() => {
    return sets.filter((s) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.details?.some((d) => d.toLowerCase().includes(q)) ||
        s.highlightItems?.some((h) => h.toLowerCase().includes(q)) ||
        s.dishEntries?.some((de) => de.name.toLowerCase().includes(q));

      const matchCategory =
        selectedCategory === 'all' ||
        (selectedCategory === 'buffet' &&
          (s.id.includes('buffet') || s.name.toLowerCase().includes('buffet'))) ||
        (selectedCategory === 'drink' &&
          (s.id.includes('tra') ||
            s.id.includes('line') ||
            s.name.toLowerCase().includes('trà')));

      return matchSearch && matchCategory;
    });
  }, [sets, searchQuery, selectedCategory]);

  // Always resolve latest set object from sets state for detail & editor modals
  const activeViewingSet = useMemo(() => {
    if (!viewingDetailSet) return null;
    return sets.find((s) => s.id === viewingDetailSet.id) || viewingDetailSet;
  }, [viewingDetailSet, sets]);

  const activeEditingSet = useMemo(() => {
    if (!editingSet) return null;
    return sets.find((s) => s.id === editingSet.id) || editingSet;
  }, [editingSet, sets]);

  const detailDishes = useMemo(() => {
    if (!activeViewingSet) return [];
    return extractDishesFromSet(activeViewingSet, masterDishes);
  }, [activeViewingSet, masterDishes]);

  const handleOpenEdit = (set: ComboSet) => {
    setEditingSet(set);
    setIsCreatingNew(false);
  };

  const handleStartCreate = () => {
    if (!canAddSet) {
      showToast(
        'Bạn không có quyền thêm Set ăn mới. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.',
        undefined,
        'error'
      );
      return;
    }
    setEditingSet(null);
    setIsCreatingNew(true);
  };

  const getBadgeStyle = (badge?: string) => {
    switch (badge) {
      case 'CAO CẤP':
        return 'bg-gradient-to-r from-[#F36C21] to-amber-500 text-white shadow-xs';
      case 'NÂNG CẤP':
        return 'bg-[#E85B0C] text-white shadow-xs';
      case 'PHỔ BIẾN':
        return 'bg-[#F36C21] text-white shadow-xs';
      case 'TIÊU CHUẨN':
      default:
        return 'bg-[#4B5563] text-white shadow-xs';
    }
  };

  const previewPenaltyAmount = parseCurrencyInput(penaltyAmountInput);
  const previewUnitGrams = parseGramsInput(unitGramsInput);
  const previewPenaltyText =
    !isNaN(previewPenaltyAmount) &&
    previewPenaltyAmount > 0 &&
    !isNaN(previewUnitGrams) &&
    previewUnitGrams > 0
      ? `${formatNumberVN(previewPenaltyAmount)} VNĐ / ${previewUnitGrams}g`
      : `${penaltyAmountInput || '0'} VNĐ / ${unitGramsInput || '0'}g`;

  const totalHistoryCount = wastePenaltyHistory.length + setStatusHistory.length;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1F2937] tracking-tight">
            Danh mục Set ăn
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {canAddSet && (
            <button
              onClick={handleStartCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm Set ăn</span>
            </button>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* PHẦN I: KHU VỰC CẤU HÌNH MỨC PHẠT THỨC ĂN THỪA (Chỉ Chủ chuỗi)   */}
      {/* ================================================================ */}
      {canEditWastePenalty && (
        <div className="bg-white p-5 rounded-2xl border border-[#E8DED5] shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Left Title */}
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF1E7] border border-[#F36C21]/20 text-[#F36C21] flex items-center justify-center shrink-0 shadow-2xs">
                <Scale className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm md:text-base font-extrabold text-[#1F2937] uppercase tracking-tight">
                  CẤU HÌNH MỨC PHẠT THỨC ĂN THỪA
                </h2>
              </div>
            </div>

            {/* Center Attributes: Giá phạt | Khối lượng | Mức phạt hiện tại */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 lg:gap-4 flex-1 max-w-2xl">
              <div className="px-4 py-2.5 rounded-xl bg-[#FFF9F3] border border-[#E8DED5]">
                <span className="text-[11px] font-semibold text-[#6B7280] block">
                  Giá phạt:
                </span>
                <span className="text-sm font-extrabold text-[#1F2937] tabular-nums">
                  {formatNumberVN(wastePenaltyConfig.penaltyAmount)} VNĐ
                </span>
              </div>

              <div className="px-4 py-2.5 rounded-xl bg-[#FFF9F3] border border-[#E8DED5]">
                <span className="text-[11px] font-semibold text-[#6B7280] block">
                  Khối lượng:
                </span>
                <span className="text-sm font-extrabold text-[#1F2937] tabular-nums">
                  {wastePenaltyConfig.unitGrams}g
                </span>
              </div>

              <div className="px-4 py-2.5 rounded-xl bg-[#FFF1E7]/70 border border-[#F36C21]/30">
                <span className="text-[11px] font-bold text-[#E85B0C] block">
                  Mức phạt hiện tại:
                </span>
                <span className="text-sm font-extrabold text-[#E85B0C] tabular-nums">
                  {formatWastePenalty()}
                </span>
              </div>
            </div>

            {/* Right Action */}
            <div className="flex flex-col items-start lg:items-end justify-center shrink-0 gap-1.5">
              <button
                type="button"
                onClick={handleOpenPenaltyEditor}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Chỉnh sửa</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-[#E8DED5] shadow-xs">
        {/* Category Pills */}
        <div className="flex gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'Tất cả set' },
            { id: 'buffet', label: 'Gói Buffet Lẩu (149K–299K)' },
            { id: 'drink', label: 'Quầy Line & Đồ Uống' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id as any)}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#F36C21] text-white shadow-2xs'
                  : 'bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#4B5563]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <input
            type="text"
            placeholder="Tìm món, nước lẩu, thịt bò..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 px-3.5 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs text-[#1F2937] placeholder-[#6B7280] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[#6B7280] hover:text-[#1F2937] absolute right-2.5 top-1/2 -translate-y-1/2 text-xs"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Grid of Set Cards (Unchanged card layout!) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
        {filteredSets.map((set) => {
          const brothNames =
            set.broths && set.broths.length > 0
              ? set.broths
                  .map((b) => b.name.replace(/^Lẩu\s+/i, ''))
                  .join(' • ')
              : set.type;

          return (
            <div
              key={set.id}
              className="bg-white rounded-2xl border border-[#E8DED5] shadow-xs hover:shadow-md hover:border-[#F36C21]/60 transition-all duration-200 flex flex-col justify-between overflow-hidden group"
            >
              {/* Image Container with Badge */}
              <div className="relative h-48 w-full overflow-hidden bg-slate-100">
                <img
                  src={set.imageUrl}
                  alt={set.name}
                  className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${
                    !set.isSelling ? 'grayscale-[35%] opacity-85' : ''
                  }`}
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />

                {/* Badge top-left */}
                {set.badge && (
                  <div className="absolute top-3 left-3">
                    <span
                      className={`text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-full ${getBadgeStyle(
                        set.badge
                      )}`}
                    >
                      {set.badge}
                    </span>
                  </div>
                )}

                {/* Status badge top-right (Part II: Sections 13, 14, 15, 16) */}
                {canToggleSetStatus ? (
                  <button
                    type="button"
                    onClick={() => handleRequestToggleSetStatus(set, !set.isSelling)}
                    title={
                      set.isSelling
                        ? 'Nhấn để chuyển sang Ngừng bán'
                        : 'Nhấn để chuyển sang Đang bán'
                    }
                    className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                      set.isSelling
                        ? 'bg-white/95 hover:bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/30'
                        : 'bg-slate-900/90 hover:bg-slate-800 text-white border border-white/20'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        set.isSelling ? 'bg-[#F36C21] animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    <span>{set.isSelling ? 'Đang bán' : 'Ngừng bán'}</span>
                  </button>
                ) : (
                  <div
                    className={`absolute top-3 right-3 backdrop-blur-xs px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-xs select-none ${
                      set.isSelling
                        ? 'bg-white/95 text-[#E85B0C] border border-[#F36C21]/20'
                        : 'bg-slate-900/85 text-white border border-white/20'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        set.isSelling ? 'bg-[#F36C21] animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    <span>{set.isSelling ? 'Đang bán' : 'Ngừng bán'}</span>
                  </div>
                )}

                {/* Broth summary on bottom overlay */}
                <div className="absolute bottom-2.5 left-3 right-3 text-white text-xs font-semibold drop-shadow-sm flex items-center gap-1.5">
                  <Soup className="w-3.5 h-3.5 text-[#F36C21] shrink-0" />
                  <span className="truncate">{brothNames}</span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  {/* Set Name */}
                  <h3 className="text-base font-extrabold text-[#1F2937] group-hover:text-[#F36C21] transition-colors leading-snug">
                    {set.name}
                  </h3>

                  {/* Pricing row */}
                  <div className="pt-1 pb-1">
                    <div className="flex items-baseline gap-1 text-[#E85B0C]">
                      <span className="text-xl font-extrabold tabular-nums">
                        {formatVND(set.adultPrice)}
                      </span>
                      <span className="text-xs font-medium text-[#6B7280]">/ người lớn</span>
                    </div>

                    {set.childPrice ? (
                      <div className="text-xs font-medium text-[#4B5563] mt-0.5">
                        <span className="font-bold text-[#1F2937] tabular-nums">
                          {formatVND(set.childPrice)}
                        </span>
                        <span className="text-[#6B7280]"> / trẻ em</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#6B7280] mt-0.5">
                        Theo quy định chiều cao trẻ em
                      </div>
                    )}
                  </div>

                  {/* Badge Note if available */}
                  {set.badgeNote &&
                    !set.badgeNote.toLowerCase().includes('149k') &&
                    !set.badgeNote.toLowerCase().includes('thịt tươi nâng cấp') && (
                      <div className="p-2 bg-[#FFF1E7] border border-[#F36C21]/20 rounded-xl text-[11px] font-semibold text-[#E85B0C] leading-snug">
                        ✨ {set.badgeNote}
                      </div>
                    )}

                  {/* Highlight Items Chips */}
                  <div className="pt-2">
                    <p className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider mb-2">
                      Món nổi bật:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(set.highlightItems && set.highlightItems.length > 0
                        ? set.highlightItems
                        : set.details?.slice(0, 5) || []
                      ).map((item, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#4B5563] rounded-lg text-[11px] font-medium border border-[#E8DED5] transition-colors"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="pt-3 border-t border-[#E8DED5] flex items-center justify-between gap-2">
                  <button
                    onClick={() => setViewingDetailSet(set)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#FFF1E7] hover:bg-[#F36C21] text-[#E85B0C] hover:text-white border border-[#F36C21]/30 hover:border-transparent text-xs font-bold rounded-xl transition-all cursor-pointer shadow-2xs group/btn"
                  >
                    <span>Xem chi tiết</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
                  </button>

                  {canEditSets && (
                    <button
                      onClick={() => handleOpenEdit(set)}
                      title="Chỉnh sửa set ăn"
                      className="p-2.5 text-[#6B7280] hover:text-[#1F2937] hover:bg-[#FFF1E7] rounded-xl transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ---------------------------------------------------- */}
      {/* FULL DETAIL MODAL (No illustrative images)           */}
      {/* ---------------------------------------------------- */}
      {activeViewingSet && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-[#E8DED5] flex flex-col">
            {/* Modal Header (Clean Lẩu Phan header without image) */}
            <div className="relative p-6 md:p-7 bg-gradient-to-r from-[#FFF9F3] via-white to-[#FFF1E7] border-b border-[#E8DED5] shrink-0">
              {/* Close button */}
              <button
                onClick={() => setViewingDetailSet(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white hover:bg-[#FFF1E7] border border-[#E8DED5] text-[#4B5563] hover:text-[#1F2937] flex items-center justify-center transition-colors cursor-pointer z-10"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Header Title & Badges */}
              <div className="space-y-2 pr-10">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`text-xs uppercase font-extrabold tracking-wider px-3 py-1 rounded-full ${getBadgeStyle(
                      activeViewingSet.badge
                    )}`}
                  >
                    {activeViewingSet.badge}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20">
                    {activeViewingSet.type === 'Kết hợp'
                      ? 'Kết hợp (Lẩu & Line)'
                      : 'Lẩu'}
                  </span>
                  {activeViewingSet.isSelling ? (
                    <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Đang bán</span>
                    </span>
                  ) : (
                    <span className="text-xs text-slate-600 font-semibold flex items-center gap-1.5 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                      <span>Ngừng bán</span>
                    </span>
                  )}
                </div>
                <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#1F2937]">
                  {activeViewingSet.name}
                </h2>
                <p className="text-xs md:text-sm text-[#4B5563] max-w-2xl leading-relaxed">
                  {activeViewingSet.description}
                </p>
              </div>
            </div>

            {/* Set Selling Status Control Bar inside Detail Modal (Part II: Sections 14, 15, 16) */}
            <div className="px-6 py-3.5 bg-[#FFF9F3] border-b border-[#E8DED5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-[#1F2937]">Trạng thái Set ăn:</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold text-xs flex items-center gap-1.5 ${
                    activeViewingSet.isSelling
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-200 text-slate-700 border border-slate-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeViewingSet.isSelling ? 'bg-emerald-500' : 'bg-slate-500'
                    }`}
                  />
                  <span>{activeViewingSet.isSelling ? 'Đang bán' : 'Ngừng bán'}</span>
                </span>
              </div>

              {canToggleSetStatus ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeViewingSet.isSelling) {
                        handleRequestToggleSetStatus(activeViewingSet, true);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeViewingSet.isSelling
                        ? 'bg-[#F36C21] text-white shadow-2xs'
                        : 'bg-white border border-[#E8DED5] text-[#4B5563] hover:bg-[#FFF1E7]'
                    }`}
                  >
                    Đang bán
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeViewingSet.isSelling) {
                        handleRequestToggleSetStatus(activeViewingSet, false);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      !activeViewingSet.isSelling
                        ? 'bg-slate-800 text-white shadow-2xs'
                        : 'bg-white border border-[#E8DED5] text-[#4B5563] hover:bg-slate-100'
                    }`}
                  >
                    Ngừng bán
                  </button>
                </div>
              ) : null}
            </div>

            {/* Modal Content */}
            <div className="p-6 md:p-8 space-y-6 divide-y divide-slate-100 flex-1">
              {/* SECTION 1: Giá & Quy định giá trẻ em */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-[#134e42]" />
                  <h3 className="text-base font-bold text-slate-900">
                    1. Giá & Quy định trẻ em
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Adult Price Card */}
                  <div className="bg-[#f7f5ef] p-4 rounded-2xl border border-slate-200/80 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">Giá người lớn</p>
                      <p className="text-2xl font-extrabold text-[#134e42] tabular-nums mt-0.5">
                        {formatVND(activeViewingSet.adultPrice)}
                      </p>
                    </div>
                    <span className="px-3 py-1 bg-white text-slate-700 text-xs font-bold rounded-lg border border-slate-200">
                      / người
                    </span>
                  </div>

                  {/* Child Price Card */}
                  <div className="bg-[#f7f5ef] p-4 rounded-2xl border border-slate-200/80 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        Giá trẻ em (1m — dưới 1,4m)
                      </p>
                      <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-0.5">
                        {activeViewingSet.childPrice
                          ? formatVND(activeViewingSet.childPrice)
                          : formatVND(Math.round(activeViewingSet.adultPrice * 0.4))}
                      </p>
                    </div>
                    <span className="px-3 py-1 bg-white text-slate-700 text-xs font-bold rounded-lg border border-slate-200">
                      40% giá người lớn
                    </span>
                  </div>
                </div>

                {/* Policy Box */}
                <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 space-y-1.5 text-xs text-amber-950">
                  <p className="font-bold flex items-center gap-1.5 text-amber-900">
                    <Info className="w-4 h-4 shrink-0 text-amber-700" />
                    <span>Quy định chiều cao trẻ em Lẩu Phan:</span>
                  </p>
                  <ul className="list-disc list-inside space-y-1 pl-1 text-slate-700">
                    <li>
                      <strong className="text-slate-900">Trẻ em dưới 1m:</strong> Hoàn toàn Miễn phí.
                    </li>
                    <li>
                      <strong className="text-slate-900">Trẻ em từ 1m đến dưới 1,4m:</strong> Tính 40% giá người lớn.
                    </li>
                    <li>
                      <strong className="text-slate-900">Trẻ từ 1,4m trở lên:</strong> Tính theo giá người lớn.
                    </li>
                  </ul>
                  <p className="text-[11px] text-slate-500 italic pt-1">
                    * Giá chưa bao gồm VAT và phụ phí thức ăn thừa ({formatWastePenalty()}).
                  </p>
                </div>
              </div>

              {/* SECTION 2: NỘI DUNG SET THEO PHÂN LOẠI (Đồng bộ 100% với Chỉnh sửa Set) */}
              <div className="pt-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <UtensilsCrossed className="w-5 h-5 text-[#134e42]" />
                    <h3 className="text-base font-bold text-slate-900">
                      2. Danh sách món trong Set ({detailDishes.length} món)
                    </h3>
                  </div>
                </div>

                {ALL_DISH_CATEGORIES.map((category) => {
                  const catItems = detailDishes.filter((d) => d.category === category);
                  if (catItems.length === 0) return null;

                  return (
                    <div
                      key={category}
                      className="bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-[#E8DED5]">
                        <h4 className="text-xs font-extrabold text-[#1F2937] uppercase tracking-wide">
                          {category}
                        </h4>
                        <span className="text-xs font-semibold text-[#6B7280]">
                          {catItems.length} món
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {catItems.map((dish) => (
                          <div
                            key={dish.id}
                            className={`bg-white rounded-xl border p-3 flex flex-col justify-between gap-1 shadow-2xs ${
                              dish.highlight
                                ? 'border-[#F36C21]/50 ring-1 ring-[#F36C21]/15'
                                : 'border-[#E8DED5]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-[#1F2937] leading-snug">
                                {dish.name}
                              </span>
                              {dish.highlight && (
                                <span className="px-1.5 py-0.5 bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20 text-[10px] font-bold rounded shrink-0">
                                  Nổi bật
                                </span>
                              )}
                            </div>
                            {dish.description && (
                              <p className="text-[11px] text-[#6B7280] leading-snug">
                                {dish.description}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="p-5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
              <button
                onClick={() => setViewingDetailSet(null)}
                className="px-5 py-2.5 border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Đóng
              </button>

              <div className="flex items-center gap-2">
                {canEditSets && (
                  <button
                    onClick={() => {
                      const set = activeViewingSet;
                      setViewingDetailSet(null);
                      handleOpenEdit(set);
                    }}
                    className="px-4 py-2.5 bg-white border border-[#E8DED5] hover:bg-[#FFF1E7] text-[#1F2937] hover:text-[#E85B0C] text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Chỉnh sửa set</span>
                  </button>
                )}

                {canCreateOrder &&
                  (activeViewingSet.isSelling ? (
                    <button
                      onClick={() => {
                        setViewingDetailSet(null);
                        setActiveView('create-order');
                      }}
                      className="px-6 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tạo đơn với gói này</span>
                    </button>
                  ) : (
                    <span className="px-4 py-2.5 bg-slate-200 text-slate-500 text-xs font-bold rounded-xl cursor-not-allowed">
                      Set đang ngừng bán
                    </span>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL CHỈNH SỬA MỨC PHẠT THỨC ĂN THỪA (Part I: Sections 6, 7)    */}
      {/* ================================================================ */}
      {isPenaltyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-[#E8DED5] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8DED5]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#FFF1E7] text-[#F36C21] border border-[#F36C21]/20 flex items-center justify-center">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#1F2937]">
                    Chỉnh sửa mức phạt thức ăn thừa
                  </h3>
                  <p className="text-[11px] text-[#6B7280]">
                    Cấu hình áp dụng chung cho toàn chuỗi Lẩu Phan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPenaltyModalOpen(false)}
                className="p-1.5 text-[#6B7280] hover:text-[#1F2937] rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleValidateAndAskConfirmPenalty} className="space-y-4">
              {/* Giá phạt */}
              <div>
                <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                  Giá phạt:
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={penaltyAmountInput}
                    onChange={(e) => handlePenaltyPriceChange(e.target.value)}
                    placeholder="100.000"
                    className="w-full h-11 px-3.5 pr-14 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm font-extrabold text-[#E85B0C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F36C21] tabular-nums"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6B7280]">
                    VNĐ
                  </span>
                </div>
              </div>

              {/* Khối lượng áp dụng */}
              <div>
                <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                  Khối lượng áp dụng:
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={unitGramsInput}
                    onChange={(e) => {
                      setPenaltyError(null);
                      setUnitGramsInput(e.target.value);
                    }}
                    placeholder="100"
                    className="w-full h-11 px-3.5 pr-12 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm font-extrabold text-[#1F2937] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F36C21] tabular-nums"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6B7280]">
                    g
                  </span>
                </div>
              </div>

              {/* Preview Mức phạt */}
              <div className="p-4 rounded-2xl bg-[#FFF1E7]/70 border border-[#F36C21]/30 flex items-center justify-between">
                <span className="text-xs font-bold text-[#4B5563]">Mức phạt:</span>
                <span className="text-base font-extrabold text-[#E85B0C] tabular-nums">
                  {previewPenaltyText}
                </span>
              </div>

              {/* Validation Error Message (Section 7) */}
              {penaltyError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-600 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{penaltyError}</span>
                </div>
              )}

              {/* Buttons */}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPenaltyModalOpen(false)}
                  className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL XÁC NHẬN THAY ĐỔI MỨC PHẠT (Part I: Section 8)             */}
      {/* ================================================================ */}
      {isConfirmPenaltyOpen && (
        <div className="fixed inset-0 z-60 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-in zoom-in-95 duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-[#E8DED5] space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF1E7] text-[#E85B0C] flex items-center justify-center mx-auto border border-[#F36C21]/20">
              <Scale className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Bạn có chắc chắn muốn thay đổi mức phạt thức ăn thừa?
              </h3>
              <p className="text-xs text-[#6B7280]">
                Các đơn phát sinh sau khi lưu sẽ sử dụng mức phạt mới. Đơn hàng cũ giữ nguyên mức phạt cũ.
              </p>
            </div>

            <div className="bg-[#FFF9F3] p-4 rounded-2xl border border-[#E8DED5] space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#E8DED5]">
                <span className="text-[#6B7280] font-semibold">Mức cũ:</span>
                <span className="font-extrabold text-[#1F2937] tabular-nums">
                  {formatWastePenalty()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#E85B0C] font-bold">Mức mới:</span>
                <span className="text-sm font-extrabold text-[#E85B0C] tabular-nums">
                  {previewPenaltyText}
                </span>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsConfirmPenaltyOpen(false)}
                className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmPenaltyUpdate}
                className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL XÁC NHẬN BẬT/TẮT TRẠNG THÁI SET (Part II: Section 14)       */}
      {/* ================================================================ */}
      {setToToggleStatus && (
        <div className="fixed inset-0 z-60 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-in zoom-in-95 duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-[#E8DED5] space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF1E7] text-[#E85B0C] flex items-center justify-center mx-auto border border-[#F36C21]/20">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                {setToToggleStatus.targetStatus === false
                  ? `Bạn có chắc muốn ngừng bán Set ${setToToggleStatus.set.name}?`
                  : `Bạn có chắc muốn mở bán lại Set ${setToToggleStatus.set.name}?`}
              </h3>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                {setToToggleStatus.targetStatus === false
                  ? 'Set ngừng bán sẽ không xuất hiện khi Tạo đơn mới, nhưng không xóa dữ liệu Set và không ảnh hưởng tới các đơn hàng cũ.'
                  : 'Set sẽ xuất hiện trở lại trong danh sách chọn Set khi Tạo đơn mới.'}
              </p>
            </div>

            <div className="bg-[#FFF9F3] p-4 rounded-2xl border border-[#E8DED5] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Set ăn:</span>
                <span className="font-bold text-[#1F2937]">{setToToggleStatus.set.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Thay đổi trạng thái:</span>
                <span className="font-extrabold text-[#E85B0C]">
                  {setToToggleStatus.set.isSelling ? 'Đang bán' : 'Ngừng bán'} →{' '}
                  {setToToggleStatus.targetStatus ? 'Đang bán' : 'Ngừng bán'}
                </span>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSetToToggleStatus(null)}
                className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmToggleSetStatus}
                className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL LỊCH SỬ THAY ĐỔI & BẢNG PHÂN QUYỀN (Part III, IV, V)        */}
      {/* ================================================================ */}
      {isHistoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#E8DED5] overflow-hidden">
            {/* Header */}
            <div className="p-5 bg-[#FFF9F3] border-b border-[#E8DED5] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#FFF1E7] text-[#F36C21] border border-[#F36C21]/20 flex items-center justify-center">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#1F2937]">
                    Lịch sử thay đổi & Phân quyền hệ thống
                  </h3>
                  <p className="text-xs text-[#6B7280]">
                    Theo dõi nhật ký thay đổi mức phạt thức ăn thừa và trạng thái kinh doanh Set ăn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="p-2 text-[#6B7280] hover:text-[#1F2937] rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 py-3 bg-white border-b border-[#E8DED5] flex gap-2 overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setHistoryTab('penalty')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  historyTab === 'penalty'
                    ? 'bg-[#F36C21] text-white'
                    : 'bg-[#FFF9F3] text-[#4B5563] hover:bg-[#FFF1E7]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>1. Thay đổi mức phạt ({wastePenaltyHistory.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('set-status')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  historyTab === 'set-status'
                    ? 'bg-[#F36C21] text-white'
                    : 'bg-[#FFF9F3] text-[#4B5563] hover:bg-[#FFF1E7]'
                }`}
              >
                <Soup className="w-3.5 h-3.5" />
                <span>2. Thay đổi trạng thái Set ({setStatusHistory.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('permissions')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  historyTab === 'permissions'
                    ? 'bg-[#F36C21] text-white'
                    : 'bg-[#FFF9F3] text-[#4B5563] hover:bg-[#FFF1E7]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>3. Bảng phân quyền</span>
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {historyTab === 'penalty' && (
                <div className="space-y-3">
                  {wastePenaltyHistory.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#6B7280] bg-[#FFF9F3] rounded-2xl border border-[#E8DED5]">
                      Chưa có lịch sử thay đổi mức phạt thức ăn thừa. Mức mặc định hiện tại:{' '}
                      <strong className="text-[#E85B0C]">{formatWastePenalty()}</strong>
                    </div>
                  ) : (
                    wastePenaltyHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-[#FFF9F3] border border-[#E8DED5] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="text-xs font-extrabold text-[#1F2937]">
                            {item.changedBy}
                          </p>
                          <p className="text-[11px] text-[#6B7280] tabular-nums">
                            {item.timestamp}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5 text-xs font-bold">
                          <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E8DED5] text-[#4B5563] tabular-nums">
                            {formatNumberVN(item.oldPenaltyAmount)} VNĐ / {item.oldUnitGrams}g
                          </span>
                          <span className="text-[#F36C21] font-extrabold">→</span>
                          <span className="px-3 py-1.5 rounded-xl bg-[#FFF1E7] border border-[#F36C21]/30 text-[#E85B0C] tabular-nums">
                            {formatNumberVN(item.newPenaltyAmount)} VNĐ / {item.newUnitGrams}g
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {historyTab === 'set-status' && (
                <div className="space-y-3">
                  {setStatusHistory.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#6B7280] bg-[#FFF9F3] rounded-2xl border border-[#E8DED5]">
                      Chưa có lịch sử thay đổi trạng thái Set ăn.
                    </div>
                  ) : (
                    setStatusHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-[#FFF9F3] border border-[#E8DED5] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="text-xs font-extrabold text-[#1F2937]">
                            {item.changedBy}
                          </p>
                          <p className="text-[11px] text-[#6B7280] tabular-nums">
                            {item.timestamp}
                          </p>
                        </div>

                        <div className="space-y-1 sm:text-right">
                          <p className="text-xs font-extrabold text-[#1F2937]">
                            {item.setName}
                          </p>
                          <p className="text-xs font-bold text-[#E85B0C]">
                            {item.oldStatus} → {item.newStatus}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {historyTab === 'permissions' && (
                <div className="space-y-6 text-xs">
                  {/* PHẦN III. PHÂN QUYỀN SET ĂN */}
                  <div className="space-y-2">
                    <h4 className="font-extrabold text-[#1F2937] uppercase tracking-wide">
                      Bảng phân quyền Set ăn (Phần III)
                    </h4>
                    <div className="overflow-x-auto rounded-2xl border border-[#E8DED5]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#FFF9F3] border-b border-[#E8DED5] text-[#1F2937] font-bold">
                            <th className="py-2.5 px-3">Chức năng</th>
                            <th className="py-2.5 px-3 text-center">Nhân viên</th>
                            <th className="py-2.5 px-3 text-center">Quản lý cửa hàng</th>
                            <th className="py-2.5 px-3 text-center">Chủ chuỗi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8DED5]/60">
                          {[
                            ['Xem Set', '✓', '✓', '✓'],
                            ['Thêm Set', '✗', '✗', '✓'],
                            ['Sửa tên Set', '✗', '✓', '✓'],
                            ['Sửa giá người lớn', '✗', '✗', '✓'],
                            ['Sửa giá trẻ em', '✗', '✗', '✓'],
                            ['Sửa hình ảnh', '✗', '✓', '✓'],
                            ['Sửa mô tả', '✗', '✓', '✓'],
                            ['Thêm/xóa món trong Set', '✗', '✓', '✓'],
                            ['Bật/Tắt trạng thái Set', '✗', '✗', '✓'],
                            ['Chọn Set khi tạo đơn', '✓*', '✓*', '✓*'],
                          ].map(([fn, nv, ql, cc], i) => (
                            <tr key={i} className="hover:bg-[#FFF9F3]/50">
                              <td className="py-2 px-3 font-medium text-[#1F2937]">{fn}</td>
                              <td className="py-2 px-3 text-center font-bold">{nv}</td>
                              <td className="py-2 px-3 text-center font-bold">{ql}</td>
                              <td className="py-2 px-3 text-center font-bold text-[#E85B0C]">
                                {cc}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-[11px] text-[#6B7280] italic">
                      *Chỉ được chọn Set có trạng thái "Đang bán".
                    </p>
                  </div>

                  {/* PHẦN IV. PHÂN QUYỀN CẤU HÌNH MỨC PHẠT */}
                  <div className="space-y-2">
                    <h4 className="font-extrabold text-[#1F2937] uppercase tracking-wide">
                      Bảng phân quyền Cấu hình mức phạt (Phần IV)
                    </h4>
                    <div className="overflow-x-auto rounded-2xl border border-[#E8DED5]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#FFF9F3] border-b border-[#E8DED5] text-[#1F2937] font-bold">
                            <th className="py-2.5 px-3">Chức năng</th>
                            <th className="py-2.5 px-3 text-center">Nhân viên</th>
                            <th className="py-2.5 px-3 text-center">Quản lý cửa hàng</th>
                            <th className="py-2.5 px-3 text-center">Chủ chuỗi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8DED5]/60">
                          {[
                            ['Xem mức phạt', '✓', '✓', '✓'],
                            ['Sửa giá phạt', '✗', '✗', '✓'],
                            ['Sửa khối lượng', '✗', '✗', '✓'],
                            ['Xem lịch sử thay đổi', '✓', '✓', '✓'],
                            ['Xác nhận thay đổi', '✗', '✗', '✓'],
                          ].map(([fn, nv, ql, cc], i) => (
                            <tr key={i} className="hover:bg-[#FFF9F3]/50">
                              <td className="py-2 px-3 font-medium text-[#1F2937]">{fn}</td>
                              <td className="py-2 px-3 text-center font-bold">{nv}</td>
                              <td className="py-2 px-3 text-center font-bold">{ql}</td>
                              <td className="py-2 px-3 text-center font-bold text-[#E85B0C]">
                                {cc}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-[#E8DED5] flex justify-end">
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="px-5 py-2 bg-[#1F2937] hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* COMPREHENSIVE SET EDITOR MODAL */}
      {/* ---------------------------------------------------- */}
      <SetEditorModal
        isOpen={!!activeEditingSet || isCreatingNew}
        onClose={() => {
          setEditingSet(null);
          setIsCreatingNew(false);
        }}
        initialSet={activeEditingSet}
        isCreatingNew={isCreatingNew}
        canAddSet={canAddSet}
        canEditPrices={canEditPrices}
        currentUserRole={currentUser?.role}
        onSave={async (updatedSet) => {
          try {
            if (isCreatingNew) {
              await addSet(updatedSet);
            } else {
              const saved = await saveSet(updatedSet);
              if (viewingDetailSet && viewingDetailSet.id === saved.id) {
                setViewingDetailSet(saved);
              }
            }
            setEditingSet(null);
            setIsCreatingNew(false);
            showToast(
              'Đã lưu thay đổi set ăn thành công!',
              'Thông tin mới đã được cập nhật đồng bộ trên toàn hệ thống.'
            );
          } catch (err: any) {
            showToast(err?.message || 'Không thể lưu thay đổi Set.', undefined, 'error');
            throw err;
          }
        }}
        formatVND={formatVND}
      />

      {/* Toast Notification */}
      {toastNotification && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border animate-in slide-in-from-bottom-3 duration-200 ${
            toastNotification.type === 'error'
              ? 'bg-red-600 text-white border-red-500'
              : 'bg-[#1F2937] text-white border-white/10'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${
              toastNotification.type === 'error'
                ? 'bg-white/20 text-white border-white/30'
                : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
            }`}
          >
            {toastNotification.type === 'error' ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Check className="w-4 h-4 stroke-[3]" />
            )}
          </div>
          <div>
            <p className="text-xs font-bold text-white">{toastNotification.title}</p>
            {toastNotification.subtitle && (
              <p className="text-[11px] text-slate-300 mt-0.5">
                {toastNotification.subtitle}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
