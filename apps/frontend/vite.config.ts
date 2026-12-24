import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const envDir = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, [
    'BACKEND_PORT',
    'FRONTEND_',
    'API_PROXY_TARGET',
  ]);
  return {
    plugins: [react()],
    envDir,
    server: {
      host: env.FRONTEND_HOST ?? '127.0.0.1',
      port: Number(env.FRONTEND_PORT ?? '5173'),
      strictPort: true,
      proxy: {
        '/api': {
          target:
            env.API_PROXY_TARGET ??
            `http://127.0.0.1:${env.BACKEND_PORT ?? '3000'}`,
        },
      },
    },
  };
});
