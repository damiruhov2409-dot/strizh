// Bundles the game into dist/: the scripts, one page, the models.
import { build } from 'esbuild';
import fs from 'node:fs';
fs.rmSync('dist', { recursive: true, force: true }); fs.mkdirSync('dist/assets', { recursive: true });
await build({ entryPoints: { game: 'src/main.js' }, bundle: true, splitting: true, minify: !process.env.DEV, format: 'esm', target: 'es2022', outdir: 'dist', chunkNames: 'chunk-[hash]', alias: { rapier: '@dimforge/rapier3d-compat' }, legalComments: 'linked', logLevel: 'warning' });
fs.cpSync('index.html', 'dist/index.html'); fs.cpSync('style.css', 'dist/style.css'); fs.cpSync('assets', 'dist/assets', { recursive: true });
console.log('dist:', fs.readdirSync('dist').join(', '));
