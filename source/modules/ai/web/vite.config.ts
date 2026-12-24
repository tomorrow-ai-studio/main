import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Chạy dưới /ai/ sau ingress; dev proxy API về ai-api local.
export default defineConfig({
  base: "/ai/",
  plugins: [react()],
  server: { port: 5183, proxy: { "/ai/api": "http://localhost:8083" } },
});
