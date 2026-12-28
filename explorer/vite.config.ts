import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  css: { postcss: { plugins: [] } },
  resolve: { alias: { "onnxruntime-web/webgpu": "onnxruntime-web/wasm" } },
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
});
