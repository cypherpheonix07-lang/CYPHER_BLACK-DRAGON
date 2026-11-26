import { spawn } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const pyExe = path.join(root, ".venv", "Scripts", "python.exe");

const backend = spawn(pyExe, ["-m", "backend.aether.main"], {
  cwd: root,
  stdio: "inherit",
});

const web = spawn("npm", ["--prefix", "apps/web", "run", "dev"], {
  cwd: root,
  stdio: "inherit",
  shell: true,
});

function shutdown() {
  backend.kill();
  web.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
