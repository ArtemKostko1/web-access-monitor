import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { COLOR_SCHEME_STORAGE_KEY } from './src/config/color-scheme-storage-key';

const envDir = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, [
    'BACKEND_PORT',
    'FRONTEND_',
    'API_PROXY_TARGET',
  ]);
  return {
    plugins: [
      react(),
      {
        name: 'color-scheme-storage-key',
        transformIndexHtml: (html) =>
          html.replaceAll(
            '__COLOR_SCHEME_STORAGE_KEY__',
            COLOR_SCHEME_STORAGE_KEY,
          ),
      },
    ],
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
