import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Users,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Utensils,
  Receipt,
  ArrowRightLeft,
  GitMerge,
  Building2,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  useApp,
  VALID_TABLE_AREAS,
  normalizeTableArea,
  extractTableNumber,
  buildTableCode,
} from '../context/AppContext';
import { Table, TableArea } from '../types';
import { normalizeBranchName } from '../data/mockData';

export const TableMap: React.FC = () => {
  const {
    currentUser,
    branches,
    tables,
    orders,
    selectedTableId,
    setSelectedTableId,
    setActiveView,
    setCurrentOrderId,
    selectedBranch,
    setSelectedBranch,
    saveTable,
    addTable,
    deleteTable,
    addBranch,
    moveOrderTable,
    mergeOrderTables,
    formatVND,
    canEditTables,
    canCreateOrder,
    canCheckout,
    canMoveOrMergeTable,
  } = useApp();

  const isOwner = currentUser?.role === 'owner';
  const branchNames = useMemo(() => branches.map((b) => b.name), [branches]);
  const activeBranch = normalizeBranchName(selectedBranch, branches);

  const canEditCurrentBranchTables =
    canEditTables &&
    (!currentUser?.branchAssigned ||
      currentUser.branchAssigned === 'Tất cả chi nhánh' ||
      normalizeBranchName(currentUser.branchAssigned, branches) === activeBranch);

  const canMoveOrMergeCurrentBranch =
    canMoveOrMergeTable &&
    (isOwner ||
      !currentUser?.branchAssigned ||
      currentUser.branchAssigned === 'Tất cả chi nhánh' ||
      normalizeBranchName(currentUser.branchAssigned, branches) === activeBranch);

  const [searchQuery, setSearchQuery] = useState('');
  const [guestFilterInput, setGuestFilterInput] = useState('');
  const [areaFilter, setAreaFilter] = useState<'all' | TableArea>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'occupied'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // New table modal state
  const [isAddingTable, setIsAddingTable] = useState(false);
  const [newArea, setNewArea] = useState<TableArea>('Khu A');
  const [newTableNumber, setNewTableNumber] = useState<string>('1');
  const [newCapacity, setNewCapacity] = useState(4);
  const [newTableNumberError, setNewTableNumberError] = useState<string | null>(null);
  const [addTableError, setAddTableError] = useState<string | null>(null);

  // Add branch modal state (Owner only)
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [addBranchError, setAddBranchError] = useState<string | null>(null);
  const [isSavingBranch, setIsSavingBranch] = useState(false);

  // Move / Merge table modal state
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [moveTargetTableId, setMoveTargetTableId] = useState('');
  const [moveError, setMoveError] = useState<string | null>(null);
  const [isMovingTable, setIsMovingTable] = useState(false);

  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergeTargetTableId, setMergeTargetTableId] = useState('');
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [isMergingTable, setIsMergingTable] = useState(false);

  // Branch tables strictly filtered by activeBranch
  const branchTables = useMemo(() => {
    return tables.filter(
      (t) => normalizeBranchName(t.branch, branches) === activeBranch
    );
  }, [tables, activeBranch, branches]);

  // Selected table strictly belonging to branchTables
  const selectedTable = useMemo(() => {
    const found = branchTables.find((t) => t.id === selectedTableId);
    return found || branchTables[0] || null;
  }, [branchTables, selectedTableId]);

  const [editArea, setEditArea] = useState<TableArea>(
    normalizeTableArea(selectedTable?.area, selectedTable?.code)
  );
  const [editTableNumber, setEditTableNumber] = useState<string>(
    selectedTable
      ? String(extractTableNumber(selectedTable.code, selectedTable.tableNumber))
      : '1'
  );
  const [editCapacity, setEditCapacity] = useState(selectedTable?.capacity || 4);
  const [editTableError, setEditTableError] = useState<string | null>(null);
  const [tableSuccessToast, setTableSuccessToast] = useState<string | null>(null);

  const showTableToast = (msg: string) => {
    setTableSuccessToast(msg);
    window.setTimeout(() => {
      setTableSuccessToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  React.useEffect(() => {
    if (selectedTable) {
      setEditArea(normalizeTableArea(selectedTable.area, selectedTable.code));
      setEditTableNumber(
        String(extractTableNumber(selectedTable.code, selectedTable.tableNumber))
      );
      setEditCapacity(selectedTable.capacity);
      setEditTableError(null);
    }
  }, [selectedTable]);

  const computedNewCode = useMemo(() => {
    const trimmed = newTableNumber.trim();
    if (!/^\d+$/.test(trimmed) || Number(trimmed) <= 0) {
      return '';
    }
    return buildTableCode(newArea, Number(trimmed));
  }, [newArea, newTableNumber]);

  const computedEditCode = useMemo(() => {
    return buildTableCode(editArea, editTableNumber);
  }, [editArea, editTableNumber]);

  const totalTables = branchTables.length;
  const availableCount = branchTables.filter((t) => t.status === 'available').length;
  const occupiedCount = branchTables.filter((t) => t.status === 'occupied').length;

  const selectedOrder = useMemo(() => {
    if (!selectedTable?.currentOrderId) return null;
    return orders.find((o) => o.id === selectedTable.currentOrderId) || null;
  }, [selectedTable, orders]);

  const parsedGuestFilter = useMemo(() => {
    const n = parseInt(guestFilterInput.trim(), 10);
    return !isNaN(n) && n > 0 ? n : 0;
  }, [guestFilterInput]);

  // Filtered tables: supports searchQuery, areaFilter, statusFilter, AND R03 guest count filter
  const filteredTables = useMemo(() => {
    const list = branchTables.filter((table) => {
      const q = searchQuery.toLowerCase().trim();
      const tblNum = String(extractTableNumber(table.code, table.tableNumber));
      const matchSearch =
        !q ||
        table.code.toLowerCase().includes(q) ||
        table.area.toLowerCase().includes(q) ||
        tblNum === q ||
        `bàn ${tblNum}` === q;
      const matchArea = areaFilter === 'all' || table.area === areaFilter;
      const matchStatus =
        statusFilter === 'all' || table.status === statusFilter;

      if (parsedGuestFilter > 0) {
        return (
          matchSearch &&
          matchArea &&
          table.status === 'available' &&
          table.capacity >= parsedGuestFilter
        );
      }

      return matchSearch && matchArea && matchStatus;
    });

    if (parsedGuestFilter > 0) {
      return [...list].sort(
        (a, b) => a.capacity - b.capacity || a.code.localeCompare(b.code)
      );
    }

    return list;
  }, [branchTables, searchQuery, areaFilter, statusFilter, parsedGuestFilter]);

  const bestFitCapacity = useMemo(() => {
    if (parsedGuestFilter <= 0 || filteredTables.length === 0) return null;
    return Math.min(...filteredTables.map((t) => t.capacity));
  }, [parsedGuestFilter, filteredTables]);

  const totalPages = Math.ceil(filteredTables.length / itemsPerPage) || 1;
  const paginatedTables = filteredTables.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Available target tables for Move Table (same branch)
  const moveCandidateTables = useMemo(() => {
    if (!selectedTable) return [];
    return branchTables
      .filter((t) => t.status === 'available' && t.id !== selectedTable.id)
      .sort((a, b) => a.capacity - b.capacity || a.code.localeCompare(b.code));
  }, [branchTables, selectedTable]);

  // Other occupied tables for Merge Table (same branch)
  const mergeCandidateTables = useMemo(() => {
    if (!selectedTable) return [];
    return branchTables
      .filter(
        (t) =>
          t.status === 'occupied' &&
          t.id !== selectedTable.id &&
          Boolean(t.currentOrderId)
      )
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [branchTables, selectedTable]);

  const handleBranchChange = (newBranch: string) => {
    const normalized = normalizeBranchName(newBranch, branches);
    setSelectedBranch(normalized);
    setSearchQuery('');
    setGuestFilterInput('');
    setAreaFilter('all');
    setStatusFilter('all');
    setCurrentPage(1);

    const newBranchTables = tables.filter(
      (t) => normalizeBranchName(t.branch, branches) === normalized
    );
    if (newBranchTables.length > 0) {
      setSelectedTableId(newBranchTables[0].id);
    } else {
      setSelectedTableId(null);
    }
  };

  const getSuggestedTableNumber = (area: TableArea): string => {
    const usedNums = new Set(
      branchTables
        .filter((t) => normalizeTableArea(t.area, t.code) === area)
        .map((t) => extractTableNumber(t.code, t.tableNumber))
    );
    let candidate = 1;
    while (usedNums.has(candidate)) {
      candidate++;
    }
    return String(candidate);
  };

  const handleOpenAddModal = () => {
    const defaultArea: TableArea = 'Khu A';
    setNewArea(defaultArea);
    setNewTableNumber(getSuggestedTableNumber(defaultArea));
    setNewCapacity(4);
    setNewTableNumberError(null);
    setAddTableError(null);
    setIsAddingTable(true);
  };

  const handleSaveTableEdit = async () => {
    if (!selectedTable) return;
    const parsedNum = parseInt(editTableNumber.replace(/\D/g, ''), 10);
    if (isNaN(parsedNum) || parsedNum <= 0) {
      setEditTableError('Vui lòng nhập số bàn hợp lệ (lớn hơn 0).');
      return;
    }
    const generatedCode = buildTableCode(editArea, parsedNum);
    const duplicate = branchTables.find(
      (t) => t.id !== selectedTable.id && t.code.toUpperCase() === generatedCode
    );
    if (duplicate) {
      setEditTableError(
        `Mã bàn ${generatedCode} đã tồn tại tại ${activeBranch}. Vui lòng chọn số bàn hoặc khu vực khác.`
      );
      return;
    }

    setEditTableError(null);
    try {
      const saved = await saveTable({
        id: selectedTable.id,
        area: editArea,
        tableNumber: parsedNum,
        code: generatedCode,
        capacity: Number(editCapacity) || 4,
      });
      showTableToast(`Đã lưu thay đổi thông tin bàn ${saved.code} thành công!`);
    } catch (err: any) {
      setEditTableError(err?.message || 'Không thể lưu thay đổi bàn.');
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedTable) return;
    if (selectedTable.status === 'occupied') {
      setEditTableError('Không thể xóa bàn đang có khách phục vụ!');
      return;
    }
    const deletedCode = selectedTable.code;
    try {
      await deleteTable(selectedTable.id);
      showTableToast(`Đã xóa bàn ${deletedCode} thành công!`);
    } catch (err: any) {
      setEditTableError(err?.message || 'Không thể xóa bàn.');
    }
  };

  const handleCreateNewTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNum = newTableNumber.trim();
    const parsedNum = Number(trimmedNum);
    if (
      !trimmedNum ||
      !/^\d+$/.test(trimmedNum) ||
      !Number.isInteger(parsedNum) ||
      parsedNum <= 0
    ) {
      setNewTableNumberError('Vui lòng nhập số bàn hợp lệ');
      return;
    }
    setNewTableNumberError(null);

    const generatedCode = buildTableCode(newArea, parsedNum);
    const duplicate = branchTables.find(
      (t) => t.code.toUpperCase() === generatedCode
    );
    if (duplicate) {
      setAddTableError(
        `Mã bàn ${generatedCode} đã tồn tại tại ${activeBranch}. Vui lòng nhập số bàn khác.`
      );
      return;
    }

    setAddTableError(null);
    try {
      const created = await addTable({
        code: generatedCode,
        tableNumber: parsedNum,
        area: newArea,
        capacity: Number(newCapacity) || 4,
        branch: activeBranch,
      });
      setIsAddingTable(false);
      showTableToast(`Đã thêm bàn mới ${created.code} thành công!`);
    } catch (err: any) {
      setAddTableError(err?.message || 'Không thể thêm bàn mới.');
    }
  };

  const handleCreateNewBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingBranch) return;
    if (!newBranchName.trim() || !newBranchAddress.trim()) {
      setAddBranchError('Vui lòng nhập đầy đủ tên chi nhánh và địa chỉ.');
      return;
    }
    setAddBranchError(null);
    setIsSavingBranch(true);
    try {
      const created = await addBranch({
        name: newBranchName.trim(),
        address: newBranchAddress.trim(),
      });
      setIsAddingBranch(false);
      setNewBranchName('');
      setNewBranchAddress('');
      setSelectedBranch(created.name);
      setSelectedTableId(null);
      showTableToast(`Đã thêm chi nhánh ${created.name} thành công!`);
    } catch (err: any) {
      setAddBranchError(err?.message || 'Không thể thêm chi nhánh mới.');
    } finally {
      setIsSavingBranch(false);
    }
  };

  const handleOpenMoveModal = () => {
    setMoveTargetTableId(moveCandidateTables[0]?.id || '');
    setMoveError(null);
    setIsMoveModalOpen(true);
  };

  const handleConfirmMoveTable = async () => {
    if (!selectedOrder || !moveTargetTableId || isMovingTable) return;
    setMoveError(null);
    setIsMovingTable(true);
    try {
      const moved = await moveOrderTable(selectedOrder.id, moveTargetTableId);
      setIsMoveModalOpen(false);
      showTableToast(
        `Đã chuyển đơn ${moved.orderCode} sang bàn ${moved.tableCode}!`
      );
    } catch (err: any) {
      setMoveError(err?.message || 'Không thể chuyển bàn.');
    } finally {
      setIsMovingTable(false);
    }
  };

  const handleOpenMergeModal = () => {
    setMergeTargetTableId(mergeCandidateTables[0]?.id || '');
    setMergeError(null);
    setIsMergeModalOpen(true);
  };

  const handleConfirmMergeTable = async () => {
    if (!selectedOrder || !mergeTargetTableId || isMergingTable) return;
    setMergeError(null);
    setIsMergingTable(true);
    try {
      const merged = await mergeOrderTables(selectedOrder.id, mergeTargetTableId);
      setIsMergeModalOpen(false);
      showTableToast(
        `Đã dồn đơn vào bàn ${merged.tableCode} (${merged.guests} khách)!`
      );
    } catch (err: any) {
      setMergeError(err?.message || 'Không thể dồn bàn.');
    } finally {
      setIsMergingTable(false);
    }
  };

  const handleNavigateToOrder = (table: Table) => {
    setSelectedTableId(table.id);
    if (table.currentOrderId) {
      setCurrentOrderId(table.currentOrderId);
      setActiveView('order-detail');
    } else {
      setActiveView('create-order');
    }
  };

  const handleGoToCheckout = () => {
    if (selectedOrder) {
      setCurrentOrderId(selectedOrder.id);
      setActiveView('checkout');
    }
  };

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {tableSuccessToast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-xl text-xs font-bold animate-in fade-in slide-in-from-bottom-3">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{tableSuccessToast}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1F2937] tracking-tight">
            Sơ đồ bàn
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isOwner && (
            <button
              type="button"
              onClick={() => {
                setNewBranchName('');
                setNewBranchAddress('');
                setAddBranchError(null);
                setIsAddingBranch(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/30 text-xs md:text-sm font-bold rounded-xl shadow-2xs transition-colors cursor-pointer"
            >
              <Building2 className="w-4 h-4" />
              <span>Thêm chi nhánh</span>
            </button>
          )}

          {canEditCurrentBranchTables && (
            <button
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs md:text-sm font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm bàn mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Top 3 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#E8DED5] shadow-xs">
          <p className="text-3xl font-extrabold text-[#1F2937] tracking-tight tabular-nums">
            {totalTables}
          </p>
          <p className="text-xs font-semibold text-[#6B7280] mt-1">Tổng số bàn</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E8DED5] shadow-xs">
          <p className="text-3xl font-extrabold text-[#4B5563] tracking-tight tabular-nums">
            {availableCount}
          </p>
          <p className="text-xs font-semibold text-[#6B7280] mt-1">Trống</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#F36C21]/30 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 w-2 h-full bg-[#F36C21]" />
          <p className="text-3xl font-extrabold text-[#E85B0C] tracking-tight tabular-nums">
            {occupiedCount}
          </p>
          <p className="text-xs font-semibold text-[#F36C21] mt-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#F36C21] animate-pulse"></span>
            <span>Đang phục vụ</span>
          </p>
        </div>
      </div>

      {/* Main Content Layout: Table Grid on Left, Details/Edit on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-8 bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-5">
          {isOwner && (
            <div>
              <label className="block text-xs font-bold text-[#1F2937] mb-2">
                Chi nhánh
              </label>
              <div className="relative max-w-sm">
                <select
                  value={activeBranch}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  className="w-full h-11 px-3.5 pr-10 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] appearance-none focus:outline-none focus:ring-2 focus:ring-[#F36C21] cursor-pointer"
                >
                  {branchNames.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {/* Search bar + Guest count filter (R03) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-[#1F2937] mb-2">
                Tra cứu bàn
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Nhập mã bàn..."
                  className="w-full h-11 px-4 pr-10 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white transition-all font-medium"
                />
                <Search className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="guest-count-filter"
                className="block text-xs font-bold text-[#1F2937] mb-2"
              >
                Số khách (tìm bàn trống)
              </label>
              <div className="relative">
                <input
                  id="guest-count-filter"
                  type="number"
                  min={1}
                  max={50}
                  value={guestFilterInput}
                  onChange={(e) => {
                    setGuestFilterInput(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Nhập số khách..."
                  className="w-full h-11 px-3.5 pr-9 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#F36C21] focus:bg-white transition-all font-bold tabular-nums"
                />
                <Users className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {parsedGuestFilter > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FFF1E7]/70 border border-[#F36C21]/25 text-xs">
              <span className="font-semibold text-[#E85B0C]">
                Đang lọc <strong>{filteredTables.length}</strong> bàn trống có sức chứa ≥{' '}
                <strong>{parsedGuestFilter} khách</strong> (sắp xếp vừa chỗ nhất lên trước)
              </span>
              <button
                type="button"
                onClick={() => {
                  setGuestFilterInput('');
                  setCurrentPage(1);
                }}
                className="text-xs font-bold text-[#E85B0C] hover:underline cursor-pointer"
              >
                Xóa lọc
              </button>
            </div>
          )}

          {/* Status Filter Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={() => {
                setStatusFilter('all');
                setCurrentPage(1);
              }}
              disabled={parsedGuestFilter > 0}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                statusFilter === 'all' && parsedGuestFilter === 0
                  ? 'bg-[#F36C21] text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-[#4B5563]'
              }`}
            >
              Tất cả
            </button>
            <button
              onClick={() => {
                setStatusFilter('available');
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'available' || parsedGuestFilter > 0
                  ? 'bg-[#F36C21] text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-[#4B5563]'
              }`}
            >
              Trống
            </button>
            <button
              onClick={() => {
                setGuestFilterInput('');
                setStatusFilter('occupied');
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'occupied' && parsedGuestFilter === 0
                  ? 'bg-[#F36C21] text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-[#4B5563]'
              }`}
            >
              Đang phục vụ
            </button>
          </div>

          {/* Table Cards Grid */}
          {paginatedTables.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-[#E8DED5] text-xs text-[#6B7280]">
              {parsedGuestFilter > 0
                ? `Không có bàn trống nào tại ${activeBranch} có sức chứa từ ${parsedGuestFilter} chỗ trở lên.`
                : 'Không tìm thấy bàn phù hợp.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-2">
              {paginatedTables.map((table) => {
                const isSelected = selectedTable?.id === table.id;
                const isOccupied = table.status === 'occupied';
                const tableOrder = table.currentOrderId
                  ? orders.find((o) => o.id === table.currentOrderId)
                  : undefined;
                const isTableOverCap =
                  isOccupied &&
                  Boolean(
                    tableOrder?.overCapacityWarning ||
                      (table.guests && table.guests > table.capacity)
                  );
                const isBestFit =
                  parsedGuestFilter > 0 &&
                  !isOccupied &&
                  bestFitCapacity !== null &&
                  table.capacity === bestFitCapacity;

                return (
                  <div
                    key={table.id}
                    onClick={() => setSelectedTableId(table.id)}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative group ${
                      isSelected
                        ? 'border-2 border-[#F36C21] bg-[#FFF1E7]/40 shadow-xs'
                        : isBestFit
                        ? 'border-[#F36C21]/70 bg-[#FFF9F3] hover:border-[#F36C21]'
                        : isOccupied
                        ? 'border-[#E8DED5] bg-[#FFF9F3] hover:border-[#F36C21]/60'
                        : 'border-[#E8DED5] bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-lg font-extrabold text-[#1F2937] tracking-tight">
                            {table.code}
                          </h3>
                          {isBestFit && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#F36C21] text-white">
                              Phù hợp nhất
                            </span>
                          )}
                        </div>
                        {isOccupied ? (
                          <div className="mt-1.5 space-y-0.5">
                            <p className="text-xs font-bold text-[#E85B0C] flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#F36C21]"></span>
                              <span>Đang phục vụ</span>
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              {table.guests || tableOrder?.guests || 0} khách •{' '}
                              {table.checkInTime || tableOrder?.checkInTime || ''}
                            </p>
                            {isTableOverCap && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold mt-1">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                <span>Vượt sức chứa</span>
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs font-medium text-[#6B7280] mt-1.5 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-slate-300"></span>
                            <span>Trống</span>
                          </p>
                        )}
                      </div>
                      <span className="text-xs text-[#6B7280] font-medium bg-white px-2 py-0.5 rounded-md border border-[#E8DED5] shrink-0">
                        {table.capacity} chỗ
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination bar */}
          <div className="pt-4 flex items-center justify-center">
            <div className="inline-flex items-center gap-2 bg-[#1F2937] text-white px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-md">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="hover:text-[#F36C21] disabled:opacity-40 disabled:hover:text-white cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="tabular-nums">
                {currentPage} / {totalPages}
              </span>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="hover:text-[#F36C21] disabled:opacity-40 disabled:hover:text-white cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Dynamic Panel */}
        <div className="lg:col-span-4 bg-white p-6 rounded-2xl border border-[#E8DED5] shadow-xs space-y-6">
          {selectedTable ? (
            selectedTable.status === 'occupied' && selectedOrder ? (
              /* Occupied Table Details View */
              <div>
                <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wider mb-1">
                  Bàn đang chọn
                </p>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-extrabold text-[#1F2937]">
                    Bàn {selectedTable.code}
                  </h2>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F36C21]"></span>
                    Đang phục vụ
                  </span>
                </div>

                <div className="space-y-2.5 text-xs text-[#4B5563] pb-4 border-b border-[#E8DED5]">
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Mã đơn</span>
                    <span className="font-semibold text-[#1F2937]">{selectedOrder.orderCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Số khách / Sức chứa</span>
                    <span className="font-semibold text-[#1F2937] flex items-center gap-1.5">
                      <span>
                        {selectedOrder.guests} khách / {selectedTable.capacity} chỗ
                      </span>
                      {(selectedOrder.overCapacityWarning ||
                        selectedOrder.guests > selectedTable.capacity) && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Vượt sức chứa
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Check-in</span>
                    <span className="font-semibold text-[#1F2937]">
                      {selectedOrder.checkInDate} · {selectedOrder.checkInTime}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Chi nhánh</span>
                    <span className="font-semibold text-[#1F2937]">{selectedTable.branch || activeBranch}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Lễ tân</span>
                    <span className="font-semibold text-[#1F2937]">{selectedOrder.cashierName}</span>
                  </div>
                </div>

                {/* Ordered Items Preview */}
                <div className="py-4 space-y-2.5">
                  <p className="text-xs font-bold text-[#1F2937]">Set đang phục vụ</p>
                  <div className="space-y-1.5">
                    {selectedOrder.items.map((item) => (
                      <div key={item.id} className="flex justify-between text-xs">
                        <span className="text-[#4B5563]">
                          {item.label} × {item.quantity}
                        </span>
                        <span className="font-bold text-[#1F2937] tabular-nums">
                          {formatVND(item.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E8DED5] flex justify-between items-baseline mb-6">
                  <span className="text-xs text-[#6B7280] font-medium">Tạm tính</span>
                  <span className="text-xl font-extrabold text-[#E85B0C] tabular-nums">
                    {formatVND(selectedOrder.subtotalSets)}
                  </span>
                </div>

                {/* Action Buttons for occupied table */}
                <div className="space-y-2.5">
                  {canCreateOrder && (
                    <button
                      onClick={() => handleNavigateToOrder(selectedTable)}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                    >
                      <Utensils className="w-4 h-4" />
                      <span>Gọi thêm món</span>
                    </button>
                  )}

                  {canMoveOrMergeCurrentBranch && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleOpenMoveModal}
                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white hover:bg-[#FFF9F3] text-[#1F2937] border border-[#E8DED5] hover:border-[#F36C21] text-xs font-bold rounded-xl transition-colors cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 text-[#F36C21]" />
                        <span>Chuyển bàn</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenMergeModal}
                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white hover:bg-[#FFF9F3] text-[#1F2937] border border-[#E8DED5] hover:border-[#F36C21] text-xs font-bold rounded-xl transition-colors cursor-pointer"
                      >
                        <GitMerge className="w-3.5 h-3.5 text-[#F36C21]" />
                        <span>Dồn bàn</span>
                      </button>
                    </div>
                  )}

                  {canCheckout && (
                    <button
                      onClick={handleGoToCheckout}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#FFF1E7] hover:bg-[#ffe3cf] text-[#E85B0C] border border-[#F36C21]/30 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      <Receipt className="w-4 h-4" />
                      <span>Thanh toán bàn này</span>
                    </button>
                  )}
                </div>
              </div>
            ) : canEditCurrentBranchTables ? (
              /* Table Edit View for Quản lý cửa hàng */
              <div>
                <h2 className="text-lg font-extrabold text-[#1F2937] mb-5">
                  Chỉnh sửa bàn {selectedTable.code}
                </h2>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#4B5563] mb-1.5">
                      Khu vực *
                    </label>
                    <select
                      value={editArea}
                      onChange={(e) => {
                        setEditArea(e.target.value as TableArea);
                        setEditTableError(null);
                      }}
                      className="w-full h-10 px-3 bg-white border border-[#E8DED5] rounded-xl text-sm font-semibold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                    >
                      {VALID_TABLE_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#4B5563] mb-1.5">
                      Số bàn *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={editTableNumber}
                      onChange={(e) => {
                        setEditTableNumber(e.target.value);
                        setEditTableError(null);
                      }}
                      placeholder="Ví dụ: 5, 10, 12..."
                      className="w-full h-10 px-3 border border-[#E8DED5] rounded-xl text-sm font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#4B5563] mb-1.5">
                      Mã bàn
                    </label>
                    <input
                      type="text"
                      readOnly
                      disabled
                      value={computedEditCode || '—'}
                      className="w-full h-10 px-3 bg-[#FFF9F3] border border-[#E8DED5] rounded-xl text-sm font-extrabold text-[#E85B0C] cursor-not-allowed select-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#4B5563] mb-1.5">
                      Sức chứa *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(Number(e.target.value))}
                      className="w-full h-10 px-3 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                    />
                  </div>

                  {editTableError && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
                      {editTableError}
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleSaveTableEdit}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu thay đổi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditArea(
                          normalizeTableArea(selectedTable.area, selectedTable.code)
                        );
                        setEditTableNumber(
                          String(
                            extractTableNumber(
                              selectedTable.code,
                              selectedTable.tableNumber
                            )
                          )
                        );
                        setEditCapacity(selectedTable.capacity);
                        setEditTableError(null);
                      }}
                      className="px-4 py-2.5 border border-[#E8DED5] hover:bg-slate-50 text-[#4B5563] text-xs font-medium rounded-xl transition-colors cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa bàn</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* View-Only Mode for Nhân viên and Chủ chuỗi */
              <div>
                <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wider mb-1">
                  Chi tiết bàn
                </p>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-extrabold text-[#1F2937]">
                    Bàn {selectedTable.code}
                  </h2>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-[#4B5563]">
                    Trống
                  </span>
                </div>

                <div className="space-y-3 text-xs text-[#4B5563] pb-5 border-b border-[#E8DED5]">
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Mã bàn</span>
                    <span className="font-semibold text-[#1F2937]">{selectedTable.code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Chi nhánh</span>
                    <span className="font-semibold text-[#1F2937]">{selectedTable.branch || activeBranch}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Sức chứa</span>
                    <span className="font-semibold text-[#1F2937]">{selectedTable.capacity} chỗ</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Trạng thái</span>
                    <span className="font-bold text-[#E85B0C]">Sẵn sàng đón khách</span>
                  </div>
                </div>

                {canCreateOrder && (
                  <div className="pt-4">
                    <button
                      onClick={() => {
                        setSelectedTableId(selectedTable.id);
                        setActiveView('create-order');
                      }}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tạo đơn cho bàn này</span>
                    </button>
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="text-center py-8 text-[#6B7280] text-sm">
              Chọn một bàn để xem chi tiết hoặc chỉnh sửa.
            </div>
          )}
        </div>
      </div>

      {/* Modal: Thêm bàn mới */}
      {isAddingTable && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-[#E8DED5] animate-in fade-in zoom-in-95">
            <h3 className="text-base font-extrabold text-[#1F2937] mb-4">Thêm bàn mới</h3>
            <form onSubmit={handleCreateNewTable} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#4B5563] mb-1">
                  Khu vực *
                </label>
                <select
                  value={newArea}
                  onChange={(e) => {
                    const nextArea = e.target.value as TableArea;
                    setNewArea(nextArea);
                    setNewTableNumber(getSuggestedTableNumber(nextArea));
                    setNewTableNumberError(null);
                    setAddTableError(null);
                  }}
                  className="w-full h-10 px-3 border border-[#E8DED5] rounded-xl text-sm font-semibold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                >
                  {VALID_TABLE_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4B5563] mb-1">
                  Số bàn *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Ví dụ: 5, 10, 12..."
                  value={newTableNumber}
                  onChange={(e) => {
                    setNewTableNumber(e.target.value);
                    setNewTableNumberError(null);
                    setAddTableError(null);
                  }}
                  aria-invalid={Boolean(newTableNumberError)}
                  className={`w-full h-10 px-3 border rounded-xl text-sm font-bold text-[#1F2937] focus:outline-none focus:ring-2 tabular-nums ${
                    newTableNumberError
                      ? 'border-red-400 bg-red-50/40 focus:ring-red-400'
                      : 'border-[#E8DED5] focus:ring-[#F36C21]'
                  }`}
                />
                {newTableNumberError && (
                  <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">
                    {newTableNumberError}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4B5563] mb-1">
                  Mã bàn
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={computedNewCode || '—'}
                  className="w-full h-10 px-3 bg-[#FFF9F3] border border-[#E8DED5] rounded-xl text-sm font-extrabold text-[#E85B0C] cursor-not-allowed select-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4B5563] mb-1">
                  Sức chứa (người)
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(Number(e.target.value))}
                  className="w-full h-10 px-3 border border-[#E8DED5] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                />
              </div>

              {addTableError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
                  {addTableError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddingTable(false)}
                  className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Tạo bàn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Thêm chi nhánh mới (Owner only) */}
      {isAddingBranch && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-[#E8DED5] animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Thêm chi nhánh mới
              </h3>
              <button
                type="button"
                onClick={() => setIsAddingBranch(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateNewBranch} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#4B5563] mb-1">
                  Tên chi nhánh *
                </label>
                <input
                  type="text"
                  value={newBranchName}
                  onChange={(e) => {
                    setNewBranchName(e.target.value);
                    setAddBranchError(null);
                  }}
                  placeholder="Ví dụ: Kim Mã"
                  className="w-full h-10 px-3 border border-[#E8DED5] rounded-xl text-sm font-semibold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4B5563] mb-1">
                  Địa chỉ *
                </label>
                <input
                  type="text"
                  value={newBranchAddress}
                  onChange={(e) => {
                    setNewBranchAddress(e.target.value);
                    setAddBranchError(null);
                  }}
                  placeholder="Ví dụ: Số 120 Kim Mã, Ba Đình"
                  className="w-full h-10 px-3 border border-[#E8DED5] rounded-xl text-sm text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                  required
                />
              </div>

              {addBranchError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
                  {addBranchError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddingBranch(false)}
                  className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingBranch}
                  className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {isSavingBranch ? 'Đang tạo...' : 'Tạo chi nhánh'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Chuyển bàn (R02) */}
      {isMoveModalOpen && selectedTable && selectedOrder && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-[#E8DED5] space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Chuyển bàn {selectedTable.code}
              </h3>
              <button
                type="button"
                onClick={() => setIsMoveModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#4B5563]">
              Chuyển đơn <strong>{selectedOrder.orderCode}</strong> ({selectedOrder.guests} khách, check-in {selectedOrder.checkInTime}) sang một bàn trống tại chi nhánh <strong>{activeBranch}</strong>. Giờ check-in sẽ được giữ nguyên.
            </p>

            {moveCandidateTables.length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                Hiện không còn bàn trống nào tại chi nhánh {activeBranch}.
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                  Chọn bàn trống đích *
                </label>
                <select
                  value={moveTargetTableId}
                  onChange={(e) => {
                    setMoveTargetTableId(e.target.value);
                    setMoveError(null);
                  }}
                  className="w-full h-11 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                >
                  {moveCandidateTables.map((t) => (
                    <option key={t.id} value={t.id}>
                      Bàn {t.code} · {t.area} · {t.capacity} chỗ
                      {selectedOrder.guests > t.capacity ? ' (Vượt sức chứa)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {moveError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
                {moveError}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsMoveModalOpen(false)}
                className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isMovingTable || moveCandidateTables.length === 0}
                onClick={handleConfirmMoveTable}
                className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                {isMovingTable ? 'Đang chuyển...' : 'Xác nhận chuyển bàn'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Dồn bàn (R02) */}
      {isMergeModalOpen && selectedTable && selectedOrder && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-[#E8DED5] space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Dồn bàn {selectedTable.code} vào bàn khác
              </h3>
              <button
                type="button"
                onClick={() => setIsMergeModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#4B5563]">
              Gộp toàn bộ món và <strong>{selectedOrder.guests} khách</strong> của bàn{' '}
              <strong>{selectedTable.code}</strong> ({selectedOrder.orderCode}) vào một bàn đang phục vụ khác trong cùng chi nhánh <strong>{activeBranch}</strong>. Bàn {selectedTable.code} sẽ trở về Trống.
            </p>

            {mergeCandidateTables.length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                Không có bàn đang phục vụ nào khác tại chi nhánh {activeBranch} để dồn.
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-[#1F2937] mb-1.5">
                  Chọn bàn đang phục vụ đích *
                </label>
                <select
                  value={mergeTargetTableId}
                  onChange={(e) => {
                    setMergeTargetTableId(e.target.value);
                    setMergeError(null);
                  }}
                  className="w-full h-11 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                >
                  {mergeCandidateTables.map((t) => {
                    const targetOrd = orders.find(
                      (o) => o.id === t.currentOrderId
                    );
                    const totalAfter =
                      (targetOrd?.guests || t.guests || 0) +
                      selectedOrder.guests;
                    return (
                      <option key={t.id} value={t.id}>
                        Bàn {t.code} · {targetOrd?.orderCode || ''} · Hiện có{' '}
                        {targetOrd?.guests || t.guests || 0} khách → Tổng{' '}
                        {totalAfter}/{t.capacity} chỗ
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {mergeError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-600">
                {mergeError}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsMergeModalOpen(false)}
                className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isMergingTable || mergeCandidateTables.length === 0}
                onClick={handleConfirmMergeTable}
                className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                {isMergingTable ? 'Đang dồn bàn...' : 'Xác nhận dồn bàn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
