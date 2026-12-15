const createId = () => globalThis.crypto?.randomUUID?.() || `import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const MEASUREMENT_KEYS = ['chest', 'shoulder', 'waist', 'hip'];

function asArray(value) { return Array.isArray(value) ? value : []; }
function asObject(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
function asNumberOrNull(value) { if (value === '' || value === undefined || value === null) return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null; }

function normalizeMeasurements(value) {
  const source = asObject(value);
  return Object.fromEntries(MEASUREMENT_KEYS.map(key => [key, asNumberOrNull(source[key])]));
}

function snapshotFromLegacyProfile(profile) {
  const fields = asObject(profile.fields);
  const measurements = Object.fromEntries(MEASUREMENT_KEYS.map(key => [key, asNumberOrNull(fields[key]?.value)]));
  if (!Object.values(measurements).some(value => value !== null)) return null;
  return { id: createId(), measured_at: new Date().toISOString(), height: asNumberOrNull(fields.height?.value), ...measurements, imported_from: 'schema-v1' };
}

function normalizeSnapshot(snapshot) {
  const value = asObject(snapshot);
  return { id: String(value.id || createId()), measured_at: typeof value.measured_at === 'string' ? value.measured_at : new Date().toISOString(), height: asNumberOrNull(value.height), ...normalizeMeasurements(value) };
}

function normalizeItem(item) {
  const value = asObject(item);
  return { ...value, id: String(value.id || createId()), measurements: normalizeMeasurements(value.measurements) };
}

export function parseWardrobeImport(text) {
  let payload;
  try { payload = JSON.parse(text); } catch { throw new Error('文件不是有效的 JSON。'); }
  const source = asObject(payload);
  if (!Array.isArray(source.items)) throw new Error('文件缺少 items 数组，无法导入。');
  const schemaVersion = Number(source.schema_version || 1);
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1 || schemaVersion > 2) throw new Error(`不支持 schema_version ${source.schema_version}。`);

  const profile = asObject(source.profile);
  let snapshots = asArray(source.body_snapshots).map(normalizeSnapshot);
  const warnings = [];
  if (schemaVersion === 1 && !snapshots.length) {
    const legacySnapshot = snapshotFromLegacyProfile(profile);
    if (legacySnapshot) { snapshots = [legacySnapshot]; warnings.push('已从旧版个人档案生成一条体型快照。'); }
  }
  return { data: { schema_version: 2, items: source.items.map(normalizeItem), wear_entries: source.wear_entries ?? [], profile: { fields: asObject(profile.fields) }, body_snapshots: snapshots }, report: { itemCount: source.items.length, snapshotCount: snapshots.length, migrated: schemaVersion === 1, warnings } };
}
