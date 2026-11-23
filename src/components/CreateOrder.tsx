import React, { useState, useMemo, useEffect } from 'react';
import {
  Users,
  UtensilsCrossed,
  Check,
  Minus,
  Plus,
  ArrowLeft,
  Info,
  X,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ComboSet } from '../types';

export const CreateOrder: React.FC = () => {
  const {
    currentUser,
    canCreateOrder,
    getBranchTables,
    sets,
    selectedTableId,
    setSelectedTableId,
    createOrderForTable,
    setActiveView,
    selectedBranch,
    formatVND,
    formatWastePenalty,
  } = useApp();

  const branchTables = useMemo(() => {
    return getBranchTables(selectedBranch);
  }, [getBranchTables, selectedBranch]);

  // Section 16 & 17: Only sets with status "Đang bán" (isSelling === true) appear in CreateOrder
  const sellingSets = useMemo(() => {
    return sets.filter((s) => s.isSelling);
  }, [sets]);

  const availableTables = useMemo(() => {
    return branchTables.filter((t) => t.status === 'available');
  }, [branchTables]);

  // Default strictly to selected available table or first available table
  const initialTable = useMemo(() => {
    return (
      availableTables.find((t) => t.id === selectedTableId) ||
      availableTables[0] ||
      null
    );
  }, [availableTables, selectedTableId]);

  const [chosenTableId, setChosenTableId] = useState(initialTable?.id || '');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOverCapacityConfirm, setShowOverCapacityConfirm] = useState(false);

  useEffect(() => {
    const isChosenAvailable = availableTables.some((t) => t.id === chosenTableId);
    if (!isChosenAvailable) {
      setChosenTableId(initialTable?.id || '');
    }
  }, [availableTables, chosenTableId, initialTable]);

  const currentTable =
    availableTables.find((t) => t.id === chosenTableId) || initialTable;

  // Track selected sets: set of selected set IDs (Empty by default - do not auto-select sets)
  const [selectedSetIds, setSelectedSetIds] = useState<Record<string, boolean>>({});

  // Quantities state: map of setId -> { adultCount, childCount }
  const [quantities, setQuantities] = useState<
    Record<string, { adultCount: number; childCount: number }>
  >(() => {
    const init: Record<string, { adultCount: number; childCount: number }> = {};
    sets.forEach((s) => {
      init[s.id] = { adultCount: 0, childCount: 0 };
    });
    return init;
  });

  // Toggle set selection
  const handleToggleSelectSet = (set: ComboSet) => {
    if (!set.isSelling) return; // Cannot select discontinued sets

    setSelectedSetIds((prev) => {
      const isCurrentlySelected = !!prev[set.id];
      const nextState = { ...prev, [set.id]: !isCurrentlySelected };

      // If selecting for the first time and count is 0, give initial 1 adult
      if (!isCurrentlySelected) {
        setQuantities((qPrev) => {
          const current = qPrev[set.id] || { adultCount: 0, childCount: 0 };
          if (current.adultCount === 0 && current.childCount === 0) {
            return {
              ...qPrev,
              [set.id]: { adultCount: 1, childCount: 0 },
            };
          }
          return qPrev;
        });
      }

      return nextState;
    });
  };

  const handleQuantityChange = (
    setId: string,
    field: 'adultCount' | 'childCount',
    delta: number
  ) => {
    setQuantities((prev) => {
      const current = prev[setId] || { adultCount: 0, childCount: 0 };
      const nextVal = Math.max(0, current[field] + delta);
      return {
        ...prev,
        [setId]: {
          ...current,
          [field]: nextVal,
        },
      };
    });
  };

  // Calculate items summary from selected sets (only selling sets)
  const orderSummaryItems = useMemo(() => {
    const list: {
      set: ComboSet;
      adultCount: number;
      childCount: number;
      adultSubtotal: number;
      childSubtotal: number;
      total: number;
    }[] = [];

    sellingSets.forEach((s) => {
      if (selectedSetIds[s.id]) {
        const q = quantities[s.id] || { adultCount: 0, childCount: 0 };
        if (q.adultCount > 0 || q.childCount > 0) {
          list.push({
            set: s,
            adultCount: q.adultCount,
            childCount: q.childCount,
            adultSubtotal: q.adultCount * s.adultPrice,
            childSubtotal: q.childCount * s.childPrice,
            total: q.adultCount * s.adultPrice + q.childCount * s.childPrice,
          });
        }
      }
    });

    return list;
  }, [sellingSets, selectedSetIds, quantities]);

  // Total guests from all sets combined
  const totalGuests = useMemo(() => {
    return orderSummaryItems.reduce(
      (sum, item) => sum + item.adultCount + item.childCount,
      0
    );
  }, [orderSummaryItems]);

  const totalCalculated = useMemo(() => {
    return orderSummaryItems.reduce((acc, curr) => acc + curr.total, 0);
  }, [orderSummaryItems]);

  const isOverCapacity = Boolean(
    currentTable && totalGuests > currentTable.capacity
  );

  const submitOrder = async () => {
    if (!currentTable || isSubmitting) return;
    const selectedItems = orderSummaryItems.map((item) => ({
      set: item.set,
      adultCount: item.adultCount,
      childCount: item.childCount,
    }));
    setOrderError(null);
    setIsSubmitting(true);
    try {
      await createOrderForTable(
        currentTable.id,
        totalGuests || 1,
        selectedItems
      );
      setShowOverCapacityConfirm(false);
      setActiveView('tables');
    } catch (err: any) {
      setOrderError(err?.message || 'Không thể tạo đơn hàng. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (isSubmitting) return;
    if (!currentTable || currentTable.status !== 'available') {
      setOrderError('Vui lòng chọn một bàn đang trống để tạo đơn.');
      return;
    }

    if (orderSummaryItems.length === 0) {
      setOrderError('Vui lòng chọn ít nhất 1 suất buffet.');
      return;
    }

    if (isOverCapacity) {
      setShowOverCapacityConfirm(true);
      return;
    }

    await submitOrder();
  };

  if (!canCreateOrder) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4 pt-16">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto border border-amber-200 shadow-2xs">
          <Info className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Quản lý và Chủ chuỗi không tạo đơn</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Tài khoản {currentUser?.roleTitle || 'Quản lý'} ({currentUser?.name}) không có tính năng tạo đơn. Thao tác tạo đơn và phục vụ bàn được phân quyền dành riêng cho <strong>Nhân viên</strong> (Nguyễn Thị Mai).
        </p>
        <div className="pt-2">
          <button
            onClick={() => setActiveView('tables')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại sơ đồ bàn</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
            Tạo đơn
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Chọn bàn và các suất buffet theo nhu cầu thực tế của từng khách
          </p>
        </div>

        <button
          onClick={() => setActiveView('tables')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white px-3.5 py-2 rounded-lg border border-slate-200 shadow-2xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Về sơ đồ bàn</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Form & Compact Set Cards */}
        <div className="lg:col-span-8 space-y-6">
          {/* Top Selection Box */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                Bàn đã chọn *
              </label>
              <select
                value={chosenTableId}
                onChange={(e) => {
                  setChosenTableId(e.target.value);
                  setSelectedTableId(e.target.value);
                  setOrderError(null);
                }}
                disabled={availableTables.length === 0}
                className="w-full h-11 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] font-semibold focus:outline-none focus:ring-2 focus:ring-[#F36C21] disabled:opacity-60"
              >
                {availableTables.length === 0 && (
                  <option value="">Không có bàn trống</option>
                )}
                {branchTables.map((t) => (
                  <option
                    key={t.id}
                    value={t.id}
                    disabled={t.status === 'occupied'}
                    className={
                      t.status === 'occupied'
                        ? 'text-slate-400 bg-slate-100'
                        : 'text-[#1F2937]'
                    }
                  >
                    Bàn {t.code} · {t.capacity} chỗ{' '}
                    {t.status === 'occupied' ? '(Đang phục vụ - Không thể chọn)' : '(Trống)'}
                  </option>
                ))}
              </select>
              {availableTables.length === 0 && (
                <p className="mt-1.5 text-xs font-semibold text-amber-700">
                  Hiện tại chi nhánh này không còn bàn trống.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                Tổng số khách
              </label>
              <div className="relative">
                <div
                  className={`w-full h-11 px-3.5 flex items-center justify-between border rounded-xl text-sm font-bold tabular-nums ${
                    isOverCapacity
                      ? 'bg-amber-50 border-amber-400 text-amber-900'
                      : 'bg-[#FFF9F3]/60 border-[#E8DED5] text-[#1F2937]'
                  }`}
                >
                  <span>{totalGuests} khách</span>
                  <span
                    className={`text-xs font-normal ${
                      isOverCapacity ? 'text-amber-800 font-semibold' : 'text-[#6B7280]'
                    }`}
                  >
                    Sức chứa: {currentTable?.capacity ?? 0} chỗ
                  </span>
                </div>
                <Users className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none hidden" />
              </div>
              {isOverCapacity && currentTable && (
                <p className="mt-1.5 text-xs font-bold text-amber-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Cảnh báo: Số khách ({totalGuests}) vượt sức chứa bàn {currentTable.code} ({currentTable.capacity} chỗ).
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Children Policy Box (Section 12) */}
          <div className="bg-[#FFF1E7]/70 border border-[#F36C21]/20 rounded-2xl p-4 flex items-start gap-3 shadow-2xs">
            <Info className="w-4 h-4 text-[#E85B0C] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-[#1F2937]">
              <p className="font-bold text-[#E85B0C]">Quy định chiều cao trẻ em Lẩu Phan:</p>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-[#4B5563]">
                <span>• <strong>Dưới 1m:</strong> Miễn phí</span>
                <span>• <strong>1m đến dưới 1,4m:</strong> 40% giá người lớn</span>
                <span>• <strong>Từ 1,4m trở lên:</strong> Tính giá người lớn</span>
              </div>
            </div>
          </div>

          {/* Set Selection Area (Compact Horizontal Rows - No Images, No Subtotals) */}
          <div className="bg-white p-5 md:p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-1">
              <div>
                <h2 className="text-base font-bold text-[#1F2937]">Chọn set buffet</h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Chọn gói buffet và điều chỉnh số lượng suất ăn trực tiếp trên từng dòng
                </p>
              </div>
              <span className="text-xs font-bold text-[#E85B0C] bg-[#FFF1E7] px-3 py-1 rounded-full border border-[#F36C21]/20 tabular-nums">
                {Object.values(selectedSetIds).filter(Boolean).length} set đã chọn
              </span>
            </div>

            {/* List of Compact Horizontal Set Rows (Only "Đang bán" sets per Section 17) */}
            <div className="space-y-2">
              {sellingSets.map((set) => {
                const isSelected = !!selectedSetIds[set.id];
                const q = quantities[set.id] || { adultCount: 0, childCount: 0 };

                if (isSelected) {
                  // STATE 8: ĐÃ CHỌN (Kích thước nhỏ gọn, border cam, nền cam nhạt, steppers trực tiếp trên dòng)
                  return (
                    <div
                      key={set.id}
                      className="py-2 px-3 sm:px-3.5 rounded-lg border border-[#F36C21] bg-[#FFF1E7]/25 transition-all flex flex-col md:flex-row md:items-center justify-between gap-2 shadow-2xs"
                    >
                      {/* Left: ✓ Set Name & Badge */}
                      <div className="flex items-center gap-2 min-w-[190px]">
                        <span className="w-4 h-4 rounded-full bg-[#F36C21] text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                        <span className="text-xs font-bold uppercase text-[#1F2937] tracking-tight">
                          {set.name}
                        </span>
                        {set.badge && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#F36C21]/15 text-[#E85B0C]">
                            {set.badge}
                          </span>
                        )}
                      </div>

                      {/* Middle: Prices */}
                      <div className="flex items-center gap-2 text-xs shrink-0">
                        <span className="font-extrabold text-[#E85B0C] tabular-nums">
                          {formatVND(set.adultPrice)}
                          <span className="text-[10px] font-normal text-[#6B7280]">/NL</span>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="font-semibold text-[#4B5563] tabular-nums">
                          {set.childPrice > 0 ? (
                            <>
                              {formatVND(set.childPrice)}
                              <span className="text-[10px] font-normal text-[#6B7280]">/TE</span>
                            </>
                          ) : (
                            <span className="text-[#6B7280] font-normal text-[10px]">TE theo quy định</span>
                          )}
                        </span>
                      </div>

                      {/* Steppers: Người lớn [-] count [+] & Trẻ em [-] count [+] */}
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Người lớn */}
                        <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-[#E8DED5] shadow-2xs">
                          <span className="text-[11px] font-semibold text-[#1F2937] pr-0.5">
                            <span className="hidden sm:inline">Người lớn</span>
                            <span className="sm:hidden">NL</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(set.id, 'adultCount', -1)}
                            disabled={q.adultCount <= 0}
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#1F2937] hover:text-[#E85B0C] disabled:opacity-30 disabled:cursor-not-allowed border border-slate-200 transition-colors cursor-pointer"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold text-[#1F2937] tabular-nums">
                            {q.adultCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(set.id, 'adultCount', 1)}
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#F36C21] hover:bg-[#E85B0C] text-white shadow-2xs transition-colors cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                        </div>

                        {/* Trẻ em */}
                        <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-[#E8DED5] shadow-2xs">
                          <span className="text-[11px] font-semibold text-[#1F2937] pr-0.5">
                            <span className="hidden sm:inline">Trẻ em</span>
                            <span className="sm:hidden">TE</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(set.id, 'childCount', -1)}
                            disabled={q.childCount <= 0}
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#1F2937] hover:text-[#E85B0C] disabled:opacity-30 disabled:cursor-not-allowed border border-slate-200 transition-colors cursor-pointer"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold text-[#1F2937] tabular-nums">
                            {q.childCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(set.id, 'childCount', 1)}
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#F36C21] hover:bg-[#E85B0C] text-white shadow-2xs transition-colors cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </div>

                      {/* Right: [Bỏ chọn] */}
                      <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSetIds((prev) => ({
                              ...prev,
                              [set.id]: false,
                            }));
                            setQuantities((prev) => ({
                              ...prev,
                              [set.id]: { adultCount: 0, childCount: 0 },
                            }));
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-md transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          <span>Bỏ chọn</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                // STATE 7: CHƯA CHỌN (Gọn gàng, kích thước compact)
                return (
                  <div
                    key={set.id}
                    className={`py-2 px-3 sm:px-3.5 rounded-lg border border-[#E8DED5] bg-white hover:border-[#F36C21]/40 transition-all flex flex-col md:flex-row md:items-center justify-between gap-2 shadow-2xs ${
                      !set.isSelling ? 'opacity-60 bg-slate-50' : ''
                    }`}
                  >
                    {/* Left: Set Name & Badge */}
                    <div className="flex items-center gap-2 min-w-[190px]">
                      <span className="text-xs font-bold uppercase text-[#1F2937] tracking-tight">
                        {set.name}
                      </span>
                      {set.badge && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {set.badge}
                        </span>
                      )}
                    </div>

                    {/* Middle: Prices */}
                    <div className="flex items-center gap-2 text-xs shrink-0">
                      <span className="font-extrabold text-[#E85B0C] tabular-nums">
                        {formatVND(set.adultPrice)}
                        <span className="text-[10px] font-normal text-[#6B7280]"> / người lớn</span>
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="font-semibold text-[#4B5563] tabular-nums">
                        {set.childPrice > 0 ? (
                          <>
                            {formatVND(set.childPrice)}
                            <span className="text-[10px] font-normal text-[#6B7280]"> / trẻ em</span>
                          </>
                        ) : (
                          <span className="text-[#6B7280] font-normal text-[10px]">Theo quy định trẻ em</span>
                        )}
                      </span>
                    </div>

                    {/* Right: [Chọn] */}
                    <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                      {!set.isSelling ? (
                        <span className="px-2.5 py-1 text-[11px] font-medium text-slate-400 bg-slate-100 rounded-md border border-slate-200 cursor-not-allowed">
                          Ngừng bán
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleSelectSet(set)}
                          className="px-3.5 py-1 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-md shadow-2xs transition-colors cursor-pointer"
                        >
                          Chọn
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Summary Column (Section 6: Tóm tắt đơn tự động) */}
        <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-5 sticky top-20">
          <h2 className="text-base font-extrabold text-[#1F2937] border-b border-[#E8DED5] pb-3">
            Tóm tắt đơn
          </h2>

          <div className="space-y-2 pb-3 border-b border-[#E8DED5] text-xs">
            <div className="flex justify-between items-center">
              <span className="text-[#6B7280]">Chi nhánh</span>
              <span className="font-semibold text-[#1F2937]">
                {selectedBranch.replace('Chi nhánh ', '')}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#6B7280]">Bàn / Khách</span>
              <span className="font-semibold text-[#1F2937]">
                {currentTable?.code} · {totalGuests} khách
              </span>
            </div>
          </div>

          {/* Breakdown per set exactly matching Section 6 */}
          {orderSummaryItems.length === 0 ? (
            <div className="py-8 text-center text-[#6B7280] space-y-1">
              <AlertCircle className="w-6 h-6 mx-auto text-slate-300" />
              <p className="text-xs">Chưa chọn số lượng suất ăn</p>
            </div>
          ) : (
            <div className="space-y-3">
              {orderSummaryItems.map((item) => (
                <div
                  key={item.set.id}
                  className="space-y-1.5 p-3 rounded-xl bg-[#FFF9F3] border border-[#E8DED5]"
                >
                  <p className="text-xs font-bold text-[#1F2937] uppercase tracking-tight">
                    {item.set.name}
                  </p>
                  {item.adultCount > 0 && (
                    <div className="flex justify-between text-xs text-[#4B5563]">
                      <span>Người lớn × {item.adultCount}</span>
                      <span className="font-bold text-[#1F2937] tabular-nums">
                        {formatVND(item.adultSubtotal)}
                      </span>
                    </div>
                  )}
                  {item.childCount > 0 && (
                    <div className="flex justify-between text-xs text-[#4B5563]">
                      <span>Trẻ em × {item.childCount}</span>
                      <span className="font-bold text-[#1F2937] tabular-nums">
                        {formatVND(item.childSubtotal)}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Real-time Subtotal */}
          <div className="pt-4 border-t border-[#E8DED5] space-y-1.5">
            <div className="flex justify-between items-baseline">
              <span className="text-sm font-semibold text-[#1F2937]">Tạm tính</span>
              <span className="text-2xl font-extrabold text-[#E85B0C] tabular-nums">
                {formatVND(totalCalculated)}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px] text-[#4B5563] pt-1">
              <span>Mức phạt thức ăn thừa áp dụng:</span>
              <span className="font-bold text-[#E85B0C] tabular-nums">
                {formatWastePenalty()}
              </span>
            </div>
            <p className="text-[11px] text-[#6B7280]">
              * Tạm tính chưa bao gồm phụ phí thức ăn thừa ({formatWastePenalty()}) & VAT (tính khi thanh toán).
            </p>
          </div>

          {isOverCapacity && currentTable && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Vượt sức chứa bàn {currentTable.code} ({totalGuests}/{currentTable.capacity} chỗ). Hệ thống sẽ yêu cầu xác nhận trước khi tạo đơn.
              </span>
            </div>
          )}

          {orderError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{orderError}</span>
            </div>
          )}

          {/* Place Order CTA Button */}
          <button
            type="button"
            onClick={handlePlaceOrder}
            disabled={totalCalculated === 0 || !currentTable || isSubmitting}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-[#F36C21] hover:bg-[#E85B0C] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>
              {isSubmitting ? 'Đang tạo đơn...' : `Gọi món (${totalGuests} suất)`}
            </span>
          </button>
        </div>
      </div>

      {/* Modal xác nhận vượt sức chứa */}
      {showOverCapacityConfirm && currentTable && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-[#E8DED5] space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#1F2937]">
                  Cảnh báo vượt sức chứa bàn
                </h3>
                <p className="text-xs text-[#4B5563] mt-1 leading-relaxed">
                  Tổng số khách đang chọn là <strong className="text-amber-800">{totalGuests} khách</strong>, vượt quá sức chứa tiêu chuẩn của bàn{' '}
                  <strong>{currentTable.code}</strong> ({currentTable.capacity} chỗ). Bạn có chắc chắn muốn tiếp tục tạo đơn (cờ cảnh báo vượt sức chứa sẽ được ghi nhận)?
                </p>
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowOverCapacityConfirm(false)}
                className="flex-1 py-2.5 px-4 border border-[#E8DED5] hover:bg-slate-50 text-[#4B5563] text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Chọn bàn khác / Hủy
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={submitOrder}
                className="flex-1 py-2.5 px-4 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {isSubmitting ? 'Đang tạo đơn...' : 'Xác nhận tạo đơn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
