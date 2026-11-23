export type UserRole = 'staff' | 'manager' | 'owner';

export interface User {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  roleTitle: string; // 'Nhân viên' | 'Quản lý cửa hàng' | 'Chủ chuỗi'
  avatar: string; // 'NV' | 'QL' | 'CC'
  branchAssigned?: string; // Specific branch or 'Tất cả chi nhánh'
  mustChangePassword?: boolean;
}

export type TableStatus = 'available' | 'occupied';
export type TableArea = 'Khu A' | 'Khu B' | 'Khu C';

export interface Table {
  id: string;
  code: string; // 'A01', 'A10', 'B05', 'C12', etc.
  tableNumber?: number; // 1, 10, 5, 12, etc.
  area: TableArea; // 'Khu A', 'Khu B', 'Khu C'
  capacity: number; // 2, 4, 6
  status: TableStatus;
  currentOrderId?: string;
  guests?: number;
  checkInTime?: string; // '18:30'
  branch?: string; // 'Chi nhánh Nguyễn Trãi', 'Chi nhánh Cầu Giấy', 'Chi nhánh Hà Đông', 'Chi nhánh Thái Hà'
}

export type SetType = 'Lẩu' | 'Kết hợp';

export interface DishItem {
  id?: string;
  name: string;
  category?: string;
  description?: string;
  imageUrl?: string;
  highlight?: boolean;
}

export interface BrothChoice {
  id?: string;
  name: string;
  tag?: string;
  description?: string;
  imageUrl?: string;
}

export type SetDishCategory =
  | 'Nước lẩu'
  | 'Món thịt'
  | 'Rau, nấm, đồ chay'
  | 'Đồ viên'
  | 'Món khai vị'
  | 'Panchan'
  | 'Nước chấm'
  | 'Hoa quả'
  | 'Đồ uống'
  | 'Tráng miệng'
  | 'Món đặc biệt';

export interface SetDishEntry {
  id: string;
  name: string;
  category: SetDishCategory;
  description?: string;
  imageUrl?: string;
  highlight?: boolean;
}

export interface ComboSet {
  id: string;
  name: string;
  badge: 'TIÊU CHUẨN' | 'PHỔ BIẾN' | 'NÂNG CẤP' | 'CAO CẤP';
  badgeNote?: string;
  type: SetType;
  adultPrice: number;
  childPrice: number;
  description: string;
  broths: BrothChoice[];
  highlightItems: string[];
  meats: DishItem[];
  veggiesAndMushrooms: string[];
  meatballs: string[];
  appetizers: DishItem[];
  panchan: string[];
  sauces: string[];
  specialSection?: {
    title: string;
    items: DishItem[];
    note?: string;
  };
  drinksAndDesserts?: {
    drinks: string[];
    fruits: string[];
    desserts: string[];
    iceCream: string;
  };
  dishEntries?: SetDishEntry[];
  details: string[];
  isSelling: boolean;
  iconType: 'combo' | 'hotpot';
  imageUrl: string;
}

export interface OrderItem {
  id: string;
  setId: string;
  setName: string;
  target: 'adult' | 'child'; // 'Người lớn' | 'Trẻ em'
  label: string; // 'Hội Ngộ · Người lớn'
  unitPrice: number;
  quantity: number;
  total: number;
  setSnapshot?: ComboSet; // Snapshot of ComboSet at the time order was placed
}

export type PaymentMethod = 'cash' | 'transfer' | 'pos';

export interface WastePenaltyConfig {
  penaltyAmount: number; // Default: 100000 (100.000 VNĐ)
  unitGrams: number; // Default: 100 (100g)
  updatedAt?: string;
  updatedBy?: string;
}

export interface WastePenaltyHistoryEntry {
  id: string;
  changedBy: string;
  timestamp: string;
  oldPenaltyAmount: number;
  oldUnitGrams: number;
  newPenaltyAmount: number;
  newUnitGrams: number;
}

export interface SetStatusHistoryEntry {
  id: string;
  changedBy: string;
  timestamp: string;
  setId: string;
  setName: string;
  oldStatus: 'Đang bán' | 'Ngừng bán';
  newStatus: 'Đang bán' | 'Ngừng bán';
}

export interface BranchInfo {
  id: string;
  name: string;
  fullName: string;
  address: string;
}

export type ShiftId = 'morning' | 'afternoon' | 'evening';

export interface ShiftConfig {
  id: ShiftId;
  name: string;
  startTime: string; // '06:00'
  endTime: string; // '11:59'
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  isoTimestamp: string;
  username: string;
  userName: string;
  role: UserRole | 'anonymous';
  action: string;
  actionLabel: string;
  targetType: 'auth' | 'order' | 'set' | 'config' | 'table' | 'branch';
  targetId?: string;
  targetName: string;
  branch?: string;
  details?: string;
}

export interface Order {
  id: string;
  orderCode: string; // 'BH-1911-001'
  invoiceCode: string; // 'HD-1911-001'
  tableId: string;
  tableCode: string; // 'A06'
  tableCapacity: number;
  branch: string;
  branchAddress: string;
  guests: number;
  overCapacityWarning?: boolean;
  cashierName: string;
  checkInTime: string;
  checkInDate: string;
  checkOutTime?: string;
  paidAt?: string; // ISO timestamp when checked out
  paidDate?: string; // 'YYYY-MM-DD' local payment date
  items: OrderItem[];
  setSnapshots?: Record<string, ComboSet>; // Preserved set snapshots at order time
  wasteGrams: number; // e.g. 150
  wasteRatePerGram: number; // e.g. 1000 VND/g -> 100.000 VNĐ / 100g
  wastePenaltyAmount?: number; // Snapshot of penaltyAmount at order creation time (e.g. 100000)
  wasteUnitGrams?: number; // Snapshot of unitGrams at order creation time (e.g. 100)
  wasteSurcharge: number;
  subtotalSets: number;
  vatRate: number; // 0.08 (8%)
  vatBase: number;
  vatAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: 'serving' | 'paid';
}

export interface RevenueChartItem {
  key: string;
  label: string;
  valueLabel: string;
  revenueMillion: number;
  totalVnd: number;
  isPeak?: boolean;
}

export interface ShiftRevenueStat {
  shiftId: ShiftId;
  shiftName: string;
  timeRange: string;
  totalRevenue: number;
  paidInvoicesCount: number;
  guestsServedCount: number;
  percentage: number;
}

export interface BranchComparisonItem {
  branchId: string;
  branchName: string;
  totalRevenue: number;
  paidInvoicesCount: number;
  averageInvoiceValue: number;
  guestsServedCount: number;
  rank: number;
}

export interface RevenueReportData {
  scope: string;
  period: 'day' | 'week' | 'month';
  shift: ShiftId | 'all';
  from: string;
  to: string;
  totalRevenue: number;
  subtotalSets: number;
  wasteSurchargeTotal: number;
  vatTotal: number;
  paidInvoicesCount: number;
  guestsServedCount: number;
  breakdown: {
    setTotal: number;
    wasteTotal: number;
    vatTotal: number;
    cashPercentage: number;
    cashAmount: number;
    transferPercentage: number;
    transferAmount: number;
    posPercentage: number;
    posAmount: number;
  };
  chartData: RevenueChartItem[];
  shiftBreakdown: ShiftRevenueStat[];
  branchComparison?: BranchComparisonItem[];
  invoices: Order[];
}

export type ActiveView = 
  | 'tables'
  | 'sets'
  | 'create-order'
  | 'order-detail'
  | 'checkout'
  | 'payment-success'
  | 'revenue';
