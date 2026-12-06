import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Windows에서 localhost가 IPv6(::1)로만 열려 127.0.0.1 접속이 안 되는 문제를 막습니다. (이 컴퓨터 안에서만 열림)
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
