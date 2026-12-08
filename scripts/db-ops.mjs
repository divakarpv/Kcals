import path from 'node:path';
import {
  backupDatabase,
  closeAllDbs,
  getAppliedMigrations,
  getDb,
  restoreDatabase,
  verifyDatabaseIntegrity,
} from '../server/db.mjs';

const [, , command = 'migrate', arg = ''] = process.argv;
const rootDir = process.cwd();

try {
  if (command === 'migrate') {
    getDb(rootDir);
    const migrations = getAppliedMigrations(rootDir);
    const ok = verifyDatabaseIntegrity(rootDir);
    console.log(JSON.stringify({ ok, migrations }, null, 2));
  } else if (command === 'backup') {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = arg || path.join(rootDir, 'server', '.data', 'backups', `caloriekerala-${stamp}.db`);
    const info = backupDatabase(rootDir, dest);
    console.log(JSON.stringify({ ok: true, ...info }, null, 2));
  } else if (command === 'restore') {
    if (!arg) {
      console.error('Usage: node scripts/db-ops.mjs restore <backup-file-path>');
      process.exitCode = 1;
    } else {
      const info = restoreDatabase(arg, rootDir);
      console.log(JSON.stringify({ ok: true, ...info }, null, 2));
    }
  } else {
    console.error(`Unknown command "${command}". Use migrate | backup | restore`);
    process.exitCode = 1;
  }
} finally {
  closeAllDbs();
}
