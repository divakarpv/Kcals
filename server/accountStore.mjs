import crypto from 'node:crypto';
import { getDb } from './db.mjs';

export const DEFAULT_ACCOUNT_DATA = {
  foodLog: [],
  completeDaysMap: {},
  weightLog: [],
  mealPlan: {},
  savedMeals: [],
  favorites: [],
  stepsLog: {},
  goals: {
    calories: 2000,
    protein: 150,
    carbs: 250,
    fat: 65,
    fiber: 30,
    steps: 8000,
    includeStepCalories: false,
    goalType: 'maintenance',
    adaptiveEnabled: false,
    estimatedMaintenance: null,
    lockedMacros: {},
    lastCheckInDate: null,
    acceptedCheckInDates: [],
  },
  goalHistory: [],
  profile: {
    name: '',
    age: 25,
    weight: 70,
    height: 170,
    gender: 'male',
    activityLevel: 'moderate',
  },
  foodReports: [],
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_ACCOUNT_DATA));
}

function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function hydrateRow(row) {
  if (!row) return null;
  return {
    uid: row.uid,
    email: row.email || null,
    phoneNumber: row.phone_number || null,
    displayName: row.display_name || row.email || row.phone_number || 'User',
    linkedMethods: safeJsonParse(row.linked_methods_json, ['google']),
    importedFingerprints: safeJsonParse(row.imported_fingerprints_json, []),
    revision: Number(row.revision) || 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    data: { ...cloneDefaults(), ...safeJsonParse(row.data_json, {}) },
  };
}

function itemTimestamp(item) {
  const raw = item?.updatedAt || item?.timestamp || item?.recordedAt || item?.createdAt || '';
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function mergeArrayById(serverArr = [], incomingArr = [], tombstoneIds = []) {
  const deletedSet = new Set((tombstoneIds || []).map((id) => String(id)));
  const mergedMap = new Map();

  for (const item of Array.isArray(serverArr) ? serverArr : []) {
    if (!item) continue;
    const key = item.id !== undefined && item.id !== null ? String(item.id) : null;
    if (key && deletedSet.has(key)) continue;
    if (key) mergedMap.set(key, item);
  }

  for (const item of Array.isArray(incomingArr) ? incomingArr : []) {
    if (!item) continue;
    const key = item.id !== undefined && item.id !== null ? String(item.id) : null;
    if (!key) continue;
    if (deletedSet.has(key)) continue;
    const prev = mergedMap.get(key);
    if (!prev || itemTimestamp(item) >= itemTimestamp(prev)) {
      mergedMap.set(key, item);
    }
  }

  return [...mergedMap.values()];
}

function mergeMealPlans(serverPlan = {}, incomingPlan = {}, deletedIds = []) {
  const deletedSet = new Set((deletedIds || []).map((id) => String(id)));
  const out = JSON.parse(JSON.stringify(serverPlan || {}));
  for (const [wKey, days] of Object.entries(incomingPlan || {})) {
    if (!out[wKey]) out[wKey] = {};
    for (const [dKey, meals] of Object.entries(days || {})) {
      if (!out[wKey][dKey]) out[wKey][dKey] = {};
      for (const [mType, items] of Object.entries(meals || {})) {
        out[wKey][dKey][mType] = mergeArrayById(out[wKey][dKey][mType] || [], items || [], [...deletedSet]);
      }
    }
  }
  return out;
}

export function mergeAccountData(serverData = {}, incomingData = {}, deletedIds = {}) {
  const base = { ...cloneDefaults(), ...serverData };
  const inc = incomingData || {};
  const del = deletedIds || {};

  const mergedSteps = { ...(base.stepsLog || {}) };
  for (const [ds, val] of Object.entries(inc.stepsLog || {})) {
    const prev = mergedSteps[ds];
    const prevSteps = Number(prev?.steps || 0);
    const nextSteps = Number(val?.steps || 0);
    if (!prev || nextSteps > prevSteps || itemTimestamp(val) > itemTimestamp(prev)) {
      mergedSteps[ds] = val;
    }
  }

  const deletedCompleteDays = new Set(Array.isArray(del.completeDaysMap) ? del.completeDaysMap : []);
  const mergedCompleteDays = { ...(base.completeDaysMap || {}), ...(inc.completeDaysMap || {}) };
  for (const ds of deletedCompleteDays) {
    delete mergedCompleteDays[ds];
  }

  return {
    foodLog: mergeArrayById(base.foodLog, inc.foodLog, del.foodLog),
    completeDaysMap: mergedCompleteDays,
    weightLog: mergeArrayById(base.weightLog, inc.weightLog, del.weightLog),
    mealPlan: mergeMealPlans(base.mealPlan, inc.mealPlan, del.mealPlan),
    savedMeals: mergeArrayById(base.savedMeals, inc.savedMeals, del.savedMeals),
    favorites: mergeArrayById(base.favorites, inc.favorites, del.favorites),
    stepsLog: mergedSteps,
    goals: { ...base.goals, ...(inc.goals || {}) },
    goalHistory: mergeArrayById(base.goalHistory, inc.goalHistory, del.goalHistory),
    profile: { ...base.profile, ...(inc.profile || {}) },
    foodReports: mergeArrayById(base.foodReports, inc.foodReports, del.foodReports),
  };
}

export function getOrCreateAccount(authUser, rootDir = process.cwd()) {
  const db = getDb(rootDir);
  const existingRow = db.prepare('SELECT * FROM accounts WHERE uid = ?').get(authUser.uid);

  if (existingRow) {
    const email = existingRow.email || authUser.email || null;
    const phoneNumber = existingRow.phone_number || authUser.phoneNumber || null;
    const displayName = existingRow.display_name || authUser.name || email || phoneNumber || 'User';
    if (email !== existingRow.email || phoneNumber !== existingRow.phone_number || displayName !== existingRow.display_name) {
      const now = new Date().toISOString();
      db.prepare(`
        UPDATE accounts
        SET email = ?, phone_number = ?, display_name = ?, updated_at = ?
        WHERE uid = ?
      `).run(email, phoneNumber, displayName, now, authUser.uid);
      return hydrateRow(db.prepare('SELECT * FROM accounts WHERE uid = ?').get(authUser.uid));
    }
    return hydrateRow(existingRow);
  }

  const now = new Date().toISOString();
  const initialData = cloneDefaults();
  const linkedMethods = [authUser.provider === 'phone' ? 'phone' : 'google'];
  const displayName = authUser.name || authUser.email || authUser.phoneNumber || 'User';

  db.prepare(`
    INSERT INTO accounts (
      uid, email, phone_number, display_name,
      linked_methods_json, imported_fingerprints_json,
      revision, data_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    authUser.uid,
    authUser.email || null,
    authUser.phoneNumber || null,
    displayName,
    JSON.stringify(linkedMethods),
    JSON.stringify([]),
    1,
    JSON.stringify(initialData),
    now,
    now
  );

  return hydrateRow(db.prepare('SELECT * FROM accounts WHERE uid = ?').get(authUser.uid));
}

export function updateAccountData(uid, incomingData, rootDir = process.cwd(), opts = {}) {
  const db = getDb(rootDir);
  const { baseRevision = null, clientMutationId = null, deletedIds = null } = opts || {};

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT * FROM accounts WHERE uid = ?').get(uid);
    if (!row) {
      throw Object.assign(new Error('Account not found.'), { status: 404 });
    }
    const existing = hydrateRow(row);

    if (clientMutationId) {
      const priorMutation = db
        .prepare('SELECT applied_revision FROM client_mutations WHERE uid = ? AND mutation_id = ?')
        .get(uid, String(clientMutationId));
      if (priorMutation) {
        db.exec('COMMIT');
        return { ...existing, deduplicated: true, conflictMerged: false };
      }
    }

    const hasConflict = baseRevision !== null && baseRevision !== undefined && Number(baseRevision) < existing.revision;
    const nextData = hasConflict
      ? mergeAccountData(existing.data, incomingData || {}, deletedIds || {})
      : { ...cloneDefaults(), ...existing.data, ...(incomingData || {}) };

    const nextRevision = existing.revision + 1;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE accounts
      SET data_json = ?, revision = ?, updated_at = ?
      WHERE uid = ?
    `).run(JSON.stringify(nextData), nextRevision, now, uid);

    if (clientMutationId) {
      db.prepare(`
        INSERT INTO client_mutations (uid, mutation_id, applied_revision, created_at)
        VALUES (?, ?, ?, ?)
      `).run(uid, String(clientMutationId), nextRevision, now);
    }

    const updated = hydrateRow(db.prepare('SELECT * FROM accounts WHERE uid = ?').get(uid));
    db.exec('COMMIT');
    return { ...updated, deduplicated: false, conflictMerged: hasConflict };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }
}

function makeFingerprint(kind, item) {
  const canonical = JSON.stringify({
    kind,
    id: item.id || null,
    date: item.date || item.timestamp || null,
    name: item.name || null,
    weight: item.weight || null,
    calories: item.calories ?? null,
    quantity: item.quantity ?? null,
    mealType: item.mealType ?? null,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 20);
}

export function importLocalDataToAccount(uid, payload = {}, rootDir = process.cwd()) {
  const db = getDb(rootDir);

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT * FROM accounts WHERE uid = ?').get(uid);
    if (!row) {
      throw Object.assign(new Error('Account not found.'), { status: 404 });
    }
    const account = hydrateRow(row);
    const importedSet = new Set(account.importedFingerprints || []);
    const data = { ...cloneDefaults(), ...account.data };

    let importedCount = 0;
    let skippedDuplicates = 0;

    for (const entry of payload.foodLog || []) {
      const fp = makeFingerprint('food', entry);
      if (importedSet.has(fp)) {
        skippedDuplicates += 1;
        continue;
      }
      importedSet.add(fp);
      data.foodLog.push({ ...entry, importedFingerprint: fp });
      importedCount += 1;
    }

    for (const [ds, flag] of Object.entries(payload.completeDaysMap || {})) {
      if (flag === true && !data.completeDaysMap[ds]) {
        data.completeDaysMap[ds] = true;
      }
    }

    for (const w of payload.weightLog || []) {
      const fp = makeFingerprint('weight', w);
      if (importedSet.has(fp)) {
        skippedDuplicates += 1;
        continue;
      }
      importedSet.add(fp);
      data.weightLog.push(w);
      importedCount += 1;
    }

    for (const sm of payload.savedMeals || []) {
      const fp = makeFingerprint('savedMeal', sm);
      if (importedSet.has(fp)) {
        skippedDuplicates += 1;
        continue;
      }
      importedSet.add(fp);
      data.savedMeals.push(sm);
      importedCount += 1;
    }

    for (const fav of payload.favorites || []) {
      const fp = makeFingerprint('favorite', fav);
      if (importedSet.has(fp)) {
        skippedDuplicates += 1;
        continue;
      }
      importedSet.add(fp);
      data.favorites.push(fav);
      importedCount += 1;
    }

    for (const [ds, val] of Object.entries(payload.stepsLog || {})) {
      const prev = data.stepsLog[ds]?.steps || 0;
      if ((val?.steps || 0) > prev) {
        data.stepsLog[ds] = val;
        importedCount += 1;
      }
    }

    for (const [wKey, days] of Object.entries(payload.mealPlan || {})) {
      if (!data.mealPlan[wKey]) data.mealPlan[wKey] = {};
      for (const [dKey, meals] of Object.entries(days || {})) {
        if (!data.mealPlan[wKey][dKey]) data.mealPlan[wKey][dKey] = {};
        for (const [mType, items] of Object.entries(meals || {})) {
          if (!data.mealPlan[wKey][dKey][mType]) data.mealPlan[wKey][dKey][mType] = [];
          for (const it of items || []) {
            const fp = makeFingerprint('plan', { ...it, date: dKey, mealType: mType });
            if (importedSet.has(fp)) {
              skippedDuplicates += 1;
              continue;
            }
            importedSet.add(fp);
            data.mealPlan[wKey][dKey][mType].push(it);
            importedCount += 1;
          }
        }
      }
    }

    const settingsFp = makeFingerprint('settings', { goals: payload.goals, profile: payload.profile });
    if (payload.includeGoalsAndProfile !== false && !importedSet.has(settingsFp)) {
      if (payload.goals) data.goals = { ...data.goals, ...payload.goals };
      if (payload.profile) data.profile = { ...data.profile, ...payload.profile };
      if (Array.isArray(payload.goalHistory)) {
        for (const gh of payload.goalHistory) {
          const gfp = makeFingerprint('goalHistory', gh);
          if (!importedSet.has(gfp)) {
            importedSet.add(gfp);
            data.goalHistory.push(gh);
          }
        }
      }
      importedSet.add(settingsFp);
      importedCount += 1;
    } else if (payload.includeGoalsAndProfile !== false) {
      skippedDuplicates += 1;
    }

    const nextRevision = account.revision + (importedCount > 0 ? 1 : 0);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE accounts
      SET data_json = ?, imported_fingerprints_json = ?, revision = ?, updated_at = ?
      WHERE uid = ?
    `).run(JSON.stringify(data), JSON.stringify([...importedSet]), nextRevision, now, uid);

    const updated = hydrateRow(db.prepare('SELECT * FROM accounts WHERE uid = ?').get(uid));
    db.exec('COMMIT');

    return {
      account: updated,
      importedCount,
      skippedDuplicates,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }
}

export function linkVerifiedMethodOnAccount(uid, { method, email, phoneNumber }, rootDir = process.cwd()) {
  const db = getDb(rootDir);
  const row = db.prepare('SELECT * FROM accounts WHERE uid = ?').get(uid);
  if (!row) {
    throw Object.assign(new Error('Account not found.'), { status: 404 });
  }
  const account = hydrateRow(row);
  const methods = new Set(account.linkedMethods || []);
  methods.add(method);

  const nextEmail = email || account.email;
  const nextPhone = phoneNumber || account.phoneNumber;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE accounts
    SET linked_methods_json = ?, email = ?, phone_number = ?, updated_at = ?
    WHERE uid = ?
  `).run(JSON.stringify([...methods]), nextEmail, nextPhone, now, uid);

  return hydrateRow(db.prepare('SELECT * FROM accounts WHERE uid = ?').get(uid));
}

export function deleteAccountCompletely(uid, { reason = '', source = 'in-app' } = {}, rootDir = process.cwd()) {
  const db = getDb(rootDir);
  const now = new Date().toISOString();
  const deletionId = `del_${crypto.randomBytes(6).toString('hex')}`;
  const uidHash = crypto.createHash('sha256').update(String(uid)).digest('hex').slice(0, 24);

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT uid FROM accounts WHERE uid = ?').get(uid);
    db.prepare('DELETE FROM client_mutations WHERE uid = ?').run(uid);
    db.prepare('DELETE FROM accounts WHERE uid = ?').run(uid);
    db.prepare('DELETE FROM revoked_coach_sessions WHERE owner_uid = ?').run(uid);

    // Keep only an anonymized completion receipt (zero diary contents or personal identifiers)
    db.prepare(`
      INSERT INTO deletion_requests (id, uid_hash, contact_hint, note, source, status, created_at, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      deletionId,
      uidHash,
      null,
      reason ? String(reason).slice(0, 120) : 'User-initiated account deletion',
      source,
      'completed',
      now,
      now
    );

    db.exec('COMMIT');
    return {
      deleted: true,
      existed: Boolean(existing),
      deletionId,
      completedAt: now,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }
}

export function recordPublicDeletionRequest({ contact, note = '', source = 'web-form' }, rootDir = process.cwd()) {
  const db = getDb(rootDir);
  const cleanContact = String(contact || '').trim().slice(0, 160);
  if (!cleanContact || cleanContact.length < 3) {
    throw Object.assign(new Error('Enter the email or phone number associated with your account.'), { status: 400 });
  }
  const now = new Date().toISOString();
  const requestId = `delreq_${crypto.randomBytes(6).toString('hex')}`;

  db.prepare(`
    INSERT INTO deletion_requests (id, uid_hash, contact_hint, note, source, status, created_at, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    requestId,
    null,
    cleanContact,
    String(note || '').trim().slice(0, 400) || null,
    source,
    'queued',
    now,
    null
  );

  return {
    requestId,
    status: 'queued',
    createdAt: now,
    estimatedCompletionDays: 30,
  };
}
