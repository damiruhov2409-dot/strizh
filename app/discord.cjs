// Tells the Discord program on this computer what is being played, so that friends see it in the profile.
// No library and no network: a named pipe of Discord itself and small JSON messages.
const net = require('node:net'), path = require('node:path'), { randomUUID } = require('node:crypto');
const HELLO = 0, FRAME = 1, CLOSE = 2, PING = 3, PONG = 4, GAP = 5000;
const pipes = () => {
  if (process.env.STRIZH_DISCORD) return [process.env.STRIZH_DISCORD];                                                      // a pretended Discord for my own tests
  const at = process.platform === 'win32' ? '\\\\?\\pipe' : process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp';
  return Array.from({ length: 10 }, (_, i) => (process.platform === 'win32' ? at + '\\' : at + path.posix.sep) + 'discord-ipc-' + i);
};
const pack = (op, o) => { const b = Buffer.from(JSON.stringify(o)), h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(b.length, 4); return Buffer.concat([h, b]); };

class Discord {
  constructor(id, log = () => {}) { this.id = id; this.log = log; this.sock = null; this.ready = false; this.want = undefined; this.told = undefined; this.last = 0; this.timer = null; this.dead = false; }
  /** What to show: an activity, or null for nothing. Only the newest one counts. */
  set(activity) { this.want = activity; if (this.dead) return; if (this.sock) this.flush(); else if (activity && !this.timer) this.connect(); }
  later(ms, f) { clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; f(); }, ms); this.timer.unref?.(); }
  connect(L = pipes()) {
    if (this.dead || this.sock) return; if (!L.length) { this.later(30000, () => { if (this.want) this.connect(); }); return; }                    // Discord is not running: look again later
    const s = net.connect(L[0]); let open = false, buf = Buffer.alloc(0); this.sock = s; s.on('error', () => {});
    s.on('connect', () => { open = true; s.write(pack(HELLO, { v: 1, client_id: this.id })); });
    s.on('data', d => { buf = Buffer.concat([buf, d]); while (buf.length >= 8) { const op = buf.readInt32LE(0), n = buf.readInt32LE(4); if (n < 0 || n > 1 << 20) { s.destroy(); return; } if (buf.length < 8 + n) break; const text = buf.subarray(8, 8 + n).toString(); buf = buf.subarray(8 + n); let m = null; try { m = JSON.parse(text); } catch { continue; } this.hear(op, m, s); } });
    s.on('close', () => { if (this.sock !== s) return; this.sock = null; this.ready = false; this.told = undefined; if (this.dead) return; if (open) this.later(15000, () => { if (this.want) this.connect(); }); else this.connect(L.slice(1)); });
  }
  hear(op, m, s) {
    if (op === PING) s.write(pack(PONG, m)); else if (op === CLOSE) { this.log('discord closed the line', m?.code, m?.message); if (m?.code === 4000) this.dead = true; s.destroy(); }                 // 4000: this number is not known to Discord
    else if (op === FRAME) { if (m?.evt === 'READY') { this.ready = true; this.log('discord is ready'); this.flush(); } else if (m?.evt === 'ERROR') this.log('discord says', m.data?.code, m.data?.message); else if (m?.cmd === 'SET_ACTIVITY') this.log('discord shows', JSON.stringify(m.data)); }
  }
  flush() {
    if (!this.ready || this.want === undefined) return; const text = JSON.stringify(this.want); if (text === this.told) return; const rest = this.last + GAP - Date.now(); if (rest > 0) { if (!this.timer) this.later(rest, () => this.flush()); return; }
    this.last = Date.now(); this.told = text; this.sock.write(pack(FRAME, { cmd: 'SET_ACTIVITY', args: this.want ? { pid: process.pid, activity: this.want } : { pid: process.pid }, nonce: randomUUID() }));
  }
  stop() { this.dead = true; clearTimeout(this.timer); this.sock?.destroy(); this.sock = null; }
}
module.exports = { Discord };
