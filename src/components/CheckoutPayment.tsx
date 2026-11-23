import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Banknote,
  Smartphone,
  CreditCard,
  Check,
  Scale,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PaymentMethod } from '../types';

export const CheckoutPayment: React.FC = () => {
  const {
    orders,
    currentOrderId,
    selectedTableId,
    setActiveView,
    updateOrderWaste,
    checkoutOrder,
    formatVND,
    formatWastePenalty,
  } = useApp();

  const activeOrder = useMemo(() => {
    return (
      orders.find((o) => o.id === currentOrderId) ||
      orders.find((o) => o.tableId === selectedTableId && o.status === 'serving') ||
      orders[0]
    );
  }, [orders, currentOrderId, selectedTableId]);

  const [wasteInput, setWasteInput] = useState<string>(
    activeOrder?.wasteGrams !== undefined ? String(activeOrder.wasteGrams) : '0'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    activeOrder?.paymentMethod || 'cash'
  );
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const orderPenaltyAmount = activeOrder?.wastePenaltyAmount ?? 100000;
  const orderUnitGrams = activeOrder?.wasteUnitGrams ?? 100;
  const appliedPenaltyText = formatWastePenalty(orderPenaltyAmount, orderUnitGrams);

  const parsedWaste = Math.max(0, Number(wasteInput) || 0);
  const wasteSurcharge = Math.round((parsedWaste / orderUnitGrams) * orderPenaltyAmount);
  const subtotalSets = activeOrder?.subtotalSets ?? 0;
  const vatBase = subtotalSets + wasteSurcharge;
  const vatAmount = Math.round(vatBase * 0.08);
  const finalTotal = vatBase + vatAmount;

  const handleWasteChange = (val: string) => {
    setWasteInput(val);
    setCheckoutError(null);
    const num = Math.max(0, Number(val) || 0);
    if (activeOrder) {
      updateOrderWaste(activeOrder.id, num);
    }
  };

  const handleConfirmCheckout = async () => {
    if (!activeOrder || isSubmitting) return;
    setCheckoutError(null);
    setIsSubmitting(true);
    try {
      await checkoutOrder(activeOrder.id, paymentMethod, parsedWaste);
      setActiveView('payment-success');
    } catch (err: any) {
      setCheckoutError(
        err?.message || 'Thanh toán thất bại. Vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!activeOrder) {
    return (
      <div className="p-8 text-center text-[#6B7280]">
        Không tìm thấy đơn hàng cần thanh toán.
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
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1F2937] tracking-tight">
            Thanh toán bàn {activeOrder.tableCode}
          </h1>
          <p className="text-xs text-[#6B7280] mt-1">
            Kiểm tra chi tiết đơn hàng, phụ phí thức ăn thừa và xác nhận phương thức thu tiền
          </p>
        </div>
        <button
          onClick={() => setActiveView('order-detail')}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#4B5563] hover:text-[#1F2937] bg-white px-3.5 py-2 rounded-xl border border-[#E8DED5] shadow-2xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#F36C21]" />
          <span>Trở lại đơn</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Order Items, Waste Surcharge, Payment Method */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Order Items Table */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-4">
            {/* Meta Header */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-3 border-b border-[#E8DED5] text-xs">
              <div>
                <span className="text-[#6B7280] block">Đơn / Bàn</span>
                <span className="font-bold text-[#1F2937]">
                  {activeOrder.orderCode} / {activeOrder.tableCode}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">Số khách</span>
                <span className="font-bold text-[#1F2937]">
                  {activeOrder.guests} khách
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">Check-in</span>
                <span className="font-semibold text-[#1F2937]">
                  {activeOrder.checkInTime}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">Check-out</span>
                <span className="font-semibold text-[#1F2937]">
                  {activeOrder.checkOutTime ||
                    new Date().toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                </span>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E8DED5] text-xs font-bold text-[#6B7280]">
                    <th className="py-2.5 px-3">Set / Nhóm giá</th>
                    <th className="py-2.5 px-3 text-center">SL</th>
                    <th className="py-2.5 px-3 text-right">Đơn giá</th>
                    <th className="py-2.5 px-3 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DED5]/60 text-xs">
                  {activeOrder.items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FFF9F3]/60 transition-colors">
                      <td className="py-3 px-3 font-semibold text-[#1F2937]">
                        {item.label}
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums text-[#4B5563]">
                        {item.quantity}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#6B7280]">
                        {formatVND(item.unitPrice)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-[#1F2937]">
                        {formatVND(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Card 2: Phụ phí thức ăn thừa */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#F36C21]" />
                <h2 className="text-base font-extrabold text-[#1F2937]">Phụ phí thức ăn thừa</h2>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20 tabular-nums">
                Mức phạt: {appliedPenaltyText}
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#4B5563] mb-1.5">
                Khối lượng thức ăn thừa (gam)
              </label>
              <input
                type="number"
                min={0}
                step={10}
                value={wasteInput}
                onChange={(e) => handleWasteChange(e.target.value)}
                className="w-48 h-10 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white"
              />
            </div>
          </div>

          {/* Card 3: Phương thức thanh toán */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-3">
            <h2 className="text-base font-extrabold text-[#1F2937]">
              Phương thức thanh toán
            </h2>

            <div className="flex flex-wrap gap-3 pt-1">
              {/* Tiền mặt */}
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  paymentMethod === 'cash'
                    ? 'bg-[#F36C21] text-white shadow-xs'
                    : 'bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#4B5563] border border-[#E8DED5]'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>Tiền mặt</span>
              </button>

              {/* Chuyển khoản */}
              <button
                type="button"
                onClick={() => setPaymentMethod('transfer')}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  paymentMethod === 'transfer'
                    ? 'bg-[#F36C21] text-white shadow-xs'
                    : 'bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#4B5563] border border-[#E8DED5]'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>Chuyển khoản (QR)</span>
              </button>

              {/* Thẻ */}
              <button
                type="button"
                onClick={() => setPaymentMethod('pos')}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  paymentMethod === 'pos'
                    ? 'bg-[#F36C21] text-white shadow-xs'
                    : 'bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#4B5563] border border-[#E8DED5]'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Thẻ POS</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Tổng thanh toán */}
        <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-5 sticky top-20">
          <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wider">
            Tổng thanh toán
          </p>

          <h2 className="text-2xl font-extrabold text-[#1F2937]">
            Bàn {activeOrder.tableCode}
          </h2>

          <div className="space-y-2 text-xs text-[#4B5563] pb-4 border-b border-[#E8DED5]">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Mã đơn</span>
              <span className="font-semibold text-[#1F2937]">{activeOrder.orderCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Số khách / Sức chứa</span>
              <span className="font-semibold text-[#1F2937] flex items-center gap-1.5">
                <span>
                  {activeOrder.guests} khách / {activeOrder.tableCapacity} chỗ
                </span>
                {(activeOrder.overCapacityWarning ||
                  activeOrder.guests > activeOrder.tableCapacity) && (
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

          {/* Pricing Breakdown */}
          <div className="space-y-2.5 text-xs text-[#4B5563]">
            <div className="flex justify-between">
              <span>Tiền set</span>
              <span className="font-bold text-[#1F2937] tabular-nums">
                {formatVND(subtotalSets)}
              </span>
            </div>

            <div className="flex justify-between">
              <span>
                Phụ phí · {parsedWaste}g ({appliedPenaltyText})
              </span>
              <span className="font-bold text-[#E85B0C] tabular-nums">
                {formatVND(wasteSurcharge)}
              </span>
            </div>

            <div className="flex justify-between">
              <span>Cơ sở tính VAT</span>
              <span className="font-semibold text-[#1F2937] tabular-nums">
                {formatVND(vatBase)}
              </span>
            </div>

            <div className="flex justify-between">
              <span>VAT 8%</span>
              <span className="font-semibold text-[#1F2937] tabular-nums">
                {formatVND(vatAmount)}
              </span>
            </div>
          </div>

          {/* Grand Total */}
          <div className="pt-4 border-t border-[#E8DED5] space-y-1">
            <span className="text-xs font-bold text-[#6B7280] uppercase">TỔNG THANH TOÁN</span>
            <p className="text-3xl font-extrabold text-[#E85B0C] tracking-tight tabular-nums">
              {formatVND(finalTotal)}
            </p>
          </div>

          {checkoutError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{checkoutError}</span>
            </div>
          )}

          {/* Confirm Button */}
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirmCheckout}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{isSubmitting ? 'Đang xử lý...' : 'Xác nhận thanh toán'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
