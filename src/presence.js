// What friends see in Discord while the game runs: the words are chosen here, app/discord.cjs passes them on.
import { settings } from './save.js';
import { MISSIONS } from './story-data.js';
const app = window.strizhApp, LEVEL = ['лёгкая', 'средняя', 'тяжёлая'];
/** words() gives { a: first line, b: second line, n: players } and is asked every second. */
export function share(words) {
  if (!app) return; let was = ''; const tick = () => { const o = settings().discord === false ? null : words(), s = JSON.stringify(o); if (s !== was) { was = s; app.playing(o); } }; tick(); setInterval(tick, 1000);
}
export function about(W, race, paused) {
  let air = 0, fly = false; const { save, hero: H } = W;
  const doing = () => {
    air += ((['swing', 'air', 'zip'].includes(H.state) ? 1 : 0) - air) * .2; fly = air > (fly ? .2 : .5); if (paused()) return 'На паузе'; const D = W.duel;
    if (D) return D.B?.name ? 'Бой с боссом: ' + D.B.name : D.torso ? 'Бой с роботом «Колосс»' : 'Драка с бандой'; if (race()) return 'Гонка на время'; if (W.jail?.run?.cell) return 'Сидит в тюрьме «Камень»'; const n = W.mayhem?.level | 0; if (n) return 'В розыске: ' + '★'.repeat(n);
    return (W.city.district(H.pos.x, H.pos.z) || 'Нью-Йорк') + ': ' + (H.car ? 'за рулём' : H.ride === 'train' ? 'едет на крыше поезда' : H.state === 'swim' ? 'плавает' : H.inside ? 'внутри дома' : fly ? 'летает на нити' : 'гуляет');
  };
  return () => {
    const b = doing(); if (save.mode === 'friends') return { a: 'Мир с друзьями', b, n: W.friends.length + 1 }; if (save.mode !== 'story') return { a: 'Одиночный мир', b }; if (save.done) return { a: 'Сюжет пройден', b };
    return { a: `Сюжет: «${MISSIONS[save.mission]?.t || 'Город на нитях'}»`, b: W.duel || paused() ? b : `Задание ${save.mission + 1} из ${MISSIONS.length}, сложность ${LEVEL[save.diff] || LEVEL[1]}` };
  };
}
