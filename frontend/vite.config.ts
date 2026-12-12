import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import wasm from "vite-plugin-wasm";

const offChain = fileURLToPath(new URL("../off-chain/src", import.meta.url));

// GitHub Pages cannot send headers, so the policy goes in a meta tag, and only in the
// built app: the dev server needs inline scripts and a websocket. The app talks to
// Demeter and to nothing else; Mesh's WebAssembly needs 'wasm-unsafe-eval'.
const policy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' https://*.demeter.run",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

export default defineConfig({
  plugins: [
    react(),
    wasm(),
    nodePolyfills(),
    {
      name: "content-security-policy",
      apply: "build",
      transformIndexHtml: () => [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" },
      ],
    },
  ],
  resolve: {
    // The transaction builders live in ../off-chain; use them from source.
    alias: { "@offchain": offChain },
    // One copy of Mesh, even though ../off-chain has its own node_modules.
    dedupe: ["@meshsdk/core", "@contracts-library/meshjs"],
  },
  // Mesh's WASM modules use top-level await: target modern browsers.
  build: { target: "esnext" },
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
  server: {
    port: 5173,
    fs: { allow: [".."] },
    // Koios does not let a browser read its answers directly (no CORS header),
    // so the app's own server passes the requests on.
    proxy: {
      "/koios": {
        target: "https://preprod.koios.rest",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/koios/, ""),
        configure: (proxy) =>
          proxy.on("proxyReq", (request) => {
            request.removeHeader("origin");
            // Mesh always sends a header; drop it when there is no token.
            const auth = String(request.getHeader("authorization") ?? "");
            if (/^Bearer\s*(undefined)?$/.test(auth)) request.removeHeader("authorization");
          }),
      },
    },
  },
});
