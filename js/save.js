const KEY = 'sumi-road-to-empire-save-v1';

export function defaultState() {
  return {
    version: 1,
    day: 1,
    money: 700_000_000,
    reputation: 50,
    stockKg: 0,
    quest: 0,
    inspected: [],
    hired: { mai:false, tuan:false },
    buildTier: null,
    rent: null,
    relationships: { linh:50, son:40, mai:35, tuan:35, thao:40, dung:20, lan:80, hung:75 },
    prices: {},
    shift: { revenue:0, cost:0, guests:0, served:0, satisfaction:0, ratings:0, marketingBoost:0 },
    flags: {},
    player: { x:0, z:13.5 },
    sound: true,
    updatedAt: Date.now(),
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return null;
    return { ...defaultState(), ...parsed, shift:{ ...defaultState().shift, ...(parsed.shift||{}) } };
  } catch { return null; }
}

export function writeSave(state) {
  state.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch {}
}
