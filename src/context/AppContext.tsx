import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  User,
  Table,
  TableArea,
  ComboSet,
  Order,
  ActiveView,
  PaymentMethod,
  WastePenaltyConfig,
  WastePenaltyHistoryEntry,
  SetStatusHistoryEntry,
  SetDishEntry,
  RevenueReportData,
  BranchInfo,
  ShiftId,
  ShiftConfig,
  AuditLogEntry,
} from '../types';
import {
  INITIAL_TABLES,
  INITIAL_SETS,
  INITIAL_ORDERS,
  DEFAULT_WASTE_PENALTY_CONFIG,
  INITIAL_WASTE_PENALTY_HISTORY,
  INITIAL_SET_STATUS_HISTORY,
  INITIAL_MASTER_DISHES,
  BRANCH_LIST,
  DEFAULT_SHIFTS,
  normalizeBranchName,
} from '../data/mockData';

export const VALID_TABLE_AREAS: TableArea[] = ['Khu A', 'Khu B', 'Khu C'];

const AUTH_TOKEN_STORAGE_KEY = 'lp_auth_token';
const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
const KEEPALIVE_INTERVAL_MS = 2 * 60 * 1000; // Refresh token every 2 minutes when active

function getStoredToken(): string | null {
  try {
    return (
      sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ||
      localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
    );
  } catch (_e) {
    return null;
  }
}

function saveStoredToken(token: string | null) {
  try {
    if (token) {
      sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
    sessionStorage.removeItem('lp_session_user');
    localStorage.removeItem('lp_current_user');
  } catch (_e) {}
}

export const getAreaPrefix = (area: string): 'A' | 'B' | 'C' => {
  if (area.includes('B')) return 'B';
  if (area.includes('C')) return 'C';
  return 'A';
};

export const normalizeTableArea = (area?: string, code?: string): TableArea => {
  if (area === 'Khu A' || area === 'Khu B' || area === 'Khu C') {
    return area;
  }
  if (code) {
    const upper = code.trim().toUpperCase();
    if (upper.startsWith('B')) return 'Khu B';
    if (upper.startsWith('C')) return 'Khu C';
  }
  return 'Khu A';
};

export const extractTableNumber = (
  code?: string,
  fallbackNumber?: number
): number => {
  if (
    typeof fallbackNumber === 'number' &&
    !isNaN(fallbackNumber) &&
    fallbackNumber > 0
  ) {
    return Math.floor(fallbackNumber);
  }
  const digits = (code || '').replace(/\D/g, '');
  const parsed = parseInt(digits, 10);
  return isNaN(parsed) || parsed <= 0 ? 1 : parsed;
};

export const buildTableCode = (
  area: string,
  tableNumber: number | string
): string => {
  const prefix = getAreaPrefix(area);
  const parsed =
    typeof tableNumber === 'number'
      ? Math.floor(tableNumber)
      : parseInt(String(tableNumber).replace(/\D/g, ''), 10);
  if (isNaN(parsed) || parsed <= 0) return '';
  return `${prefix}${String(parsed).padStart(2, '0')}`;
};

export const normalizeTableEntry = (
  t: Table,
  branchList: BranchInfo[] = BRANCH_LIST
): Table => {
  const area = normalizeTableArea(t.area, t.code);
  const tableNumber = extractTableNumber(t.code, t.tableNumber);
  const code = buildTableCode(area, tableNumber);
  const branch = normalizeBranchName(t.branch, branchList);
  return {
    ...t,
    branch,
    area,
    tableNumber,
    code,
  };
};

interface AppContextType {
  currentUser: User | null;
  isAuthLoading: boolean;
  authToken: string | null;
  idleExpiredMessage: string | null;
  clearIdleExpiredMessage: () => void;
  activeView: ActiveView;
  selectedTableId: string | null;
  currentOrderId: string | null;
  inspectedInvoice: Order | null;
  selectedBranch: string;
  branches: BranchInfo[];
  shifts: ShiftConfig[];
  tables: Table[];
  sets: ComboSet[];
  orders: Order[];
  editingSetId: string | null;
  editingTableId: string | null;
  notifications: string[];

  // Chain-wide Waste Penalty Configuration & History
  wastePenaltyConfig: WastePenaltyConfig;
  wastePenaltyHistory: WastePenaltyHistoryEntry[];
  setStatusHistory: SetStatusHistoryEntry[];

  // Shared System Dish Catalog
  masterDishes: SetDishEntry[];
  addMasterDish: (dish: Omit<SetDishEntry, 'id'>) => Promise<SetDishEntry>;
  updateMasterDish: (dish: SetDishEntry, oldName?: string) => Promise<void>;

  // Persistent Image Upload, Report & History Fetch
  uploadImage: (dataUrl: string) => Promise<string>;
  refreshSystemState: () => Promise<void>;
  fetchRevenueReport: (params: {
    branch: string;
    period: 'day' | 'week' | 'month';
    from: string;
    to: string;
    shift?: ShiftId | 'all';
  }) => Promise<RevenueReportData>;
  fetchAuditHistory: (params?: {
    action?: string;
    limit?: number;
  }) => Promise<{
    auditLogs: AuditLogEntry[];
    wastePenaltyHistory: WastePenaltyHistoryEntry[];
    setStatusHistory: SetStatusHistoryEntry[];
  }>;

  // Dynamic Branch & Shift Config Actions (Owner only)
  addBranch: (payload: { name: string; address: string }) => Promise<BranchInfo>;
  updateShiftsConfig: (nextShifts: ShiftConfig[]) => Promise<ShiftConfig[]>;

  // Role Permissions
  canEditTables: boolean;
  canAddSet: boolean;
  canEditSets: boolean;
  canEditPrices: boolean;
  canToggleSetStatus: boolean;
  canEditWastePenalty: boolean;
  canViewRevenue: boolean;
  canCreateOrder: boolean;
  canCheckout: boolean;
  canMoveOrMergeTable: boolean;

  // Actions
  login: (
    username: string,
    pass: string
  ) => Promise<{ success: boolean; error?: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
  logout: () => void;
  setActiveView: (view: ActiveView) => void;
  setSelectedTableId: (id: string | null) => void;
  setCurrentOrderId: (id: string | null) => void;
  setInspectedInvoice: (order: Order | null) => void;
  setSelectedBranch: (branch: string) => void;
  setEditingSetId: (id: string | null) => void;
  setEditingTableId: (id: string | null) => void;

  // Business logic (persisted to shared backend database)
  getBranchTables: (requestedBranch?: string) => Table[];
  saveTable: (table: Partial<Table> & { id: string }) => Promise<Table>;
  addTable: (
    table: Omit<Table, 'id' | 'status'> & { branch?: string }
  ) => Promise<Table>;
  deleteTable: (tableId: string) => Promise<void>;

  saveSet: (set: ComboSet) => Promise<ComboSet>;
  addSet: (set: Omit<ComboSet, 'id'> | ComboSet) => Promise<ComboSet>;
  toggleSetStatus: (
    setId: string,
    newIsSelling: boolean
  ) => Promise<{ success: boolean; message: string }>;

  updateWastePenaltyConfig: (
    penaltyAmount: number,
    unitGrams: number
  ) => Promise<{ success: boolean; message: string }>;

  createOrderForTable: (
    tableId: string,
    guests: number,
    selectedItems: { set: ComboSet; adultCount: number; childCount: number }[]
  ) => Promise<Order>;

  addItemsToOrder: (
    orderId: string,
    newItems: { set: ComboSet; adultCount: number; childCount: number }[]
  ) => Promise<Order>;

  moveOrderTable: (orderId: string, targetTableId: string) => Promise<Order>;
  mergeOrderTables: (sourceOrderId: string, targetTableId: string) => Promise<Order>;

  updateOrderWaste: (orderId: string, wasteGrams: number) => Promise<void>;

  checkoutOrder: (
    orderId: string,
    paymentMethod: PaymentMethod,
    wasteGrams?: number
  ) => Promise<Order>;

  clearNotifications: () => void;
  formatVND: (amount: number) => string;
  formatNumberVN: (amount: number) => string;
  formatWastePenalty: (penaltyAmount?: number, unitGrams?: number) => string;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function cleanupLegacyLocalStorage() {
  try {
    const legacyKeys = [
      'lp_tables',
      'lp_tables_v2',
      'lp_tables_v3',
      'lp_sets',
      'lp_orders',
      'lp_orders_v2',
      'lp_orders_v3',
      'lp_waste_penalty_config',
      'lp_waste_penalty_history',
      'lp_set_status_history',
      'lp_master_dishes',
      'lp_master_dishes_v2',
      'lp_session_user',
      'lp_current_user',
    ];
    legacyKeys.forEach((k) => localStorage.removeItem(k));
    sessionStorage.removeItem('lp_session_user');
  } catch (_e) {}
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  // Default user MUST be null until authenticated by server
  const [authToken, setAuthToken] = useState<string | null>(() => {
    cleanupLegacyLocalStorage();
    return getStoredToken();
  });
  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(() =>
    Boolean(getStoredToken())
  );
  const [idleExpiredMessage, setIdleExpiredMessage] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('tables');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
  const [inspectedInvoice, setInspectedInvoice] = useState<Order | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<string>('Đào Duy Anh');

  // Shared system data states (authoritative source: backend /api/state)
  const [branches, setBranches] = useState<BranchInfo[]>(BRANCH_LIST);
  const branchesRef = useRef<BranchInfo[]>(branches);
  branchesRef.current = branches;

  const [shifts, setShifts] = useState<ShiftConfig[]>(DEFAULT_SHIFTS);
  const [wastePenaltyConfig, setWastePenaltyConfig] =
    useState<WastePenaltyConfig>(DEFAULT_WASTE_PENALTY_CONFIG);
  const [wastePenaltyHistory, setWastePenaltyHistory] = useState<
    WastePenaltyHistoryEntry[]
  >(INITIAL_WASTE_PENALTY_HISTORY);
  const [setStatusHistory, setSetStatusHistory] = useState<
    SetStatusHistoryEntry[]
  >(INITIAL_SET_STATUS_HISTORY);
  const [masterDishes, setMasterDishes] = useState<SetDishEntry[]>(
    INITIAL_MASTER_DISHES
  );
  const [tables, setTables] = useState<Table[]>(() =>
    INITIAL_TABLES.map((t) => normalizeTableEntry(t, BRANCH_LIST))
  );
  const [sets, setSets] = useState<ComboSet[]>(INITIAL_SETS);
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);

  const [editingSetId, setEditingSetId] = useState<string | null>(
    'set-buffet-149k'
  );
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<string[]>([]);

  const lastVersionRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(Date.now());
  const lastKeepaliveRef = useRef<number>(Date.now());

  const clearIdleExpiredMessage = useCallback(() => {
    setIdleExpiredMessage(null);
  }, []);

  const clearSession = useCallback(() => {
    saveStoredToken(null);
    authTokenRef.current = null;
    setAuthToken(null);
    setCurrentUser(null);
    setSelectedTableId(null);
    setCurrentOrderId(null);
    setInspectedInvoice(null);
    setActiveView('tables');
  }, []);

  const handleIdleExpire = useCallback(async () => {
    const token = authTokenRef.current;
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (_e) {}
    }
    setIdleExpiredMessage('Phiên đã hết hạn do không hoạt động');
    clearSession();
  }, [clearSession]);

  // Centralized fetch helper sending Authorization: Bearer <token> on every request
  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      const token = authTokenRef.current;
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(input, {
        ...init,
        headers,
      });
      if (
        res.status === 401 &&
        typeof input === 'string' &&
        !input.includes('/api/auth/login')
      ) {
        try {
          const errClone = res.clone();
          const errBody = await errClone.json().catch(() => ({}));
          if (
            errBody?.code === 'SESSION_EXPIRED' ||
            (typeof errBody?.error === 'string' &&
              errBody.error.includes('không hoạt động'))
          ) {
            setIdleExpiredMessage('Phiên đã hết hạn do không hoạt động');
          }
        } catch (_e) {}
        clearSession();
      } else if (res.status === 403) {
        try {
          const errClone = res.clone();
          const errBody = await errClone.json().catch(() => ({}));
          if (errBody?.code === 'PASSWORD_CHANGE_REQUIRED') {
            setCurrentUser((prev) =>
              prev ? { ...prev, mustChangePassword: true } : null
            );
          }
        } catch (_e) {}
      }
      return res;
    },
    [clearSession]
  );

  // Apply authoritative state payload from backend
  const applyServerState = useCallback((data: any) => {
    if (!data || typeof data !== 'object') return;
    if (typeof data.version === 'number') {
      lastVersionRef.current = data.version;
    }
    let nextBranches = branchesRef.current;
    if (Array.isArray(data.branches) && data.branches.length > 0) {
      nextBranches = data.branches;
      branchesRef.current = nextBranches;
      setBranches(data.branches);
    }
    if (Array.isArray(data.shifts) && data.shifts.length === 3) {
      setShifts(data.shifts);
    }
    if (Array.isArray(data.tables)) {
      setTables(
        data.tables.map((t: Table) => normalizeTableEntry(t, nextBranches))
      );
    }
    if (Array.isArray(data.sets)) {
      setSets(data.sets);
    }
    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
      setInspectedInvoice((prev) => {
        if (!prev) return null;
        const updated = data.orders.find((o: Order) => o.id === prev.id);
        return updated || prev;
      });
    }
    if (Array.isArray(data.masterDishes)) {
      setMasterDishes(data.masterDishes);
    }
    if (
      data.wastePenaltyConfig &&
      typeof data.wastePenaltyConfig.penaltyAmount === 'number'
    ) {
      setWastePenaltyConfig(data.wastePenaltyConfig);
    }
    if (Array.isArray(data.wastePenaltyHistory)) {
      setWastePenaltyHistory(data.wastePenaltyHistory);
    }
    if (Array.isArray(data.setStatusHistory)) {
      setSetStatusHistory(data.setStatusHistory);
    }
  }, []);

  // Fetch latest shared system state from backend database
  const refreshSystemState = useCallback(async () => {
    try {
      const res = await authFetch('/api/state', {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = await res.json();
      applyServerState(data);
    } catch (_err) {
      // Ignore transient network errors
    }
  }, [applyServerState, authFetch]);

  // Verify existing session token on app startup (persists session across F5 if valid)
  useEffect(() => {
    const initialToken = getStoredToken();
    if (!initialToken) {
      setIsAuthLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${initialToken}`,
            'Cache-Control': 'no-cache',
          },
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (!cancelled) {
            if (errData?.code === 'SESSION_EXPIRED') {
              setIdleExpiredMessage('Phiên đã hết hạn do không hoạt động');
            }
            clearSession();
          }
          return;
        }
        const data = await res.json();
        if (!cancelled && data?.user) {
          authTokenRef.current = initialToken;
          setAuthToken(initialToken);
          setCurrentUser(data.user);
          lastActivityRef.current = Date.now();
          lastKeepaliveRef.current = Date.now();
          if (
            data.user.branchAssigned &&
            data.user.branchAssigned !== 'Tất cả chi nhánh'
          ) {
            setSelectedBranch(
              normalizeBranchName(data.user.branchAssigned, branchesRef.current)
            );
          }
        } else if (!cancelled) {
          clearSession();
        }
      } catch (_err) {
        if (!cancelled) clearSession();
      } finally {
        if (!cancelled) setIsAuthLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  // 15-minute inactivity auto-lock + periodic keepalive on genuine user activity
  useEffect(() => {
    if (!authToken || !currentUser) return;

    lastActivityRef.current = Date.now();
    lastKeepaliveRef.current = Date.now();
    let lastThrottle = 0;

    const recordActivity = () => {
      const now = Date.now();
      if (now - lastThrottle < 1000) return;
      lastThrottle = now;
      lastActivityRef.current = now;
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ];
    activityEvents.forEach((ev) =>
      window.addEventListener(ev, recordActivity, { passive: true })
    );

    const checkInterval = window.setInterval(async () => {
      const now = Date.now();
      const idleElapsed = now - lastActivityRef.current;

      if (idleElapsed >= IDLE_TIMEOUT_MS) {
        window.clearInterval(checkInterval);
        await handleIdleExpire();
        return;
      }

      // If user interacted recently and last keepalive was > 2 mins ago, refresh token
      if (
        now - lastKeepaliveRef.current >= KEEPALIVE_INTERVAL_MS &&
        lastActivityRef.current > lastKeepaliveRef.current - 5000
      ) {
        const currentTok = authTokenRef.current;
        if (!currentTok) return;
        try {
          const res = await fetch('/api/auth/keepalive', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${currentTok}`,
            },
          });
          if (res.status === 401) {
            await handleIdleExpire();
            return;
          }
          if (res.ok) {
            const data = await res.json().catch(() => ({}));
            if (data?.token) {
              saveStoredToken(data.token);
              authTokenRef.current = data.token;
              setAuthToken(data.token);
              lastKeepaliveRef.current = Date.now();
            }
          }
        } catch (_e) {}
      }
    }, 5000);

    return () => {
      activityEvents.forEach((ev) =>
        window.removeEventListener(ev, recordActivity)
      );
      window.clearInterval(checkInterval);
    };
  }, [authToken, currentUser, handleIdleExpire]);

  // Load state + SSE sync only when authenticated and password change is completed
  useEffect(() => {
    if (!authToken || !currentUser || currentUser.mustChangePassword) return;

    refreshSystemState();

    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource(
        `/api/events?token=${encodeURIComponent(authToken)}`
      );
      eventSource.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (!parsed.version || parsed.version !== lastVersionRef.current) {
            refreshSystemState();
          }
        } catch (_e) {
          refreshSystemState();
        }
      };
    } catch (_e) {}

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshSystemState();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const pollInterval = window.setInterval(() => {
      refreshSystemState();
    }, 4000);

    return () => {
      if (eventSource) {
        eventSource.close();
      }
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(pollInterval);
    };
  }, [authToken, currentUser, refreshSystemState]);

  // Role permissions (derived strictly from server-verified currentUser)
  const userRole = currentUser?.role;
  const canEditTables = userRole === 'manager';
  const canAddSet = userRole === 'owner';
  const canEditSets = userRole === 'owner' || userRole === 'manager';
  const canEditPrices = userRole === 'owner';
  const canToggleSetStatus = userRole === 'owner';
  const canEditWastePenalty = userRole === 'owner';
  const canViewRevenue = userRole === 'manager' || userRole === 'owner';
  const canCreateOrder = userRole === 'staff';
  const canCheckout = userRole === 'staff';
  const canMoveOrMergeTable =
    userRole === 'staff' || userRole === 'manager' || userRole === 'owner';

  // Upload image to persistent server storage (/uploads/...)
  const uploadImage = async (dataUrl: string): Promise<string> => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      return dataUrl;
    }
    const res = await authFetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || 'Không thể tải ảnh lên hệ thống lưu trữ.'
      );
    }
    const data = await res.json();
    return data.url || dataUrl;
  };

  const addMasterDish = async (
    dish: Omit<SetDishEntry, 'id'>
  ): Promise<SetDishEntry> => {
    const res = await authFetch('/api/master-dishes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dish }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Không thể thêm món vào danh mục chung.');
    }
    const data = await res.json();
    if (Array.isArray(data.masterDishes)) {
      setMasterDishes(data.masterDishes);
    }
    return data.dish;
  };

  const updateMasterDish = async (
    updatedDish: SetDishEntry,
    oldName?: string
  ): Promise<void> => {
    const res = await authFetch('/api/master-dishes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dish: updatedDish, oldName }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Không thể cập nhật món ăn.');
    }
    const data = await res.json();
    if (Array.isArray(data.masterDishes)) setMasterDishes(data.masterDishes);
    if (Array.isArray(data.sets)) setSets(data.sets);
  };

  const login = async (
    username: string,
    pass: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password: pass }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token || !data?.user) {
        return {
          success: false,
          error: data?.error || 'Sai tên đăng nhập hoặc mật khẩu',
        };
      }

      setIdleExpiredMessage(null);
      lastActivityRef.current = Date.now();
      lastKeepaliveRef.current = Date.now();
      saveStoredToken(data.token);
      authTokenRef.current = data.token;
      setAuthToken(data.token);
      setCurrentUser(data.user);
      if (
        data.user.branchAssigned &&
        data.user.branchAssigned !== 'Tất cả chi nhánh'
      ) {
        setSelectedBranch(
          normalizeBranchName(data.user.branchAssigned, branchesRef.current)
        );
      }
      setActiveView('tables');
      setSelectedTableId(null);
      setCurrentOrderId(null);
      setInspectedInvoice(null);
      return { success: true };
    } catch (_err) {
      return {
        success: false,
        error: 'Lỗi kết nối máy chủ khi đăng nhập.',
      };
    }
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string; message?: string }> => {
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        return {
          success: false,
          error: data?.error || 'Không thể đổi mật khẩu.',
        };
      }
      if (data.token) {
        saveStoredToken(data.token);
        authTokenRef.current = data.token;
        setAuthToken(data.token);
      }
      lastActivityRef.current = Date.now();
      lastKeepaliveRef.current = Date.now();
      setCurrentUser(data.user);
      setActiveView('tables');
      return {
        success: true,
        message: data.message || 'Đổi mật khẩu thành công.',
      };
    } catch (_err) {
      return {
        success: false,
        error: 'Lỗi kết nối máy chủ khi đổi mật khẩu.',
      };
    }
  };

  const logout = async () => {
    const token = authTokenRef.current;
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (_e) {}
    }
    setIdleExpiredMessage(null);
    clearSession();
  };

  const formatNumberVN = (amount: number): string => {
    return new Intl.NumberFormat('vi-VN').format(amount);
  };

  const formatVND = (amount: number): string => {
    return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
  };

  const formatWastePenalty = (
    penaltyAmount?: number,
    unitGrams?: number
  ): string => {
    const p = penaltyAmount ?? wastePenaltyConfig.penaltyAmount;
    const g = unitGrams ?? wastePenaltyConfig.unitGrams;
    return `${formatNumberVN(p)} VNĐ / ${g}g`;
  };

  const getBranchTables = (requestedBranch?: string): Table[] => {
    const target = normalizeBranchName(
      requestedBranch || selectedBranch,
      branches
    );
    return tables.filter(
      (t) => normalizeBranchName(t.branch, branches) === target
    );
  };

  // Persist table edits to backend database
  const saveTable = async (
    updated: Partial<Table> & { id: string }
  ): Promise<Table> => {
    const res = await authFetch(
      `/api/tables/${encodeURIComponent(updated.id)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ table: updated }),
      }
    );

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || 'Không thể lưu thay đổi thông tin bàn.'
      );
    }

    const data = await res.json();
    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    }
    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
    }
    const savedTable = data.table
      ? normalizeTableEntry(data.table, branches)
      : (updated as Table);
    setNotifications((prev) => [
      `Đã cập nhật thông tin bàn ${savedTable.code}`,
      ...prev,
    ]);
    return savedTable;
  };

  // Persist new table to backend database
  const addTable = async (
    newTableData: Omit<Table, 'id' | 'status'> & { branch?: string }
  ): Promise<Table> => {
    const newId = `tbl-${Date.now()}`;
    const area = normalizeTableArea(newTableData.area, newTableData.code);
    const tableNumber = extractTableNumber(
      newTableData.code,
      newTableData.tableNumber
    );
    const code = buildTableCode(area, tableNumber);
    const branch = normalizeBranchName(
      newTableData.branch || selectedBranch,
      branches
    );

    const payload: Table = {
      ...newTableData,
      branch,
      area,
      tableNumber,
      code,
      id: newId,
      status: 'available',
    };

    const res = await authFetch('/api/tables', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ table: payload }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || 'Không thể thêm bàn mới vào hệ thống.'
      );
    }

    const data = await res.json();
    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    }
    const createdTable = data.table
      ? normalizeTableEntry(data.table, branches)
      : payload;
    setSelectedTableId(createdTable.id);
    setNotifications((prev) => [
      `Đã thêm bàn mới ${createdTable.code}`,
      ...prev,
    ]);
    return createdTable;
  };

  // Persist table deletion to backend database
  const deleteTable = async (tableId: string): Promise<void> => {
    const res = await authFetch(`/api/tables/${encodeURIComponent(tableId)}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Không thể xóa bàn khỏi hệ thống.');
    }

    const data = await res.json();
    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    } else {
      setTables((prev) => prev.filter((t) => t.id !== tableId));
    }

    if (selectedTableId === tableId) {
      setSelectedTableId(null);
    }
    if (editingTableId === tableId) {
      setEditingTableId(null);
    }
  };

  // Add Branch (Owner only)
  const addBranch = async (payload: {
    name: string;
    address: string;
  }): Promise<BranchInfo> => {
    const res = await authFetch('/api/branches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.branch) {
      throw new Error(data?.error || 'Không thể thêm chi nhánh mới.');
    }
    if (Array.isArray(data.branches)) {
      branchesRef.current = data.branches;
      setBranches(data.branches);
    }
    setNotifications((prev) => [
      `Đã thêm chi nhánh ${data.branch.name}`,
      ...prev,
    ]);
    return data.branch as BranchInfo;
  };

  // Update Shift Configuration (Owner only)
  const updateShiftsConfig = async (
    nextShifts: ShiftConfig[]
  ): Promise<ShiftConfig[]> => {
    const res = await authFetch('/api/config/shifts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shifts: nextShifts }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data?.shifts)) {
      throw new Error(data?.error || 'Không thể cập nhật cấu hình ca làm việc.');
    }
    setShifts(data.shifts);
    setNotifications((prev) => ['Đã cập nhật cấu hình ca làm việc.', ...prev]);
    return data.shifts as ShiftConfig[];
  };

  // Update Chain-wide Waste Penalty Config in backend database
  const updateWastePenaltyConfig = async (
    penaltyAmount: number,
    unitGrams: number
  ): Promise<{ success: boolean; message: string }> => {
    if (userRole !== 'owner') {
      const denyMsg =
        'Bạn không có quyền thay đổi mức phạt. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.';
      setNotifications((prev) => [denyMsg, ...prev]);
      return { success: false, message: denyMsg };
    }

    if (isNaN(penaltyAmount) || penaltyAmount <= 0) {
      return { success: false, message: 'Giá phạt phải lớn hơn 0.' };
    }
    if (isNaN(unitGrams) || unitGrams <= 0) {
      return { success: false, message: 'Khối lượng phải lớn hơn 0g.' };
    }

    try {
      const response = await authFetch('/api/config/waste-penalty', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          penaltyAmount,
          unitGrams,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const errMsg =
          errData.error ||
          'Bạn không có quyền thay đổi mức phạt. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.';
        setNotifications((prev) => [errMsg, ...prev]);
        return { success: false, message: errMsg };
      }

      const data = await response.json();
      if (data.config) {
        setWastePenaltyConfig(data.config);
      }
      if (Array.isArray(data.history)) {
        setWastePenaltyHistory(data.history);
      }
      setNotifications((prev) => [
        'Đã cập nhật mức phạt thức ăn thừa.',
        ...prev,
      ]);
      return {
        success: true,
        message: 'Đã cập nhật mức phạt thức ăn thừa.',
      };
    } catch (_err) {
      return {
        success: false,
        message: 'Lỗi kết nối máy chủ khi lưu mức phạt thức ăn thừa.',
      };
    }
  };

  // Toggle Set Status in backend database
  const toggleSetStatus = async (
    setId: string,
    newIsSelling: boolean
  ): Promise<{ success: boolean; message: string }> => {
    if (userRole !== 'owner') {
      const denyMsg =
        'Bạn không có quyền thay đổi trạng thái Set. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.';
      setNotifications((prev) => [denyMsg, ...prev]);
      return { success: false, message: denyMsg };
    }

    const targetSet = sets.find((s) => s.id === setId);
    if (!targetSet) {
      return { success: false, message: 'Không tìm thấy Set ăn.' };
    }

    try {
      const response = await authFetch(
        `/api/sets/${encodeURIComponent(setId)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            isSelling: newIsSelling,
          }),
        }
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const errMsg =
          errData.error ||
          'Bạn không có quyền thay đổi trạng thái Set. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.';
        setNotifications((prev) => [errMsg, ...prev]);
        return { success: false, message: errMsg };
      }

      const data = await response.json();
      if (Array.isArray(data.sets)) {
        setSets(data.sets);
      } else {
        setSets((prev) =>
          prev.map((s) =>
            s.id === setId ? { ...s, isSelling: newIsSelling } : s
          )
        );
      }
      if (Array.isArray(data.history)) {
        setSetStatusHistory(data.history);
      }

      const newStatusLabel: 'Đang bán' | 'Ngừng bán' = newIsSelling
        ? 'Đang bán'
        : 'Ngừng bán';
      const successMsg = `Đã chuyển trạng thái ${targetSet.name} sang "${newStatusLabel}".`;
      setNotifications((prev) => [successMsg, ...prev]);

      return {
        success: true,
        message: successMsg,
      };
    } catch (_err) {
      return {
        success: false,
        message: 'Lỗi kết nối máy chủ khi cập nhật trạng thái Set ăn.',
      };
    }
  };

  // Save edited Set & image to backend database and await confirmation
  const saveSet = async (updatedSet: ComboSet): Promise<ComboSet> => {
    if (userRole !== 'owner' && userRole !== 'manager') {
      const msg = 'Bạn không có quyền chỉnh sửa Set ăn.';
      setNotifications((prev) => [msg, ...prev]);
      throw new Error(msg);
    }

    const existingSet = sets.find((s) => s.id === updatedSet.id);
    const existingIsSelling = existingSet
      ? existingSet.isSelling !== false
      : true;
    const updatedIsSelling = updatedSet.isSelling !== false;

    if (
      existingSet &&
      existingIsSelling !== updatedIsSelling &&
      userRole !== 'owner'
    ) {
      const denyMsg =
        'Bạn không có quyền thay đổi trạng thái Set. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.';
      setNotifications((prev) => [denyMsg, ...prev]);
      throw new Error(denyMsg);
    }

    let persistedImageUrl = updatedSet.imageUrl;
    if (persistedImageUrl && persistedImageUrl.startsWith('data:image/')) {
      persistedImageUrl = await uploadImage(persistedImageUrl);
    }

    const payloadSet: ComboSet = {
      ...updatedSet,
      imageUrl: persistedImageUrl,
    };

    const response = await authFetch(
      `/api/sets/${encodeURIComponent(updatedSet.id)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          set: payloadSet,
        }),
      }
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const errMsg =
        errData.error || 'Không thể lưu thay đổi Set ăn vào hệ thống.';
      setNotifications((prev) => [errMsg, ...prev]);
      throw new Error(errMsg);
    }

    const data = await response.json();
    if (Array.isArray(data.sets)) {
      setSets(data.sets);
    }
    if (Array.isArray(data.setStatusHistory)) {
      setSetStatusHistory(data.setStatusHistory);
    }

    const savedSet: ComboSet = data.set || payloadSet;
    return savedSet;
  };

  // Create new Set & image in backend database and await confirmation
  const addSet = async (
    newSetData: Omit<ComboSet, 'id'> | ComboSet
  ): Promise<ComboSet> => {
    if (userRole !== 'owner') {
      const msg =
        'Bạn không có quyền thêm Set ăn mới. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.';
      setNotifications((prev) => [msg, ...prev]);
      throw new Error(msg);
    }

    const newId =
      'id' in newSetData && newSetData.id ? newSetData.id : `set-${Date.now()}`;

    let persistedImageUrl = newSetData.imageUrl;
    if (persistedImageUrl && persistedImageUrl.startsWith('data:image/')) {
      persistedImageUrl = await uploadImage(persistedImageUrl);
    }

    const payloadSet: ComboSet = {
      ...newSetData,
      id: newId,
      imageUrl: persistedImageUrl,
    };

    const response = await authFetch('/api/sets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        set: payloadSet,
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const errMsg =
        errData.error || 'Không thể tạo Set ăn mới trên hệ thống.';
      setNotifications((prev) => [errMsg, ...prev]);
      throw new Error(errMsg);
    }

    const data = await response.json();
    if (Array.isArray(data.sets)) {
      setSets(data.sets);
    }
    const createdSet: ComboSet = data.set || payloadSet;
    setEditingSetId(createdSet.id);
    return createdSet;
  };

  // Create new order for available table (awaits server atomic lock & pricing)
  const createOrderForTable = async (
    tableId: string,
    guests: number,
    selectedItems: { set: ComboSet; adultCount: number; childCount: number }[]
  ): Promise<Order> => {
    const validSelectedItems = selectedItems.filter((si) => {
      const latestSet = sets.find((s) => s.id === si.set.id) || si.set;
      return (
        latestSet.isSelling !== false &&
        (si.adultCount > 0 || si.childCount > 0)
      );
    });

    if (validSelectedItems.length === 0) {
      throw new Error('Vui lòng chọn ít nhất 1 suất buffet đang bán.');
    }

    const res = await authFetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableId,
        guests,
        items: validSelectedItems.map((si) => ({
          setId: si.set.id,
          adultCount: si.adultCount,
          childCount: si.childCount,
        })),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.order) {
      if (res.status === 409) {
        refreshSystemState();
      }
      throw new Error(data?.error || 'Không thể tạo đơn hàng.');
    }

    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    }
    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
    }

    const createdOrder: Order = data.order;
    setCurrentOrderId(createdOrder.id);
    setSelectedTableId(createdOrder.tableId);
    setNotifications((prev) => [
      `Đã tạo đơn ${createdOrder.orderCode} cho bàn ${createdOrder.tableCode}`,
      ...prev,
    ]);

    return createdOrder;
  };

  // Add items to serving order (awaits server pricing & persistence)
  const addItemsToOrder = async (
    orderId: string,
    newItems: { set: ComboSet; adultCount: number; childCount: number }[]
  ): Promise<Order> => {
    const sellingNewItems = newItems.filter((ni) => {
      const latestSet = sets.find((s) => s.id === ni.set.id) || ni.set;
      return (
        latestSet.isSelling !== false &&
        (ni.adultCount > 0 || ni.childCount > 0)
      );
    });

    if (sellingNewItems.length === 0) {
      throw new Error('Vui lòng chọn số lượng món cần gọi thêm.');
    }

    const res = await authFetch(
      `/api/orders/${encodeURIComponent(orderId)}/items`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addedItems: sellingNewItems.map((ni) => ({
            setId: ni.set.id,
            adultCount: ni.adultCount,
            childCount: ni.childCount,
          })),
        }),
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.order) {
      throw new Error(data?.error || 'Không thể cập nhật món gọi thêm.');
    }

    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    }
    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
    }
    return data.order;
  };

  // Move serving order to an available table in the same branch
  const moveOrderTable = async (
    orderId: string,
    targetTableId: string
  ): Promise<Order> => {
    const res = await authFetch(
      `/api/orders/${encodeURIComponent(orderId)}/move-table`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetTableId }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.order) {
      throw new Error(data?.error || 'Không thể chuyển bàn.');
    }
    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    }
    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
    }
    setSelectedTableId(data.order.tableId);
    setCurrentOrderId(data.order.id);
    return data.order as Order;
  };

  // Merge serving order A into occupied table B in the same branch
  const mergeOrderTables = async (
    sourceOrderId: string,
    targetTableId: string
  ): Promise<Order> => {
    const res = await authFetch(
      `/api/orders/${encodeURIComponent(sourceOrderId)}/merge-table`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetTableId }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.order) {
      throw new Error(data?.error || 'Không thể dồn bàn.');
    }
    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    }
    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
    }
    setSelectedTableId(data.order.tableId);
    setCurrentOrderId(data.order.id);
    return data.order as Order;
  };

  const updateOrderWaste = async (
    orderId: string,
    wasteGrams: number
  ): Promise<void> => {
    const res = await authFetch(
      `/api/orders/${encodeURIComponent(orderId)}/waste`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wasteGrams }),
      }
    );

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
    }
  };

  // Checkout order strictly against server (awaits 200 OK; 409 on already-paid; 400 on invalid method)
  const checkoutOrder = async (
    orderId: string,
    paymentMethod: PaymentMethod,
    wasteGrams?: number
  ): Promise<Order> => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      throw new Error('Không tìm thấy đơn hàng cần thanh toán.');
    }

    const finalWasteGrams =
      wasteGrams !== undefined ? Math.max(0, wasteGrams) : targetOrder.wasteGrams;

    const res = await authFetch(
      `/api/orders/${encodeURIComponent(orderId)}/checkout`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod,
          wasteGrams: finalWasteGrams,
        }),
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.order) {
      throw new Error(
        data?.error || 'Thanh toán thất bại. Vui lòng thử lại.'
      );
    }

    const serverCompletedOrder: Order = data.order;

    if (Array.isArray(data.tables)) {
      setTables(data.tables.map((t: Table) => normalizeTableEntry(t, branches)));
    } else {
      setTables((prev) =>
        prev.map((t) =>
          t.id === serverCompletedOrder.tableId
            ? {
                ...t,
                status: 'available',
                currentOrderId: undefined,
                guests: undefined,
                checkInTime: undefined,
              }
            : t
        )
      );
    }

    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
    } else {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === serverCompletedOrder.id ? serverCompletedOrder : o
        )
      );
    }

    setInspectedInvoice(serverCompletedOrder);
    setCurrentOrderId(serverCompletedOrder.id);
    setNotifications((prev) => [
      `Hóa đơn ${serverCompletedOrder.invoiceCode} đã thanh toán thành công`,
      ...prev,
    ]);

    return serverCompletedOrder;
  };

  const fetchRevenueReport = useCallback(
    async (params: {
      branch: string;
      period: 'day' | 'week' | 'month';
      from: string;
      to: string;
      shift?: ShiftId | 'all';
    }): Promise<RevenueReportData> => {
      const qs = new URLSearchParams({
        branch: params.branch,
        period: params.period,
        from: params.from,
        to: params.to,
        shift: params.shift || 'all',
      });
      const res = await authFetch(`/api/reports/revenue?${qs.toString()}`, {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Không thể tải báo cáo doanh thu.');
      }
      return data as RevenueReportData;
    },
    [authFetch]
  );

  const fetchAuditHistory = useCallback(
    async (params?: { action?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.action) qs.set('action', params.action);
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await authFetch(`/api/history?${qs.toString()}`, {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Không thể tải nhật ký giao dịch.');
      }
      return {
        auditLogs: (data.auditLogs || []) as AuditLogEntry[],
        wastePenaltyHistory: (data.wastePenaltyHistory || []) as WastePenaltyHistoryEntry[],
        setStatusHistory: (data.setStatusHistory || []) as SetStatusHistoryEntry[],
      };
    },
    [authFetch]
  );

  const clearNotifications = () => {
    setNotifications([]);
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isAuthLoading,
        authToken,
        idleExpiredMessage,
        clearIdleExpiredMessage,
        activeView,
        selectedTableId,
        currentOrderId,
        inspectedInvoice,
        selectedBranch,
        branches,
        shifts,
        tables,
        sets,
        orders,
        editingSetId,
        editingTableId,
        notifications,
        wastePenaltyConfig,
        wastePenaltyHistory,
        setStatusHistory,
        masterDishes,
        addMasterDish,
        updateMasterDish,
        uploadImage,
        refreshSystemState,
        fetchRevenueReport,
        fetchAuditHistory,
        addBranch,
        updateShiftsConfig,
        canEditTables,
        canAddSet,
        canEditSets,
        canEditPrices,
        canToggleSetStatus,
        canEditWastePenalty,
        canViewRevenue,
        canCreateOrder,
        canCheckout,
        canMoveOrMergeTable,
        login,
        changePassword,
        logout,
        setActiveView,
        setSelectedTableId,
        setCurrentOrderId,
        setInspectedInvoice,
        setSelectedBranch,
        setEditingSetId,
        setEditingTableId,
        getBranchTables,
        saveTable,
        addTable,
        deleteTable,
        saveSet,
        addSet,
        toggleSetStatus,
        updateWastePenaltyConfig,
        createOrderForTable,
        addItemsToOrder,
        moveOrderTable,
        mergeOrderTables,
        updateOrderWaste,
        checkoutOrder,
        clearNotifications,
        formatVND,
        formatNumberVN,
        formatWastePenalty,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
