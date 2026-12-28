/**
 * RETRIEVAL
 *
 * Lọc metadata (chỉ văn bản có hiệu lực tại ngày áp dụng), rồi tìm song song:
 *   1. cosine similarity trên vector: bắt được câu hỏi diễn đạt khác câu chữ trong luật
 *   2. BM25: bắt đúng thuật ngữ, số hiệu
 *   3. tra thẳng số điều, khi câu hỏi có ghi "Điều 7"
 * Ba danh sách được trộn bằng Reciprocal Rank Fusion, gộp child về parent, lấy top K.
 */
import type { DatabaseSync } from "node:sqlite";
import { tachKhoan } from "./chunking";
import { boDau, cauTruyVanFts, ngayViet } from "./tieng-viet";
import type { Nguon } from "./types";
import { cacVanBan, type VanBanDaNap } from "./vector-db";

const SO_UNG_VIEN = 40;
const RRF_K = 60;

const CON_HIEU_LUC = "v.ngay_hieu_luc <= $ngay AND (v.ngay_het_hieu_luc IS NULL OR v.ngay_het_hieu_luc > $ngay)";

export const conHieuLuc = (v: Pick<VanBanDaNap, "ngayHieuLuc" | "ngayHetHieuLuc">, ngay: string) =>
  v.ngayHieuLuc <= ngay && (v.ngayHetHieuLuc === null || v.ngayHetHieuLuc > ngay);

interface TimKiem {
  cauHoi: string;
  /** Vector của câu hỏi */
  vector: Float32Array;
  /** Ngày áp dụng luật, YYYY-MM-DD */
  ngay: string;
  topK: number;
}

interface UngVien {
  parentId: number;
  khoan: string | null;
}

export function timKiem(db: DatabaseSync, { cauHoi, vector, ngay, topK }: TimKiem): Nguon[] {
  const cosine = db
    .prepare(
      `SELECT c.parent_id AS parentId, c.khoan
       FROM child c JOIN parent p ON p.id = c.parent_id JOIN van_ban v ON v.so_hieu = p.so_hieu
       WHERE ${CON_HIEU_LUC}
       ORDER BY vec_distance_cosine(c.embedding, $vector) LIMIT ${SO_UNG_VIEN}`,
    )
    .all({ $ngay: ngay, $vector: new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength) }) as unknown as UngVien[];

  const fts = cauTruyVanFts(cauHoi);
  const bm25 = fts
    ? (db
        .prepare(
          `SELECT c.parent_id AS parentId, c.khoan
           FROM child_fts f JOIN child c ON c.id = f.rowid
             JOIN parent p ON p.id = c.parent_id JOIN van_ban v ON v.so_hieu = p.so_hieu
           WHERE child_fts MATCH $fts AND ${CON_HIEU_LUC}
           ORDER BY bm25(child_fts) LIMIT ${SO_UNG_VIEN}`,
        )
        .all({ $ngay: ngay, $fts: fts }) as unknown as UngVien[])
    : [];

  const diem = new Map<number, { diem: number; khoan: Set<string> }>();
  for (const danhSach of [cosine, bm25, traSoDieu(db, cauHoi, ngay)]) {
    // Mỗi điều chỉ tính một lần trong một danh sách, theo khoản đứng cao nhất,
    // để điều có nhiều khoản không được cộng điểm nhiều lần.
    const daGap = new Set<number>();
    danhSach.forEach(({ parentId, khoan }) => {
      const muc = diem.get(parentId) ?? { diem: 0, khoan: new Set<string>() };
      if (!daGap.has(parentId)) {
        muc.diem += 1 / (RRF_K + daGap.size + 1);
        if (khoan) muc.khoan.add(khoan); // chỉ tô khoản khớp nhất của mỗi cách tìm
      }
      daGap.add(parentId);
      diem.set(parentId, muc);
    });
  }

  const layParent = db.prepare(
    `SELECT p.so_hieu AS soHieu, v.ten AS tenVanBan, p.chuong, p.dieu, p.tieu_de AS tieuDe, p.text
     FROM parent p JOIN van_ban v ON v.so_hieu = p.so_hieu WHERE p.id = ?`,
  );
  return [...diem]
    .sort((a, b) => b[1].diem - a[1].diem)
    .slice(0, topK)
    .map(([id, { khoan }], i) => {
      const p = layParent.get(id) as unknown as Omit<Nguon, "so" | "dong">;
      const dong = tachKhoanTrongParent(p.text).map((d) => ({ text: d.text, khop: d.khoan !== null && khoan.has(d.khoan) }));
      return { ...p, so: i + 1, dong };
    });
}

/** Bỏ dòng tên điều, gắn số khoản cho từng dòng còn lại. */
function tachKhoanTrongParent(text: string) {
  const lines = text.split("\n").slice(1);
  // Phần sau của một điều dài có thể bắt đầu từ khoản 8 chứ không phải khoản 1
  const batDau = Number(/^(\d{1,3})\./.exec(lines[0] ?? "")?.[1] ?? 1);
  if (batDau > 1) {
    let khoan = "";
    let so = batDau - 1;
    return lines.map((text) => {
      const n = Number(/^(\d{1,3})\.\s*(?!\d)/.exec(text)?.[1] ?? 0);
      if (n > so && n <= so + 2) khoan = String((so = n));
      return { khoan, text };
    });
  }
  return tachKhoan(lines).flatMap((k) => k.lines.map((text) => ({ khoan: k.khoan, text })));
}

/** Câu hỏi ghi rõ "Điều 7" thì đưa đúng điều đó lên. */
function traSoDieu(db: DatabaseSync, cauHoi: string, ngay: string): UngVien[] {
  const q = boDau(cauHoi);
  const so = [...q.matchAll(/\bdieu (\d+[a-z]?)\b/g)].map((m) => m[1]);
  if (so.length === 0) return [];

  const conHan = cacVanBan(db).filter((v) => conHieuLuc(v, ngay));
  const duocNhac = conHan.filter((v) => nhacToi(q, v));
  const khoan = /\bkhoan (\d+)\b/.exec(q)?.[1] ?? null;

  const lay = db.prepare("SELECT id, text FROM parent WHERE so_hieu = ? AND dieu = ?");
  return (duocNhac.length > 0 ? duocNhac : conHan).flatMap((v) =>
    so.flatMap((n) => {
      const phan = lay.all(v.soHieu, `Điều ${n}`) as unknown as { id: number; text: string }[];
      // Điều dài bị chia phần: ưu tiên phần có đúng khoản được hỏi
      const coKhoan = khoan ? phan.filter((p) => new RegExp(`^${khoan}\\.`, "m").test(p.text)) : [];
      return (coKhoan.length > 0 ? coKhoan : phan).map((p) => ({ parentId: p.id, khoan }));
    }),
  );
}

/** Câu hỏi (đã bỏ dấu) có nhắc đích danh văn bản này không? */
function nhacToi(q: string, v: VanBanDaNap): boolean {
  const [so, nam] = v.soHieu.split("/");
  if (new RegExp(`\\b${so}/${nam}\\b`).test(q)) return true;
  if (v.loai === "Nghị định" && new RegExp(`\\b(nghi dinh|nd)( so)? ${so}\\b`).test(q)) return true;
  const ten = boDau(v.ten);
  return q.includes(`${ten} ${nam}`) || q.includes(`${ten} nam ${nam}`);
}

/** Báo khi người dùng hỏi về văn bản không có hiệu lực tại ngày đã chọn. */
export function luuYHieuLuc(db: DatabaseSync, cauHoi: string, ngay: string): string[] {
  const q = boDau(cauHoi);
  return cacVanBan(db)
    .filter((v) => !conHieuLuc(v, ngay) && nhacToi(q, v))
    .map((v) => {
      const lyDo = v.ngayHieuLuc > ngay ? `chỉ có hiệu lực từ ${ngayViet(v.ngayHieuLuc)}` : `đã hết hiệu lực từ ${ngayViet(v.ngayHetHieuLuc!)}`;
      return `${v.ten} số ${v.soHieu} ${lyDo} nên không được dùng để trả lời. Đổi ngày áp dụng nếu muốn tra văn bản này.`;
    });
}
