// Desktop shell: serves the bundled game from inside the app, no network and no Node access for the page.
const { app, BrowserWindow, Menu, protocol, net, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..', 'dist'), HOME = 'strizh://game/index.html';
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'strizh', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

let win;
function open() {
  win = new BrowserWindow({
    width: 1440, height: 860, minWidth: 800, minHeight: 500, show: false, backgroundColor: '#c99f7c', title: 'Стриж', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: true },
  });
  win.once('ready-to-show', () => { if (process.env.STRIZH_QUIET) { win.setBounds({ x: -4000, y: 0, width: 1920, height: 1080 }); win.showInactive(); } else { win.maximize(); win.show(); } });      // the quiet window is for my own tests
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('strizh://game/')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.session.setPermissionRequestHandler((_, perm, done) => done(perm === 'pointerLock' || perm === 'fullscreen'));
  // if the process that draws the game dies (video driver, no memory), start it again: the world is saved every few seconds
  let falls = 0; win.webContents.on('render-process-gone', (_, d) => { console.error('render-process-gone', d.reason, d.exitCode); if (d.reason !== 'clean-exit' && falls++ < 3) setTimeout(() => { if (!win.isDestroyed()) win.reload(); }, 600); });
  win.loadURL(HOME);
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('child-process-gone', (_, d) => console.error('child-process-gone', d.type, d.reason, d.exitCode));
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('strizh', req => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
    if (!p.startsWith(ROOT + path.sep)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(p).toString());
  });
  open();
});
