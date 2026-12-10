import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

// Supabase (free tier) is the database whenever it is configured.
// Without SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY the app falls back
// to the local JSON file, so local development keeps working.
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const STATE_ROW_ID = 'main';

let supabase: SupabaseClient | null = null;
if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
}

let dbCache: DatabaseSchema | null = null;
// Saves to Supabase run one after another so a slow write can never
// overwrite a newer state.
let saveChain: Promise<void> = Promise.resolve();

export function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function ensureSchemaDefaults(db: DatabaseSchema): DatabaseSchema {
  if (db.settings?.rc === 'Tanger N° 84512' && db.settings?.ice === '001928374000027') {
    db.settings = createSeedDatabase().settings;
  }
  if (!Array.isArray(db.inspectionSheets)) {
    db.inspectionSheets = createSeedDatabase().inspectionSheets;
  }
  return db;
}

function loadFromFile(): DatabaseSchema | null {
  if (!fs.existsSync(DB_FILE)) return null;
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    return ensureSchemaDefaults(parsed);
  } catch {
    return null;
  }
}

async function saveToSupabase(db: DatabaseSchema): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('app_state')
    .upsert({ id: STATE_ROW_ID, data: db, updated_at: new Date().toISOString() });
  if (error) {
    console.error('Supabase save failed:', error.message);
  }
}

/**
 * Load the database. With Supabase configured the state lives in the
 * `app_state` table (one row, JSON). On the very first run the existing
 * local file is migrated into Supabase when present, otherwise a fresh
 * seed database is created.
 */
export async function initDb(): Promise<DatabaseSchema> {
  if (dbCache) return dbCache;
  ensureDirectories();
  if (supabase) {
    const { data, error } = await supabase
      .from('app_state')
      .select('data')
      .eq('id', STATE_ROW_ID)
      .maybeSingle();
    if (!error && data?.data) {
      dbCache = ensureSchemaDefaults(data.data as DatabaseSchema);
      return dbCache;
    }
    if (error) {
      console.error('Supabase load failed, using local data:', error.message);
    }
    dbCache = loadFromFile() ?? createSeedDatabase();
    await saveToSupabase(dbCache);
    return dbCache;
  }
  dbCache = loadFromFile() ?? createSeedDatabase();
  if (!fs.existsSync(DB_FILE)) saveDb();
  return dbCache;
}

export function getDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  // Safety net when initDb() was not awaited: load synchronously.
  dbCache = loadFromFile() ?? createSeedDatabase();
  if (!supabase && !fs.existsSync(DB_FILE)) saveDb();
  return dbCache;
}

export function saveDb(): void {
  if (!dbCache) return;
  if (supabase) {
    const snapshot = dbCache;
    saveChain = saveChain
      .then(() => saveToSupabase(snapshot))
      .catch((err) => console.error('Supabase save failed:', err));
    return;
  }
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
