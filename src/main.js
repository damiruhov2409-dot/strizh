// Decides what to open: the menu, a saved world, or a friend's room.
import { load as loadWorld, settings } from './save.js';
import { $ } from './ui.js';
const q = new URLSearchParams(location.search), box = $('#load'), bar = (k, text) => { performance.mark(k.toFixed(2) + ' ' + text); box.querySelector('u').style.width = k * 100 + '%'; box.querySelector('span').textContent = text; if (k >= 1) box.classList.add('off'); };
const why = e => ({ timeout: 'Не получилось соединиться. Проверь интернет и код комнаты.', 'peer-unavailable': 'Комната с таким кодом не найдена. Хозяин должен быть в игре.', network: 'Нет связи с сервером комнат. Проверь интернет.' }[e?.type || e?.message] || 'Что-то пошло не так: ' + (e?.message || e));
const back = text => { sessionStorage.setItem('strizh.note', text); location.search = ''; };
try {
  if (q.has('join')) { const { Net } = await import('./net.js'), { startGame } = await import('./game.js'); bar(.05, 'Ищу комнату…'); const net = new Net(settings().name), w = await net.join(q.get('join')); await startGame({ guest: true, id: 'guest', mode: 'friends', diff: 1, feathers: [], best: {}, stat: { m: 0, sec: 0, threads: 0, drones: 0, chaos: 0 }, mission: 0, step: 0, done: false, pos: null, yaw: 0, ...w }, net, bar); }
  else if (q.has('w')) { const w = loadWorld(q.get('w')); if (!w) back('Этот мир не найден. Возможно, он был удалён.'); else { let net = null; if (q.has('host')) { const { Net } = await import('./net.js'); bar(.05, 'Создаю комнату…'); net = new Net(settings().name); await net.host(w); } const { startGame } = await import('./game.js'); await startGame(w, net, bar); } }
  else { const note = sessionStorage.getItem('strizh.note'); sessionStorage.removeItem('strizh.note'); const { startMenu } = await import('./menu.js'); await startMenu(bar, note); }
} catch (e) { console.error(e); if (location.search) back(why(e)); else box.querySelector('span').textContent = why(e); }
