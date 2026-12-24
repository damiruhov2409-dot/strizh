// Worlds and settings, kept on this computer.
const K = 'strizh.worlds', S = 'strizh.settings', get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const worlds = () => { const a = get(K, []); return (Array.isArray(a) ? a : []).filter(w => w && w.id).map(fresh).sort((a, b) => b.used - a.used); };
// the story of the first version had thirty missions: where each of them is now
const WAS = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 34];
const fresh = w => { if (w && w.mode === 'story' && (w.v || 1) < 2) { w.mission = WAS[w.mission] ?? w.mission; w.step = 0; w.v = 2; } return w; };
export const load = id => worlds().find(w => w.id === id);
export const store = w => { if (w.guest) return w; w.used = Date.now(); localStorage.setItem(K, JSON.stringify([w, ...worlds().filter(x => x.id !== w.id)].slice(0, 40))); return w; };
export const remove = id => localStorage.setItem(K, JSON.stringify(worlds().filter(w => w.id !== id)));
export const create = (mode, name, o = {}) => store({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), v: 2, mode, name: (name || '').trim().slice(0, 28) || { story: 'Сюжет', solo: 'Мой мир', friends: 'Мир с друзьями' }[mode], diff: 1, seed: mode === 'story' ? 2026 : 1 + Math.floor(Math.random() * 1e6), pos: null, yaw: 0, mission: 0, step: 0, done: false, feathers: [], best: {}, time: mode === 'story' ? 'dawn' : 'sunset', stat: { m: 0, sec: 0, threads: 0, drones: 0, chaos: 0 }, made: Date.now(), ...o });
export const settings = () => ({ sound: .8, music: .6, mouse: 1, quality: 1, name: '', invert: false, discord: true, blood: true, ...get(S, {}) });
export const setSettings = o => { const s = { ...settings(), ...o }; localStorage.setItem(S, JSON.stringify(s)); return s; };
