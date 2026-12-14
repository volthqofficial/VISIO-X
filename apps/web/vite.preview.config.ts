import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const previewClient = fileURLToPath(new URL("./src/preview/client.ts", import.meta.url));

function previewClientPlugin(): Plugin {
  return {
    name: "visiox-preview-client",
    enforce: "pre",
    resolveId(id) {
      const normalized = id.replaceAll("\\", "/");
      if (normalized.endsWith("/api/client.js") || normalized.endsWith("/api/client.ts")) {
        return previewClient;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [previewClientPlugin(), react(), viteSingleFile({ removeViteModuleLoader: true })],
  base: "./",
  build: {
    outDir: "preview",
    emptyOutDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    modulePreload: false,
    sourcemap: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        manualChunks: undefined,
      },
    },
  },
});
