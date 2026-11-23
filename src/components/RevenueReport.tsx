import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Eye,
  ChevronDown,
  ChevronUp,
  X,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  SlidersHorizontal,
  Trophy,
  History,
  BarChart3,
  RefreshCw,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useApp } from '../context/AppContext';
import { normalizeBranchName, getBranchInfo } from '../data/mockData';
import {
  Order,
  RevenueReportData,
  ShiftId,
  ShiftConfig,
  AuditLogEntry,
} from '../types';

type ReportPeriod = 'day' | 'week' | 'month';
type ReportTab = 'revenue' | 'history';

function formatDateVN(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  if (parts.length === 2) {
    return `${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}

function getLocalISODate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOffsetISODate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getLocalISODate(d);
}

function getOffsetYearMonth(monthsOffset: number): string {
  const d = new Date();
  const target = new Date(d.getFullYear(), d.getMonth() + monthsOffset, 1);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(
    2,
    '0'
  )}`;
}

export const RevenueReport: React.FC = () => {
  const {
    currentUser,
    selectedBranch,
    branches,
    shifts,
    orders,
    fetchRevenueReport,
    fetchAuditHistory,
    updateShiftsConfig,
    formatVND,
    formatWastePenalty,
    setCurrentOrderId,
    setInspectedInvoice,
    setActiveView,
  } = useApp();

  const isOwner = currentUser?.role === 'owner';
  const isManager = currentUser?.role === 'manager';
  const branchNames = useMemo(() => branches.map((b) => b.name), [branches]);
  const managerBranch = normalizeBranchName(
    currentUser?.branchAssigned || selectedBranch || 'Đào Duy Anh',
    branches
  );

  const todayISO = useMemo(() => getLocalISODate(), []);
  const currentYM = useMemo(() => todayISO.slice(0, 7), [todayISO]);

  const [activeTab, setActiveTab] = useState<ReportTab>('revenue');

  const [scope, setScope] = useState<string>(() => {
    return isManager ? managerBranch : 'Tất cả chi nhánh';
  });

  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [shiftFilter, setShiftFilter] = useState<ShiftId | 'all'>('all');

  const [selectedDay, setSelectedDay] = useState<string>(() => getLocalISODate());
  const [weekStart, setWeekStart] = useState<string>(() => getOffsetISODate(-6));
  const [weekEnd, setWeekEnd] = useState<string>(() => getLocalISODate());
  const [monthStart, setMonthStart] = useState<string>(() =>
    getOffsetYearMonth(-5)
  );
  const [monthEnd, setMonthEnd] = useState<string>(() =>
    getLocalISODate().slice(0, 7)
  );

  const [showDetails, setShowDetails] = useState<boolean>(false);
  const [methodFilter, setMethodFilter] = useState<
    'all' | 'cash' | 'transfer' | 'pos'
  >('all');

  const [reportData, setReportData] = useState<RevenueReportData | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState<boolean>(true);
  const [reportError, setReportError] = useState<string | null>(null);

  // Shift Config Modal state (Owner only)
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [draftShifts, setDraftShifts] = useState<ShiftConfig[]>(shifts);
  const [shiftModalError, setShiftModalError] = useState<string | null>(null);
  const [isSavingShifts, setIsSavingShifts] = useState(false);

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditFilter, setAuditFilter] = useState<string>('all');
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Sync branch when user role switches
  useEffect(() => {
    if (isManager) {
      setScope(managerBranch);
    } else {
      setScope('Tất cả chi nhánh');
    }
  }, [isManager, managerBranch]);

  const loadReport = useCallback(async () => {
    const from =
      period === 'day'
        ? selectedDay
        : period === 'week'
        ? weekStart
        : monthStart;
    const to =
      period === 'day' ? selectedDay : period === 'week' ? weekEnd : monthEnd;

    setIsLoadingReport(true);
    setReportError(null);

    try {
      const data = await fetchRevenueReport({
        branch: scope,
        period,
        from,
        to,
        shift: shiftFilter,
      });
      setReportData(data);
    } catch (err: any) {
      setReportError(
        err?.message || 'Không thể tải báo cáo doanh thu từ máy chủ.'
      );
    } finally {
      setIsLoadingReport(false);
    }
  }, [
    fetchRevenueReport,
    scope,
    period,
    shiftFilter,
    selectedDay,
    weekStart,
    weekEnd,
    monthStart,
    monthEnd,
  ]);

  useEffect(() => {
    loadReport();
  }, [loadReport, orders]);

  const loadAuditLogs = useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const data = await fetchAuditHistory({ action: auditFilter, limit: 200 });
      setAuditLogs(data.auditLogs || []);
    } catch (err: any) {
      setHistoryError(err?.message || 'Không thể tải nhật ký giao dịch.');
    } finally {
      setIsLoadingHistory(false);
    }
  }, [fetchAuditHistory, auditFilter]);

  useEffect(() => {
    if (activeTab === 'history') {
      loadAuditLogs();
    }
  }, [activeTab, loadAuditLogs]);

  const formattedDateRange = useMemo(() => {
    if (period === 'day') {
      return formatDateVN(selectedDay);
    }
    if (period === 'week') {
      return `${formatDateVN(weekStart)} — ${formatDateVN(weekEnd)}`;
    }
    return `Tháng ${formatDateVN(monthStart)} — Tháng ${formatDateVN(
      monthEnd
    )}`;
  }, [period, selectedDay, weekStart, weekEnd, monthStart, monthEnd]);

  const chartTitle = useMemo(() => {
    if (period === 'month') return 'Doanh thu theo tháng';
    if (period === 'week') return 'Doanh thu theo ngày';
    return 'Doanh thu theo giờ';
  }, [period]);

  const chartData = reportData?.chartData || [];
  const shiftBreakdown = reportData?.shiftBreakdown || [];
  const branchComparison = reportData?.branchComparison || [];
  const allPaidInvoices = reportData?.invoices || [];

  const filteredInvoices = useMemo(() => {
    return allPaidInvoices.filter((inv) => {
      return methodFilter === 'all' || inv.paymentMethod === methodFilter;
    });
  }, [allPaidInvoices, methodFilter]);

  const currentSummary = useMemo(() => {
    const totalRevenue = reportData?.totalRevenue ?? 0;
    const paidInvoicesCount = reportData?.paidInvoicesCount ?? 0;
    const guestsServedCount = reportData?.guestsServedCount ?? 0;
    const wasteSurchargeTotal = reportData?.wasteSurchargeTotal ?? 0;
    const breakdown = reportData?.breakdown ?? {
      setTotal: 0,
      wasteTotal: 0,
      vatTotal: 0,
      cashPercentage: 0,
      cashAmount: 0,
      transferPercentage: 0,
      transferAmount: 0,
      posPercentage: 0,
      posAmount: 0,
    };

    return {
      totalRevenue,
      growthComparison:
        paidInvoicesCount > 0
          ? `Tổng hợp từ ${paidInvoicesCount} hóa đơn đã thanh toán`
          : 'Chưa có hóa đơn thanh toán trong kỳ',
      paidInvoicesCount,
      invoicesNote:
        paidInvoicesCount > 0
          ? 'Đơn hàng đã hoàn tất'
          : 'Chưa có hóa đơn trong kỳ',
      guestsServedCount,
      guestsNote:
        paidInvoicesCount > 0
          ? `Bình quân ${(guestsServedCount / paidInvoicesCount).toFixed(
              1
            )} khách / hóa đơn`
          : 'Bình quân 0 khách / hóa đơn',
      wasteSurchargeTotal,
      breakdown,
    };
  }, [reportData]);

  const maxChartValue = useMemo(() => {
    return Math.max(...chartData.map((d) => d.revenueMillion), 1);
  }, [chartData]);

  const maxBranchRev = useMemo(() => {
    return Math.max(...branchComparison.map((b) => b.totalRevenue), 1);
  }, [branchComparison]);

  const handleInspectInvoice = (order: Order) => {
    setInspectedInvoice(order);
    setCurrentOrderId(order.id);
    setActiveView('payment-success');
  };

  const handleOpenShiftModal = () => {
    setDraftShifts(shifts.map((s) => ({ ...s })));
    setShiftModalError(null);
    setIsShiftModalOpen(true);
  };

  const handleSaveShifts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingShifts) return;
    setShiftModalError(null);
    setIsSavingShifts(true);
    try {
      await updateShiftsConfig(draftShifts);
      setIsShiftModalOpen(false);
      await loadReport();
      setToastMessage({
        type: 'success',
        message: '✓ Đã cập nhật khung giờ ca làm việc.',
      });
      setTimeout(() => setToastMessage(null), 3500);
    } catch (err: any) {
      setShiftModalError(err?.message || 'Không thể lưu cấu hình ca.');
    } finally {
      setIsSavingShifts(false);
    }
  };

  const handleExportReport = async () => {
    if (isExporting) return;
    setIsExporting(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 250));

      const wb = XLSX.utils.book_new();
      const periodMap: Record<ReportPeriod, string> = {
        day: 'Ngày',
        week: 'Tuần',
        month: 'Tháng',
      };
      const periodLabel = periodMap[period];

      const branchSlug =
        scope === 'Tất cả chi nhánh'
          ? 'TatCaChiNhanh'
          : getBranchInfo(scope, branches).id;

      const dateSlug =
        period === 'day'
          ? selectedDay
          : period === 'week'
          ? `${weekStart}_${weekEnd}`
          : `${monthStart}_${monthEnd}`;

      const fileName = `BaoCaoDoanhThu_${branchSlug}_${period}_${dateSlug}.xlsx`;

      const now = new Date();
      const exportTimeStr = `${String(now.getDate()).padStart(2, '0')}/${String(
        now.getMonth() + 1
      ).padStart(2, '0')}/${now.getFullYear()} ${String(
        now.getHours()
      ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      const selectedShiftName =
        shiftFilter === 'all'
          ? 'Tất cả ca'
          : shifts.find((s) => s.id === shiftFilter)?.name || shiftFilter;

      const overviewRows = [
        ['BÁO CÁO DOANH THU LẨU PHAN'],
        [],
        ['Chi nhánh:', scope],
        ['Kỳ báo cáo:', periodLabel],
        ['Ca làm việc:', selectedShiftName],
        ['Khoảng thời gian:', formattedDateRange],
        ['Thời điểm xuất báo cáo:', exportTimeStr],
        [],
        ['CHỈ SỐ TỔNG QUAN (KPI)', 'GIÁ TRỊ'],
        ['Tổng doanh thu (VNĐ)', currentSummary.totalRevenue],
        ['Hóa đơn đã thanh toán', currentSummary.paidInvoicesCount],
        ['Khách đã phục vụ', currentSummary.guestsServedCount],
        ['Phụ phí thức ăn thừa (VNĐ)', currentSummary.wasteSurchargeTotal],
        [],
        ['DOANH THU THEO CA', 'KHUNG GIỜ', 'SỐ HÓA ĐƠN', 'DOANH THU (VNĐ)'],
        ...shiftBreakdown.map((sb) => [
          sb.shiftName,
          sb.timeRange,
          sb.paidInvoicesCount,
          sb.totalRevenue,
        ]),
        [],
        [chartTitle.toUpperCase(), 'DOANH THU (VNĐ)'],
        ...chartData.map((c) => [c.label, c.totalVnd]),
      ];

      const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
      wsOverview['!cols'] = [{ wch: 30 }, { wch: 24 }, { wch: 16 }, { wch: 24 }];
      XLSX.utils.book_append_sheet(wb, wsOverview, 'Tổng quan');

      if (isOwner && branchComparison.length > 0) {
        const branchHeaders = [
          'Hạng',
          'Chi nhánh',
          'Số hóa đơn',
          'Số khách',
          'Doanh thu TB/hóa đơn (VNĐ)',
          'Tổng doanh thu (VNĐ)',
        ];
        const branchRows = branchComparison.map((b) => [
          b.rank,
          b.branchName,
          b.paidInvoicesCount,
          b.guestsServedCount,
          b.averageInvoiceValue,
          b.totalRevenue,
        ]);
        const wsBranches = XLSX.utils.aoa_to_sheet([branchHeaders, ...branchRows]);
        wsBranches['!cols'] = [
          { wch: 8 },
          { wch: 24 },
          { wch: 14 },
          { wch: 12 },
          { wch: 26 },
          { wch: 24 },
        ];
        XLSX.utils.book_append_sheet(wb, wsBranches, 'So sánh chi nhánh');
      }

      const invoiceHeaders = [
        'Mã hóa đơn',
        'Mã đơn',
        'Chi nhánh',
        'Bàn',
        'Số khách',
        'Ngày',
        'Thời gian',
        'Phương thức thanh toán',
        'Tiền Set (VNĐ)',
        'Phụ phí (VNĐ)',
        'VAT (VNĐ)',
        'Tổng tiền (VNĐ)',
      ];

      const invoiceData = filteredInvoices.map((inv) => [
        inv.invoiceCode,
        inv.orderCode,
        inv.branch || scope,
        inv.tableCode,
        inv.guests,
        inv.checkInDate,
        `${inv.checkInTime} — ${inv.checkOutTime || ''}`,
        inv.paymentMethod === 'cash'
          ? 'Tiền mặt'
          : inv.paymentMethod === 'transfer'
          ? 'Chuyển khoản'
          : 'Thẻ POS',
        inv.subtotalSets,
        inv.wasteSurcharge,
        inv.vatAmount,
        inv.totalAmount,
      ]);

      const wsInvoices = XLSX.utils.aoa_to_sheet([
        invoiceHeaders,
        ...invoiceData,
      ]);
      wsInvoices['!cols'] = [
        { wch: 15 },
        { wch: 15 },
        { wch: 24 },
        { wch: 8 },
        { wch: 10 },
        { wch: 12 },
        { wch: 16 },
        { wch: 22 },
        { wch: 16 },
        { wch: 16 },
        { wch: 14 },
        { wch: 16 },
      ];
      XLSX.utils.book_append_sheet(wb, wsInvoices, 'Chi tiết hóa đơn');

      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setToastMessage({
        type: 'success',
        message: '✓ Đã xuất báo cáo doanh thu theo bộ lọc hiện tại.',
      });
      setTimeout(() => {
        setToastMessage(null);
      }, 4000);
    } catch (_err) {
      setToastMessage({
        type: 'error',
        message: 'Không thể xuất báo cáo. Vui lòng thử lại.',
      });
      setTimeout(() => {
        setToastMessage(null);
      }, 4000);
    } finally {
      setIsExporting(false);
    }
  };

  const roleLabels: Record<string, string> = {
    owner: 'Chủ chuỗi',
    manager: 'Quản lý',
    staff: 'Nhân viên',
    anonymous: 'Khách',
  };

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Tiêu đề trang + Sub-view Tabs (Báo cáo doanh thu / Nhật ký giao dịch) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1F2937] tracking-tight">
            {activeTab === 'revenue' ? 'Báo cáo doanh thu' : 'Nhật ký giao dịch'}
          </h1>

          <div className="inline-flex bg-white border border-[#E8DED5] rounded-xl p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveTab('revenue')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'revenue'
                  ? 'bg-[#F36C21] text-white'
                  : 'text-[#4B5563] hover:text-[#1F2937]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Doanh thu</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-[#F36C21] text-white'
                  : 'text-[#4B5563] hover:text-[#1F2937]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Nhật ký giao dịch</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {activeTab === 'revenue' && isOwner && (
            <button
              type="button"
              onClick={handleOpenShiftModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/30 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Cấu hình ca</span>
            </button>
          )}
          {isLoadingReport && activeTab === 'revenue' && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F36C21]" />
              <span>Đang đồng bộ...</span>
            </span>
          )}
        </div>
      </div>

      {activeTab === 'history' ? (
        /* TAB: NHẬT KÝ GIAO DỊCH (AUDIT LOGS - R8) */
        <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#1F2937]">
                Nhật ký hoạt động hệ thống
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {isManager
                  ? `Phạm vi: Chi nhánh ${managerBranch}`
                  : 'Phạm vi: Toàn chuỗi Lẩu Phan'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                className="h-9 px-3 border border-[#E8DED5] rounded-xl text-xs font-semibold bg-white text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
              >
                <option value="all">Tất cả sự kiện</option>
                <option value="auth">Đăng nhập</option>
                <option value="order">Đơn hàng & Thanh toán</option>
                <option value="set">Set ăn & Giá</option>
                <option value="table">Bàn</option>
                <option value="config">Cấu hình (Phạt / Ca)</option>
                <option value="branch">Chi nhánh</option>
              </select>

              <button
                type="button"
                onClick={loadAuditLogs}
                disabled={isLoadingHistory}
                className="h-9 px-3 bg-[#FFF9F3] hover:bg-[#FFF1E7] border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#F36C21] ${
                    isLoadingHistory ? 'animate-spin' : ''
                  }`}
                />
                <span>Làm mới</span>
              </button>
            </div>
          </div>

          {historyError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
              {historyError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FFF9F3] text-[#6B7280] font-bold border-b border-[#E8DED5]">
                  <th className="py-3 px-3">Thời điểm</th>
                  <th className="py-3 px-3">Người dùng</th>
                  <th className="py-3 px-3">Vai trò</th>
                  <th className="py-3 px-3">Hành động</th>
                  <th className="py-3 px-3">Đối tượng</th>
                  <th className="py-3 px-3">Chi nhánh</th>
                  <th className="py-3 px-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DED5]/60">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-[#6B7280] font-medium"
                    >
                      Chưa có bản ghi nhật ký nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-[#FFF9F3]/60 transition-colors"
                    >
                      <td className="py-3 px-3 text-[#6B7280] tabular-nums whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#1F2937]">
                        {log.userName}{' '}
                        <span className="text-[11px] font-normal text-[#6B7280]">
                          ({log.username})
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[#4B5563] text-[11px] font-semibold">
                          {roleLabels[log.role] || log.role}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-bold text-[#E85B0C]">
                        {log.actionLabel}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#1F2937]">
                        {log.targetName}
                      </td>
                      <td className="py-3 px-3 text-[#4B5563]">
                        {log.branch || '—'}
                      </td>
                      <td className="py-3 px-3 text-[#6B7280]">
                        {log.details || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* TAB: BÁO CÁO DOANH THU */
        <>
          {reportError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{reportError}</span>
            </div>
          )}

          {/* KHU VỰC BỘ LỌC */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              {/* Chi nhánh */}
              <div className="lg:col-span-3">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-[#1F2937]">
                    Chi nhánh
                  </label>
                  {isManager && (
                    <span className="text-[10px] text-[#E85B0C] bg-[#FFF1E7] border border-[#F36C21]/20 px-2 py-0.5 rounded font-semibold">
                      Chi nhánh quản lý
                    </span>
                  )}
                </div>
                <div className="relative">
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    disabled={isManager}
                    className={`w-full h-11 px-3.5 pr-8 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] appearance-none focus:outline-none focus:ring-2 focus:ring-[#F36C21] ${
                      isManager
                        ? 'cursor-not-allowed text-[#4B5563]'
                        : 'cursor-pointer'
                    }`}
                  >
                    {!isManager ? (
                      <>
                        <option value="Tất cả chi nhánh">Tất cả chi nhánh</option>
                        {branchNames.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </>
                    ) : (
                      <option value={managerBranch}>{managerBranch}</option>
                    )}
                  </select>
                  {!isManager && (
                    <ChevronDown className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  )}
                </div>
              </div>

              {/* Kỳ báo cáo: Ngày / Tuần / Tháng */}
              <div className="lg:col-span-3">
                <label className="block text-xs font-bold text-[#1F2937] mb-2">
                  Kỳ báo cáo
                </label>
                <div className="flex gap-2">
                  {[
                    { id: 'day', label: 'Ngày' },
                    { id: 'week', label: 'Tuần' },
                    { id: 'month', label: 'Tháng' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPeriod(p.id as ReportPeriod)}
                      className={`flex-1 h-11 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                        period === p.id
                          ? 'bg-[#F36C21] text-white shadow-2xs'
                          : 'bg-[#FFF9F3] hover:bg-[#FFF1E7] text-[#4B5563] border border-[#E8DED5]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ca làm việc (R07) */}
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-[#1F2937] mb-2">
                  Ca làm việc
                </label>
                <div className="relative">
                  <select
                    value={shiftFilter}
                    onChange={(e) =>
                      setShiftFilter(e.target.value as ShiftId | 'all')
                    }
                    className="w-full h-11 px-3 pr-8 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] appearance-none focus:outline-none focus:ring-2 focus:ring-[#F36C21] cursor-pointer"
                  >
                    <option value="all">Tất cả ca</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.startTime}–{s.endTime})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Khoảng thời gian + Nút Xuất báo cáo */}
              <div className="lg:col-span-4">
                <label className="block text-xs font-bold text-[#1F2937] mb-2">
                  Khoảng thời gian
                </label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  {period === 'day' && (
                    <div className="relative flex-1 min-w-[140px]">
                      <input
                        type="date"
                        value={selectedDay}
                        max={todayISO}
                        onChange={(e) => {
                          if (e.target.value) setSelectedDay(e.target.value);
                        }}
                        onClick={(e) => {
                          try {
                            (e.currentTarget as any).showPicker?.();
                          } catch {}
                        }}
                        className="w-full h-11 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] cursor-pointer"
                      />
                    </div>
                  )}

                  {period === 'week' && (
                    <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                      <input
                        type="date"
                        value={weekStart}
                        max={weekEnd || todayISO}
                        onChange={(e) => {
                          if (e.target.value) setWeekStart(e.target.value);
                        }}
                        className="flex-1 min-w-0 h-11 px-2 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] cursor-pointer"
                      />
                      <span className="text-[11px] font-bold text-[#6B7280]">-</span>
                      <input
                        type="date"
                        value={weekEnd}
                        min={weekStart}
                        max={todayISO}
                        onChange={(e) => {
                          if (e.target.value) setWeekEnd(e.target.value);
                        }}
                        className="flex-1 min-w-0 h-11 px-2 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] cursor-pointer"
                      />
                    </div>
                  )}

                  {period === 'month' && (
                    <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                      <input
                        type="month"
                        value={monthStart}
                        max={monthEnd || currentYM}
                        onChange={(e) => {
                          if (e.target.value) setMonthStart(e.target.value);
                        }}
                        className="flex-1 min-w-0 h-11 px-2 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] cursor-pointer"
                      />
                      <span className="text-[11px] font-bold text-[#6B7280]">-</span>
                      <input
                        type="month"
                        value={monthEnd}
                        min={monthStart}
                        max={currentYM}
                        onChange={(e) => {
                          if (e.target.value) setMonthEnd(e.target.value);
                        }}
                        className="flex-1 min-w-0 h-11 px-2 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] cursor-pointer"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleExportReport}
                    disabled={isExporting}
                    className="h-11 px-3.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:bg-[#F36C21]/70 text-white rounded-xl flex items-center gap-1.5 font-bold text-xs shrink-0 transition-colors shadow-xs cursor-pointer disabled:cursor-wait"
                    title="Xuất báo cáo doanh thu"
                  >
                    {isExporting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang tạo...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Xuất Excel</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-6 rounded-2xl border border-[#F36C21]/30 shadow-xs space-y-1 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-2 h-full bg-[#F36C21]" />
              <p className="text-xs font-semibold text-[#6B7280]">Tổng doanh thu</p>
              <p className="text-2xl lg:text-3xl font-extrabold text-[#E85B0C] tracking-tight tabular-nums pt-1">
                {formatVND(currentSummary.totalRevenue)}
              </p>
              <p className="text-xs font-bold text-[#F36C21] pt-1">
                {currentSummary.growthComparison}
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-1">
              <p className="text-xs font-semibold text-[#6B7280]">
                Hóa đơn đã thanh toán
              </p>
              <p className="text-2xl lg:text-3xl font-extrabold text-[#1F2937] tracking-tight tabular-nums pt-1">
                {currentSummary.paidInvoicesCount}
              </p>
              <p className="text-xs text-[#6B7280] pt-1">
                {currentSummary.invoicesNote}
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-1">
              <p className="text-xs font-semibold text-[#6B7280]">Khách đã phục vụ</p>
              <p className="text-2xl lg:text-3xl font-extrabold text-[#1F2937] tracking-tight tabular-nums pt-1">
                {currentSummary.guestsServedCount}
              </p>
              <p className="text-xs text-[#6B7280] pt-1">
                {currentSummary.guestsNote}
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-1">
              <p className="text-xs font-semibold text-[#6B7280]">
                Phụ phí thức ăn thừa
              </p>
              <p className="text-2xl lg:text-3xl font-extrabold text-[#1F2937] tracking-tight tabular-nums pt-1">
                {formatVND(currentSummary.wasteSurchargeTotal)}
              </p>
              <p className="text-xs text-[#6B7280] pt-1">
                Mức hiện tại:{' '}
                <strong className="text-[#E85B0C]">{formatWastePenalty()}</strong>
              </p>
            </div>
          </div>

          {/* BIỂU ĐỒ DOANH THU THEO KỲ */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#1F2937]">
                  {chartTitle}
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {formattedDateRange} · Tổng doanh thu{' '}
                  <strong className="text-[#E85B0C]">
                    {formatVND(currentSummary.totalRevenue)}
                  </strong>
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20">
                {scope}
              </span>
            </div>

            <p className="text-[11px] text-[#6B7280]">Đơn vị: triệu đồng</p>

            <div className="pt-4 pb-2">
              <div className="h-60 flex items-end justify-between gap-2 sm:gap-5 px-2 border-b border-[#E8DED5]">
                {chartData.map((d) => {
                  const heightPercent =
                    d.revenueMillion <= 0
                      ? 4
                      : Math.max(
                          10,
                          Math.round((d.revenueMillion / maxChartValue) * 100)
                        );
                  return (
                    <div
                      key={d.key}
                      className="flex-1 flex flex-col items-center gap-2 h-full justify-end group relative"
                    >
                      <span className="text-xs font-bold text-[#4B5563] tabular-nums">
                        {d.valueLabel}
                      </span>

                      <div
                        style={{ height: `${heightPercent}%` }}
                        className={`w-full max-w-[56px] rounded-t-xl transition-all duration-300 ${
                          d.isPeak
                            ? 'bg-[#F36C21] hover:bg-[#E85B0C] shadow-xs'
                            : d.revenueMillion > 0
                            ? 'bg-[#ffc6a3] hover:bg-[#ffa975]'
                            : 'bg-slate-200'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-between gap-2 sm:gap-5 px-2 pt-2.5 text-xs text-[#6B7280]">
                {chartData.map((d) => (
                  <div
                    key={d.key}
                    className="flex-1 text-center font-semibold truncate"
                  >
                    {d.label}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* DOANH THU THEO CA LÀM VIỆC (R07) */}
          <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#F36C21]" />
                <div>
                  <h2 className="text-lg font-extrabold text-[#1F2937]">
                    Doanh thu theo ca làm việc
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Tính theo giờ thanh toán · Nhấn vào ca để lọc nhanh biểu đồ & hóa đơn
                  </p>
                </div>
              </div>

              {shiftFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setShiftFilter('all')}
                  className="text-xs font-bold text-[#E85B0C] hover:underline cursor-pointer"
                >
                  Hiển thị tất cả ca
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {shiftBreakdown.map((sb) => {
                const isSelectedShift = shiftFilter === sb.shiftId;
                return (
                  <button
                    key={sb.shiftId}
                    type="button"
                    onClick={() =>
                      setShiftFilter((prev) =>
                        prev === sb.shiftId ? 'all' : sb.shiftId
                      )
                    }
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2.5 ${
                      isSelectedShift
                        ? 'border-2 border-[#F36C21] bg-[#FFF1E7]/50 shadow-xs'
                        : 'border-[#E8DED5] bg-[#FFF9F3]/40 hover:border-[#F36C21]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-extrabold text-[#1F2937]">
                          {sb.shiftName}
                        </p>
                        <p className="text-[11px] font-medium text-[#6B7280]">
                          {sb.timeRange}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20 tabular-nums">
                        {sb.percentage}%
                      </span>
                    </div>

                    <p className="text-xl font-extrabold text-[#E85B0C] tabular-nums">
                      {formatVND(sb.totalRevenue)}
                    </p>

                    <div className="w-full h-2 rounded-full bg-[#E8DED5]/70 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(sb.percentage, sb.totalRevenue > 0 ? 4 : 0)}%` }}
                        className="h-full bg-[#F36C21] rounded-full transition-all duration-300"
                      />
                    </div>

                    <div className="flex justify-between text-[11px] text-[#4B5563]">
                      <span>{sb.paidInvoicesCount} hóa đơn</span>
                      <span>{sb.guestsServedCount} khách</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SO SÁNH CHI NHÁNH (R08 - CHỦ CHUỖI) */}
          {isOwner && branchComparison.length > 0 && (
            <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#F36C21]" />
                  <div>
                    <h2 className="text-lg font-extrabold text-[#1F2937]">
                      So sánh doanh thu giữa các chi nhánh
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      Xếp hạng theo doanh thu trong kỳ ({formattedDateRange})
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20">
                  {branchComparison.length} chi nhánh
                </span>
              </div>

              {/* Biểu đồ cột so sánh chi nhánh */}
              <div className="pt-2 pb-1">
                <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 px-2 border-b border-[#E8DED5]">
                  {branchComparison.map((b) => {
                    const heightPct =
                      b.totalRevenue <= 0
                        ? 4
                        : Math.max(
                            10,
                            Math.round((b.totalRevenue / maxBranchRev) * 100)
                          );
                    const millionLabel = (b.totalRevenue / 1000000).toLocaleString(
                      'vi-VN',
                      { maximumFractionDigits: 2 }
                    );
                    return (
                      <div
                        key={b.branchId}
                        className="flex-1 flex flex-col items-center gap-2 h-full justify-end"
                      >
                        <span className="text-[11px] font-bold text-[#4B5563] tabular-nums">
                          {millionLabel}tr
                        </span>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[48px] rounded-t-xl transition-all duration-300 ${
                            b.rank === 1 && b.totalRevenue > 0
                              ? 'bg-[#F36C21] shadow-xs'
                              : b.totalRevenue > 0
                              ? 'bg-[#ffc6a3] hover:bg-[#ffa975]'
                              : 'bg-slate-200'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between gap-2 sm:gap-4 px-2 pt-2 text-[11px] text-[#4B5563]">
                  {branchComparison.map((b) => (
                    <div
                      key={b.branchId}
                      className="flex-1 text-center font-bold truncate"
                      title={b.branchName}
                    >
                      {b.branchName}
                    </div>
                  ))}
                </div>
              </div>

              {/* Bảng xếp hạng chi nhánh */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FFF9F3] text-[#6B7280] font-bold border-b border-[#E8DED5]">
                      <th className="py-3 px-3 w-16">Hạng</th>
                      <th className="py-3 px-3">Chi nhánh</th>
                      <th className="py-3 px-3 text-right">Số hóa đơn</th>
                      <th className="py-3 px-3 text-right">Số khách</th>
                      <th className="py-3 px-3 text-right">Doanh thu TB / HĐ</th>
                      <th className="py-3 px-3 text-right">Tổng doanh thu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8DED5]/60">
                    {branchComparison.map((b) => (
                      <tr
                        key={b.branchId}
                        className={`hover:bg-[#FFF9F3]/60 transition-colors ${
                          b.rank === 1 && b.totalRevenue > 0 ? 'bg-[#FFF1E7]/30' : ''
                        }`}
                      >
                        <td className="py-3 px-3 font-extrabold text-[#E85B0C] tabular-nums">
                          #{b.rank}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#1F2937]">
                          {b.branchName}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#4B5563]">
                          {b.paidInvoicesCount}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#4B5563]">
                          {b.guestsServedCount}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold text-[#1F2937]">
                          {formatVND(b.averageInvoiceValue)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-extrabold text-[#E85B0C]">
                          {formatVND(b.totalRevenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* NÚT XEM CHI TIẾT */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>{showDetails ? 'Ẩn chi tiết' : 'Xem chi tiết'}</span>
              {showDetails ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>

          {showDetails && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* A. TỔNG HỢP DOANH THU */}
              <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8DED5] pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#1F2937]">
                      Tổng hợp doanh thu
                    </h2>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {scope} · {formattedDateRange}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-[#FFF9F3] border border-[#E8DED5]">
                    <span className="text-xs text-[#6B7280] font-semibold block">
                      Tiền Set
                    </span>
                    <span className="text-lg font-extrabold text-[#1F2937] tabular-nums mt-1 block">
                      {formatVND(currentSummary.breakdown.setTotal)}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#FFF9F3] border border-[#E8DED5]">
                    <span className="text-xs text-[#6B7280] font-semibold block">
                      Phụ phí
                    </span>
                    <span className="text-lg font-extrabold text-[#1F2937] tabular-nums mt-1 block">
                      {formatVND(currentSummary.breakdown.wasteTotal)}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#FFF9F3] border border-[#E8DED5]">
                    <span className="text-xs text-[#6B7280] font-semibold block">
                      VAT (8%)
                    </span>
                    <span className="text-lg font-extrabold text-[#1F2937] tabular-nums mt-1 block">
                      {formatVND(currentSummary.breakdown.vatTotal)}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#FFF1E7]/70 border border-[#F36C21]/30">
                    <span className="text-xs text-[#E85B0C] font-bold block">
                      Tổng doanh thu
                    </span>
                    <span className="text-lg font-extrabold text-[#E85B0C] tabular-nums mt-1 block">
                      {formatVND(currentSummary.totalRevenue)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#E8DED5] text-xs">
                  <div className="flex justify-between items-center p-3 rounded-xl bg-white border border-[#E8DED5]">
                    <span className="text-[#6B7280] font-medium">
                      Tiền mặt · {currentSummary.breakdown.cashPercentage}%
                    </span>
                    <span className="font-bold text-[#1F2937] tabular-nums">
                      {formatVND(currentSummary.breakdown.cashAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-xl bg-white border border-[#E8DED5]">
                    <span className="text-[#6B7280] font-medium">
                      Chuyển khoản · {currentSummary.breakdown.transferPercentage}%
                    </span>
                    <span className="font-bold text-[#1F2937] tabular-nums">
                      {formatVND(currentSummary.breakdown.transferAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-xl bg-white border border-[#E8DED5]">
                    <span className="text-[#6B7280] font-medium">
                      Thẻ POS · {currentSummary.breakdown.posPercentage}%
                    </span>
                    <span className="font-bold text-[#1F2937] tabular-nums">
                      {formatVND(currentSummary.breakdown.posAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* B. CHI TIẾT HÓA ĐƠN */}
              <div className="bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#1F2937]">
                      Chi tiết hóa đơn
                    </h2>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Danh sách hóa đơn theo bộ lọc: {scope} · {formattedDateRange}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <select
                      value={methodFilter}
                      onChange={(e) => setMethodFilter(e.target.value as any)}
                      className="h-9 px-3 border border-[#E8DED5] rounded-xl text-xs font-semibold bg-white text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                    >
                      <option value="all">Tất cả phương thức</option>
                      <option value="cash">Tiền mặt</option>
                      <option value="transfer">Chuyển khoản</option>
                      <option value="pos">Thẻ POS</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FFF9F3] text-[#6B7280] font-bold border-b border-[#E8DED5]">
                        <th className="py-3 px-3">Mã hóa đơn</th>
                        <th className="py-3 px-3">Mã đơn</th>
                        <th className="py-3 px-3">Chi nhánh</th>
                        <th className="py-3 px-3">Bàn</th>
                        <th className="py-3 px-3">Số khách</th>
                        <th className="py-3 px-3">Thời gian</th>
                        <th className="py-3 px-3">Phương thức thanh toán</th>
                        <th className="py-3 px-3 text-right">Tổng tiền</th>
                        <th className="py-3 px-3 text-center">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DED5]/60">
                      {filteredInvoices.length === 0 ? (
                        <tr>
                          <td
                            colSpan={9}
                            className="py-8 text-center text-[#6B7280] font-medium"
                          >
                            Chưa có hóa đơn đã thanh toán nào phù hợp với bộ lọc hiện tại.
                          </td>
                        </tr>
                      ) : (
                        filteredInvoices.map((inv) => (
                          <tr
                            key={inv.id}
                            className="hover:bg-[#FFF9F3]/60 transition-colors"
                          >
                            <td className="py-3 px-3 font-bold text-[#1F2937]">
                              {inv.invoiceCode}
                            </td>
                            <td className="py-3 px-3 text-[#6B7280] font-medium">
                              {inv.orderCode}
                            </td>
                            <td className="py-3 px-3 text-[#4B5563]">
                              {normalizeBranchName(inv.branch || scope, branches)}
                            </td>
                            <td className="py-3 px-3 font-semibold text-[#1F2937]">
                              {inv.tableCode}
                            </td>
                            <td className="py-3 px-3 text-[#4B5563] tabular-nums">
                              {inv.guests}
                            </td>
                            <td className="py-3 px-3 text-[#6B7280] tabular-nums">
                              {inv.checkInDate} · {inv.checkInTime} —{' '}
                              {inv.checkOutTime || ''}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20">
                                {inv.paymentMethod === 'cash'
                                  ? 'Tiền mặt'
                                  : inv.paymentMethod === 'transfer'
                                  ? 'Chuyển khoản'
                                  : 'Thẻ POS'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-extrabold text-[#E85B0C] tabular-nums">
                              {formatVND(inv.totalAmount)}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <button
                                onClick={() => handleInspectInvoice(inv)}
                                className="inline-flex items-center gap-1 text-[#E85B0C] hover:text-[#F36C21] font-bold text-xs cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Xem</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal: Cấu hình khung giờ ca làm việc (Owner only) */}
      {isShiftModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-[#E8DED5] animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Cấu hình khung giờ ca làm việc
              </h3>
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveShifts} className="space-y-4">
              {draftShifts.map((s, idx) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl bg-[#FFF9F3]/70 border border-[#E8DED5] space-y-2.5"
                >
                  <p className="text-xs font-extrabold text-[#1F2937]">
                    {s.name}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#6B7280] mb-1">
                        Giờ bắt đầu
                      </label>
                      <input
                        type="time"
                        value={s.startTime}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftShifts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, startTime: val } : item
                            )
                          );
                          setShiftModalError(null);
                        }}
                        className="w-full h-9 px-2.5 bg-white border border-[#E8DED5] rounded-lg text-xs font-bold text-[#1F2937]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#6B7280] mb-1">
                        Giờ kết thúc
                      </label>
                      <input
                        type="time"
                        value={s.endTime}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftShifts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, endTime: val } : item
                            )
                          );
                          setShiftModalError(null);
                        }}
                        className="w-full h-9 px-2.5 bg-white border border-[#E8DED5] rounded-lg text-xs font-bold text-[#1F2937]"
                        required
                      />
                    </div>
                  </div>
                </div>
              ))}

              {shiftModalError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
                  {shiftModalError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsShiftModalOpen(false)}
                  className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingShifts}
                  className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  {isSavingShifts ? 'Đang lưu...' : 'Lưu cấu hình ca'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold transition-all animate-in fade-in slide-in-from-bottom-4 ${
            toastMessage.type === 'success'
              ? 'bg-[#1F2937] text-white border-emerald-500/30'
              : 'bg-red-600 text-white border-red-700'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-white shrink-0" />
          )}
          <span>{toastMessage.message}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-white/70 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
