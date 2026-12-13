import { build as buildVite } from "vite";
import { build as buildEsbuild } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

async function main() {
  console.log("[Build] Building Vite frontend bundle...");
  await buildVite({
    configFile: path.join(rootDir, "vite.config.ts"),
  });

  console.log("[Build] Bundling Node.js server entrypoint...");
  await buildEsbuild({
    entryPoints: [path.join(rootDir, "server/_core/index.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    outfile: path.join(rootDir, "dist/index.js"),
    sourcemap: true,
  });

  console.log("[Build] Production build ready in dist/public and dist/index.js");
}

main().catch((err) => {
  console.error("[Build] Failed:", err);
  process.exit(1);
});
