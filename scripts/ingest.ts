/**
 * Nạp dữ liệu: đọc data/van-ban.json -> đọc file -> chunking -> embedding -> database.
 * Chạy lại bao nhiêu lần cũng được, văn bản không đổi sẽ được bỏ qua.
 *
 *   npm run ingest               nạp những gì mới hoặc đã đổi
 *   npm run ingest -- --thu      chỉ thử tách điều khoản, không embedding, không ghi
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chunking } from "../src/lib/chunking";
import { config } from "../src/lib/config";
import { docFile } from "../src/lib/doc-file";
import { embedding, embeddingId } from "../src/lib/embedding";
import { laNgay } from "../src/lib/tieng-viet";
import type { VanBan } from "../src/lib/types";
import { cacVanBan, capNhatMetadata, docMeta, ghiMeta, luuVanBan, moDb, textTimKiem, transaction, xoaVanBan } from "../src/lib/vector-db";

/** Tăng số này khi sửa chunking.ts, để lần ingest sau nạp lại toàn bộ. */
const PHIEN_BAN = 1;
const BATCH = 16;

const chiThu = process.argv.includes("--thu");
const manifest = JSON.parse(await readFile(config.manifest, "utf8")) as VanBan[];
kiemTraManifest(manifest);

const db = chiThu ? null : moDb(config.dbPath);
if (db) {
  // Đổi model embedding thì vector cũ không so được với vector mới, phải nạp lại hết.
  if (docMeta(db, "embedding") !== embeddingId()) {
    transaction(db, () => {
      for (const v of cacVanBan(db)) xoaVanBan(db, v.soHieu);
      ghiMeta(db, "embedding", embeddingId());
    });
  }
  // Văn bản đã bị xoá khỏi manifest
  for (const v of cacVanBan(db)) {
    if (!manifest.some((m) => m.soHieu === v.soHieu)) {
      transaction(db, () => xoaVanBan(db, v.soHieu));
      console.log(`- ${v.soHieu}: đã xoá khỏi database`);
    }
  }
}

const thieu: VanBan[] = [];
let loi = 0;

for (const v of manifest) {
  const file = path.join(config.sourceDir, v.file);
  if (!existsSync(file)) {
    thieu.push(v);
    continue;
  }
  try {
    const hash = createHash("sha256")
      .update(`${PHIEN_BAN}|${v.ten}|`)
      .update(await readFile(file))
      .digest("hex");

    if (db && cacVanBan(db).some((x) => x.soHieu === v.soHieu && x.hash === hash)) {
      capNhatMetadata(db, v);
      console.log(`= ${v.soHieu}: không đổi`);
      continue;
    }

    const { parents, canhBao } = chunking(await docFile(file));
    const soChild = parents.reduce((n, p) => n + p.children.length, 0);
    const soDieu = new Set(parents.map((p) => p.dieu)).size;
    console.log(`+ ${v.soHieu}: ${soDieu} điều và phụ lục, ${soChild} đoạn nhỏ`);
    for (const c of canhBao) console.warn(`  ! ${c}`);
    if (parents.length === 0) {
      loi++;
      continue;
    }
    if (!db) continue;

    const texts = parents.flatMap((p) => p.children.map((_, i) => textTimKiem(v, p, i)));
    const vectors: Float32Array[] = [];
    for (let i = 0; i < texts.length; i += BATCH) {
      vectors.push(...(await embedding(texts.slice(i, i + BATCH))));
      process.stdout.write(`\r  embedding ${vectors.length}/${texts.length}`);
    }
    process.stdout.write("\n");

    let k = 0;
    luuVanBan(db, v, hash, parents, parents.map((p) => p.children.map(() => vectors[k++])));
  } catch (e) {
    loi++;
    console.error(`x ${v.soHieu}: ${e instanceof Error ? e.message : e}`);
  }
}

if (thieu.length > 0) {
  console.log(`\nChưa có file trong data/goc (${thieu.length} văn bản):`);
  for (const v of thieu) console.log(`  ${v.file.padEnd(24)} ${v.soHieu}`);
}
db?.close();
process.exitCode = loi > 0 ? 1 : 0;

function kiemTraManifest(list: VanBan[]) {
  const sai: string[] = [];
  const daCo = new Set<string>();
  for (const v of list) {
    const ten = v.soHieu || JSON.stringify(v);
    if (!v.soHieu || !v.ten || !v.loai || !v.file) sai.push(`${ten}: thiếu soHieu, ten, loai hoặc file`);
    if (!laNgay(v.ngayBanHanh) || !laNgay(v.ngayHieuLuc)) sai.push(`${ten}: ngayBanHanh và ngayHieuLuc phải dạng YYYY-MM-DD`);
    if (v.ngayHetHieuLuc !== null && !laNgay(v.ngayHetHieuLuc)) sai.push(`${ten}: ngayHetHieuLuc phải là null hoặc YYYY-MM-DD`);
    if (daCo.has(v.soHieu)) sai.push(`${ten}: bị lặp`);
    daCo.add(v.soHieu);
  }
  if (sai.length > 0) {
    console.error(`data/van-ban.json có lỗi:\n  ${sai.join("\n  ")}`);
    process.exit(1);
  }
}
