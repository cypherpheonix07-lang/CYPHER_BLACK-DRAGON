import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const sourceDir = path.join(repoRoot, "apps", "web", "node_modules", "@mediapipe", "tasks-vision", "wasm");
const targetDir = path.join(repoRoot, "apps", "web", "public", "mediapipe", "wasm");
const files = ["vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"];

if (!fs.existsSync(sourceDir)) {
  console.error(`[vendor_mediapipe_wasm] Source directory missing: ${sourceDir}`);
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });

for (const file of files) {
  const src = path.join(sourceDir, file);
  const dst = path.join(targetDir, file);
  if (!fs.existsSync(src)) {
    console.error(`[vendor_mediapipe_wasm] Missing required file: ${src}`);
    process.exit(1);
  }
  const srcStat = fs.statSync(src);
  const needsCopy =
    !fs.existsSync(dst) ||
    fs.statSync(dst).size !== srcStat.size ||
    fs.statSync(dst).mtimeMs < srcStat.mtimeMs;
  if (needsCopy) {
    fs.copyFileSync(src, dst);
    console.log(`[vendor_mediapipe_wasm] Copied ${file} (${(srcStat.size / 1024).toFixed(1)} KB)`);
  }
}

console.log("[vendor_mediapipe_wasm] MediaPipe WASM module assets ready.");
