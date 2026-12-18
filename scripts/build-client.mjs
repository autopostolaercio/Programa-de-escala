import { build, context } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const options = {
  entryPoints: [
    'src/client/header.jsx',
    'src/web/css/escala.css', 'src/web/js/escala.js',
    'src/web/admin/admin.css', 'src/web/admin/admin.js',
  ],
  entryNames: '[name]',
  outdir: 'src/web/assets',
  // As ilustrações do calendário e do painel viajam no próprio CSS.
  loader: { '.svg': 'dataurl' },
  bundle: true,
  jsx: 'automatic',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
  logLevel: 'info',
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--watch')) {
    const watcher = await context(options);
    await watcher.watch();
  } else {
    await build(options);
  }
}
