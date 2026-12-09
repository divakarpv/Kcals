import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dbCache = new Map();

export function getDbPath(rootDir = process.cwd()) {
  if (process.env.DATABASE_PATH && process.env.DATABASE_PATH.trim()) {
    return path.resolve(process.env.DATABASE_PATH.trim());
  }
  return path.join(rootDir, 'server', '.data', 'caloriekerala.db');
}

const MIGRATIONS = [
  {
    id: '001_initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS accounts (
        uid TEXT PRIMARY KEY,
        email TEXT,
        phone_number TEXT,
        display_name TEXT NOT NULL DEFAULT 'User',
        linked_methods_json TEXT NOT NULL DEFAULT '[]',
        imported_fingerprints_json TEXT NOT NULL DEFAULT '[]',
        revision INTEGER NOT NULL DEFAULT 1,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email);
      CREATE INDEX IF NOT EXISTS idx_accounts_phone ON accounts(phone_number);

      CREATE TABLE IF NOT EXISTS client_mutations (
        uid TEXT NOT NULL,
        mutation_id TEXT NOT NULL,
        applied_revision INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (uid, mutation_id),
        FOREIGN KEY (uid) REFERENCES accounts(uid) ON DELETE CASCADE
      );
    `,
  },
  {
    id: '002_feedback_and_deletion',
    sql: `
      CREATE TABLE IF NOT EXISTS feedback_submissions (
        id TEXT PRIMARY KEY,
        uid TEXT,
        category TEXT NOT NULL,
        message TEXT NOT NULL,
        reply_email TEXT,
        food_id TEXT,
        food_name TEXT,
        food_source TEXT,
        status TEXT NOT NULL DEFAULT 'new',
        context_json TEXT,
        client_ip_hash TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_feedback_status_created
        ON feedback_submissions(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS deletion_requests (
        id TEXT PRIMARY KEY,
        uid_hash TEXT,
        contact_hint TEXT,
        note TEXT,
        source TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );
    `,
  },
  {
    id: '003_byok_revocations_and_photo_quota',
    sql: `
      CREATE TABLE IF NOT EXISTS revoked_coach_sessions (
        token_hash TEXT PRIMARY KEY,
        owner_uid TEXT NOT NULL,
        revoked_at TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS photo_scan_usage (
        usage_date TEXT NOT NULL,
        actor_key TEXT NOT NULL,
        scan_count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (usage_date, actor_key)
      );
    `,
  },
  {
    id: '004_global_food_catalog',
    sql: `
      CREATE TABLE IF NOT EXISTS catalog_foods (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT '',
        preparation TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'Global Food',
        region TEXT NOT NULL DEFAULT 'Global',
        countries_json TEXT NOT NULL DEFAULT '["GLOBAL"]',
        source TEXT NOT NULL,
        source_label TEXT NOT NULL,
        source_id TEXT,
        source_url TEXT,
        gtin_upc TEXT,
        search_text TEXT NOT NULL,
        record_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_catalog_foods_source ON catalog_foods(source);
      CREATE INDEX IF NOT EXISTS idx_catalog_foods_gtin ON catalog_foods(gtin_upc);

      CREATE TABLE IF NOT EXISTS catalog_provider_cache (
        cache_key TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS food_suggestions (
        id TEXT PRIMARY KEY,
        uid TEXT,
        name TEXT NOT NULL,
        native_name TEXT,
        brand TEXT,
        country_code TEXT NOT NULL DEFAULT 'GLOBAL',
        region TEXT NOT NULL DEFAULT 'Global',
        serving_qty REAL NOT NULL DEFAULT 100,
        serving_unit TEXT NOT NULL DEFAULT '100g',
        has_gram_weight INTEGER NOT NULL DEFAULT 1,
        calories INTEGER NOT NULL,
        protein REAL,
        carbs REAL,
        fat REAL,
        fiber REAL,
        sugar REAL,
        sodium REAL,
        source_note TEXT,
        source_url TEXT,
        is_estimate INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'pending',
        reviewer_note TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_food_suggestions_status ON food_suggestions(status, created_at DESC);
    `,
  },
];

function applyMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT id FROM schema_migrations').all();
  const appliedSet = new Set(appliedRows.map((r) => r.id));

  for (const migration of MIGRATIONS) {
    if (appliedSet.has(migration.id)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(migration.sql);
      db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)').run(
        migration.id,
        new Date().toISOString()
      );
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
  }
}

export function migrateLegacyAccountsJson(db, rootDir = process.cwd()) {
  const legacyPath = path.join(rootDir, 'server', '.data', 'accounts.json');
  if (!fs.existsSync(legacyPath)) return { migratedCount: 0, skipped: true };

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
  } catch {
    return { migratedCount: 0, skipped: true, error: 'Invalid legacy accounts.json' };
  }

  const accountsMap = parsed?.accounts || {};
  const entries = Object.values(accountsMap);
  if (entries.length === 0) return { migratedCount: 0, skipped: true };

  const existsStmt = db.prepare('SELECT uid FROM accounts WHERE uid = ?');
  const insertStmt = db.prepare(`
    INSERT INTO accounts (
      uid, email, phone_number, display_name,
      linked_methods_json, imported_fingerprints_json,
      revision, data_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let migratedCount = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const acc of entries) {
      if (!acc?.uid) continue;
      if (existsStmt.get(acc.uid)) continue;
      const now = new Date().toISOString();
      insertStmt.run(
        acc.uid,
        acc.email || null,
        acc.phoneNumber || null,
        acc.displayName || acc.email || acc.phoneNumber || 'User',
        JSON.stringify(Array.isArray(acc.linkedMethods) ? acc.linkedMethods : ['google']),
        JSON.stringify(Array.isArray(acc.importedFingerprints) ? acc.importedFingerprints : []),
        Math.max(1, Number(acc.revision) || 1),
        JSON.stringify(acc.data || {}),
        acc.createdAt || now,
        acc.updatedAt || now
      );
      migratedCount += 1;
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }

  if (migratedCount > 0) {
    const markerPath = `${legacyPath}.migrated.bak`;
    if (!fs.existsSync(markerPath)) {
      fs.copyFileSync(legacyPath, markerPath);
    }
  }

  return { migratedCount, skipped: migratedCount === 0 };
}

export function getDb(rootDir = process.cwd()) {
  const dbPath = getDbPath(rootDir);
  const existing = dbCache.get(dbPath);
  if (existing) return existing;

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  applyMigrations(db);
  migrateLegacyAccountsJson(db, rootDir);
  dbCache.set(dbPath, db);
  return db;
}

export function getAppliedMigrations(rootDir = process.cwd()) {
  const db = getDb(rootDir);
  return db.prepare('SELECT id, applied_at FROM schema_migrations ORDER BY id ASC').all();
}

export function verifyDatabaseIntegrity(rootDir = process.cwd()) {
  const db = getDb(rootDir);
  const row = db.prepare('PRAGMA integrity_check').get();
  return row?.integrity_check === 'ok';
}

export function backupDatabase(rootDir = process.cwd(), destPath) {
  const db = getDb(rootDir);
  const resolvedDest = path.resolve(destPath);
  fs.mkdirSync(path.dirname(resolvedDest), { recursive: true });
  if (fs.existsSync(resolvedDest)) {
    fs.rmSync(resolvedDest, { force: true });
  }
  const escaped = resolvedDest.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(resolvedDest)).digest('hex');
  return { backupPath: resolvedDest, sha256: hash, bytes: fs.statSync(resolvedDest).size };
}

export function restoreDatabase(backupFilePath, rootDir = process.cwd()) {
  const src = path.resolve(backupFilePath);
  if (!fs.existsSync(src)) {
    throw new Error(`Backup file not found: ${src}`);
  }
  const verifyDb = new DatabaseSync(src, { open: true });
  try {
    const check = verifyDb.prepare('PRAGMA integrity_check').get();
    if (check?.integrity_check !== 'ok') {
      throw new Error('Backup file failed SQLite integrity_check.');
    }
  } finally {
    verifyDb.close();
  }

  const target = getDbPath(rootDir);
  closeDb(target);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${target}${suffix}`;
    if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  }
  fs.copyFileSync(src, target);
  const restored = getDb(rootDir);
  return {
    restoredPath: target,
    integrityOk: verifyDatabaseIntegrity(rootDir),
    migrations: getAppliedMigrations(rootDir).length,
    accountCount: restored.prepare('SELECT COUNT(*) AS c FROM accounts').get().c,
  };
}

export function closeDb(dbPath) {
  const resolved = path.resolve(dbPath);
  const db = dbCache.get(resolved);
  if (db) {
    try {
      db.close();
    } catch {
      // Ignore close errors
    }
    dbCache.delete(resolved);
  }
}

export function closeAllDbs() {
  for (const [k, db] of dbCache.entries()) {
    try {
      db.close();
    } catch {
      // Ignore
    }
    dbCache.delete(k);
  }
}
