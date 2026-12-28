/** Tải các văn bản có link trong data/van-ban.json về data/goc. File đã có thì bỏ qua. */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../src/lib/config";
import type { VanBan } from "../src/lib/types";

const manifest = JSON.parse(await readFile(config.manifest, "utf8")) as VanBan[];
await mkdir(config.sourceDir, { recursive: true });

const taiTay: VanBan[] = [];
for (const v of manifest) {
  const dich = path.join(config.sourceDir, v.file);
  if (existsSync(dich)) {
    console.log(`= ${v.file}: đã có`);
    continue;
  }
  if (!v.taiVe) {
    taiTay.push(v);
    continue;
  }
  try {
    const res = await fetch(v.taiVe, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`máy chủ trả về ${res.status}`);
    const data = Buffer.from(await res.arrayBuffer());
    // Nhiều trang trả về HTML báo lỗi với mã 200, nên phải kiểm tra chữ ký của file.
    const kyHieu = data.subarray(0, 4).toString("latin1");
    const dung = path.extname(v.file) === ".pdf" ? kyHieu === "%PDF" : kyHieu.startsWith("PK");
    if (!dung) throw new Error("nội dung tải về không phải file văn bản");
    await writeFile(dich, data);
    console.log(`+ ${v.file}: đã tải ${Math.round(data.length / 1024)} KB`);
  } catch (e) {
    console.error(`x ${v.file}: ${e instanceof Error ? e.message : e}`);
    taiTay.push(v);
  }
}

if (taiTay.length > 0) {
  console.log("\nCần tải tay, đặt đúng tên file rồi bỏ vào data/goc:");
  for (const v of taiTay) console.log(`  ${v.file.padEnd(24)} ${v.loai} ${v.soHieu}${v.trang ? `  ${v.trang}` : ""}`);
  console.log("Tìm theo số hiệu ở https://vbpl.vn hoặc https://congbao.chinhphu.vn");
}
