import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Chạy dưới /projects/ sau ingress; dev proxy API về projects-api local.
export default defineConfig({
  base: "/projects/",
  plugins: [react()],
  server: { port: 5182, proxy: { "/projects/api": "http://localhost:8082" } },
});
