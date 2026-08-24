const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const release = path.join(root, "release");
const staging = path.join(release, "AI追色-win-x64");
const electronZip = path.join(process.env.LOCALAPPDATA || "", "electron", "Cache", "electron-v33.4.11-win32-x64.zip");

if (!fs.existsSync(electronZip)) throw new Error(`找不到 Electron 缓存：${electronZip}`);
fs.rmSync(staging, { recursive: true, force: true });
fs.mkdirSync(staging, { recursive: true });
execFileSync("tar.exe", ["-xf", electronZip, "-C", staging], { stdio: "inherit" });

const appDir = path.join(staging, "resources", "app");
fs.mkdirSync(appDir, { recursive: true });
for (const entry of ["demo", "electron", "package.json"]) {
  const source = path.join(root, entry);
  const target = path.join(appDir, entry);
  fs.cpSync(source, target, { recursive: true });
}

const readme = [
  "AI追色 Windows 便携版",
  "",
  "双击 electron.exe 启动。当前版本是 HTML Demo 封装，使用本地 Canvas 进行 MVP 追色和 .cube 导出。",
  "",
].join("\n");
fs.writeFileSync(path.join(staging, "使用说明.txt"), readme, "utf8");
const archive = path.join(release, "AI追色-0.1.0-win-x64.zip");
if (fs.existsSync(archive)) fs.rmSync(archive);
execFileSync("tar.exe", ["-a", "-c", "-f", archive, "-C", staging, "."], { stdio: "inherit" });
console.log(`便携版已生成：${archive}`);
