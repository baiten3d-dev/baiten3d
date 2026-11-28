import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const pkg = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8")
);
const external = Object.keys({
  ...pkg.dependencies,
  ...pkg.peerDependencies,
});

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, "src/index.ts"),
        "adapters/react/index": resolve(
          import.meta.dirname,
          "src/adapters/react/index.ts"
        ),
        "adapters/static/index": resolve(
          import.meta.dirname,
          "src/adapters/static/index.ts"
        ),
      },
      formats: ["es"],
    },
    rolldownOptions: {
      external: (id) =>
        id.startsWith("node:") ||
        external.some(
          (dependency) => id === dependency || id.startsWith(`${dependency}/`)
        ),
    },
  },
});
