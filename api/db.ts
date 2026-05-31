import initSqlJs, { Database } from 'sql.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'simulation.db');
const walPath = path.join(dataDir, 'simulation.db-wal');
const shmPath = path.join(dataDir, 'simulation.db-shm');

let db: Database;
let SQL: Awaited<ReturnType<typeof initSqlJs>>;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingChanges = 0;

const SAVE_INTERVAL = 1000;
const MAX_PENDING_CHANGES = 100;

function scheduleAutoSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (pendingChanges > 0) {
      saveDatabase();
    }
  }, SAVE_INTERVAL);
}

function migrateDatabase() {
  try {
    const columns = db.exec(
      "PRAGMA table_info(parameter_snapshots)"
    );
    const colNames = columns[0]?.values.map((row) => row[1] as string) || [];

    if (!colNames.includes('anode_gap')) {
      db.run('ALTER TABLE parameter_snapshots ADD COLUMN anode_gap REAL DEFAULT 0.15');
    }
    if (!colNames.includes('anode_effect_duration')) {
      db.run('ALTER TABLE parameter_snapshots ADD COLUMN anode_effect_duration REAL DEFAULT 0');
    }
    if (!colNames.includes('anode_effect_count')) {
      db.run('ALTER TABLE parameter_snapshots ADD COLUMN anode_effect_count INTEGER DEFAULT 0');
    }
  } catch (e) {
  }
}

function createTriggers() {
  db.run(`
    CREATE TRIGGER IF NOT EXISTS auto_mark_effect
    AFTER INSERT ON parameter_snapshots
    WHEN NEW.cell_voltage > 20.0 AND NEW.bubble_coverage > 0.85
    BEGIN
      UPDATE parameter_snapshots 
      SET is_anode_effect = 1 
      WHERE id = NEW.id AND is_anode_effect = 0;
    END
  `);

  db.run(`
    CREATE TRIGGER IF NOT EXISTS update_effect_count
    AFTER UPDATE OF is_anode_effect ON parameter_snapshots
    WHEN NEW.is_anode_effect = 1 AND OLD.is_anode_effect = 0
    BEGIN
      UPDATE parameter_snapshots 
      SET anode_effect_count = (
        SELECT COUNT(*) + 1 FROM parameter_snapshots 
        WHERE is_anode_effect = 1 AND id <= NEW.id
      )
      WHERE id = NEW.id;
    END
  `);
}

function createIndexes() {
  db.run('CREATE INDEX IF NOT EXISTS idx_timestamp ON parameter_snapshots(timestamp DESC)');
  db.run('CREATE INDEX IF NOT EXISTS idx_anode_effect ON parameter_snapshots(is_anode_effect)');
  db.run('CREATE INDEX IF NOT EXISTS idx_cell_voltage ON parameter_snapshots(cell_voltage)');
  db.run('CREATE INDEX IF NOT EXISTS idx_concentration ON parameter_snapshots(alumina_concentration)');
  db.run('CREATE INDEX IF NOT EXISTS idx_composite_effect ON parameter_snapshots(is_anode_effect, timestamp DESC)');
}

function createEffectEventsTable() {
  db.run(`
    CREATE TABLE IF NOT EXISTS effect_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_id INTEGER NOT NULL,
      voltage REAL NOT NULL,
      bubble_coverage REAL NOT NULL,
      current_density REAL NOT NULL,
      alumina_concentration REAL NOT NULL,
      duration REAL DEFAULT 0,
      start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      end_time DATETIME,
      FOREIGN KEY (snapshot_id) REFERENCES parameter_snapshots(id) ON DELETE CASCADE
    )
  `);

  db.run('CREATE INDEX IF NOT EXISTS idx_effect_events_snapshot ON effect_events(snapshot_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_effect_events_time ON effect_events(start_time DESC)');
}

async function initDatabase() {
  SQL = await initSqlJs();

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (fs.existsSync(walPath)) {
    try { fs.unlinkSync(walPath); } catch (e) {}
  }
  if (fs.existsSync(shmPath)) {
    try { fs.unlinkSync(shmPath); } catch (e) {}
  }

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA journal_mode = MEMORY');
  db.run('PRAGMA synchronous = NORMAL');
  db.run('PRAGMA cache_size = 10000');
  db.run('PRAGMA temp_store = MEMORY');
  db.run('PRAGMA mmap_size = 30000000000');

  db.run(`
    CREATE TABLE IF NOT EXISTS parameter_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      current_density REAL NOT NULL,
      alumina_concentration REAL NOT NULL,
      critical_current_density REAL NOT NULL,
      cell_voltage REAL NOT NULL,
      bubble_coverage REAL NOT NULL,
      is_anode_effect INTEGER NOT NULL DEFAULT 0,
      anode_gap REAL DEFAULT 0.15,
      anode_effect_duration REAL DEFAULT 0,
      anode_effect_count INTEGER DEFAULT 0,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  migrateDatabase();
  createIndexes();
  createTriggers();
  createEffectEventsTable();

  saveDatabase();
}

function saveDatabase() {
  try {
    const data = db.export();
    const buffer = Buffer.from(data);
    const tempPath = dbPath + '.tmp';
    fs.writeFileSync(tempPath, buffer);
    fs.renameSync(tempPath, dbPath);
    pendingChanges = 0;
  } catch (error) {
    console.error('Failed to save database:', error);
  }
}

function markModified() {
  pendingChanges++;
  if (pendingChanges >= MAX_PENDING_CHANGES) {
    saveDatabase();
  } else {
    scheduleAutoSave();
  }
}

export interface ParameterSnapshotRow {
  id: number;
  current_density: number;
  alumina_concentration: number;
  critical_current_density: number;
  cell_voltage: number;
  bubble_coverage: number;
  is_anode_effect: number;
  anode_gap: number;
  anode_effect_duration: number;
  anode_effect_count: number;
  timestamp: string;
}

export interface ParameterSnapshot {
  id: number;
  currentDensity: number;
  aluminaConcentration: number;
  criticalCurrentDensity: number;
  cellVoltage: number;
  bubbleCoverage: number;
  isAnodeEffect: boolean;
  anodeGap: number;
  anodeEffectDuration: number;
  anodeEffectCount: number;
  timestamp: string;
}

export interface EffectEvent {
  id: number;
  snapshotId: number;
  voltage: number;
  bubbleCoverage: number;
  currentDensity: number;
  aluminaConcentration: number;
  duration: number;
  startTime: string;
  endTime: string | null;
}

function rowToSnapshot(row: Record<string, unknown>): ParameterSnapshot {
  return {
    id: row.id as number,
    currentDensity: row.current_density as number,
    aluminaConcentration: row.alumina_concentration as number,
    criticalCurrentDensity: row.critical_current_density as number,
    cellVoltage: row.cell_voltage as number,
    bubbleCoverage: row.bubble_coverage as number,
    isAnodeEffect: (row.is_anode_effect as number) === 1,
    anodeGap: (row.anode_gap as number) || 0.15,
    anodeEffectDuration: (row.anode_effect_duration as number) || 0,
    anodeEffectCount: (row.anode_effect_count as number) || 0,
    timestamp: row.timestamp as string,
  };
}

export async function getAllSnapshots(
  limit: number = 100,
  offset: number = 0
): Promise<ParameterSnapshot[]> {
  if (!db) await initDatabase();

  const results = db.exec(
    `SELECT * FROM parameter_snapshots ORDER BY timestamp DESC LIMIT ? OFFSET ?`,
    [limit, offset]
  );

  if (results.length === 0) return [];

  const columns = results[0].columns;
  const rows = results[0].values;

  return rows.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return rowToSnapshot(obj);
  });
}

export async function getEffectSnapshots(): Promise<ParameterSnapshot[]> {
  if (!db) await initDatabase();

  const results = db.exec(
    `SELECT * FROM parameter_snapshots WHERE is_anode_effect = 1 ORDER BY timestamp DESC`
  );

  if (results.length === 0) return [];

  const columns = results[0].columns;
  const rows = results[0].values;

  return rows.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return rowToSnapshot(obj);
  });
}

export async function createSnapshot(
  currentDensity: number,
  aluminaConcentration: number,
  criticalCurrentDensity: number,
  cellVoltage: number,
  bubbleCoverage: number,
  isAnodeEffect: boolean,
  anodeGap: number = 0.15,
  anodeEffectDuration: number = 0,
  anodeEffectCount: number = 0
): Promise<ParameterSnapshot> {
  if (!db) await initDatabase();

  const timestamp = new Date().toISOString();
  const computedEffect = cellVoltage > 20.0 && bubbleCoverage > 0.85;
  const finalEffect = isAnodeEffect || computedEffect;

  const stmt = db.prepare(`
    INSERT INTO parameter_snapshots (
      current_density,
      alumina_concentration,
      critical_current_density,
      cell_voltage,
      bubble_coverage,
      is_anode_effect,
      anode_gap,
      anode_effect_duration,
      anode_effect_count,
      timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run([
    currentDensity,
    aluminaConcentration,
    criticalCurrentDensity,
    cellVoltage,
    bubbleCoverage,
    finalEffect ? 1 : 0,
    anodeGap,
    anodeEffectDuration,
    anodeEffectCount,
    timestamp,
  ]);
  stmt.free();

  const id = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0] as number;

  if (finalEffect) {
    try {
      const eventStmt = db.prepare(`
        INSERT INTO effect_events (
          snapshot_id, voltage, bubble_coverage, current_density, alumina_concentration, duration
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      eventStmt.run([id, cellVoltage, bubbleCoverage, currentDensity, aluminaConcentration, anodeEffectDuration]);
      eventStmt.free();
    } catch (e) {}
  }

  markModified();

  return {
    id,
    currentDensity,
    aluminaConcentration,
    criticalCurrentDensity,
    cellVoltage,
    bubbleCoverage,
    isAnodeEffect: finalEffect,
    anodeGap,
    anodeEffectDuration,
    anodeEffectCount,
    timestamp,
  };
}

export async function getEffectStatistics(): Promise<{
  totalSnapshots: number;
  effectSnapshots: number;
  totalEffectDuration: number;
  averageEffectDuration: number;
  effectFrequency: number;
}> {
  if (!db) await initDatabase();

  const results = db.exec(`
    SELECT 
      COUNT(*) as total,
      SUM(is_anode_effect) as effect_count,
      SUM(anode_effect_duration) as total_duration
    FROM parameter_snapshots
  `);

  if (results.length === 0 || results[0].values.length === 0) {
    return {
      totalSnapshots: 0,
      effectSnapshots: 0,
      totalEffectDuration: 0,
      averageEffectDuration: 0,
      effectFrequency: 0,
    };
  }

  const row = results[0].values[0];
  const total = row[0] as number;
  const effectCount = row[1] as number || 0;
  const totalDuration = row[2] as number || 0;

  return {
    totalSnapshots: total,
    effectSnapshots: effectCount,
    totalEffectDuration: totalDuration,
    averageEffectDuration: effectCount > 0 ? totalDuration / effectCount : 0,
    effectFrequency: total > 0 ? effectCount / total : 0,
  };
}

export async function getEffectEvents(limit: number = 50): Promise<EffectEvent[]> {
  if (!db) await initDatabase();

  const results = db.exec(
    `SELECT * FROM effect_events ORDER BY start_time DESC LIMIT ?`,
    [limit]
  );

  if (results.length === 0) return [];

  const columns = results[0].columns;
  const rows = results[0].values;

  return rows.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return {
      id: obj.id as number,
      snapshotId: obj.snapshot_id as number,
      voltage: obj.voltage as number,
      bubbleCoverage: obj.bubble_coverage as number,
      currentDensity: obj.current_density as number,
      aluminaConcentration: obj.alumina_concentration as number,
      duration: obj.duration as number,
      startTime: obj.start_time as string,
      endTime: obj.end_time as string | null,
    };
  });
}

export async function getTimeSeriesData(
  hours: number = 24
): Promise<Array<{
  timestamp: string;
  cellVoltage: number;
  isAnodeEffect: boolean;
  bubbleCoverage: number;
}>> {
  if (!db) await initDatabase();

  const cutoffTime = new Date(Date.now() - hours * 3600 * 1000).toISOString();

  const results = db.exec(
    `SELECT timestamp, cell_voltage, is_anode_effect, bubble_coverage 
     FROM parameter_snapshots 
     WHERE timestamp >= ? 
     ORDER BY timestamp ASC`,
    [cutoffTime]
  );

  if (results.length === 0) return [];

  const columns = results[0].columns;
  const rows = results[0].values;

  return rows.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return {
      timestamp: obj.timestamp as string,
      cellVoltage: obj.cell_voltage as number,
      isAnodeEffect: (obj.is_anode_effect as number) === 1,
      bubbleCoverage: obj.bubble_coverage as number,
    };
  });
}

export async function deleteSnapshot(id: number): Promise<boolean> {
  if (!db) await initDatabase();

  const stmt = db.prepare('DELETE FROM parameter_snapshots WHERE id = ?');
  stmt.run([id]);
  stmt.free();

  markModified();

  const results = db.exec('SELECT changes() as changes');
  return (results[0].values[0][0] as number) > 0;
}

export async function cleanupOldSnapshots(days: number = 30): Promise<number> {
  if (!db) await initDatabase();

  const cutoffTime = new Date(Date.now() - days * 86400 * 1000).toISOString();

  const stmt = db.prepare('DELETE FROM parameter_snapshots WHERE timestamp < ?');
  stmt.run([cutoffTime]);
  stmt.free();

  saveDatabase();

  const results = db.exec('SELECT changes() as changes');
  return results[0].values[0][0] as number;
}

export function forceSave() {
  saveDatabase();
}

export { initDatabase };
export default db;
