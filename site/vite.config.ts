import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base: the build works at any URL (project Pages, custom domain,
// a local preview) without knowing the repository name.
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { fs: { allow: [".."] } },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes("node_modules/three") ? "three" : undefined),
      },
    },
  },
});
