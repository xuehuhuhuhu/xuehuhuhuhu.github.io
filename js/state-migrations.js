// 用户状态 schema 版本与只向前迁移
// 纯函数模块：浏览器 store.js 与 Node 单元测试共用；不依赖任何 DOM / localStorage。
// 原则：迁移只“补齐/转换字段”，绝不删除任何学习记录；迁移前由调用方备份原始数据。
export const CURRENT_STATE_VERSION = 3;
export const STATE_BACKUP_PREFIX = 'yaowan349:backup:';

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** 读取状态版本；旧数据没有 version 时按 1 处理，避免把未知结构的数据当成新版。 */
export function stateVersionOf(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
  const direct = Number(state.version);
  if (Number.isFinite(direct) && direct >= 1) return Math.floor(direct);
  const meta = isPlainObject(state.meta) ? Number(state.meta.schemaVersion) : NaN;
  if (Number.isFinite(meta) && meta >= 1) return Math.floor(meta);
  return 1;
}

function cloneState(state) {
  try { return JSON.parse(JSON.stringify(state)); }
  catch (e) { return { ...state }; }
}

// 每个步骤只负责 v → v+1。后续版本升级时在这里追加新步骤，不要修改已发布的步骤。
const MIGRATIONS = {
  // v1（平台首个公开版本之前的草稿格式）：只补版本号，字段结构已与 v2 一致
  1: (state) => ({ ...state, version: 2 }),
  // v2 → v3：加入 meta 版本标记；学习记录、宠物、设置等所有字段原样保留
  2: (state, { now }) => {
    const meta = isPlainObject(state.meta) ? state.meta : {};
    return {
      ...state,
      version: 3,
      meta: { ...meta, schemaVersion: 3, lastMigratedFrom: 2, lastMigratedAt: now },
    };
  },
};

/** 当前已实现迁移步骤的源版本列表（测试与诊断用）。 */
export function supportedMigrationVersions() {
  return Object.keys(MIGRATIONS).map(Number).sort((a, b) => a - b);
}

/**
 * 将任意版本的用户状态迁移到 CURRENT_STATE_VERSION。
 * 返回 { state, from, to, migrated, needsBackup, future, invalid }
 * - state：迁移后的新对象（不修改入参）；无效输入时为 null
 * - future：数据来自更新版本的程序，此时原样保留不降级，由调用方决定显示提示
 * - needsBackup：调用方在写回前应先把原始数据备份到 localStorage
 */
export function migrateState(raw, { now = new Date().toISOString() } = {}) {
  const base = { state: null, from: null, to: CURRENT_STATE_VERSION, migrated: false, needsBackup: false, future: false, invalid: false };
  if (!isPlainObject(raw)) return { ...base, invalid: true };
  const from = stateVersionOf(raw);

  if (from > CURRENT_STATE_VERSION) {
    // 不降级、不裁剪：照原样返回，仅标记 future
    return { ...base, state: cloneState(raw), from, to: from, needsBackup: true, future: true };
  }
  if (from === CURRENT_STATE_VERSION) {
    return { ...base, state: cloneState(raw), from, to: from };
  }

  let state = cloneState(raw);
  let version = from;
  let guard = 0;
  while (version < CURRENT_STATE_VERSION && guard++ < 100) {
    const step = MIGRATIONS[version];
    if (typeof step !== 'function') {
      // 缺少迁移路径：不猜测、不覆盖，交给调用方保留原数据
      return { ...base, state: cloneState(raw), from, to: from, invalid: true, error: 'NO_MIGRATION_PATH' };
    }
    state = step(state, { now });
    const reached = stateVersionOf(state);
    const nextVersion = (Number.isFinite(reached) && reached > version) ? reached : version + 1;
    state.version = nextVersion;
    version = nextVersion;
  }
  if (state.version !== version) state.version = version;
  // 无论从哪个版本起步，迁移完成后都补齐最新的 schema 标记
  const meta = isPlainObject(state.meta) ? state.meta : {};
  state.meta = { ...meta, schemaVersion: CURRENT_STATE_VERSION };
  return { ...base, state, from, to: version, migrated: version > from, needsBackup: true };
}
