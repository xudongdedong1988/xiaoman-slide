/** 本地快照；站点数据被禁用、损坏或耗尽容量时不会影响当前对局。 */
export const STORAGE_KEY = 'xiaoman-slide.v1';
export const emptyRecords = () => ({ 3: null, 4: null });

function validSnapshot(data) {
  if (!data || data.version !== 1 || ![3, 4].includes(data.size) || !Number.isInteger(data.round) || data.round < 1
      || !Array.isArray(data.board) || !Array.isArray(data.undo)) return false;
  const size = data.size;
  const legal = board => Array.isArray(board) && board.length === size * size && new Set(board).size === board.length
    && board.every((n, i) => Number.isInteger(n) && n >= 0 && n < size * size);
  if (!legal(data.start) || !legal(data.board) || data.undo.length > 250
      || data.undo.some(({ board, complete }) => !legal(board) || typeof complete !== 'boolean')
      || !boardSolvable(data.board, size) || !boardSolvable(data.start, size)
      || !Number.isFinite(data.elapsed) || !Number.isFinite(data.startedAt) || typeof data.running !== 'boolean' || typeof data.complete !== 'boolean') return false;
  return data.elapsed >= 0 && data.elapsed <= 604800000 && Math.abs(data.startedAt) <= 8640000010000000
    && data.undo.length === data.steps;
}
// 通过引擎提供实际可解校验，避免把坏数据恢复到页面。
let boardSolvable = () => true;
export function useSolvableValidator(validator) { boardSolvable = validator; }
const isValidBest = value => value && Number.isInteger(value.steps) && value.steps > 0 && Number.isFinite(value.elapsed) && value.elapsed >= 0;

export function load(storage) {
  try {
    const snapshot = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    const records = emptyRecords();
    if (!validSnapshot(snapshot) || !snapshot.best || Object.keys(snapshot.best).some(k => !['3', '4'].includes(k))) return { snapshot: null, records };
    for (const size of [3, 4]) if (isValidBest(snapshot.best[size])) records[size] = { steps: snapshot.best[size].steps, elapsed: snapshot.best[size].elapsed };
    return { snapshot, records };
  } catch { return { snapshot: null, records: emptyRecords() }; }
}

export function save(storage, data, records) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...data, best: { 3: records[3], 4: records[4] } }));
    return true;
  } catch { return false; }
}
