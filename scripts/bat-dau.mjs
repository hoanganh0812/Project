/**
 * Cài và chạy tất cả bằng một lệnh (F5 trong VS Code, hoặc: node scripts/bat-dau.mjs).
 * Chạy lại bao nhiêu lần cũng được, việc nào xong rồi thì bỏ qua.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

process.chdir(path.join(import.meta.dirname ?? ".", ".."));

const buoc = (s) => console.log(`\n== ${s}`);
const dung = (s) => {
  console.error(`\n${s}`);
  process.exit(1);
};
const chay = (lenh) => {
  if (spawnSync(lenh, { shell: true, stdio: "inherit" }).status !== 0) dung(`Lệnh bị lỗi: ${lenh}`);
};
const cho = (ms) => new Promise((r) => setTimeout(r, ms));

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  dung(`Node.js đang là ${process.versions.node}, cần 22.13 trở lên. Tải bản LTS ở https://nodejs.org rồi mở lại VS Code.`);
}

buoc("1/5 Thư viện");
const lock = "node_modules/.package-lock.json";
if (existsSync(lock) && statSync(lock).mtimeMs >= statSync("package.json").mtimeMs) console.log("Đã cài.");
else chay("npm install --no-fund --no-audit");

buoc("2/5 Cấu hình");
if (existsSync(".env.local")) console.log("Dùng .env.local có sẵn.");
else {
  const ram = Math.round(os.totalmem() / 1024 ** 3);
  const model = ram >= 15 ? "qwen3.5:9b" : "qwen3.5:4b";
  writeFileSync(".env.local", readFileSync(".env.example", "utf8").replace(/^LLM_MODEL=.*$/m, `LLM_MODEL=${model}`));
  console.log(`Máy có ${ram} GB RAM, chọn model ${model}. Đổi trong .env.local nếu muốn.`);
}
process.loadEnvFile(".env.local");
const url = process.env.OLLAMA_URL?.trim() || "http://127.0.0.1:11434";

buoc("3/5 Ollama");
const dangChay = () => fetch(`${url}/api/version`).then((r) => r.ok, () => false);
if (!(await dangChay())) {
  if (spawnSync("ollama --version", { shell: true, stdio: "ignore" }).status !== 0) {
    dung("Chưa có Ollama. Tải và cài ở https://ollama.com/download, mở nó lên, rồi bấm F5 lại.");
  }
  console.log("Đang khởi động Ollama.");
  spawn("ollama", ["serve"], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  for (let i = 0; i < 30 && !(await dangChay()); i++) await cho(500);
  if (!(await dangChay())) dung("Không khởi động được Ollama. Mở ứng dụng Ollama bằng tay rồi bấm F5 lại.");
}
console.log("Đang chạy.");

const canCo = [process.env.EMBEDDING_MODEL?.trim() || "bge-m3", (process.env.LLM_MODEL ?? "qwen3.5:4b").trim()].filter(Boolean);
const daCo = (await (await fetch(`${url}/api/tags`)).json()).models.map((m) => m.name);
for (const model of canCo) {
  if (daCo.includes(model) || daCo.includes(`${model}:latest`)) console.log(`${model}: đã có`);
  else await taiModel(model);
}

buoc("4/5 Nạp luật vào database");
chay("npm run -s ingest");

buoc("5/5 Chạy web (bấm Ctrl+C để dừng)");
const web = spawn("npx next dev", { shell: true, stdio: ["inherit", "pipe", "inherit"] });
let daMo = false;
web.stdout.on("data", (d) => {
  process.stdout.write(d);
  const link = /Local:\s+(http:\/\/\S+)/.exec(String(d))?.[1];
  if (link && !daMo) {
    daMo = true;
    const lenh = { darwin: "open", win32: "start" }[process.platform] ?? "xdg-open";
    spawn(`${lenh} ${link}`, { shell: true, stdio: "ignore" }).on("error", () => {});
  }
});
web.on("exit", (code) => process.exit(code ?? 0));

async function taiModel(model) {
  const res = await fetch(`${url}/api/pull`, { method: "POST", body: JSON.stringify({ model }) });
  if (!res.ok) dung(`Không tải được ${model}: ${await res.text()}`);
  let dem = "";
  let phanTram = -1;
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    dem += chunk;
    const lines = dem.split("\n");
    dem = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const s = JSON.parse(line);
      if (s.error) dung(`Không tải được ${model}: ${s.error}`);
      const p = s.total ? Math.floor(((s.completed ?? 0) / s.total) * 100) : -1;
      // Model có nhiều phần, chỉ hiện tiến độ của phần lớn
      if (p >= 0 && s.total > 50e6 && p !== phanTram) {
        phanTram = p;
        process.stdout.write(`\rĐang tải ${model}: ${p}% của ${(s.total / 1e9).toFixed(1)} GB   `);
      }
    }
  }
  console.log(`\n${model}: tải xong`);
}
