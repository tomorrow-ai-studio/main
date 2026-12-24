import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Chạy dưới /ideas/ sau ingress; dev proxy API về ideas-api local.
export default defineConfig({
  base: "/ideas/",
  plugins: [react()],
  server: { port: 5181, proxy: { "/ideas/api": "http://localhost:8081" } },
});
