import React, { useMemo } from 'react';
import {
  Check,
  Printer,
  RotateCcw,
  Soup,
  ArrowLeft,
  CheckCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getBranchInfo } from '../data/mockData';

export const PaymentSuccess: React.FC = () => {
  const {
    orders,
    tables,
    branches,
    currentOrderId,
    inspectedInvoice,
    setActiveView,
    formatVND,
    formatWastePenalty,
  } = useApp();

  const paidOrder = useMemo(() => {
    const fromOrders = orders.find((o) => o.id === currentOrderId);
    if (fromOrders) return fromOrders;
    if (inspectedInvoice && (!currentOrderId || inspectedInvoice.id === currentOrderId)) {
      return inspectedInvoice;
    }
    return (
      inspectedInvoice ||
      orders.find((o) => o.status === 'paid') ||
      orders[0]
    );
  }, [orders, currentOrderId, inspectedInvoice]);

  const invoiceBranchInfo = useMemo(() => {
    const matchedTable = tables.find((t) => t.id === paidOrder?.tableId);
    return getBranchInfo(paidOrder?.branch || matchedTable?.branch, branches);
  }, [paidOrder, tables, branches]);

  const appliedPenaltyText = formatWastePenalty(
    paidOrder?.wastePenaltyAmount ?? 100000,
    paidOrder?.wasteUnitGrams ?? 100
  );

  const handlePrint = () => {
    window.print();
  };

  const paymentMethodLabel = {
    cash: 'Tiền mặt',
    transfer: 'Chuyển khoản',
    pos: 'Thẻ POS',
  }[paidOrder?.paymentMethod || 'cash'];

  if (!paidOrder) {
    return (
      <div className="p-8 text-center text-[#6B7280] space-y-3">
        <p>Không tìm thấy thông tin hóa đơn.</p>
        <div className="flex justify-center gap-3">
          <button
            onClick={() => setActiveView('revenue')}
            className="px-4 py-2 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            Quay về Báo cáo
          </button>
          <button
            onClick={() => setActiveView('tables')}
            className="px-4 py-2 bg-white border border-[#E8DED5] text-xs font-bold text-[#1F2937] rounded-xl cursor-pointer"
          >
            Về sơ đồ bàn
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Title & Back to Report */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1F2937] tracking-tight">
            Chi tiết hóa đơn thanh toán
          </h1>
          <p className="text-xs text-[#6B7280] mt-1">
            Giao dịch đã được ghi nhận vào doanh thu ca làm việc. Hóa đơn sẵn sàng để in cho khách hàng.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveView('revenue')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-[#E8DED5] text-xs font-bold text-[#1F2937] rounded-xl shadow-2xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-[#F36C21]" />
          <span>Quay về Báo cáo</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Center Column: Official Bill Receipt */}
        <div
          id="printable-receipt"
          className="lg:col-span-8 bg-white p-8 md:p-10 rounded-2xl border border-[#E8DED5] shadow-xs space-y-6"
        >
          {/* Header Brand */}
          <div className="text-center space-y-1">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FFF1E7] text-[#F36C21] border border-[#F36C21]/20 flex items-center justify-center mb-2 shadow-2xs">
              <Soup className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#F36C21]">
              Lẩu Phan
            </h2>
            <p className="text-sm text-[#1F2937] font-bold">
              {invoiceBranchInfo.fullName}
            </p>
            <p className="text-xs text-[#4B5563]">
              Địa chỉ: {invoiceBranchInfo.address}
            </p>
          </div>

          <div className="text-center pt-2">
            <h3 className="text-base font-extrabold text-[#1F2937] tracking-wide">
              HÓA ĐƠN THANH TOÁN
            </h3>
            <span className="inline-block mt-2 px-3 py-1 rounded-full text-xs font-bold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20">
              Đã thanh toán · {paymentMethodLabel}
            </span>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 print:grid-cols-1 gap-y-2 print:gap-y-1 gap-x-6 text-xs border-y border-[#E8DED5] py-4 print:py-2">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Hóa đơn</span>
              <span className="font-bold text-[#1F2937]">{paidOrder.invoiceCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Ngày</span>
              <span className="font-semibold text-[#1F2937]">{paidOrder.checkInDate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Đơn</span>
              <span className="font-semibold text-[#1F2937]">{paidOrder.orderCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Check-in</span>
              <span className="font-semibold text-[#1F2937]">{paidOrder.checkInTime}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Bàn / Số khách</span>
              <span className="font-bold text-[#1F2937]">
                {paidOrder.tableCode} / {paidOrder.guests} khách
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Check-out</span>
              <span className="font-semibold text-[#1F2937]">{paidOrder.checkOutTime || '—'}</span>
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FFF9F3] text-[#6B7280] font-bold border-b border-[#E8DED5]">
                  <th className="py-2.5 px-3 print:py-1 print:px-1">Set / Nhóm giá</th>
                  <th className="py-2.5 px-3 print:py-1 print:px-1 text-center">SL</th>
                  <th className="py-2.5 px-3 print:py-1 print:px-1 text-right">Đơn giá</th>
                  <th className="py-2.5 px-3 print:py-1 print:px-1 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DED5]/60">
                {paidOrder.items.map((item) => (
                  <tr key={item.id}>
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

                {/* Waste Surcharge row if any */}
                {paidOrder.wasteSurcharge > 0 && (
                  <tr className="bg-[#FFF1E7]/50">
                    <td className="py-2.5 px-3 font-medium text-[#E85B0C]">
                      Phụ phí thức ăn thừa ({paidOrder.wasteGrams}g · {appliedPenaltyText})
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums text-[#E85B0C]">1</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#E85B0C]">
                      {formatVND(paidOrder.wasteSurcharge)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#E85B0C]">
                      {formatVND(paidOrder.wasteSurcharge)}
                    </td>
                  </tr>
                )}

                {/* VAT 8% */}
                <tr>
                  <td colSpan={3} className="py-2.5 px-3 text-right text-[#6B7280] font-medium">
                    VAT 8%
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#1F2937]">
                    {formatVND(paidOrder.vatAmount)}
                  </td>
                </tr>

                {/* Grand Total */}
                <tr className="border-t-2 border-[#E8DED5] font-bold text-sm bg-[#FFF9F3]/80">
                  <td colSpan={3} className="py-3 px-3 print:py-1.5 print:px-1 text-right text-[#1F2937] receipt-total">
                    Tổng cộng:
                  </td>
                  <td className="py-3 px-3 print:py-1.5 print:px-1 text-right tabular-nums text-xl font-extrabold text-[#E85B0C] receipt-total">
                    {formatVND(paidOrder.totalAmount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-center text-[11px] text-[#6B7280] italic pt-2">
            Cảm ơn Quý khách & Hẹn gặp lại tại Lẩu Phan!
          </p>
        </div>

        {/* Right Status Card */}
        <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-6 no-print sticky top-20">
          {/* Big Orange Check Circle */}
          <div className="w-12 h-12 rounded-2xl bg-[#FFF1E7] border border-[#F36C21]/20 flex items-center justify-center text-[#F36C21] shadow-2xs">
            <Check className="w-6 h-6 stroke-[3]" />
          </div>

          <div>
            <h2 className="text-2xl font-extrabold text-[#1F2937] tabular-nums">
              Đã thu {formatVND(paidOrder.totalAmount)}
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              {paymentMethodLabel} · {paidOrder.invoiceCode} · {paidOrder.checkOutTime || '—'}
            </p>
          </div>

          <div className="space-y-3 text-xs text-[#4B5563] pb-4 border-b border-[#E8DED5]">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Trạng thái đơn</span>
              <span className="font-bold text-[#E85B0C]">Đã hoàn tất</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Trạng thái bàn {paidOrder.tableCode}</span>
              <span className="font-semibold text-[#4B5563]">Trống (Sẵn sàng)</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-3 bg-white hover:bg-slate-50 border border-[#E8DED5] text-[#1F2937] text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#F36C21]" />
                <span>In hóa đơn</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 border border-[#E8DED5] hover:bg-slate-50 text-[#4B5563] text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>In lại</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
