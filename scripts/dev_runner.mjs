import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const pyExe = path.join(root, ".venv", "Scripts", "python.exe");
const webDir = path.join(root, "apps", "web");
const viteBin = path.join(webDir, "node_modules", "vite", "bin", "vite.js");

if (!fs.existsSync(pyExe)) {
  console.error(`[AETHER] Missing virtual environment Python at: ${pyExe}`);
  console.error('[AETHER] Run: py -3 -m venv .venv && .\\.venv\\Scripts\\python.exe -m pip install -e ".[dev]"');
  process.exit(1);
}

console.log("[AETHER] Running Alembic database migrations...");
const mig = spawnSync(pyExe, ["-m", "alembic", "upgrade", "head"], {
  cwd: root,
  stdio: "inherit",
});
if (mig.status !== 0) {
  process.exit(mig.status ?? 1);
}

const children = [];

children.push(
  spawn(pyExe, ["-m", "backend.aether.main"], {
    cwd: root,
    stdio: "inherit",
  })
);

if (fs.existsSync(path.join(root, "backend", "integration_server.py"))) {
  children.push(
    spawn(pyExe, ["-m", "uvicorn", "backend.integration_server:app", "--host", "127.0.0.1", "--port", "8000"], {
      cwd: root,
      stdio: "inherit",
    })
  );
}

children.push(
  spawn(process.execPath, [viteBin, "--host", "127.0.0.1", "--port", "5173"], {
    cwd: webDir,
    stdio: "inherit",
  })
);

function shutdown() {
  for (const proc of children) {
    if (!proc || proc.killed || proc.exitCode !== null) continue;
    try {
      if (process.platform === "win32" && proc.pid) {
        spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        proc.kill("SIGTERM");
      }
    } catch {
      // ignore teardown errors
    }
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
