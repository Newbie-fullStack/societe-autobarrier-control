import fs from 'fs';
import path from 'path';
import type {
  ActivityLog,
  AppNotification,
  DatabaseSchema,
  Employee,
  Role,
  SafeUser,
  User,
} from '../src/shared/types.ts';
import { createSeedDatabase } from './seed.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DB_FILE = path.join(DATA_DIR, 'autobarriere-db.json');

let dbCache: DatabaseSchema | null = null;

export function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function getDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  ensureDirectories();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      dbCache = JSON.parse(raw) as DatabaseSchema;
      if (dbCache.settings?.rc === 'Tanger N° 84512' && dbCache.settings?.ice === '001928374000027') {
        dbCache.settings = createSeedDatabase().settings;
        saveDb();
      }
      return dbCache;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  dbCache = createSeedDatabase();
  saveDb();
  return dbCache;
}

export function saveDb(): void {
  if (!dbCache) return;
  ensureDirectories();
  fs.writeFileSync(DB_FILE, JSON.stringify(dbCache, null, 2), 'utf-8');
}

export function resetDb(): DatabaseSchema {
  dbCache = createSeedDatabase();
  saveDb();
  return dbCache;
}

export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    factoryId: user.factoryId,
    assignedFactoryIds: user.assignedFactoryIds,
    employeeId: user.employeeId,
    avatarInitials: user.avatarInitials,
    active: user.active,
  };
}

/**
 * Policy: CIN and personal phone are visible in full only to super_admin, hr_manager,
 * or the employee themselves. Supervisors and factory managers receive masked values.
 */
export function sanitizeEmployeeForUser(emp: Employee, viewer: SafeUser): Employee {
  if (
    viewer.role === 'super_admin' ||
    viewer.role === 'hr_manager' ||
    (viewer.role === 'employee' && viewer.employeeId === emp.id)
  ) {
    return emp;
  }
  return {
    ...emp,
    cin: emp.cin.length > 4 ? `${emp.cin.slice(0, 2)}***${emp.cin.slice(-2)}` : '***',
    phone: emp.phone.length > 6 ? `${emp.phone.slice(0, 7)} ** ** ${emp.phone.slice(-2)}` : '***',
    address: emp.city,
    documents: [], // Private employee documents hidden from external factory managers
  };
}

export function logActivity(params: {
  userId: string;
  userName: string;
  userRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}): void {
  const db = getDb();
  const entry: ActivityLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...params,
    createdAt: new Date().toISOString(),
  };
  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > 500) {
    db.activityLogs = db.activityLogs.slice(0, 500);
  }
  saveDb();
}

export function pushNotification(params: Omit<AppNotification, 'id' | 'readByUserIds' | 'createdAt'>): void {
  const db = getDb();
  const notif: AppNotification = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...params,
    readByUserIds: [],
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  if (db.notifications.length > 200) {
    db.notifications = db.notifications.slice(0, 200);
  }
  saveDb();
}

export function getUploadsDir(): string {
  ensureDirectories();
  return UPLOADS_DIR;
}
