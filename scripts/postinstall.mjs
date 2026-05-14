import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const UV_CACHE_DIR = join(process.cwd(), ".uv-cache");

mkdirSync(UV_CACHE_DIR, { recursive: true });

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: options.capture ? "pipe" : "inherit",
    encoding: "utf8",
    shell: false,
    env: {
      ...process.env,
      UV_CACHE_DIR,
      ...options.env,
    },
  });

  if (result.error) {
    return { ok: false, error: result.error };
  }

  return {
    ok: result.status === 0,
    status: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function hasUvOnPath() {
  const probe = run("uv", ["--version"], { capture: true });
  return probe.ok;
}

function syncBackendWithUv() {
  for (const projectDir of ["executas/summarizer"]) {
    const result = run("uv", ["sync", "--project", projectDir]);
    if (!result.ok) {
      throw new Error(`uv sync --project ${projectDir} failed`);
    }
  }
}

function installUvOnWindowsAndSync() {
  const command = [
    "irm https://astral.sh/uv/install.ps1 | iex",
    "uv --version",
    "uv sync --project executas/summarizer",
  ].join("; ");
  const result = run("powershell", [
    "-ExecutionPolicy",
    "ByPass",
    "-Command",
    command,
  ]);

  if (!result.ok) {
    throw new Error("Failed to install uv with the official PowerShell installer");
  }
}

function installUvOnUnixAndSync() {
  const command = [
    "curl -LsSf https://astral.sh/uv/install.sh | sh",
    "~/.local/bin/uv --version",
    "~/.local/bin/uv sync --project executas/summarizer",
  ].join(" && ");
  const result = run("sh", ["-c", command]);

  if (!result.ok) {
    throw new Error("Failed to install uv with the official shell installer");
  }
}

function main() {
  if (hasUvOnPath()) {
    syncBackendWithUv();
    return;
  }

  if (process.platform === "win32") {
    installUvOnWindowsAndSync();
    return;
  }

  installUvOnUnixAndSync();
}

main();
