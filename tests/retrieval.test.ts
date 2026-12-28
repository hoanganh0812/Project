import { beforeAll, expect, test } from "vitest";
import { chunking } from "../src/lib/chunking";
import { lamSach } from "../src/lib/doc-file";
import { luuYHieuLuc, timKiem } from "../src/lib/retrieval";
import { boDau } from "../src/lib/tieng-viet";
import type { VanBan } from "../src/lib/types";
import { cacVanBan, luuVanBan, moDb, textTimKiem, xoaVanBan } from "../src/lib/vector-db";
import { LUAT_MAU } from "./mau";

/** Embedding giả: đếm từ rồi băm vào 64 chiều. Đủ để kiểm tra đường đi, không đo chất lượng. */
function vec(text: string) {
  const v = new Float32Array(64);
  for (const w of boDau(text).match(/\w+/g) ?? []) v[[...w].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 64]++;
  return v;
}

const cu: VanBan = { soHieu: "1/2018/QH14", ten: "Luật Mèo", loai: "Luật", ngayBanHanh: "2018-06-01", ngayHieuLuc: "2019-01-01", ngayHetHieuLuc: "2026-07-01", file: "a.txt" };
const moi: VanBan = { ...cu, soHieu: "2/2025/QH15", ngayBanHanh: "2025-12-01", ngayHieuLuc: "2026-07-01", ngayHetHieuLuc: null };
const db = moDb(":memory:");
const { parents } = chunking(lamSach(LUAT_MAU));
const tim = (cauHoi: string, ngay = "2026-12-25", topK = 3) => timKiem(db, { cauHoi, vector: vec(cauHoi), ngay, topK });

const nap = (v: VanBan) => luuVanBan(db, v, "h", parents, parents.map((p) => p.children.map((_, i) => vec(textTimKiem(v, p, i)))));
beforeAll(() => {
  nap(cu);
  nap(moi);
});

test("tìm đúng điều và đánh dấu đúng khoản", () => {
  const [n] = tim("cấm cho mèo ăn sô cô la");
  expect(n.dieu).toBe("Điều 3");
  expect(n.dong.find((d) => d.text.startsWith("2. Nghiêm cấm"))?.khop).toBe(true);
});

test("gõ không dấu vẫn tìm được", () => {
  expect(tim("cam cho meo an so co la")[0].dieu).toBe("Điều 3");
});

test("chỉ dùng văn bản có hiệu lực tại ngày áp dụng", () => {
  const so = (ngay: string) => [...new Set(tim("mèo thư viện", ngay, 20).map((n) => n.soHieu))];
  expect(so("2026-06-30")).toEqual([cu.soHieu]);
  expect(so("2026-07-01")).toEqual([moi.soHieu]);
  expect(so("2010-01-01")).toEqual([]);
});

test("hỏi đích danh số điều", () => {
  expect(tim("Điều 4 nói gì?")[0].dieu).toBe("Điều 4");
});

test("nhắc khi hỏi văn bản hết hiệu lực", () => {
  expect(luuYHieuLuc(db, "Luật Mèo năm 2018 quy định gì?", "2026-12-25")[0]).toContain("đã hết hiệu lực từ 01/07/2026");
  expect(luuYHieuLuc(db, "Luật Mèo 2025 quy định gì?", "2026-12-25")).toEqual([]);
});

test("ký tự đặc biệt trong câu hỏi không làm hỏng truy vấn", () => {
  expect(() => tim(`"mèo" OR * ( NEAR/2 -- ' goc: ^`)).not.toThrow();
  expect(() => tim("???")).not.toThrow();
});

test("nạp lại không nhân đôi, xoá thì sạch", () => {
  const dem = (t: string) => (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
  const truoc = dem("child");
  nap(moi);
  expect(dem("child")).toBe(truoc);
  expect(dem("child_fts")).toBe(truoc);
  xoaVanBan(db, moi.soHieu);
  xoaVanBan(db, cu.soHieu);
  expect([dem("parent"), dem("child"), dem("child_fts"), cacVanBan(db).length]).toEqual([0, 0, 0, 0]);
});
