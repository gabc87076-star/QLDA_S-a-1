import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Search,
  Plus,
  Minus,
  Check,
  CreditCard,
  Receipt,
  Soup,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ComboSet } from '../types';

export const OrderDetailAddOn: React.FC = () => {
  const {
    tables,
    orders,
    sets,
    selectedTableId,
    currentOrderId,
    setActiveView,
    addItemsToOrder,
    formatVND,
    formatWastePenalty,
  } = useApp();

  // Find table & active order
  const activeOrder = useMemo(() => {
    return (
      orders.find((o) => o.id === currentOrderId) ||
      orders.find((o) => o.tableId === selectedTableId && o.status === 'serving') ||
      orders[0]
    );
  }, [orders, currentOrderId, selectedTableId]);

  const activeTable = useMemo(() => {
    return (
      tables.find((t) => t.id === activeOrder?.tableId) ||
      tables.find((t) => t.code === 'A06') ||
      tables[0]
    );
  }, [tables, activeOrder]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('Tất cả');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Group active order items by set name according to Section 10
  const groupedOrderSets = useMemo(() => {
    if (!activeOrder?.items) return [];
    const map: Record<string, {
      setName: string;
      setId: string;
      snapshot?: ComboSet;
      adultItem?: typeof activeOrder.items[0];
      childItem?: typeof activeOrder.items[0];
      total: number;
    }> = {};

    activeOrder.items.forEach((it) => {
      const key = it.setName || it.label.split(' · ')[0];
      if (!map[key]) {
        map[key] = {
          setName: key,
          setId: it.setId,
          snapshot: it.setSnapshot || activeOrder.setSnapshots?.[it.setId],
          total: 0,
        };
      }
      if (it.target === 'adult') {
        map[key].adultItem = it;
      } else {
        map[key].childItem = it;
      }
      map[key].total += it.total;
    });

    return Object.values(map);
  }, [activeOrder]);

  // Add-on counters state: initialize EVERY set counter strictly to 0
  const [addCounters, setAddCounters] = useState<
    Record<string, { adultCount: number; childCount: number }>
  >(() => {
    const init: Record<string, { adultCount: number; childCount: number }> = {};
    sets.forEach((s) => {
      init[s.id] = { adultCount: 0, childCount: 0 };
    });
    return init;
  });

  const handleDelta = (
    setId: string,
    field: 'adultCount' | 'childCount',
    delta: number
  ) => {
    setAddCounters((prev) => {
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

  // Filter sets for the Add-on section (Only sets with status "Đang bán" per Section 17)
  const filteredSets = useMemo(() => {
    return sets.filter((s) => {
      if (!s.isSelling) return false;
      const matchSearch =
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchType = selectedType === 'Tất cả' || s.type === selectedType;
      return matchSearch && matchType;
    });
  }, [sets, searchQuery, selectedType]);

  // Calculate pending add-on total (only for selling sets)
  const pendingAddOnTotal = useMemo(() => {
    let sum = 0;
    sets.forEach((s) => {
      if (!s.isSelling) return;
      const c = addCounters[s.id];
      if (c) {
        sum += c.adultCount * s.adultPrice + c.childCount * s.childPrice;
      }
    });
    return sum;
  }, [sets, addCounters]);

  const handleConfirmAddOns = async (): Promise<boolean> => {
    if (!activeOrder || isSubmitting) return false;
    const itemsToAdd: { set: ComboSet; adultCount: number; childCount: number }[] = [];
    sets.forEach((s) => {
      if (!s.isSelling) return;
      const c = addCounters[s.id];
      if (c && (c.adultCount > 0 || c.childCount > 0)) {
        itemsToAdd.push({
          set: s,
          adultCount: c.adultCount,
          childCount: c.childCount,
        });
      }
    });

    if (itemsToAdd.length === 0) {
      setActionError('Vui lòng chọn số lượng món cần gọi thêm.');
      return false;
    }

    setActionError(null);
    setIsSubmitting(true);
    try {
      await addItemsToOrder(activeOrder.id, itemsToAdd);
      // Reset add counters
      const reset: Record<string, { adultCount: number; childCount: number }> = {};
      sets.forEach((s) => {
        reset[s.id] = { adultCount: 0, childCount: 0 };
      });
      setAddCounters(reset);
      return true;
    } catch (err: any) {
      setActionError(err?.message || 'Không thể gọi thêm món. Vui lòng thử lại.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProceedToPayment = async () => {
    if (isSubmitting) return;
    // If there are pending add-ons that user selected, apply & persist them before proceeding
    if (pendingAddOnTotal > 0 && activeOrder) {
      const ok = await handleConfirmAddOns();
      if (!ok) return;
    }
    setActiveView('checkout');
  };

  if (!activeOrder) {
    return (
      <div className="p-8 text-center text-[#6B7280]">
        Không tìm thấy đơn hàng.
        <button
          onClick={() => setActiveView('tables')}
          className="ml-3 text-[#E85B0C] underline cursor-pointer font-bold"
        >
          Quay lại sơ đồ bàn
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header Row with Back Button */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setActiveView('tables')}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#4B5563] hover:text-[#1F2937] bg-white px-3.5 py-2 rounded-xl border border-[#E8DED5] shadow-2xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#F36C21]" />
          <span>Về sơ đồ bàn</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Current Ordered Items Table + Gọi thêm */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Set ăn đã gọi */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#1F2937]">Set ăn đang phục vụ</h2>
                <p className="text-xs text-[#6B7280]">Chi tiết số suất người lớn và trẻ em theo từng gói buffet</p>
              </div>
              <span className="text-xs font-bold text-[#E85B0C] bg-[#FFF1E7] border border-[#F36C21]/20 px-3 py-1 rounded-full">
                {activeOrder.guests} khách
              </span>
            </div>

            <div className="space-y-3">
              {groupedOrderSets.map((grp, idx) => {
                return (
                  <div key={idx} className="p-4 rounded-xl border border-[#E8DED5] bg-[#FFF9F3]/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-[#1F2937]">{grp.setName}</span>
                      <span className="font-extrabold text-sm text-[#E85B0C] tabular-nums">
                        {formatVND(grp.total)}
                      </span>
                    </div>

                    <div className="divide-y divide-[#E8DED5]/60 text-xs">
                      {grp.adultItem && (
                        <div className="py-1.5 flex justify-between text-[#4B5563]">
                          <span>Người lớn × {grp.adultItem.quantity} <span className="text-[#6B7280]">({formatVND(grp.adultItem.unitPrice)}/suất)</span></span>
                          <span className="font-bold text-[#1F2937] tabular-nums">{formatVND(grp.adultItem.total)}</span>
                        </div>
                      )}
                      {grp.childItem && (
                        <div className="py-1.5 flex justify-between text-[#4B5563]">
                          <span>Trẻ em × {grp.childItem.quantity} <span className="text-[#6B7280]">({formatVND(grp.childItem.unitPrice)}/suất)</span></span>
                          <span className="font-bold text-[#1F2937] tabular-nums">{formatVND(grp.childItem.total)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#E8DED5] flex justify-between items-baseline">
              <span className="text-xs font-semibold text-[#6B7280]">Tạm tính các set</span>
              <span className="text-xl font-extrabold text-[#E85B0C] tabular-nums">
                {formatVND(activeOrder.subtotalSets)}
              </span>
            </div>
          </div>

          {/* Card 2: Gọi thêm */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-5">
            <h2 className="text-base font-extrabold text-[#1F2937]">Gọi thêm</h2>

            {/* Search and Category Filter Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label className="block text-xs font-bold text-[#1F2937] mb-1">
                  Tìm set
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Nhập tên set..."
                    className="w-full h-10 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs text-[#1F2937] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white"
                  />
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-bold text-[#1F2937] mb-1">
                  Loại
                </label>
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E8DED5] rounded-xl text-xs bg-white text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                >
                  <option value="Tất cả">Tất cả</option>
                  <option value="Lẩu">Lẩu</option>
                  <option value="Nướng">Nướng</option>
                  <option value="Kết hợp">Kết hợp</option>
                </select>
              </div>
            </div>

            {/* List of Add-on Set Items */}
            <div className="space-y-4">
              {filteredSets.map((s) => {
                const c = addCounters[s.id] || { adultCount: 0, childCount: 0 };
                const isItemActive = c.adultCount > 0 || c.childCount > 0;

                return (
                  <div
                    key={s.id}
                    className={`p-5 rounded-xl border transition-all ${
                      !s.isSelling
                        ? 'opacity-60 bg-slate-50 border-[#E8DED5]'
                        : isItemActive
                        ? 'border-[#F36C21] bg-[#FFF1E7]/30 shadow-xs'
                        : 'border-[#E8DED5] bg-white hover:border-[#F36C21]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-extrabold text-[#1F2937]">{s.name}</h3>
                          {s.isSelling ? (
                            <span className="text-[10px] font-bold text-[#E85B0C] bg-[#FFF1E7] px-2 py-0.5 rounded-full border border-[#F36C21]/20">
                              Đang bán
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                              ○ Ngừng bán
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          {s.type}
                        </p>
                      </div>
                    </div>

                    {/* Counters */}
                    {s.isSelling && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                        {/* Adult */}
                        <div>
                          <span className="block text-xs text-[#4B5563] font-medium mb-1.5">
                            Người lớn · {formatVND(s.adultPrice)} / suất
                          </span>
                          <div className="flex items-center justify-between border border-[#E8DED5] rounded-xl px-3 py-1.5 bg-[#FFF9F3]">
                            <button
                              type="button"
                              onClick={() => handleDelta(s.id, 'adultCount', -1)}
                              className="p-1 text-[#6B7280] hover:text-[#1F2937] rounded cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-extrabold text-sm tabular-nums text-[#1F2937]">
                              {c.adultCount}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDelta(s.id, 'adultCount', 1)}
                              className="p-1 text-[#6B7280] hover:text-[#1F2937] rounded cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Child */}
                        <div>
                          <span className="block text-xs text-[#4B5563] font-medium mb-1.5">
                            Trẻ em · {formatVND(s.childPrice)} / suất
                          </span>
                          <div className="flex items-center justify-between border border-[#E8DED5] rounded-xl px-3 py-1.5 bg-[#FFF9F3]">
                            <button
                              type="button"
                              onClick={() => handleDelta(s.id, 'childCount', -1)}
                              className="p-1 text-[#6B7280] hover:text-[#1F2937] rounded cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-extrabold text-sm tabular-nums text-[#1F2937]">
                              {c.childCount}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDelta(s.id, 'childCount', 1)}
                              className="p-1 text-[#6B7280] hover:text-[#1F2937] rounded cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Error Banner */}
            {actionError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
                {actionError}
              </div>
            )}

            {/* Confirm Add-ons Button */}
            <div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmAddOns}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isSubmitting ? 'Đang cập nhật...' : 'Xác nhận gọi thêm'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary & Checkout Button */}
        <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-5 sticky top-20">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-[#1F2937]">
              Bàn {activeTable?.code}
            </h2>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F36C21]"></span>
              Đang phục vụ
            </span>
          </div>

          <div className="space-y-2 text-xs text-[#4B5563] pb-4 border-b border-[#E8DED5]">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Mã đơn</span>
              <span className="font-semibold text-[#1F2937]">{activeOrder.orderCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Số khách / Sức chứa</span>
              <span className="font-semibold text-[#1F2937] flex items-center gap-1.5">
                <span>
                  {activeOrder.guests} khách / {activeTable?.capacity} chỗ
                </span>
                {(activeOrder.overCapacityWarning ||
                  (activeTable && activeOrder.guests > activeTable.capacity)) && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                    Vượt sức chứa
                  </span>
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Check-in</span>
              <span className="font-semibold text-[#1F2937]">
                {activeOrder.checkInDate} · {activeOrder.checkInTime}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Lễ tân</span>
              <span className="font-semibold text-[#1F2937]">{activeOrder.cashierName}</span>
            </div>
          </div>

          {/* Pending Add-on preview if selected */}
          {pendingAddOnTotal > 0 && (
            <div className="py-2 space-y-1.5 text-xs bg-[#FFF1E7]/60 p-3 rounded-xl border border-[#F36C21]/20">
              <p className="font-bold text-[#E85B0C]">Món chuẩn bị gọi thêm:</p>
              {sets.map((s) => {
                const c = addCounters[s.id];
                if (!c || (c.adultCount === 0 && c.childCount === 0)) return null;
                return (
                  <div key={s.id} className="text-[#4B5563]">
                    {c.adultCount > 0 && (
                      <div className="flex justify-between">
                        <span>{s.name} · Người lớn × {c.adultCount}</span>
                        <span className="font-bold text-[#1F2937] tabular-nums">
                          {formatVND(c.adultCount * s.adultPrice)}
                        </span>
                      </div>
                    )}
                    {c.childCount > 0 && (
                      <div className="flex justify-between">
                        <span>{s.name} · Trẻ em × {c.childCount}</span>
                        <span className="font-bold text-[#1F2937] tabular-nums">
                          {formatVND(c.childCount * s.childPrice)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Calculations */}
          <div className="space-y-2 pt-2 border-t border-[#E8DED5] text-xs">
            <div className="flex justify-between text-[#6B7280]">
              <span>Tạm tính</span>
              <span className="font-semibold text-[#1F2937] tabular-nums">
                {formatVND(activeOrder.subtotalSets)}
              </span>
            </div>

            {pendingAddOnTotal > 0 && (
              <div className="flex justify-between text-[#6B7280]">
                <span>Gọi thêm</span>
                <span className="font-bold text-[#E85B0C] tabular-nums">
                  {formatVND(pendingAddOnTotal)}
                </span>
              </div>
            )}

            <div className="flex justify-between items-baseline pt-2 border-t border-[#E8DED5]">
              <span className="text-xs font-bold text-[#1F2937]">Tạm tính</span>
              <span className="text-2xl font-extrabold text-[#E85B0C] tabular-nums">
                {formatVND(activeOrder.subtotalSets + pendingAddOnTotal)}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px] text-[#4B5563]">
              <span>Mức phạt thức ăn thừa áp dụng:</span>
              <span className="font-bold text-[#E85B0C] tabular-nums">
                {formatWastePenalty(
                  activeOrder.wastePenaltyAmount ?? 100000,
                  activeOrder.wasteUnitGrams ?? 100
                )}
              </span>
            </div>
            <p className="text-[11px] text-[#6B7280]">
              * Chưa bao gồm phụ phí thức ăn thừa ({formatWastePenalty(
                activeOrder.wastePenaltyAmount ?? 100000,
                activeOrder.wasteUnitGrams ?? 100
              )}) và VAT (tính khi thanh toán).
            </p>
          </div>

          {/* Primary Button */}
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleProceedToPayment}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Xác nhận thanh toán</span>
          </button>
        </div>
      </div>

    </div>
  );
};
