import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, "");

  const apiTarget =
    process.env.PHARMACIST_API_TARGET?.trim() ||
    env.PHARMACIST_API_TARGET?.trim() ||
    "http://127.0.0.1:4002";

  const tlsCert =
    process.env.PHARMACIST_DEV_TLS_CERT?.trim() ||
    env.PHARMACIST_DEV_TLS_CERT?.trim() ||
    "";
  const tlsKey =
    process.env.PHARMACIST_DEV_TLS_KEY?.trim() ||
    env.PHARMACIST_DEV_TLS_KEY?.trim() ||
    "";

  if ((tlsCert && !tlsKey) || (!tlsCert && tlsKey)) {
    throw new Error(
      "Partial TLS configuration: both PHARMACIST_DEV_TLS_CERT and PHARMACIST_DEV_TLS_KEY must be set together."
    );
  }

  return {
    plugins: [react()],
    server: {
      host: "localhost",
      port: 5174,
      strictPort: true,
      https:
        tlsCert && tlsKey
          ? {
              cert: readFileSync(tlsCert),
              key: readFileSync(tlsKey),
            }
          : undefined,
      proxy: {
        "/api/v2/pharmacist": {
          target: apiTarget,
          changeOrigin: false,
        },
      },
    },
    build: { sourcemap: false },
  };
});
