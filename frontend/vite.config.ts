import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import wasm from "vite-plugin-wasm";

const offChain = fileURLToPath(new URL("../off-chain/src", import.meta.url));

export default defineConfig({
  plugins: [react(), wasm(), nodePolyfills()],
  resolve: {
    // The transaction builders live in ../off-chain; use them from source.
    alias: { "@offchain": offChain },
    // One copy of Mesh, even though ../off-chain has its own node_modules.
    dedupe: ["@meshsdk/core", "@contracts-library/meshjs"],
  },
  // Mesh's WASM modules use top-level await: target modern browsers.
  build: { target: "esnext" },
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
  server: { port: 5173, fs: { allow: [".."] } },
});
