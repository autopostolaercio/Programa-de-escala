import { context } from 'esbuild';
import { spawn } from 'node:child_process';
import { options } from './build-client.mjs';

const client = await context({ ...options, minify: false, define: { 'process.env.NODE_ENV': '"development"' } });
await client.rebuild();
await client.watch();

const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--watch', 'src/server/index.js'], { stdio: 'inherit' });
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  server.kill();
  await client.dispose();
  process.exit(code);
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
server.on('error', error => { console.error(error); stop(1); });
server.on('exit', code => stop(code ?? 0));
