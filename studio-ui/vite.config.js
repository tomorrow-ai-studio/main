import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" để chạy được ở mọi đường dẫn (artifact, trang mock, thư mục con)
export default defineConfig({ plugins: [react()], base: "./" });
