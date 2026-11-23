import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cron from 'node-cron';
import {
  User,
  UserRole,
  Table,
  TableArea,
  ComboSet,
  Order,
  OrderItem,
  PaymentMethod,
  WastePenaltyConfig,
  WastePenaltyHistoryEntry,
  SetStatusHistoryEntry,
  SetDishEntry,
  RevenueChartItem,
  RevenueReportData,
  BranchInfo,
  ShiftId,
  ShiftConfig,
  ShiftRevenueStat,
  BranchComparisonItem,
  AuditLogEntry,
} from './src/types';
import {
  USERS,
  INITIAL_TABLES,
  INITIAL_SETS,
  INITIAL_ORDERS,
  DEFAULT_WASTE_PENALTY_CONFIG,
  INITIAL_WASTE_PENALTY_HISTORY,
  INITIAL_SET_STATUS_HISTORY,
  INITIAL_MASTER_DISHES,
  BRANCH_LIST,
  DEFAULT_SHIFTS,
  resolveBranchStrict,
  normalizeBranchName,
  getBranchInfo,
} from './src/data/mockData';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE_PATH = path.join(DATA_DIR, 'system-db.json');

const JWT_SECRET = process.env.JWT_SECRET || 'lau-phan-pos-jwt-secret-2026';
const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
const JWT_EXPIRES_IN = '15m';
const MAX_BACKUPS_TO_KEEP = 14;

// Ensure storage directories exist
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(BACKUPS_DIR, { recursive: true });

interface StoredUser extends User {
  passwordHash: string;
}

interface SystemDatabaseState {
  version: number;
  updatedAt: string;
  users: StoredUser[];
  branches: BranchInfo[];
  shifts: ShiftConfig[];
  tables: Table[];
  sets: ComboSet[];
  orders: Order[];
  masterDishes: SetDishEntry[];
  wastePenaltyConfig: WastePenaltyConfig;
  wastePenaltyHistory: WastePenaltyHistoryEntry[];
  setStatusHistory: SetStatusHistoryEntry[];
  auditLogs: AuditLogEntry[];
}

interface AuthenticatedRequest extends express.Request {
  authUser?: User;
  authJti?: string;
  authTokenMustChange?: boolean;
}

// Track active session last activity timestamps & explicitly revoked tokens
const activeSessionLastSeen = new Map<string, number>();
const revokedTokens = new Set<string>();

function toLocalISODate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalVNDate(date = new Date()): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}

function toLocalHHMM(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function toLocalHHMMSS(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatTimestampNow(date = new Date()): string {
  return `${toLocalVNDate(date)} ${toLocalHHMM(date)}`;
}

function formatAuditTimestampNow(date = new Date()): string {
  return `${toLocalVNDate(date)} ${toLocalHHMMSS(date)}`;
}

function parseTimeToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

function sanitizePublicUser(u: StoredUser | User): User {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    roleTitle: u.roleTitle,
    avatar: u.avatar,
    branchAssigned: u.branchAssigned,
    mustChangePassword: Boolean(u.mustChangePassword),
  };
}

function hasBranchAccess(
  authUser: User,
  targetBranchName: string,
  branchList: BranchInfo[]
): boolean {
  if (authUser.role === 'owner') return true;
  if (!authUser.branchAssigned || authUser.branchAssigned === 'Tất cả chi nhánh') {
    return false;
  }
  const assignedBranch = resolveBranchStrict(authUser.branchAssigned, branchList);
  if (!assignedBranch) return false;
  const normalizedTarget = normalizeBranchName(targetBranchName, branchList);
  return assignedBranch.name === normalizedTarget;
}

function serializePublicState(state: SystemDatabaseState, authUser?: User) {
  let tables = state.tables;
  let orders = state.orders;

  if (!authUser || authUser.role !== 'owner') {
    const assignedBranch = authUser
      ? resolveBranchStrict(authUser.branchAssigned, state.branches)
      : null;
    if (assignedBranch) {
      tables = state.tables.filter(
        (t) => normalizeBranchName(t.branch, state.branches) === assignedBranch.name
      );
      orders = state.orders.filter(
        (o) => normalizeBranchName(o.branch, state.branches) === assignedBranch.name
      );
    } else {
      tables = [];
      orders = [];
    }
  }

  return {
    version: state.version,
    updatedAt: state.updatedAt,
    branches: state.branches,
    shifts: state.shifts,
    tables,
    sets: state.sets,
    orders,
    masterDishes: state.masterDishes,
    wastePenaltyConfig: state.wastePenaltyConfig,
    wastePenaltyHistory: state.wastePenaltyHistory,
    setStatusHistory: state.setStatusHistory,
  };
}

function getAreaPrefix(area: string): 'A' | 'B' | 'C' {
  if (area.includes('B')) return 'B';
  if (area.includes('C')) return 'C';
  return 'A';
}

function normalizeTableArea(area?: string, code?: string): TableArea {
  if (area === 'Khu A' || area === 'Khu B' || area === 'Khu C') {
    return area;
  }
  if (code) {
    const upper = code.trim().toUpperCase();
    if (upper.startsWith('B')) return 'Khu B';
    if (upper.startsWith('C')) return 'Khu C';
  }
  return 'Khu A';
}

function extractTableNumber(code?: string, fallbackNumber?: number): number {
  if (typeof fallbackNumber === 'number' && !isNaN(fallbackNumber) && fallbackNumber > 0) {
    return Math.floor(fallbackNumber);
  }
  const digits = (code || '').replace(/\D/g, '');
  const parsed = parseInt(digits, 10);
  return isNaN(parsed) || parsed <= 0 ? 1 : parsed;
}

function buildTableCode(area: string, tableNumber: number | string): string {
  const prefix = getAreaPrefix(area);
  const parsed =
    typeof tableNumber === 'number'
      ? Math.floor(tableNumber)
      : parseInt(String(tableNumber).replace(/\D/g, ''), 10);
  if (isNaN(parsed) || parsed <= 0) return 'A01';
  return `${prefix}${String(parsed).padStart(2, '0')}`;
}

function normalizeTableRecord(t: Table, branchList: BranchInfo[]): Table {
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
}

function recalculateOrderTotals(o: Order, branchList: BranchInfo[] = BRANCH_LIST): Order {
  const branchInfo = getBranchInfo(o.branch, branchList);
  const items = Array.isArray(o.items)
    ? o.items.map((it) => {
        const unitPrice = Number(it.unitPrice) || 0;
        const quantity = Math.max(0, Number(it.quantity) || 0);
        return {
          ...it,
          unitPrice,
          quantity,
          total: unitPrice * quantity,
        };
      })
    : [];
  const subtotalSets = items.reduce((sum, it) => sum + it.total, 0);
  const penaltyAmt = o.wastePenaltyAmount ?? 100000;
  const unitG = o.wasteUnitGrams && o.wasteUnitGrams > 0 ? o.wasteUnitGrams : 100;
  const wasteGrams = Math.max(0, Number(o.wasteGrams) || 0);
  const wasteSurcharge = Math.round((wasteGrams / unitG) * penaltyAmt);
  const vatRate = 0.08;
  const vatBase = subtotalSets + wasteSurcharge;
  const vatAmount = Math.round(vatBase * vatRate);
  const totalAmount = vatBase + vatAmount;

  const cleaned: Order = {
    ...o,
    branch: branchInfo.name,
    branchAddress: branchInfo.address,
    items,
    subtotalSets,
    wasteGrams,
    wastePenaltyAmount: penaltyAmt,
    wasteUnitGrams: unitG,
    wasteRatePerGram: penaltyAmt / unitG,
    wasteSurcharge,
    vatRate,
    vatBase,
    vatAmount,
    totalAmount,
  };

  // Serving orders should never carry a stale hardcoded checkOutTime
  if (cleaned.status === 'serving') {
    delete cleaned.checkOutTime;
  }

  return cleaned;
}

function seedUsersWithHashes(existingUsers?: Partial<StoredUser>[]): StoredUser[] {
  const defaultHash = bcrypt.hashSync('123456', 10);
  const existingMap = new Map<string, Partial<StoredUser>>();
  if (Array.isArray(existingUsers)) {
    existingUsers.forEach((u) => {
      if (u && u.username) {
        existingMap.set(u.username.toLowerCase(), u);
      }
    });
  }

  const seeded: StoredUser[] = USERS.map((u) => {
    const existing = existingMap.get(u.username.toLowerCase());
    const hasValidHash =
      existing &&
      typeof existing.passwordHash === 'string' &&
      existing.passwordHash.startsWith('$2');
    const passwordHash = hasValidHash
      ? (existing!.passwordHash as string)
      : defaultHash;
    const mustChangePassword =
      typeof existing?.mustChangePassword === 'boolean'
        ? existing.mustChangePassword
        : bcrypt.compareSync('123456', passwordHash);
    return {
      ...u,
      passwordHash,
      mustChangePassword,
    };
  });

  if (Array.isArray(existingUsers)) {
    existingUsers.forEach((u) => {
      if (
        u &&
        u.username &&
        u.passwordHash &&
        !seeded.some((s) => s.username.toLowerCase() === u.username!.toLowerCase())
      ) {
        const mustChangePassword =
          typeof u.mustChangePassword === 'boolean'
            ? u.mustChangePassword
            : bcrypt.compareSync('123456', u.passwordHash);
        seeded.push({ ...(u as StoredUser), mustChangePassword });
      }
    });
  }

  return seeded;
}

function persistDataUrlToUploads(imageUrl?: string): string {
  if (!imageUrl || typeof imageUrl !== 'string') return '';
  const trimmed = imageUrl.trim();
  if (!trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  const match = trimmed.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) {
    return trimmed;
  }

  const rawSubtype = match[1].toLowerCase();
  const base64Data = match[2];
  let ext = 'jpg';
  if (rawSubtype.includes('png')) ext = 'png';
  else if (rawSubtype.includes('webp')) ext = 'webp';
  else if (rawSubtype.includes('gif')) ext = 'gif';
  else if (rawSubtype.includes('svg')) ext = 'svg';
  else if (rawSubtype.includes('jpeg') || rawSubtype.includes('jpg')) ext = 'jpg';

  const fileName = `set-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const filePath = path.join(UPLOADS_DIR, fileName);
  const buffer = Buffer.from(base64Data, 'base64');
  fs.writeFileSync(filePath, buffer);

  return `/uploads/${fileName}`;
}

function sanitizeSetImagesAndFields(s: ComboSet): ComboSet {
  const cleanType = (s.type as string) === 'Kết hợp' ? 'Kết hợp' : 'Lẩu';
  const cleanImageUrl = persistDataUrlToUploads(s.imageUrl);

  const broths = s.broths?.map((b) => ({
    ...b,
    imageUrl: b.imageUrl ? persistDataUrlToUploads(b.imageUrl) : b.imageUrl,
  }));

  const meats = s.meats?.map((m) => ({
    ...m,
    imageUrl: m.imageUrl ? persistDataUrlToUploads(m.imageUrl) : m.imageUrl,
  }));

  const appetizers = s.appetizers?.map((a) => ({
    ...a,
    imageUrl: a.imageUrl ? persistDataUrlToUploads(a.imageUrl) : a.imageUrl,
  }));

  const dishEntries = s.dishEntries?.map((de) => ({
    ...de,
    imageUrl: de.imageUrl ? persistDataUrlToUploads(de.imageUrl) : de.imageUrl,
  }));

  const specialSection = s.specialSection
    ? {
        ...s.specialSection,
        items: s.specialSection.items.map((it) => ({
          ...it,
          imageUrl: it.imageUrl ? persistDataUrlToUploads(it.imageUrl) : it.imageUrl,
        })),
      }
    : undefined;

  return {
    ...s,
    type: cleanType,
    iconType: cleanType === 'Kết hợp' ? 'combo' : 'hotpot',
    isSelling: s.isSelling !== false,
    imageUrl: cleanImageUrl || s.imageUrl,
    broths,
    meats,
    appetizers,
    dishEntries,
    specialSection,
  };
}

function loadOrInitializeDb(): SystemDatabaseState {
  if (fs.existsSync(DB_FILE_PATH)) {
    try {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<SystemDatabaseState>;
      if (
        parsed &&
        Array.isArray(parsed.tables) &&
        Array.isArray(parsed.sets) &&
        Array.isArray(parsed.orders)
      ) {
        const branches: BranchInfo[] =
          Array.isArray(parsed.branches) && parsed.branches.length > 0
            ? parsed.branches
            : [...BRANCH_LIST];

        const shifts: ShiftConfig[] =
          Array.isArray(parsed.shifts) && parsed.shifts.length === 3
            ? parsed.shifts
            : [...DEFAULT_SHIFTS];

        const hasAllBranches =
          parsed.tables.some((t) => normalizeBranchName(t.branch, branches) === 'Đào Duy Anh') &&
          parsed.tables.some((t) => normalizeBranchName(t.branch, branches) === 'Thượng Đình');

        const tables = (hasAllBranches ? parsed.tables : INITIAL_TABLES).map((t) =>
          normalizeTableRecord(t, branches)
        );
        const orders = (hasAllBranches ? parsed.orders : INITIAL_ORDERS).map((o) =>
          recalculateOrderTotals(o, branches)
        );
        const sets = parsed.sets.map(sanitizeSetImagesAndFields);
        const masterDishes =
          Array.isArray(parsed.masterDishes) && parsed.masterDishes.length > 0
            ? parsed.masterDishes
            : INITIAL_MASTER_DISHES;
        const users = seedUsersWithHashes(parsed.users);
        const auditLogs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];

        const state: SystemDatabaseState = {
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          updatedAt: parsed.updatedAt || formatTimestampNow(),
          users,
          branches,
          shifts,
          tables,
          sets,
          orders,
          masterDishes,
          wastePenaltyConfig:
            parsed.wastePenaltyConfig || DEFAULT_WASTE_PENALTY_CONFIG,
          wastePenaltyHistory: Array.isArray(parsed.wastePenaltyHistory)
            ? parsed.wastePenaltyHistory
            : INITIAL_WASTE_PENALTY_HISTORY,
          setStatusHistory: Array.isArray(parsed.setStatusHistory)
            ? parsed.setStatusHistory
            : INITIAL_SET_STATUS_HISTORY,
          auditLogs,
        };
        fs.writeFileSync(DB_FILE_PATH, JSON.stringify(state, null, 2), 'utf-8');
        return state;
      }
    } catch (err) {
      console.error('Error loading system-db.json, re-initializing:', err);
    }
  }

  const branches = [...BRANCH_LIST];
  const initialState: SystemDatabaseState = {
    version: 1,
    updatedAt: formatTimestampNow(),
    users: seedUsersWithHashes(),
    branches,
    shifts: [...DEFAULT_SHIFTS],
    tables: INITIAL_TABLES.map((t) => normalizeTableRecord(t, branches)),
    sets: INITIAL_SETS.map(sanitizeSetImagesAndFields),
    orders: INITIAL_ORDERS.map((o) => recalculateOrderTotals(o, branches)),
    masterDishes: INITIAL_MASTER_DISHES,
    wastePenaltyConfig: DEFAULT_WASTE_PENALTY_CONFIG,
    wastePenaltyHistory: [
      {
        id: 'wp-hist-init',
        changedBy: 'Phan Thanh Tùng',
        timestamp: '01/10/2026 08:30',
        oldPenaltyAmount: 80000,
        oldUnitGrams: 100,
        newPenaltyAmount: 100000,
        newUnitGrams: 100,
      },
      ...INITIAL_WASTE_PENALTY_HISTORY,
    ],
    setStatusHistory: INITIAL_SET_STATUS_HISTORY,
    auditLogs: [],
  };

  fs.writeFileSync(DB_FILE_PATH, JSON.stringify(initialState, null, 2), 'utf-8');
  return initialState;
}

let dbState: SystemDatabaseState = loadOrInitializeDb();

// Daily backup helper: copies data/system-db.json to data/backups/system-db-YYYY-MM-DD.json, retains latest 14
export function runDatabaseBackup(): {
  fileName: string;
  filePath: string;
  retainedFiles: string[];
} {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  const dateStr = toLocalISODate(new Date());
  const fileName = `system-db-${dateStr}.json`;
  const backupPath = path.join(BACKUPS_DIR, fileName);

  if (fs.existsSync(DB_FILE_PATH)) {
    fs.copyFileSync(DB_FILE_PATH, backupPath);
  } else {
    fs.writeFileSync(backupPath, JSON.stringify(dbState, null, 2), 'utf-8');
  }

  const allBackups = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => /^system-db-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort((a, b) => b.localeCompare(a));

  const toDelete = allBackups.slice(MAX_BACKUPS_TO_KEEP);
  toDelete.forEach((oldFile) => {
    try {
      fs.unlinkSync(path.join(BACKUPS_DIR, oldFile));
    } catch (err) {
      console.error('Failed to prune old backup:', oldFile, err);
    }
  });

  return {
    fileName,
    filePath: backupPath,
    retainedFiles: allBackups.slice(0, MAX_BACKUPS_TO_KEEP),
  };
}

// Schedule daily backup at 02:00 every day
cron.schedule('0 2 * * *', () => {
  try {
    const res = runDatabaseBackup();
    console.log(`[Backup 02:00] Created ${res.fileName}, keeping ${res.retainedFiles.length} backups.`);
  } catch (err) {
    console.error('[Backup 02:00] Failed:', err);
  }
});

// Ensure at least 1 initial backup exists if backups folder is empty
if (fs.readdirSync(BACKUPS_DIR).filter((f) => f.endsWith('.json')).length === 0) {
  runDatabaseBackup();
}

// Connected SSE clients for instant cross-account/cross-browser synchronization
const sseClients = new Set<express.Response>();

function persistAndBroadcast() {
  dbState.version += 1;
  dbState.updatedAt = formatTimestampNow();
  fs.writeFileSync(DB_FILE_PATH, JSON.stringify(dbState, null, 2), 'utf-8');

  const payload = JSON.stringify({
    version: dbState.version,
    updatedAt: dbState.updatedAt,
  });

  sseClients.forEach((client) => {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch (_e) {
      sseClients.delete(client);
    }
  });
}

function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'isoTimestamp'>) {
  const now = new Date();
  const log: AuditLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatAuditTimestampNow(now),
    isoTimestamp: now.toISOString(),
    ...entry,
  };
  dbState.auditLogs = [log, ...dbState.auditLogs].slice(0, 2000);
}

function generateUniqueDailyOrderCodes(now: Date): { orderCode: string; invoiceCode: string } {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const ddmm = `${dd}${mm}`;
  const todayStr = toLocalVNDate(now);

  const existingOrderCodes = new Set(dbState.orders.map((o) => o.orderCode));
  const existingInvoiceCodes = new Set(dbState.orders.map((o) => o.invoiceCode));

  let maxSeq = 0;
  const codePattern = new RegExp(`^(?:BH|HD)-${ddmm}-(\\d+)$`);
  dbState.orders.forEach((o) => {
    const m1 = codePattern.exec(o.orderCode || '');
    if (m1) maxSeq = Math.max(maxSeq, parseInt(m1[1], 10) || 0);
    const m2 = codePattern.exec(o.invoiceCode || '');
    if (m2) maxSeq = Math.max(maxSeq, parseInt(m2[1], 10) || 0);
  });

  const todayCount = dbState.orders.filter((o) => o.checkInDate === todayStr).length;
  let candidate = Math.max(maxSeq, todayCount) + 1;

  while (true) {
    const seqStr = String(candidate).padStart(3, '0');
    const orderCode = `BH-${ddmm}-${seqStr}`;
    const invoiceCode = `HD-${ddmm}-${seqStr}`;
    if (!existingOrderCodes.has(orderCode) && !existingInvoiceCodes.has(invoiceCode)) {
      return { orderCode, invoiceCode };
    }
    candidate += 1;
  }
}

function issueAuthToken(publicUser: User): { token: string; jti: string } {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      jti,
      sub: publicUser.id,
      username: publicUser.username,
      name: publicUser.name,
      role: publicUser.role,
      branchAssigned: publicUser.branchAssigned,
      mustChangePassword: Boolean(publicUser.mustChangePassword),
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
  activeSessionLastSeen.set(jti, Date.now());
  return { token, jti };
}

function authenticateToken(
  token: string,
  method: string,
  reqPath: string
):
  | { ok: true; user: User; jti?: string; tokenMustChange?: boolean }
  | { ok: false; status: number; error: string; code?: string } {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload & {
      jti?: string;
      sub?: string;
      username?: string;
      role?: UserRole;
      mustChangePassword?: boolean;
    };

    const jti = decoded.jti;
    if (jti && revokedTokens.has(jti)) {
      return {
        ok: false,
        status: 401,
        error: 'Phiên đã hết hạn do không hoạt động',
        code: 'SESSION_EXPIRED',
      };
    }

    if (jti && activeSessionLastSeen.has(jti)) {
      const lastSeen = activeSessionLastSeen.get(jti)!;
      if (Date.now() - lastSeen > IDLE_TIMEOUT_MS) {
        revokedTokens.add(jti);
        activeSessionLastSeen.delete(jti);
        return {
          ok: false,
          status: 401,
          error: 'Phiên đã hết hạn do không hoạt động',
          code: 'SESSION_EXPIRED',
        };
      }
      // Refresh server idle timestamp only on interactive mutation requests (not passive GET polling)
      if (method !== 'GET' && !reqPath.startsWith('/api/auth/logout')) {
        activeSessionLastSeen.set(jti, Date.now());
      }
    }

    const matchedUser = dbState.users.find(
      (u) =>
        (decoded.sub && u.id === decoded.sub) ||
        (decoded.username &&
          u.username.toLowerCase() === String(decoded.username).toLowerCase())
    );
    if (!matchedUser) {
      return {
        ok: false,
        status: 401,
        error: 'Tài khoản không tồn tại hoặc phiên đã hết hạn.',
      };
    }

    const normalizedPath = reqPath.split('?')[0];
    const tokenMustChange = Boolean(
      decoded.mustChangePassword || matchedUser.mustChangePassword
    );
    if (tokenMustChange) {
      const upperMethod = method.toUpperCase();
      const isAllowedDuringPwdReset =
        upperMethod === 'POST' &&
        (normalizedPath === '/api/auth/change-password' ||
          normalizedPath === '/api/auth/logout' ||
          normalizedPath === '/api/auth/keepalive');

      if (!isAllowedDuringPwdReset) {
        return {
          ok: false,
          status: 403,
          error: 'Bạn phải đổi mật khẩu mặc định trước khi sử dụng hệ thống.',
          code: 'PASSWORD_CHANGE_REQUIRED',
        };
      }
    }

    return {
      ok: true,
      user: sanitizePublicUser(matchedUser),
      jti,
      tokenMustChange,
    };
  } catch (err: any) {
    if (err?.name === 'TokenExpiredError') {
      return {
        ok: false,
        status: 401,
        error: 'Phiên đã hết hạn do không hoạt động',
        code: 'SESSION_EXPIRED',
      };
    }
    return {
      ok: false,
      status: 401,
      error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.',
    };
  }
}

// Extract and verify JWT token strictly from Authorization header
function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
  }

  const fullPath = (req.originalUrl || req.path || '').split('?')[0];
  const result = authenticateToken(token, req.method, fullPath);
  if (result.ok === false) {
    return res
      .status(result.status)
      .json(result.code ? { error: result.error, code: result.code } : { error: result.error });
  }

  req.authUser = result.user;
  req.authJti = result.jti;
  req.authTokenMustChange = result.tokenMustChange;
  return next();
}

function requireRole(allowedRoles: UserRole[], customErrorMessage?: string) {
  return (
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const user = req.authUser;
    if (!user) {
      return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    }
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        error: customErrorMessage || 'Bạn không có quyền thực hiện thao tác này.',
      });
    }
    return next();
  };
}

function getOrderPaidDateISO(order: Order): string {
  if (order.paidDate && /^\d{4}-\d{2}-\d{2}$/.test(order.paidDate)) {
    return order.paidDate;
  }
  if (order.paidAt) {
    const parsed = new Date(order.paidAt);
    if (!isNaN(parsed.getTime())) {
      return toLocalISODate(parsed);
    }
  }
  const parts = (order.checkInDate || '').split('/');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
  }
  return toLocalISODate();
}

function getOrderPaidMinutes(order: Order): number {
  const timeStr = order.checkOutTime || '';
  const mins = parseTimeToMinutes(timeStr);
  if (mins !== null) return mins;
  if (order.paidAt) {
    const d = new Date(order.paidAt);
    if (!isNaN(d.getTime())) return d.getHours() * 60 + d.getMinutes();
  }
  const checkInMins = parseTimeToMinutes(order.checkInTime || '');
  return checkInMins !== null ? checkInMins : 19 * 60;
}

function getOrderPaidHour(order: Order): number {
  return Math.floor(getOrderPaidMinutes(order) / 60);
}

function resolveOrderShiftId(order: Order, shifts: ShiftConfig[]): ShiftId | null {
  const paidMins = getOrderPaidMinutes(order);
  for (const s of shifts) {
    const start = parseTimeToMinutes(s.startTime);
    const end = parseTimeToMinutes(s.endTime);
    if (start !== null && end !== null && paidMins >= start && paidMins <= end) {
      return s.id;
    }
  }
  return null;
}

function formatMonthLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length === 2) {
    return `T${parts[1]}/${parts[0]}`;
  }
  return ym;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Serve uploaded images persistently from /uploads
  app.use('/uploads', express.static(UPLOADS_DIR));

  // AUTH: POST /api/auth/login (logs both success and failed attempts to auditLogs)
  app.post('/api/auth/login', (req, res) => {
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '');

    if (!rawUsername || !rawPassword) {
      appendAuditLog({
        username: rawUsername || '(trống)',
        userName: rawUsername || 'Không xác định',
        role: 'anonymous',
        action: 'LOGIN_FAILED',
        actionLabel: 'Đăng nhập thất bại',
        targetType: 'auth',
        targetName: rawUsername || '(trống)',
        details: 'Thiếu tên đăng nhập hoặc mật khẩu',
      });
      persistAndBroadcast();
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu' });
    }

    const user = dbState.users.find(
      (u) => u.username.toLowerCase() === rawUsername
    );

    if (!user || !bcrypt.compareSync(rawPassword, user.passwordHash)) {
      appendAuditLog({
        username: rawUsername,
        userName: user?.name || rawUsername,
        role: user?.role || 'anonymous',
        action: 'LOGIN_FAILED',
        actionLabel: 'Đăng nhập thất bại',
        targetType: 'auth',
        targetName: rawUsername,
        branch: user?.branchAssigned,
        details: 'Sai thông tin xác thực',
      });
      persistAndBroadcast();
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu' });
    }

    const publicUser = sanitizePublicUser(user);
    const { token } = issueAuthToken(publicUser);

    appendAuditLog({
      username: publicUser.username,
      userName: publicUser.name,
      role: publicUser.role,
      action: 'LOGIN_SUCCESS',
      actionLabel: 'Đăng nhập thành công',
      targetType: 'auth',
      targetId: publicUser.id,
      targetName: `${publicUser.name} (${publicUser.username})`,
      branch: publicUser.branchAssigned,
    });
    persistAndBroadcast();

    return res.json({
      token,
      user: publicUser,
      requiresPasswordChange: Boolean(publicUser.mustChangePassword),
      expiresInSeconds: IDLE_TIMEOUT_MS / 1000,
    });
  });

  // AUTH: POST /api/auth/change-password (requires auth, stores bcrypt hash, clears mustChangePassword)
  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const userIdx = dbState.users.findIndex((u) => u.id === authUser.id);
    if (userIdx < 0) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    }

    const storedUser = dbState.users[userIdx];
    const suppliedCurrent = req.body?.currentPassword ?? req.body?.oldPassword;
    const newPassword = req.body?.newPassword;

    if (suppliedCurrent !== undefined) {
      if (
        typeof suppliedCurrent !== 'string' ||
        !bcrypt.compareSync(suppliedCurrent, storedUser.passwordHash)
      ) {
        return res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
      }
    } else if (!storedUser.mustChangePassword) {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu hiện tại.' });
    }

    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res
        .status(400)
        .json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    }

    if (
      newPassword === '123456' ||
      bcrypt.compareSync(newPassword, storedUser.passwordHash)
    ) {
      return res.status(400).json({
        error: 'Mật khẩu mới phải khác mật khẩu mặc định và mật khẩu hiện tại.',
      });
    }

    const updatedHash = bcrypt.hashSync(newPassword, 10);
    dbState.users[userIdx] = {
      ...storedUser,
      passwordHash: updatedHash,
      mustChangePassword: false,
    };

    const publicUser = sanitizePublicUser(dbState.users[userIdx]);
    appendAuditLog({
      username: publicUser.username,
      userName: publicUser.name,
      role: publicUser.role,
      action: 'CHANGE_PASSWORD',
      actionLabel: 'Đổi mật khẩu tài khoản',
      targetType: 'auth',
      targetId: publicUser.id,
      targetName: `${publicUser.name} (${publicUser.username})`,
      branch: publicUser.branchAssigned,
    });
    persistAndBroadcast();

    const { token: freshToken } = issueAuthToken(publicUser);

    return res.json({
      message: 'Đổi mật khẩu thành công.',
      user: publicUser,
      token: freshToken,
      expiresInSeconds: IDLE_TIMEOUT_MS / 1000,
    });
  });

  // AUTH: POST /api/auth/keepalive (issues sliding 15m token on genuine user activity)
  app.post('/api/auth/keepalive', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const effectiveUser: User = {
      ...user,
      mustChangePassword: Boolean(req.authTokenMustChange || user.mustChangePassword),
    };
    const { token } = issueAuthToken(effectiveUser);
    return res.json({
      token,
      user: effectiveUser,
      expiresInSeconds: IDLE_TIMEOUT_MS / 1000,
    });
  });

  // AUTH: POST /api/auth/logout
  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authJti) {
      revokedTokens.add(req.authJti);
      activeSessionLastSeen.delete(req.authJti);
    }
    return res.json({ ok: true });
  });

  // AUTH: GET /api/auth/me
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ user: req.authUser });
  });

  // 0. Server-Sent Events (SSE) stream (requires valid JWT via Authorization header or ?token=...)
  app.get('/api/events', (req, res) => {
    const authHeader = req.headers.authorization;
    const headerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
    const queryToken =
      typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const token = headerToken || queryToken;

    if (!token) {
      return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    }

    const authResult = authenticateToken(token, 'GET', '/api/events');
    if (authResult.ok === false) {
      return res
        .status(authResult.status)
        .json(
          authResult.code
            ? { error: authResult.error, code: authResult.code }
            : { error: authResult.error }
        );
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(
      `data: ${JSON.stringify({
        version: dbState.version,
        updatedAt: dbState.updatedAt,
      })}\n\n`
    );

    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // 1. GET shared system state (requires auth, filtered by user role & assigned branch)
  app.get('/api/state', requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(serializePublicState(dbState, req.authUser));
  });

  // BRANCHES: GET /api/branches & POST /api/branches (Owner only)
  app.get('/api/branches', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ branches: dbState.branches });
  });

  app.post(
    '/api/branches',
    requireAuth,
    requireRole(['owner'], 'Chỉ Chủ chuỗi mới có quyền thêm chi nhánh mới.'),
    (req: AuthenticatedRequest, res) => {
      const rawName = String(req.body?.name || '').trim();
      const rawAddress = String(req.body?.address || '').trim();

      if (!rawName) {
        return res.status(400).json({ error: 'Vui lòng nhập tên chi nhánh.' });
      }
      if (!rawAddress) {
        return res.status(400).json({ error: 'Vui lòng nhập địa chỉ chi nhánh.' });
      }

      const cleanName = rawName.replace(/^Chi nhánh\s+/i, '').trim();
      const existing = resolveBranchStrict(cleanName, dbState.branches);
      if (existing) {
        return res.status(409).json({
          error: `Chi nhánh "${existing.name}" đã tồn tại trong hệ thống.`,
        });
      }

      const slugBase = cleanName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/gi, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const id = slugBase || `branch-${Date.now()}`;
      const uniqueId = dbState.branches.some((b) => b.id === id)
        ? `${id}-${Date.now()}`
        : id;

      const newBranch: BranchInfo = {
        id: uniqueId,
        name: cleanName,
        fullName: `Chi nhánh ${cleanName}`,
        address: rawAddress,
      };

      dbState.branches.push(newBranch);

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'CREATE_BRANCH',
        actionLabel: 'Thêm chi nhánh mới',
        targetType: 'branch',
        targetId: newBranch.id,
        targetName: `${newBranch.name} (${newBranch.address})`,
        branch: newBranch.name,
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã thêm chi nhánh "${newBranch.name}" thành công.`,
        branch: newBranch,
        branches: dbState.branches,
      });
    }
  );

  // SHIFTS: GET /api/config/shifts & PUT /api/config/shifts (Owner only)
  app.get('/api/config/shifts', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ shifts: dbState.shifts });
  });

  app.put(
    '/api/config/shifts',
    requireAuth,
    requireRole(['owner'], 'Chỉ Chủ chuỗi mới có quyền cấu hình ca làm việc.'),
    (req: AuthenticatedRequest, res) => {
      const incoming = req.body?.shifts as ShiftConfig[] | undefined;
      if (!Array.isArray(incoming) || incoming.length !== 3) {
        return res.status(400).json({ error: 'Cần cấu hình đầy đủ 3 ca làm việc (Sáng, Chiều, Tối).' });
      }

      const requiredIds: ShiftId[] = ['morning', 'afternoon', 'evening'];
      const validated: ShiftConfig[] = [];

      for (const reqId of requiredIds) {
        const found = incoming.find((s) => s && s.id === reqId);
        if (!found) {
          return res.status(400).json({ error: `Thiếu cấu hình ca (${reqId}).` });
        }
        const startMins = parseTimeToMinutes(found.startTime);
        const endMins = parseTimeToMinutes(found.endTime);
        if (startMins === null || endMins === null) {
          return res.status(400).json({
            error: `Giờ bắt đầu/kết thúc của ${found.name || reqId} phải đúng định dạng HH:mm.`,
          });
        }
        if (startMins >= endMins) {
          return res.status(400).json({
            error: `Giờ bắt đầu của ${found.name || reqId} phải nhỏ hơn giờ kết thúc.`,
          });
        }
        validated.push({
          id: reqId,
          name: String(found.name || '').trim() || DEFAULT_SHIFTS.find((d) => d.id === reqId)!.name,
          startTime: `${String(Math.floor(startMins / 60)).padStart(2, '0')}:${String(startMins % 60).padStart(2, '0')}`,
          endTime: `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`,
        });
      }

      dbState.shifts = validated;

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'UPDATE_SHIFTS',
        actionLabel: 'Cập nhật cấu hình khung giờ ca làm việc',
        targetType: 'config',
        targetName: validated.map((s) => `${s.name}: ${s.startTime}-${s.endTime}`).join(' | '),
        branch: 'Tất cả chi nhánh',
      });

      persistAndBroadcast();
      return res.json({
        message: 'Đã cập nhật cấu hình ca làm việc.',
        shifts: dbState.shifts,
      });
    }
  );

  // BACKUPS: POST /api/backups/run (Owner trigger)
  app.post(
    '/api/backups/run',
    requireAuth,
    requireRole(['owner'], 'Chỉ Chủ chuỗi mới có quyền sao lưu dữ liệu thủ công.'),
    (_req, res) => {
      const result = runDatabaseBackup();
      return res.json({
        message: `Đã sao lưu dữ liệu thành công (${result.fileName}).`,
        ...result,
      });
    }
  );

  // 2. POST upload image file to persistent server storage (owner or manager)
  app.post(
    '/api/upload',
    requireAuth,
    requireRole(['owner', 'manager'], 'Bạn không có quyền tải ảnh lên hệ thống.'),
    (req, res) => {
      try {
        const { dataUrl } = req.body || {};
        if (!dataUrl || typeof dataUrl !== 'string') {
          return res.status(400).json({ error: 'Dữ liệu ảnh tải lên không hợp lệ.' });
        }

        const trimmed = dataUrl.trim();
        const match = trimmed.match(/^data:image\/(png|jpeg|webp);base64,([\s\S]+)$/);
        if (!match) {
          return res.status(400).json({
            error: 'Chỉ chấp nhận ảnh định dạng PNG, JPEG hoặc WebP dạng base64.',
          });
        }

        const mimeSubtype = match[1];
        const base64Payload = match[2];

        if (
          !base64Payload ||
          base64Payload.length % 4 !== 0 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Payload)
        ) {
          return res.status(400).json({ error: 'Chuỗi base64 của ảnh không hợp lệ.' });
        }

        const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
        const estimatedBytes = Math.floor((base64Payload.length * 3) / 4);
        if (estimatedBytes > MAX_UPLOAD_BYTES + 4) {
          return res.status(400).json({
            error: 'Dung lượng ảnh vượt quá giới hạn cho phép (tối đa 2 MB).',
          });
        }

        const buffer = Buffer.from(base64Payload, 'base64');
        if (buffer.length === 0 || buffer.toString('base64') !== base64Payload) {
          return res.status(400).json({ error: 'Chuỗi base64 của ảnh không hợp lệ.' });
        }

        if (buffer.length > MAX_UPLOAD_BYTES) {
          return res.status(400).json({
            error: 'Dung lượng ảnh vượt quá giới hạn cho phép (tối đa 2 MB).',
          });
        }

        const ext = mimeSubtype === 'png' ? 'png' : mimeSubtype === 'webp' ? 'webp' : 'jpg';
        const fileName = `set-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const filePath = path.join(UPLOADS_DIR, fileName);
        fs.writeFileSync(filePath, buffer);

        return res.json({
          url: `/uploads/${fileName}`,
          message: 'Đã tải ảnh lên hệ thống thành công.',
        });
      } catch (err) {
        console.error('Upload error:', err);
        return res.status(500).json({ error: 'Lỗi khi lưu ảnh lên máy chủ.' });
      }
    }
  );

  // 3. GET chain-wide waste penalty config & history
  app.get('/api/config/waste-penalty', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      config: dbState.wastePenaltyConfig,
      history: dbState.wastePenaltyHistory,
    });
  });

  // 4. PUT update chain-wide waste penalty config (STRICT OWNER RBAC CHECK via JWT)
  app.put(
    '/api/config/waste-penalty',
    requireAuth,
    requireRole(
      ['owner'],
      'Bạn không có quyền thay đổi mức phạt. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.'
    ),
    (req: AuthenticatedRequest, res) => {
      const userName = req.authUser?.name || 'Chủ chuỗi';

      const rawPrice = req.body?.penaltyAmount;
      const rawGrams = req.body?.unitGrams;
      const penaltyAmount = Number(rawPrice);
      const unitGrams = Number(rawGrams);

      if (
        rawPrice === undefined ||
        rawPrice === null ||
        rawPrice === '' ||
        isNaN(penaltyAmount) ||
        penaltyAmount <= 0
      ) {
        return res.status(400).json({
          error: 'Giá phạt phải lớn hơn 0.',
        });
      }

      if (
        rawGrams === undefined ||
        rawGrams === null ||
        rawGrams === '' ||
        isNaN(unitGrams) ||
        unitGrams <= 0
      ) {
        return res.status(400).json({
          error: 'Khối lượng phải lớn hơn 0g.',
        });
      }

      const timestamp = formatTimestampNow();

      const historyItem: WastePenaltyHistoryEntry = {
        id: `wp-hist-${Date.now()}`,
        changedBy: userName,
        timestamp,
        oldPenaltyAmount: dbState.wastePenaltyConfig.penaltyAmount,
        oldUnitGrams: dbState.wastePenaltyConfig.unitGrams,
        newPenaltyAmount: penaltyAmount,
        newUnitGrams: unitGrams,
      };

      dbState.wastePenaltyConfig = {
        penaltyAmount,
        unitGrams,
        updatedAt: timestamp,
        updatedBy: userName,
      };

      dbState.wastePenaltyHistory = [historyItem, ...dbState.wastePenaltyHistory];

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'UPDATE_WASTE_PENALTY',
        actionLabel: 'Thay đổi mức phạt thức ăn thừa',
        targetType: 'config',
        targetName: `${penaltyAmount.toLocaleString('vi-VN')} VNĐ / ${unitGrams}g`,
        branch: 'Tất cả chi nhánh',
        details: `Cũ: ${historyItem.oldPenaltyAmount.toLocaleString('vi-VN')}đ/${historyItem.oldUnitGrams}g`,
      });

      persistAndBroadcast();

      return res.json({
        message: 'Đã cập nhật mức phạt thức ăn thừa.',
        config: dbState.wastePenaltyConfig,
        historyItem,
        history: dbState.wastePenaltyHistory,
      });
    }
  );

  // 5. POST create new Set (STRICT OWNER RBAC CHECK via JWT)
  app.post(
    '/api/sets',
    requireAuth,
    requireRole(
      ['owner'],
      'Bạn không có quyền thêm Set ăn mới. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.'
    ),
    (req: AuthenticatedRequest, res) => {
      const rawSet = req.body?.set as ComboSet | undefined;

      if (!rawSet || !rawSet.name) {
        return res.status(400).json({ error: 'Thông tin Set ăn không hợp lệ.' });
      }

      const newId = rawSet.id || `set-${Date.now()}`;
      const sanitized = sanitizeSetImagesAndFields({
        ...rawSet,
        id: newId,
      });

      const existsIdx = dbState.sets.findIndex((s) => s.id === newId);
      if (existsIdx >= 0) {
        dbState.sets[existsIdx] = sanitized;
      } else {
        dbState.sets.push(sanitized);
      }

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'CREATE_SET',
        actionLabel: 'Thêm Set ăn mới',
        targetType: 'set',
        targetId: sanitized.id,
        targetName: `${sanitized.name} (${sanitized.adultPrice.toLocaleString('vi-VN')}đ)`,
        branch: 'Tất cả chi nhánh',
      });

      persistAndBroadcast();

      return res.json({
        message: 'Đã thêm Set ăn mới thành công!',
        set: sanitized,
        sets: dbState.sets,
        setStatusHistory: dbState.setStatusHistory,
      });
    }
  );

  // 6. PUT update existing Set details & image (OWNER or MANAGER via JWT)
  app.put(
    '/api/sets/:id',
    requireAuth,
    requireRole(['owner', 'manager'], 'Bạn không có quyền chỉnh sửa Set ăn.'),
    (req: AuthenticatedRequest, res) => {
      const userRole = req.authUser!.role;
      const userName = req.authUser!.name;
      const setId = req.params.id;
      const updatedSet = req.body?.set as ComboSet | undefined;

      if (!updatedSet) {
        return res.status(400).json({ error: 'Dữ liệu Set ăn không hợp lệ.' });
      }

      const existingIdx = dbState.sets.findIndex((s) => s.id === setId);
      const existingSet = existingIdx >= 0 ? dbState.sets[existingIdx] : null;
      const existingSelling = existingSet ? existingSet.isSelling !== false : true;
      const incomingSelling = updatedSet.isSelling !== false;

      if (
        userRole !== 'owner' &&
        existingSet &&
        incomingSelling !== existingSelling
      ) {
        return res.status(403).json({
          error:
            'Bạn không có quyền thay đổi trạng thái Set. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.',
        });
      }

      if (userRole === 'owner' && existingSet && incomingSelling !== existingSelling) {
        const timestamp = formatTimestampNow();
        const historyItem: SetStatusHistoryEntry = {
          id: `set-hist-${Date.now()}`,
          changedBy: userName,
          timestamp,
          setId,
          setName: updatedSet.name || existingSet.name,
          oldStatus: existingSelling ? 'Đang bán' : 'Ngừng bán',
          newStatus: incomingSelling ? 'Đang bán' : 'Ngừng bán',
        };
        dbState.setStatusHistory = [historyItem, ...dbState.setStatusHistory];
      }

      const sanitized = sanitizeSetImagesAndFields({
        ...updatedSet,
        id: setId,
        adultPrice:
          userRole === 'owner'
            ? updatedSet.adultPrice
            : existingSet
            ? existingSet.adultPrice
            : updatedSet.adultPrice,
        childPrice:
          userRole === 'owner'
            ? updatedSet.childPrice
            : existingSet
            ? existingSet.childPrice
            : updatedSet.childPrice,
        isSelling: userRole === 'owner' ? incomingSelling : existingSelling,
      });

      if (existingIdx >= 0) {
        dbState.sets[existingIdx] = sanitized;
      } else {
        dbState.sets.push(sanitized);
      }

      const priceChanged =
        existingSet &&
        (existingSet.adultPrice !== sanitized.adultPrice ||
          existingSet.childPrice !== sanitized.childPrice);

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: priceChanged ? 'UPDATE_SET_PRICE' : 'UPDATE_SET',
        actionLabel: priceChanged ? 'Cập nhật giá & thông tin Set ăn' : 'Cập nhật Set ăn',
        targetType: 'set',
        targetId: sanitized.id,
        targetName: sanitized.name,
        branch: 'Tất cả chi nhánh',
        details: priceChanged
          ? `NL: ${existingSet!.adultPrice.toLocaleString('vi-VN')}đ -> ${sanitized.adultPrice.toLocaleString('vi-VN')}đ`
          : undefined,
      });

      persistAndBroadcast();

      return res.json({
        message: 'Đã lưu thay đổi set ăn thành công!',
        set: sanitized,
        sets: dbState.sets,
        setStatusHistory: dbState.setStatusHistory,
      });
    }
  );

  // 7. PATCH toggle/update Set selling status (STRICT OWNER RBAC CHECK via JWT)
  app.patch(
    '/api/sets/:id/status',
    requireAuth,
    requireRole(
      ['owner'],
      'Bạn không có quyền thay đổi trạng thái Set. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.'
    ),
    (req: AuthenticatedRequest, res) => {
      const userName = req.authUser?.name || 'Chủ chuỗi';
      const setId = req.params.id;

      const existingIdx = dbState.sets.findIndex((s) => s.id === setId);
      if (existingIdx < 0) {
        return res.status(404).json({ error: 'Không tìm thấy Set ăn.' });
      }

      const targetSet = dbState.sets[existingIdx];
      const isSelling = Boolean(req.body?.isSelling);
      const prevSelling = targetSet.isSelling !== false;
      const timestamp = formatTimestampNow();

      const updatedTargetSet: ComboSet = {
        ...targetSet,
        isSelling,
      };
      dbState.sets[existingIdx] = updatedTargetSet;

      let historyItem: SetStatusHistoryEntry | null = null;
      if (prevSelling !== isSelling) {
        historyItem = {
          id: `set-hist-${Date.now()}`,
          changedBy: userName,
          timestamp,
          setId,
          setName: targetSet.name,
          oldStatus: prevSelling ? 'Đang bán' : 'Ngừng bán',
          newStatus: isSelling ? 'Đang bán' : 'Ngừng bán',
        };
        dbState.setStatusHistory = [historyItem, ...dbState.setStatusHistory];
      }

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'TOGGLE_SET_STATUS',
        actionLabel: isSelling ? 'Mở bán lại Set ăn' : 'Ngừng bán Set ăn',
        targetType: 'set',
        targetId: targetSet.id,
        targetName: targetSet.name,
        branch: 'Tất cả chi nhánh',
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã cập nhật trạng thái ${targetSet.name} sang ${
          isSelling ? 'Đang bán' : 'Ngừng bán'
        }.`,
        setId,
        isSelling,
        set: updatedTargetSet,
        sets: dbState.sets,
        historyItem,
        history: dbState.setStatusHistory,
      });
    }
  );

  // 8. POST add dish to shared masterDishes catalog (STRICT OWNER RBAC CHECK via JWT)
  app.post(
    '/api/master-dishes',
    requireAuth,
    requireRole(
      ['owner'],
      'Bạn không có quyền thêm món vào danh mục chung. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.'
    ),
    (req: AuthenticatedRequest, res) => {
      const dish = req.body?.dish as Omit<SetDishEntry, 'id'> | undefined;
      if (!dish || !dish.name?.trim()) {
        return res.status(400).json({ error: 'Tên món ăn không hợp lệ.' });
      }

      const cleanName = dish.name.trim();
      const existingIdx = dbState.masterDishes.findIndex(
        (d) => d.name.toLowerCase().trim() === cleanName.toLowerCase()
      );

      let savedDish: SetDishEntry;
      if (existingIdx >= 0) {
        savedDish = {
          ...dbState.masterDishes[existingIdx],
          category: dish.category,
          description: dish.description ?? dbState.masterDishes[existingIdx].description,
        };
        dbState.masterDishes[existingIdx] = savedDish;
      } else {
        savedDish = {
          id: `master-dish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          category: dish.category,
          description: dish.description,
          imageUrl: dish.imageUrl ? persistDataUrlToUploads(dish.imageUrl) : undefined,
          highlight: dish.highlight,
        };
        dbState.masterDishes.push(savedDish);
      }

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'CREATE_MASTER_DISH',
        actionLabel: 'Thêm món vào danh mục chung',
        targetType: 'set',
        targetId: savedDish.id,
        targetName: savedDish.name,
        branch: 'Tất cả chi nhánh',
      });

      persistAndBroadcast();
      return res.json({
        dish: savedDish,
        masterDishes: dbState.masterDishes,
      });
    }
  );

  // 9. PUT update dish in shared masterDishes catalog & sync across all sets (OWNER or MANAGER)
  app.put(
    '/api/master-dishes',
    requireAuth,
    requireRole(['owner', 'manager'], 'Bạn không có quyền cập nhật danh mục món ăn.'),
    (req: AuthenticatedRequest, res) => {
      const updatedDish = req.body?.dish as SetDishEntry | undefined;
      const oldName = req.body?.oldName as string | undefined;

      if (!updatedDish || !updatedDish.name?.trim()) {
        return res.status(400).json({ error: 'Thông tin món ăn không hợp lệ.' });
      }

      const targetOldName = (oldName || updatedDish.name).toLowerCase().trim();
      const cleanNewName = updatedDish.name.trim();

      const existsIdx = dbState.masterDishes.findIndex(
        (d) => d.name.toLowerCase().trim() === targetOldName
      );

      if (existsIdx >= 0) {
        dbState.masterDishes[existsIdx] = {
          ...dbState.masterDishes[existsIdx],
          name: cleanNewName,
          category: updatedDish.category,
          description: updatedDish.description,
          highlight: updatedDish.highlight,
        };
      } else {
        dbState.masterDishes.push({
          ...updatedDish,
          id: `master-dish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanNewName,
        });
      }

      dbState.sets = dbState.sets.map((s) => {
        if (!s.dishEntries || s.dishEntries.length === 0) return s;
        const hasMatch = s.dishEntries.some(
          (de) => de.name.toLowerCase().trim() === targetOldName
        );
        if (!hasMatch) return s;
        const nextEntries = s.dishEntries.map((de) =>
          de.name.toLowerCase().trim() === targetOldName
            ? {
                ...de,
                name: cleanNewName,
                category: updatedDish.category,
                description:
                  updatedDish.description !== undefined
                    ? updatedDish.description
                    : de.description,
              }
            : de
        );
        return {
          ...s,
          dishEntries: nextEntries,
        };
      });

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'UPDATE_MASTER_DISH',
        actionLabel: 'Cập nhật món ăn danh mục',
        targetType: 'set',
        targetName: cleanNewName,
        branch: req.authUser!.branchAssigned,
      });

      persistAndBroadcast();
      return res.json({
        masterDishes: dbState.masterDishes,
        sets: dbState.sets,
      });
    }
  );

  // 10. POST add new Table (ONLY manager for own branch or owner; staff -> 403; unknown branch -> 400)
  app.post(
    '/api/tables',
    requireAuth,
    requireRole(
      ['manager', 'owner'],
      'Bạn không có quyền thêm bàn mới. Chỉ Quản lý hoặc Chủ chuỗi mới có quyền thực hiện thao tác này.'
    ),
    (req: AuthenticatedRequest, res) => {
      const rawTable = req.body?.table as Partial<Table> | undefined;
      if (!rawTable) {
        return res.status(400).json({ error: 'Thông tin bàn không hợp lệ.' });
      }

      const authUser = req.authUser!;
      const rawBranch =
        rawTable.branch ||
        (authUser.role === 'manager' ? authUser.branchAssigned : undefined);

      const resolvedBranch = resolveBranchStrict(rawBranch, dbState.branches);
      if (!resolvedBranch) {
        return res.status(400).json({
          error: `Chi nhánh "${rawBranch || ''}" không tồn tại trong hệ thống.`,
        });
      }
      const branch = resolvedBranch.name;

      if (authUser.role === 'manager') {
        const mgrBranch = resolveBranchStrict(authUser.branchAssigned, dbState.branches);
        if (!mgrBranch || branch !== mgrBranch.name) {
          return res.status(403).json({
            error: 'Quản lý chỉ được phép thêm bàn thuộc chi nhánh mình quản lý.',
          });
        }
      }

      const area = normalizeTableArea(rawTable.area, rawTable.code);
      const tableNumber = extractTableNumber(rawTable.code, rawTable.tableNumber);
      const code = buildTableCode(area, tableNumber);

      const duplicate = dbState.tables.find(
        (t) =>
          normalizeBranchName(t.branch, dbState.branches) === branch &&
          t.code.toUpperCase() === code.toUpperCase()
      );
      if (duplicate) {
        return res.status(400).json({
          error: `Mã bàn ${code} đã tồn tại tại ${branch}. Vui lòng nhập số bàn khác.`,
        });
      }

      const newTable: Table = {
        id: rawTable.id || `tbl-${Date.now()}`,
        branch,
        area,
        tableNumber,
        code,
        capacity: Number(rawTable.capacity) || 4,
        status: 'available',
      };

      dbState.tables.push(newTable);

      appendAuditLog({
        username: authUser.username,
        userName: authUser.name,
        role: authUser.role,
        action: 'CREATE_TABLE',
        actionLabel: 'Thêm bàn mới',
        targetType: 'table',
        targetId: newTable.id,
        targetName: `Bàn ${newTable.code} (${newTable.capacity} chỗ)`,
        branch,
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã thêm bàn mới ${newTable.code}.`,
        table: newTable,
        tables: dbState.tables,
      });
    }
  );

  // 11. PUT update existing Table (ONLY manager for own branch or owner; staff -> 403; unknown branch -> 400)
  app.put(
    '/api/tables/:id',
    requireAuth,
    requireRole(
      ['manager', 'owner'],
      'Bạn không có quyền chỉnh sửa thông tin bàn. Chỉ Quản lý hoặc Chủ chuỗi mới có quyền thực hiện thao tác này.'
    ),
    (req: AuthenticatedRequest, res) => {
      const tableId = req.params.id;
      const updates = req.body?.table as Partial<Table> | undefined;

      const idx = dbState.tables.findIndex((t) => t.id === tableId);
      if (idx < 0 || !updates) {
        return res.status(404).json({ error: 'Không tìm thấy bàn cần cập nhật.' });
      }

      const authUser = req.authUser!;
      const current = dbState.tables[idx];
      const currentBranch = normalizeBranchName(current.branch, dbState.branches);

      if (authUser.role === 'manager') {
        const mgrBranch = resolveBranchStrict(authUser.branchAssigned, dbState.branches);
        if (!mgrBranch || currentBranch !== mgrBranch.name) {
          return res.status(403).json({
            error: 'Quản lý chỉ được phép chỉnh sửa bàn thuộc chi nhánh mình quản lý.',
          });
        }
      }

      const merged = { ...current, ...updates };
      let branch = currentBranch;
      if (updates.branch !== undefined) {
        const resolvedBranch = resolveBranchStrict(updates.branch, dbState.branches);
        if (!resolvedBranch) {
          return res.status(400).json({
            error: `Chi nhánh "${updates.branch}" không tồn tại trong hệ thống.`,
          });
        }
        branch = resolvedBranch.name;
      }

      if (authUser.role === 'manager' && branch !== currentBranch) {
        return res.status(403).json({
          error: 'Quản lý không được phép chuyển bàn sang chi nhánh khác.',
        });
      }

      const area = normalizeTableArea(merged.area, merged.code);
      const tableNumber = extractTableNumber(merged.code, merged.tableNumber);
      const code = buildTableCode(area, tableNumber);
      const capacity = Number(merged.capacity) || current.capacity || 4;

      const duplicate = dbState.tables.find(
        (t) =>
          t.id !== tableId &&
          normalizeBranchName(t.branch, dbState.branches) === branch &&
          t.code.toUpperCase() === code.toUpperCase()
      );
      if (duplicate) {
        return res.status(400).json({
          error: `Mã bàn ${code} đã tồn tại tại ${branch}. Vui lòng chọn số bàn hoặc khu vực khác.`,
        });
      }

      const updatedTable: Table = {
        ...current,
        ...updates,
        id: tableId,
        branch,
        area,
        tableNumber,
        code,
        capacity,
        status: current.status,
        currentOrderId: current.currentOrderId,
      };

      dbState.tables[idx] = updatedTable;

      dbState.orders = dbState.orders.map((o) =>
        o.tableId === tableId
          ? {
              ...o,
              tableCode: code,
              tableCapacity: capacity,
              overCapacityWarning: o.guests > capacity,
            }
          : o
      );

      appendAuditLog({
        username: authUser.username,
        userName: authUser.name,
        role: authUser.role,
        action: 'UPDATE_TABLE',
        actionLabel: 'Cập nhật thông tin bàn',
        targetType: 'table',
        targetId: updatedTable.id,
        targetName: `Bàn ${updatedTable.code} (${updatedTable.capacity} chỗ)`,
        branch,
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã cập nhật thông tin bàn ${updatedTable.code}.`,
        table: updatedTable,
        tables: dbState.tables,
        orders: dbState.orders,
      });
    }
  );

  // 12. DELETE Table (ONLY manager for own branch or owner; staff -> 403)
  app.delete(
    '/api/tables/:id',
    requireAuth,
    requireRole(
      ['manager', 'owner'],
      'Bạn không có quyền xóa bàn. Chỉ Quản lý hoặc Chủ chuỗi mới có quyền thực hiện thao tác này.'
    ),
    (req: AuthenticatedRequest, res) => {
      const tableId = req.params.id;
      const target = dbState.tables.find((t) => t.id === tableId);
      if (!target) {
        return res.status(404).json({ error: 'Không tìm thấy bàn cần xóa.' });
      }

      const authUser = req.authUser!;
      const targetBranch = normalizeBranchName(target.branch, dbState.branches);
      if (authUser.role === 'manager') {
        const mgrBranch = resolveBranchStrict(authUser.branchAssigned, dbState.branches);
        if (!mgrBranch || targetBranch !== mgrBranch.name) {
          return res.status(403).json({
            error: 'Quản lý chỉ được phép xóa bàn thuộc chi nhánh mình quản lý.',
          });
        }
      }

      if (target.status === 'occupied') {
        return res
          .status(400)
          .json({ error: 'Không thể xóa bàn đang có khách phục vụ!' });
      }

      dbState.tables = dbState.tables.filter((t) => t.id !== tableId);

      appendAuditLog({
        username: authUser.username,
        userName: authUser.name,
        role: authUser.role,
        action: 'DELETE_TABLE',
        actionLabel: 'Xóa bàn',
        targetType: 'table',
        targetId: target.id,
        targetName: `Bàn ${target.code}`,
        branch: targetBranch,
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã xóa bàn ${target.code}.`,
        tables: dbState.tables,
      });
    }
  );

  // 13. POST create new Order for Table (STAFF ONLY, real-time server clock, unique daily code, capacity warning flag)
  app.post(
    '/api/orders',
    requireAuth,
    requireRole(['staff'], 'Chỉ Nhân viên mới có quyền tạo đơn hàng.'),
    (req: AuthenticatedRequest, res) => {
      const bodyOrder = req.body?.order;
      const tableId = String(req.body?.tableId || bodyOrder?.tableId || '').trim();
      const rawItems = Array.isArray(req.body?.items)
        ? req.body.items
        : Array.isArray(bodyOrder?.items)
        ? bodyOrder.items
        : [];

      if (!tableId) {
        return res.status(400).json({ error: 'Thiếu thông tin bàn cần tạo đơn.' });
      }

      const tableIdx = dbState.tables.findIndex((t) => t.id === tableId);
      if (tableIdx < 0) {
        return res.status(404).json({ error: 'Không tìm thấy bàn.' });
      }

      const table = dbState.tables[tableIdx];
      if (!hasBranchAccess(req.authUser!, table.branch || '', dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền tạo đơn cho bàn thuộc chi nhánh khác.',
        });
      }

      const hasServingOrder = dbState.orders.some(
        (o) => o.tableId === table.id && o.status === 'serving'
      );

      if (table.status !== 'available' || hasServingOrder) {
        return res.status(409).json({ error: 'Bàn đang có khách' });
      }

      const builtItems: OrderItem[] = [];
      const setSnapshots: Record<string, ComboSet> = {};

      for (let i = 0; i < rawItems.length; i++) {
        const raw = rawItems[i];
        const setId = String(raw?.setId || raw?.set?.id || '').trim();
        if (!setId) {
          return res.status(400).json({ error: 'Thông tin Set ăn không hợp lệ.' });
        }

        const setObj = dbState.sets.find((s) => s.id === setId);
        if (!setObj) {
          return res.status(400).json({ error: `Không tìm thấy Set ăn (${setId}).` });
        }
        if (setObj.isSelling === false) {
          return res.status(400).json({
            error: `Set ăn "${setObj.name}" hiện đã ngừng bán.`,
          });
        }

        const snapshot: ComboSet = JSON.parse(JSON.stringify(setObj));
        setSnapshots[setObj.id] = snapshot;

        if (raw.adultCount !== undefined || raw.childCount !== undefined) {
          const adultQty = Math.max(0, Math.floor(Number(raw.adultCount) || 0));
          const childQty = Math.max(0, Math.floor(Number(raw.childCount) || 0));

          if (adultQty > 0) {
            builtItems.push({
              id: `item-${Date.now()}-${i}-adult`,
              setId: setObj.id,
              setName: setObj.name,
              target: 'adult',
              label: `${setObj.name} · Người lớn`,
              unitPrice: setObj.adultPrice,
              quantity: adultQty,
              total: setObj.adultPrice * adultQty,
              setSnapshot: snapshot,
            });
          }
          if (childQty > 0) {
            builtItems.push({
              id: `item-${Date.now()}-${i}-child`,
              setId: setObj.id,
              setName: setObj.name,
              target: 'child',
              label: `${setObj.name} · Trẻ em`,
              unitPrice: setObj.childPrice,
              quantity: childQty,
              total: setObj.childPrice * childQty,
              setSnapshot: snapshot,
            });
          }
        } else {
          const target: 'adult' | 'child' = raw?.target === 'child' ? 'child' : 'adult';
          const qty = Math.max(0, Math.floor(Number(raw?.quantity) || 0));
          if (qty > 0) {
            const unitPrice = target === 'child' ? setObj.childPrice : setObj.adultPrice;
            builtItems.push({
              id: `item-${Date.now()}-${i}-${target}`,
              setId: setObj.id,
              setName: setObj.name,
              target,
              label: `${setObj.name} · ${target === 'child' ? 'Trẻ em' : 'Người lớn'}`,
              unitPrice,
              quantity: qty,
              total: unitPrice * qty,
              setSnapshot: snapshot,
            });
          }
        }
      }

      if (builtItems.length === 0) {
        return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 suất buffet.' });
      }

      const now = new Date();
      const totalItemGuests = builtItems.reduce((sum, it) => sum + it.quantity, 0);
      const requestedGuests = Number(req.body?.guests ?? bodyOrder?.guests);
      const guests =
        !isNaN(requestedGuests) && requestedGuests > 0
          ? Math.max(totalItemGuests, Math.floor(requestedGuests))
          : totalItemGuests;

      const overCapacityWarning = guests > table.capacity;

      const subtotalSets = builtItems.reduce((sum, it) => sum + it.total, 0);
      const penaltyAmount = dbState.wastePenaltyConfig.penaltyAmount;
      const unitGrams =
        dbState.wastePenaltyConfig.unitGrams > 0
          ? dbState.wastePenaltyConfig.unitGrams
          : 100;
      const wasteGrams = 0;
      const wasteSurcharge = 0;
      const vatRate = 0.08;
      const vatBase = subtotalSets + wasteSurcharge;
      const vatAmount = Math.round(vatBase * vatRate);
      const totalAmount = vatBase + vatAmount;

      const branchInfo = getBranchInfo(table.branch, dbState.branches);
      const { orderCode, invoiceCode } = generateUniqueDailyOrderCodes(now);
      const orderId = `order-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const checkInTime = toLocalHHMM(now);
      const checkInDate = toLocalVNDate(now);

      const newOrder: Order = {
        id: orderId,
        orderCode,
        invoiceCode,
        tableId: table.id,
        tableCode: table.code,
        tableCapacity: table.capacity,
        branch: branchInfo.name,
        branchAddress: branchInfo.address,
        guests,
        overCapacityWarning,
        cashierName: req.authUser!.name,
        checkInTime,
        checkInDate,
        items: builtItems,
        setSnapshots,
        wasteGrams,
        wasteRatePerGram: penaltyAmount / unitGrams,
        wastePenaltyAmount: penaltyAmount,
        wasteUnitGrams: unitGrams,
        wasteSurcharge,
        subtotalSets,
        vatRate,
        vatBase,
        vatAmount,
        totalAmount,
        paymentMethod: 'cash',
        status: 'serving',
      };

      // Atomic state transition in synchronous block
      dbState.tables[tableIdx] = {
        ...table,
        status: 'occupied',
        currentOrderId: newOrder.id,
        guests: newOrder.guests,
        checkInTime: newOrder.checkInTime,
      };
      dbState.orders = [newOrder, ...dbState.orders];

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'CREATE_ORDER',
        actionLabel: 'Tạo đơn mới',
        targetType: 'order',
        targetId: newOrder.id,
        targetName: `${newOrder.orderCode} · Bàn ${newOrder.tableCode} (${guests} khách)`,
        branch: branchInfo.name,
        details: overCapacityWarning
          ? `Cảnh báo vượt sức chứa (${guests}/${table.capacity})`
          : undefined,
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã tạo đơn ${newOrder.orderCode} cho bàn ${newOrder.tableCode}.`,
        order: newOrder,
        tables: dbState.tables,
        orders: dbState.orders,
      });
    }
  );

  // 14. POST add items to an active Order (STAFF ONLY, server-side pricing, preserves existing item snapshots)
  app.post(
    '/api/orders/:id/items',
    requireAuth,
    requireRole(['staff'], 'Chỉ Nhân viên mới có quyền gọi thêm món.'),
    (req: AuthenticatedRequest, res) => {
      const orderId = req.params.id;
      const idx = dbState.orders.findIndex((o) => o.id === orderId);
      if (idx < 0) {
        return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      }

      const currentOrder = dbState.orders[idx];
      if (!hasBranchAccess(req.authUser!, currentOrder.branch, dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền gọi thêm món cho đơn thuộc chi nhánh khác.',
        });
      }
      if (currentOrder.status !== 'serving') {
        return res.status(400).json({ error: 'Đơn hàng đã thanh toán, không thể gọi thêm món.' });
      }

      const addedItemsInput: {
        setId: string;
        target: 'adult' | 'child';
        quantity: number;
      }[] = [];

      if (Array.isArray(req.body?.addedItems)) {
        for (const entry of req.body.addedItems) {
          const setId = String(entry?.setId || entry?.set?.id || '').trim();
          if (!setId) continue;
          const adultCount = Math.max(0, Math.floor(Number(entry?.adultCount) || 0));
          const childCount = Math.max(0, Math.floor(Number(entry?.childCount) || 0));
          if (adultCount > 0) {
            addedItemsInput.push({ setId, target: 'adult', quantity: adultCount });
          }
          if (childCount > 0) {
            addedItemsInput.push({ setId, target: 'child', quantity: childCount });
          }
        }
      } else {
        const rawList = Array.isArray(req.body?.items)
          ? req.body.items
          : Array.isArray(req.body?.order?.items)
          ? req.body.order.items
          : [];

        if (rawList.length === 0) {
          return res.status(400).json({ error: 'Danh sách món gọi thêm không hợp lệ.' });
        }

        const isLegacyFullList = Boolean(req.body?.order?.items);

        if (isLegacyFullList) {
          const existingTotals = new Map<string, number>();
          currentOrder.items.forEach((it) => {
            const k = `${it.setId}:${it.target}`;
            existingTotals.set(k, (existingTotals.get(k) || 0) + it.quantity);
          });

          const incomingTotals = new Map<string, { setId: string; target: 'adult' | 'child'; qty: number }>();
          rawList.forEach((raw: any) => {
            const setId = String(raw?.setId || '').trim();
            const target: 'adult' | 'child' = raw?.target === 'child' ? 'child' : 'adult';
            const qty = Math.max(0, Math.floor(Number(raw?.quantity) || 0));
            if (!setId || qty <= 0) return;
            const k = `${setId}:${target}`;
            const prev = incomingTotals.get(k)?.qty || 0;
            incomingTotals.set(k, { setId, target, qty: prev + qty });
          });

          incomingTotals.forEach((val, key) => {
            const oldQty = existingTotals.get(key) || 0;
            const delta = val.qty - oldQty;
            if (delta > 0) {
              addedItemsInput.push({ setId: val.setId, target: val.target, quantity: delta });
            }
          });
        } else {
          for (const raw of rawList) {
            const setId = String(raw?.setId || raw?.set?.id || '').trim();
            if (!setId) continue;
            if (raw.adultCount !== undefined || raw.childCount !== undefined) {
              const adultCount = Math.max(0, Math.floor(Number(raw.adultCount) || 0));
              const childCount = Math.max(0, Math.floor(Number(raw.childCount) || 0));
              if (adultCount > 0) addedItemsInput.push({ setId, target: 'adult', quantity: adultCount });
              if (childCount > 0) addedItemsInput.push({ setId, target: 'child', quantity: childCount });
            } else {
              const target: 'adult' | 'child' = raw?.target === 'child' ? 'child' : 'adult';
              const qty = Math.max(0, Math.floor(Number(raw?.quantity) || 0));
              if (qty > 0) addedItemsInput.push({ setId, target, quantity: qty });
            }
          }
        }
      }

      if (addedItemsInput.length === 0) {
        return res.status(400).json({ error: 'Vui lòng chọn số lượng món cần gọi thêm.' });
      }

      const nextItems: OrderItem[] = currentOrder.items.map((it) => ({ ...it }));
      const nextSnapshots: Record<string, ComboSet> = {
        ...(currentOrder.setSnapshots || {}),
      };

      for (let i = 0; i < addedItemsInput.length; i++) {
        const add = addedItemsInput[i];
        const setObj = dbState.sets.find((s) => s.id === add.setId);
        if (!setObj) {
          return res.status(400).json({ error: `Không tìm thấy Set ăn (${add.setId}).` });
        }
        if (setObj.isSelling === false) {
          return res.status(400).json({
            error: `Set ăn "${setObj.name}" hiện đã ngừng bán.`,
          });
        }

        const currentPrice =
          add.target === 'child' ? setObj.childPrice : setObj.adultPrice;
        const snapshot: ComboSet = JSON.parse(JSON.stringify(setObj));
        nextSnapshots[setObj.id] = snapshot;

        const matchingLine = nextItems.find(
          (it) =>
            it.setId === setObj.id &&
            it.target === add.target &&
            it.unitPrice === currentPrice
        );

        if (matchingLine) {
          matchingLine.quantity += add.quantity;
          matchingLine.total = matchingLine.quantity * matchingLine.unitPrice;
        } else {
          nextItems.push({
            id: `item-${Date.now()}-${i}-${add.target}`,
            setId: setObj.id,
            setName: setObj.name,
            target: add.target,
            label: `${setObj.name} · ${add.target === 'child' ? 'Trẻ em' : 'Người lớn'}`,
            unitPrice: currentPrice,
            quantity: add.quantity,
            total: currentPrice * add.quantity,
            setSnapshot: snapshot,
          });
        }
      }

      const addedQty = addedItemsInput.reduce((s, a) => s + a.quantity, 0);
      const nextGuests = Math.max(
        currentOrder.guests + addedQty,
        nextItems.reduce((s, it) => s + it.quantity, 0)
      );

      const recalculated = recalculateOrderTotals(
        {
          ...currentOrder,
          guests: nextGuests,
          overCapacityWarning: nextGuests > currentOrder.tableCapacity,
          items: nextItems,
          setSnapshots: nextSnapshots,
        },
        dbState.branches
      );

      dbState.orders[idx] = recalculated;

      dbState.tables = dbState.tables.map((t) =>
        t.currentOrderId === orderId ? { ...t, guests: recalculated.guests } : t
      );

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'ADD_ORDER_ITEMS',
        actionLabel: 'Gọi thêm món',
        targetType: 'order',
        targetId: recalculated.id,
        targetName: `${recalculated.orderCode} · Bàn ${recalculated.tableCode} (+${addedQty} suất)`,
        branch: recalculated.branch,
      });

      persistAndBroadcast();

      return res.json({
        message: 'Đã cập nhật món gọi thêm vào đơn hàng.',
        order: recalculated,
        tables: dbState.tables,
        orders: dbState.orders,
      });
    }
  );

  // 14B. POST move serving order to an available table in the SAME branch (STAFF / MANAGER own branch / OWNER)
  app.post(
    '/api/orders/:id/move-table',
    requireAuth,
    requireRole(['staff', 'manager', 'owner'], 'Bạn không có quyền chuyển bàn.'),
    (req: AuthenticatedRequest, res) => {
      const orderId = req.params.id;
      const targetTableId = String(req.body?.targetTableId || '').trim();

      if (!targetTableId) {
        return res.status(400).json({ error: 'Vui lòng chọn bàn đích cần chuyển.' });
      }

      const orderIdx = dbState.orders.findIndex((o) => o.id === orderId);
      if (orderIdx < 0) {
        return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      }

      const currentOrder = dbState.orders[orderIdx];
      if (currentOrder.status !== 'serving') {
        return res.status(409).json({ error: 'Chỉ có thể chuyển bàn cho đơn đang phục vụ.' });
      }

      const authUser = req.authUser!;
      const orderBranch = normalizeBranchName(currentOrder.branch, dbState.branches);
      if (!hasBranchAccess(authUser, orderBranch, dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền chuyển bàn cho đơn thuộc chi nhánh khác.',
        });
      }

      if (targetTableId === currentOrder.tableId) {
        return res.status(400).json({ error: 'Bàn đích phải khác bàn hiện tại.' });
      }

      const targetIdx = dbState.tables.findIndex((t) => t.id === targetTableId);
      if (targetIdx < 0) {
        return res.status(404).json({ error: 'Không tìm thấy bàn đích.' });
      }

      const targetTable = dbState.tables[targetIdx];
      const targetBranch = normalizeBranchName(targetTable.branch, dbState.branches);
      if (!hasBranchAccess(authUser, targetBranch, dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền chuyển sang bàn thuộc chi nhánh khác.',
        });
      }
      if (targetBranch !== orderBranch) {
        return res.status(400).json({ error: 'Chỉ được chuyển sang bàn trống cùng chi nhánh.' });
      }

      const hasServingOnTarget = dbState.orders.some(
        (o) => o.tableId === targetTable.id && o.status === 'serving'
      );
      if (targetTable.status !== 'available' || hasServingOnTarget) {
        return res.status(409).json({ error: 'Bàn đích đang có khách, chỉ được chuyển sang bàn trống.' });
      }

      const oldTableId = currentOrder.tableId;
      const oldTableCode = currentOrder.tableCode;

      const updatedOrder: Order = {
        ...currentOrder,
        tableId: targetTable.id,
        tableCode: targetTable.code,
        tableCapacity: targetTable.capacity,
        overCapacityWarning: currentOrder.guests > targetTable.capacity,
        // Preserve checkInTime and checkInDate strictly
      };

      dbState.orders[orderIdx] = updatedOrder;
      dbState.tables = dbState.tables.map((t) => {
        if (t.id === oldTableId) {
          return {
            ...t,
            status: 'available',
            currentOrderId: undefined,
            guests: undefined,
            checkInTime: undefined,
          };
        }
        if (t.id === targetTable.id) {
          return {
            ...t,
            status: 'occupied',
            currentOrderId: updatedOrder.id,
            guests: updatedOrder.guests,
            checkInTime: updatedOrder.checkInTime,
          };
        }
        return t;
      });

      appendAuditLog({
        username: authUser.username,
        userName: authUser.name,
        role: authUser.role,
        action: 'MOVE_TABLE',
        actionLabel: 'Chuyển bàn',
        targetType: 'order',
        targetId: updatedOrder.id,
        targetName: `${updatedOrder.orderCode}: Bàn ${oldTableCode} -> Bàn ${targetTable.code}`,
        branch: orderBranch,
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã chuyển đơn ${updatedOrder.orderCode} từ bàn ${oldTableCode} sang bàn ${targetTable.code}.`,
        order: updatedOrder,
        tables: dbState.tables,
        orders: dbState.orders,
      });
    }
  );

  // 14C. POST merge serving order A into occupied table B in SAME branch (STAFF / MANAGER own branch / OWNER)
  app.post(
    '/api/orders/:id/merge-table',
    requireAuth,
    requireRole(['staff', 'manager', 'owner'], 'Bạn không có quyền dồn bàn.'),
    (req: AuthenticatedRequest, res) => {
      const sourceOrderId = req.params.id;
      const targetTableId = String(req.body?.targetTableId || '').trim();

      if (!targetTableId) {
        return res.status(400).json({ error: 'Vui lòng chọn bàn đích đang phục vụ để dồn bàn.' });
      }

      const sourceOrder = dbState.orders.find((o) => o.id === sourceOrderId);
      if (!sourceOrder) {
        return res.status(404).json({ error: 'Không tìm thấy đơn nguồn.' });
      }
      if (sourceOrder.status !== 'serving') {
        return res.status(409).json({ error: 'Đơn nguồn không ở trạng thái đang phục vụ.' });
      }

      const authUser = req.authUser!;
      const sourceBranch = normalizeBranchName(sourceOrder.branch, dbState.branches);
      if (!hasBranchAccess(authUser, sourceBranch, dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền dồn bàn cho đơn thuộc chi nhánh khác.',
        });
      }

      if (targetTableId === sourceOrder.tableId) {
        return res.status(400).json({ error: 'Không thể dồn bàn vào chính nó.' });
      }

      const targetTable = dbState.tables.find((t) => t.id === targetTableId);
      if (!targetTable) {
        return res.status(404).json({ error: 'Không tìm thấy bàn đích.' });
      }

      const targetBranch = normalizeBranchName(targetTable.branch, dbState.branches);
      if (!hasBranchAccess(authUser, targetBranch, dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền dồn vào bàn thuộc chi nhánh khác.',
        });
      }
      if (targetBranch !== sourceBranch) {
        return res.status(400).json({ error: 'Chỉ được dồn vào bàn đang phục vụ cùng chi nhánh.' });
      }

      if (targetTable.status !== 'occupied') {
        return res.status(400).json({ error: 'Bàn đích phải là bàn đang phục vụ.' });
      }

      const targetOrderIdx = dbState.orders.findIndex(
        (o) =>
          o.status === 'serving' &&
          (o.id === targetTable.currentOrderId || o.tableId === targetTable.id)
      );
      if (targetOrderIdx < 0) {
        return res.status(400).json({ error: 'Không tìm thấy đơn hàng đang phục vụ tại bàn đích.' });
      }

      const targetOrder = dbState.orders[targetOrderIdx];

      // Merge items preserving captured unitPrices and combining identical (setId, target, unitPrice)
      const mergedItems: OrderItem[] = targetOrder.items.map((it) => ({ ...it }));
      sourceOrder.items.forEach((srcItem) => {
        const match = mergedItems.find(
          (it) =>
            it.setId === srcItem.setId &&
            it.target === srcItem.target &&
            it.unitPrice === srcItem.unitPrice
        );
        if (match) {
          match.quantity += srcItem.quantity;
          match.total = match.quantity * match.unitPrice;
        } else {
          mergedItems.push({ ...srcItem });
        }
      });

      const mergedSnapshots: Record<string, ComboSet> = {
        ...(sourceOrder.setSnapshots || {}),
        ...(targetOrder.setSnapshots || {}),
      };

      const mergedGuests = targetOrder.guests + sourceOrder.guests;
      const mergedWasteGrams = (targetOrder.wasteGrams || 0) + (sourceOrder.wasteGrams || 0);

      const recalculatedTarget = recalculateOrderTotals(
        {
          ...targetOrder,
          guests: mergedGuests,
          overCapacityWarning: mergedGuests > targetTable.capacity,
          wasteGrams: mergedWasteGrams,
          items: mergedItems,
          setSnapshots: mergedSnapshots,
        },
        dbState.branches
      );

      dbState.orders[targetOrderIdx] = recalculatedTarget;
      // Remove source order A so no duplicate serving order exists
      dbState.orders = dbState.orders.filter((o) => o.id !== sourceOrder.id);

      // Update tables: release source table A, update target table B guests
      dbState.tables = dbState.tables.map((t) => {
        if (t.id === sourceOrder.tableId) {
          return {
            ...t,
            status: 'available',
            currentOrderId: undefined,
            guests: undefined,
            checkInTime: undefined,
          };
        }
        if (t.id === targetTable.id) {
          return {
            ...t,
            status: 'occupied',
            currentOrderId: recalculatedTarget.id,
            guests: recalculatedTarget.guests,
            checkInTime: recalculatedTarget.checkInTime,
          };
        }
        return t;
      });

      appendAuditLog({
        username: authUser.username,
        userName: authUser.name,
        role: authUser.role,
        action: 'MERGE_TABLE',
        actionLabel: 'Dồn bàn',
        targetType: 'order',
        targetId: recalculatedTarget.id,
        targetName: `Bàn ${sourceOrder.tableCode} (${sourceOrder.orderCode}) -> Bàn ${targetTable.code} (${recalculatedTarget.orderCode})`,
        branch: sourceBranch,
        details: `Tổng khách sau dồn: ${mergedGuests} khách`,
      });

      persistAndBroadcast();

      return res.json({
        message: `Đã dồn đơn bàn ${sourceOrder.tableCode} vào bàn ${targetTable.code}.`,
        order: recalculatedTarget,
        tables: dbState.tables,
        orders: dbState.orders,
      });
    }
  );

  // 15. PATCH update waste grams on an Order (STAFF ONLY, server-side calculation)
  app.patch(
    '/api/orders/:id/waste',
    requireAuth,
    requireRole(['staff'], 'Chỉ Nhân viên mới có quyền cập nhật khối lượng thức ăn thừa.'),
    (req: AuthenticatedRequest, res) => {
      const orderId = req.params.id;
      const wasteGrams = Math.max(0, Number(req.body?.wasteGrams) || 0);

      const idx = dbState.orders.findIndex((o) => o.id === orderId);
      if (idx < 0) {
        return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      }

      const ord = dbState.orders[idx];
      if (!hasBranchAccess(req.authUser!, ord.branch, dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền cập nhật thức ăn thừa cho đơn thuộc chi nhánh khác.',
        });
      }
      if (ord.status !== 'serving') {
        return res.status(400).json({ error: 'Đơn hàng đã thanh toán.' });
      }

      const updated = recalculateOrderTotals(
        {
          ...ord,
          wasteGrams,
        },
        dbState.branches
      );

      dbState.orders[idx] = updated;
      persistAndBroadcast();

      return res.json({
        order: updated,
        orders: dbState.orders,
      });
    }
  );

  // 16. POST checkout Order (STAFF ONLY, 409 on already-paid order, 400 on invalid paymentMethod, server clock checkOutTime)
  app.post(
    '/api/orders/:id/checkout',
    requireAuth,
    requireRole(['staff'], 'Chỉ Nhân viên mới có quyền thanh toán đơn hàng.'),
    (req: AuthenticatedRequest, res) => {
      const orderId = req.params.id;

      const idx = dbState.orders.findIndex((o) => o.id === orderId);
      if (idx < 0) {
        return res.status(404).json({ error: 'Không tìm thấy đơn hàng cần thanh toán.' });
      }

      const currentOrder = dbState.orders[idx];
      if (!hasBranchAccess(req.authUser!, currentOrder.branch, dbState.branches)) {
        return res.status(403).json({
          error: 'Bạn không có quyền thanh toán đơn thuộc chi nhánh khác.',
        });
      }
      if (currentOrder.status !== 'serving') {
        return res.status(409).json({
          error: 'Đơn hàng này đã được thanh toán trước đó, không thể thanh toán lại.',
        });
      }

      const rawMethod = req.body?.paymentMethod;
      if (rawMethod !== 'cash' && rawMethod !== 'transfer' && rawMethod !== 'pos') {
        return res.status(400).json({
          error: 'Phương thức thanh toán không hợp lệ. Chỉ chấp nhận: cash, transfer, pos.',
        });
      }
      const paymentMethod: PaymentMethod = rawMethod;

      const wasteGrams =
        req.body?.wasteGrams !== undefined
          ? Math.max(0, Number(req.body.wasteGrams) || 0)
          : currentOrder.wasteGrams;

      const now = new Date();
      const checkOutTime = toLocalHHMM(now);
      const paidAt = now.toISOString();
      const paidDate = toLocalISODate(now);

      const table = dbState.tables.find((t) => t.id === currentOrder.tableId);
      const branchInfo = getBranchInfo(currentOrder.branch || table?.branch, dbState.branches);

      const completedOrder = recalculateOrderTotals(
        {
          ...currentOrder,
          branch: branchInfo.name,
          branchAddress: branchInfo.address,
          wasteGrams,
          paymentMethod,
          status: 'paid',
          checkOutTime,
          paidAt,
          paidDate,
        },
        dbState.branches
      );

      dbState.orders[idx] = completedOrder;

      dbState.tables = dbState.tables.map((t) =>
        t.id === completedOrder.tableId
          ? {
              ...t,
              status: 'available',
              currentOrderId: undefined,
              guests: undefined,
              checkInTime: undefined,
            }
          : t
      );

      appendAuditLog({
        username: req.authUser!.username,
        userName: req.authUser!.name,
        role: req.authUser!.role,
        action: 'CHECKOUT_ORDER',
        actionLabel: 'Thanh toán hóa đơn',
        targetType: 'order',
        targetId: completedOrder.id,
        targetName: `${completedOrder.invoiceCode} · Bàn ${completedOrder.tableCode} (${completedOrder.totalAmount.toLocaleString('vi-VN')}đ)`,
        branch: branchInfo.name,
        details: `Phương thức: ${paymentMethod}, giờ ra: ${checkOutTime}`,
      });

      persistAndBroadcast();

      return res.json({
        message: `Hóa đơn ${completedOrder.invoiceCode} đã thanh toán thành công.`,
        order: completedOrder,
        tables: dbState.tables,
        orders: dbState.orders,
      });
    }
  );

  // 17. GET revenue report aggregated strictly from paid orders (supports shift & owner branchComparison)
  app.get(
    '/api/reports/revenue',
    requireAuth,
    requireRole(
      ['manager', 'owner'],
      'Bạn không có quyền xem báo cáo doanh thu.'
    ),
    (req: AuthenticatedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const authUser = req.authUser!;

      const rawBranch = typeof req.query.branch === 'string' ? req.query.branch.trim() : '';
      const rawPeriod = typeof req.query.period === 'string' ? req.query.period.trim() : 'month';
      const rawShift = typeof req.query.shift === 'string' ? req.query.shift.trim() : 'all';

      const period: 'day' | 'week' | 'month' =
        rawPeriod === 'day' || rawPeriod === 'week' || rawPeriod === 'month'
          ? rawPeriod
          : 'month';

      const shiftFilter: ShiftId | 'all' =
        rawShift === 'morning' || rawShift === 'afternoon' || rawShift === 'evening'
          ? rawShift
          : 'all';

      const isAllBranchesRequested =
        !rawBranch ||
        rawBranch.toLowerCase() === 'all' ||
        rawBranch === 'Tất cả chi nhánh';

      let scope = 'Tất cả chi nhánh';
      if (!isAllBranchesRequested) {
        const resolved = resolveBranchStrict(rawBranch, dbState.branches);
        if (!resolved) {
          return res.status(400).json({
            error: `Chi nhánh "${rawBranch}" không tồn tại trong hệ thống.`,
          });
        }
        scope = resolved.name;
      }

      if (authUser.role === 'manager') {
        const mgrBranch = resolveBranchStrict(authUser.branchAssigned, dbState.branches);
        if (!mgrBranch) {
          return res.status(403).json({ error: 'Không xác định được chi nhánh quản lý.' });
        }
        if (!isAllBranchesRequested && scope !== mgrBranch.name) {
          return res.status(403).json({
            error: 'Quản lý chỉ được phép xem báo cáo của chi nhánh mình quản lý.',
          });
        }
        scope = mgrBranch.name;
      }

      const now = new Date();
      const todayISO = toLocalISODate(now);
      const currentYM = todayISO.slice(0, 7);

      const rawFrom = typeof req.query.from === 'string' ? req.query.from.trim() : '';
      const rawTo = typeof req.query.to === 'string' ? req.query.to.trim() : '';

      let fromBound = rawFrom;
      let toBound = rawTo;
      let fromDateISO = '';
      let toDateISO = '';

      if (period === 'day') {
        const targetDay = rawFrom || rawTo || todayISO;
        fromBound = targetDay;
        toBound = targetDay;
        fromDateISO = targetDay;
        toDateISO = targetDay;
      } else if (period === 'week') {
        const defaultStartObj = new Date(now);
        defaultStartObj.setDate(defaultStartObj.getDate() - 6);
        const s = rawFrom || toLocalISODate(defaultStartObj);
        const e = rawTo || todayISO;
        fromBound = s <= e ? s : e;
        toBound = s <= e ? e : s;
        fromDateISO = fromBound;
        toDateISO = toBound;
      } else {
        const defaultStartMonthObj = new Date(now.getFullYear(), now.getMonth() - 5, 1);
        const defaultStartYM = `${defaultStartMonthObj.getFullYear()}-${String(
          defaultStartMonthObj.getMonth() + 1
        ).padStart(2, '0')}`;
        const rawStartYM = (rawFrom || defaultStartYM).slice(0, 7);
        const rawEndYM = (rawTo || currentYM).slice(0, 7);
        fromBound = rawStartYM <= rawEndYM ? rawStartYM : rawEndYM;
        toBound = rawStartYM <= rawEndYM ? rawEndYM : rawStartYM;
        fromDateISO = `${fromBound}-01`;
        toDateISO = `${toBound}-31`;
      }

      const hasExplicitRange = Boolean(rawFrom || rawTo || req.query.period);

      // Step 1: Match paid orders in date range (for branchComparison across all branches)
      const dateMatchedPaidOrders = dbState.orders.filter((o) => {
        if (o.status !== 'paid') return false;
        if (hasExplicitRange) {
          const orderDate = getOrderPaidDateISO(o);
          if (fromDateISO && orderDate < fromDateISO) return false;
          if (toDateISO && orderDate > toDateISO) return false;
        }
        return true;
      });

      // Step 2: Match branch scope (before shift filter, for shift breakdown comparison)
      const scopeMatchedPaidOrders = dateMatchedPaidOrders.filter((o) => {
        if (scope === 'Tất cả chi nhánh') return true;
        return normalizeBranchName(o.branch, dbState.branches) === scope;
      });

      const scopeTotalRevenue = scopeMatchedPaidOrders.reduce((s, o) => s + o.totalAmount, 0);
      const shiftBreakdown: ShiftRevenueStat[] = dbState.shifts.map((shift) => {
        const ordersInShift = scopeMatchedPaidOrders.filter(
          (o) => resolveOrderShiftId(o, dbState.shifts) === shift.id
        );
        const shiftRev = ordersInShift.reduce((s, o) => s + o.totalAmount, 0);
        return {
          shiftId: shift.id,
          shiftName: shift.name,
          timeRange: `${shift.startTime}–${shift.endTime}`,
          totalRevenue: shiftRev,
          paidInvoicesCount: ordersInShift.length,
          guestsServedCount: ordersInShift.reduce((s, o) => s + o.guests, 0),
          percentage:
            scopeTotalRevenue > 0 ? Math.round((shiftRev / scopeTotalRevenue) * 100) : 0,
        };
      });

      // Step 3: Apply shift filter if selected
      const matchedPaidOrders = scopeMatchedPaidOrders
        .filter((o) => {
          if (shiftFilter === 'all') return true;
          return resolveOrderShiftId(o, dbState.shifts) === shiftFilter;
        })
        .sort((a, b) => {
          const ta = a.paidAt ? new Date(a.paidAt).getTime() : 0;
          const tb = b.paidAt ? new Date(b.paidAt).getTime() : 0;
          return tb - ta;
        });

      const totalRevenue = matchedPaidOrders.reduce((s, o) => s + o.totalAmount, 0);
      const subtotalSets = matchedPaidOrders.reduce((s, o) => s + o.subtotalSets, 0);
      const wasteSurchargeTotal = matchedPaidOrders.reduce(
        (s, o) => s + o.wasteSurcharge,
        0
      );
      const vatTotal = matchedPaidOrders.reduce((s, o) => s + o.vatAmount, 0);
      const paidInvoicesCount = matchedPaidOrders.length;
      const guestsServedCount = matchedPaidOrders.reduce((s, o) => s + o.guests, 0);

      const cashAmount = matchedPaidOrders
        .filter((o) => o.paymentMethod === 'cash')
        .reduce((s, o) => s + o.totalAmount, 0);
      const transferAmount = matchedPaidOrders
        .filter((o) => o.paymentMethod === 'transfer')
        .reduce((s, o) => s + o.totalAmount, 0);
      const posAmount = matchedPaidOrders
        .filter((o) => o.paymentMethod === 'pos')
        .reduce((s, o) => s + o.totalAmount, 0);

      const calcPct = (amt: number) =>
        totalRevenue > 0 ? Math.round((amt / totalRevenue) * 100) : 0;

      // Build dynamic chart series
      let chartData: RevenueChartItem[] = [];

      if (period === 'month') {
        const [sYear, sMonth] = fromBound.split('-').map(Number);
        const [eYear, eMonth] = toBound.split('-').map(Number);
        const bucketMap = new Map<string, number>();

        if (!isNaN(sYear) && !isNaN(sMonth) && !isNaN(eYear) && !isNaN(eMonth)) {
          let y = sYear;
          let m = sMonth;
          let guard = 0;
          while ((y < eYear || (y === eYear && m <= eMonth)) && guard < 24) {
            const ym = `${y}-${String(m).padStart(2, '0')}`;
            bucketMap.set(ym, 0);
            m++;
            if (m > 12) {
              m = 1;
              y++;
            }
            guard++;
          }
        }

        matchedPaidOrders.forEach((o) => {
          const ym = getOrderPaidDateISO(o).slice(0, 7);
          bucketMap.set(ym, (bucketMap.get(ym) || 0) + o.totalAmount);
        });

        const entries = Array.from(bucketMap.entries()).sort(([a], [b]) =>
          a.localeCompare(b)
        );
        const maxVnd = Math.max(...entries.map(([, v]) => v), 0);

        chartData = entries.map(([ym, totalVnd]) => {
          const revMillion = Number((totalVnd / 1000000).toFixed(2));
          return {
            key: ym,
            label: formatMonthLabel(ym),
            valueLabel: revMillion.toLocaleString('vi-VN', {
              maximumFractionDigits: 2,
            }),
            revenueMillion: revMillion,
            totalVnd,
            isPeak: maxVnd > 0 && totalVnd === maxVnd,
          };
        });
      } else if (period === 'week') {
        const bucketMap = new Map<string, number>();
        const cur = new Date(`${fromDateISO}T00:00:00`);
        const end = new Date(`${toDateISO}T00:00:00`);
        let guard = 0;
        while (!isNaN(cur.getTime()) && cur <= end && guard < 31) {
          bucketMap.set(toLocalISODate(cur), 0);
          cur.setDate(cur.getDate() + 1);
          guard++;
        }

        matchedPaidOrders.forEach((o) => {
          const d = getOrderPaidDateISO(o);
          bucketMap.set(d, (bucketMap.get(d) || 0) + o.totalAmount);
        });

        const entries = Array.from(bucketMap.entries()).sort(([a], [b]) =>
          a.localeCompare(b)
        );
        const maxVnd = Math.max(...entries.map(([, v]) => v), 0);

        chartData = entries.map(([iso, totalVnd]) => {
          const [, mm, dd] = iso.split('-');
          const revMillion = Number((totalVnd / 1000000).toFixed(2));
          return {
            key: iso,
            label: `${dd}/${mm}`,
            valueLabel: revMillion.toLocaleString('vi-VN', {
              maximumFractionDigits: 2,
            }),
            revenueMillion: revMillion,
            totalVnd,
            isPeak: maxVnd > 0 && totalVnd === maxVnd,
          };
        });
      } else {
        const baseHours = [11, 12, 13, 14, 17, 18, 19, 20, 21];
        const hourSet = new Set<number>(baseHours);
        const bucketMap = new Map<number, number>();

        matchedPaidOrders.forEach((o) => {
          const h = getOrderPaidHour(o);
          hourSet.add(h);
          bucketMap.set(h, (bucketMap.get(h) || 0) + o.totalAmount);
        });

        const sortedHours = Array.from(hourSet).sort((a, b) => a - b);
        const maxVnd = Math.max(
          ...sortedHours.map((h) => bucketMap.get(h) || 0),
          0
        );

        chartData = sortedHours.map((h) => {
          const totalVnd = bucketMap.get(h) || 0;
          const label = `${String(h).padStart(2, '0')}:00`;
          const revMillion = Number((totalVnd / 1000000).toFixed(2));
          return {
            key: label,
            label,
            valueLabel: revMillion.toLocaleString('vi-VN', {
              maximumFractionDigits: 2,
            }),
            revenueMillion: revMillion,
            totalVnd,
            isPeak: maxVnd > 0 && totalVnd === maxVnd,
          };
        });
      }

      // Owner-only cross-branch comparison ranking (R08)
      let branchComparison: BranchComparisonItem[] | undefined;
      if (authUser.role === 'owner') {
        const shiftFilteredAllBranches = dateMatchedPaidOrders.filter((o) => {
          if (shiftFilter === 'all') return true;
          return resolveOrderShiftId(o, dbState.shifts) === shiftFilter;
        });

        const rawItems = dbState.branches.map((b) => {
          const ordersForBranch = shiftFilteredAllBranches.filter(
            (o) => normalizeBranchName(o.branch, dbState.branches) === b.name
          );
          const rev = ordersForBranch.reduce((s, o) => s + o.totalAmount, 0);
          const count = ordersForBranch.length;
          return {
            branchId: b.id,
            branchName: b.name,
            totalRevenue: rev,
            paidInvoicesCount: count,
            averageInvoiceValue: count > 0 ? Math.round(rev / count) : 0,
            guestsServedCount: ordersForBranch.reduce((s, o) => s + o.guests, 0),
            rank: 0,
          };
        });

        rawItems.sort(
          (a, b) =>
            b.totalRevenue - a.totalRevenue ||
            b.paidInvoicesCount - a.paidInvoicesCount ||
            a.branchName.localeCompare(b.branchName)
        );
        branchComparison = rawItems.map((item, idx) => ({
          ...item,
          rank: idx + 1,
        }));
      }

      const report: RevenueReportData = {
        scope,
        period,
        shift: shiftFilter,
        from: fromBound,
        to: toBound,
        totalRevenue,
        subtotalSets,
        wasteSurchargeTotal,
        vatTotal,
        paidInvoicesCount,
        guestsServedCount,
        breakdown: {
          setTotal: subtotalSets,
          wasteTotal: wasteSurchargeTotal,
          vatTotal,
          cashPercentage: calcPct(cashAmount),
          cashAmount,
          transferPercentage: calcPct(transferAmount),
          transferAmount,
          posPercentage: calcPct(posAmount),
          posAmount,
        },
        chartData,
        shiftBreakdown,
        branchComparison,
        invoices: matchedPaidOrders,
      };

      return res.json(report);
    }
  );

  // 18. GET auditLogs & change history (MANAGER / OWNER ONLY)
  app.get(
    '/api/history',
    requireAuth,
    requireRole(
      ['manager', 'owner'],
      'Chỉ Quản lý hoặc Chủ chuỗi mới có quyền xem nhật ký giao dịch.'
    ),
    (req: AuthenticatedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const authUser = req.authUser!;
      let logs = dbState.auditLogs;

      if (authUser.role === 'manager') {
        const mgrBranch = resolveBranchStrict(authUser.branchAssigned, dbState.branches);
        logs = logs.filter(
          (log) =>
            !log.branch ||
            log.branch === 'Tất cả chi nhánh' ||
            (mgrBranch && normalizeBranchName(log.branch, dbState.branches) === mgrBranch.name)
        );
      }

      const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      if (actionFilter && actionFilter !== 'all') {
        logs = logs.filter((l) => l.action === actionFilter || l.targetType === actionFilter);
      }

      const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
      return res.json({
        auditLogs: logs.slice(0, limit),
        wastePenaltyHistory: dbState.wastePenaltyHistory,
        setStatusHistory: dbState.setStatusHistory,
      });
    }
  );

  // Vite middleware for development or static serving for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
