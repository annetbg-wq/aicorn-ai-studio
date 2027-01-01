import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { safeChildEnvironment, STUDIO } from './browser.mjs';

export async function startLocalServices() {
  const children = [];
  const baseEnv = safeChildEnvironment();
  const launch = (command, args, env) => {
    const child = spawn(command, args, { env: { ...baseEnv, ...env }, stdio: ['ignore', 'ignore', 'ignore'] });
    child.on('error', () => {});
    children.push(child);
    return child;
  };
  const stop = () => { for (const child of children) child.kill('SIGTERM'); };
  try {
    launch('node', ['node_modules/tsx/dist/cli.mjs', 'backend/auth-token.ts'],
      { HOST: '127.0.0.1', PORT: '3000', NODE_ENV: 'development', AIC_SERVER_MODE: 'development' });
    const vite = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '5183', '--strictPort'],
      { cwd: 'frontend', env: { ...baseEnv, NODE_ENV: 'production' }, stdio: 'ignore' });
    vite.on('error', () => {});
    children.push(vite);
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (children.some(child => child.exitCode !== null || child.signalCode !== null)) throw new Error('local service exited');
      const ready = await Promise.all(['http://127.0.0.1:3000/api/health', STUDIO + '/studio']
        .map(url => fetch(url, { signal: AbortSignal.timeout(2000) }).then(r => r.ok).catch(() => false)));
      if (ready.every(Boolean)) return { stop, healthy: () => children.every(c => c.exitCode === null && c.signalCode === null) };
      await delay(1000);
    }
    throw new Error('local service startup timed out');
  } catch (error) { stop(); throw error; }
}
