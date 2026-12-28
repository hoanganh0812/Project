/**
 * Hỏi thử trong terminal, không cần mở web.
 *   npm run hoi -- "Hành vi nào bị nghiêm cấm trên không gian mạng?"
 *   npm run hoi -- "..." --ngay 2025-01-01
 */
import { parseArgs } from "node:util";
import { config } from "../src/lib/config";
import { hoi } from "../src/lib/pipeline";
import { homNay, laNgay } from "../src/lib/tieng-viet";
import { dbChung } from "../src/lib/vector-db";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { ngay: { type: "string", default: homNay() } } });
const cauHoi = positionals.join(" ").trim();
const db = dbChung(config.dbPath);

if (!cauHoi || !laNgay(values.ngay)) {
  console.error('Cách dùng: npm run hoi -- "câu hỏi" --ngay YYYY-MM-DD');
  process.exit(1);
}
if (!db) {
  console.error("Chưa có dữ liệu. Chạy: npm run ingest");
  process.exit(1);
}

try {
  for await (const s of hoi(db, cauHoi, values.ngay)) {
    if (s.loai === "nguon") {
      for (const l of s.luuY) console.log(`! ${l}`);
      for (const n of s.nguon) console.log(`[${n.so}] ${n.dieu}. ${n.tieuDe} (${n.soHieu})`);
      console.log();
    } else if (s.loai === "chu") process.stdout.write(s.text);
    else if (s.loai === "loi") {
      console.error(s.thongBao);
      process.exitCode = 1;
    } else {
      if (s.cheDo === "tra-cuu") console.log("(Chưa cấu hình LLM_MODEL hoặc không có căn cứ, chỉ hiện điều luật tìm được.)");
      for (const c of s.canhBao) console.log(`\n! ${c}`);
    }
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
console.log();
