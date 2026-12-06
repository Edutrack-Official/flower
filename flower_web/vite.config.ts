import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// 5195: clear of LendBook (5190) and the usual Vite default (5173).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  server: {
    host: "0.0.0.0",
    port: 5195,
    strictPort: false,
  },
});
