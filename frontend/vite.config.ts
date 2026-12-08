import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En Docker, FastAPI est joignable via le service `backend`.
// En local hors Docker, c'est http://localhost:8000.
const proxyTarget = process.env.VITE_PROXY_TARGET || "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": {
        target: proxyTarget,
        changeOrigin: true,
      },
    },
  },
});
