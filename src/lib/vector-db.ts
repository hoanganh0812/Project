/**
 * VECTOR DATABASE
 *
 * Một file SQLite chứa đủ ba thứ trong sơ đồ:
 *   - vector của từng child, so bằng cosine similarity (sqlite-vec)
 *   - chỉ mục BM25 (FTS5)
 *   - metadata hiệu lực của văn bản, lọc bằng WHERE
 */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import * as sqliteVec from "sqlite-vec";
import { boDau } from "./tieng-viet";
import type { Parent, VanBan } from "./types";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS van_ban (
  so_hieu TEXT PRIMARY KEY,
  ten TEXT NOT NULL,
  loai TEXT NOT NULL,
  ngay_ban_hanh TEXT NOT NULL,
  ngay_hieu_luc TEXT NOT NULL,
  ngay_het_hieu_luc TEXT,
  file TEXT NOT NULL,
  hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parent (
  id INTEGER PRIMARY KEY,
  so_hieu TEXT NOT NULL REFERENCES van_ban(so_hieu) ON DELETE CASCADE,
  chuong TEXT,
  dieu TEXT NOT NULL,
  tieu_de TEXT NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS parent_dieu ON parent(so_hieu, dieu);

CREATE TABLE IF NOT EXISTS child (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER NOT NULL REFERENCES parent(id) ON DELETE CASCADE,
  khoan TEXT,
  embedding BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS child_parent ON child(parent_id);

-- rowid trùng với child.id. Giữ nguyên dấu vì "luật" và "luất" là hai từ khác nhau.
CREATE VIRTUAL TABLE IF NOT EXISTS child_fts USING fts5(goc, khong_dau, tokenize = 'unicode61 remove_diacritics 0');
`;

export function moDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file, { allowExtension: true });
  sqliteVec.load(db);
  db.enableLoadExtension(false);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

const cache = globalThis as unknown as { __db?: DatabaseSync };

/** Kết nối dùng chung cho web. Trả về null nếu chưa chạy "npm run ingest". */
export function dbChung(file: string): DatabaseSync | null {
  if (cache.__db) return cache.__db;
  if (!existsSync(file)) return null;
  return (cache.__db = moDb(file));
}

export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export const docMeta = (db: DatabaseSync, key: string) =>
  (db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined)?.value;

export const ghiMeta = (db: DatabaseSync, key: string, value: string) =>
  db.prepare("INSERT OR REPLACE INTO meta VALUES (?, ?)").run(key, value);

export type VanBanDaNap = Omit<VanBan, "taiVe" | "trang"> & { hash: string };

export function cacVanBan(db: DatabaseSync): VanBanDaNap[] {
  const rows = db
    .prepare(
      `SELECT so_hieu AS soHieu, ten, loai, ngay_ban_hanh AS ngayBanHanh, ngay_hieu_luc AS ngayHieuLuc,
              ngay_het_hieu_luc AS ngayHetHieuLuc, file, hash
       FROM van_ban ORDER BY ngay_hieu_luc, so_hieu`,
    )
    .all();
  return rows.map((r) => ({ ...r })) as unknown as VanBanDaNap[];
}

export function xoaVanBan(db: DatabaseSync, soHieu: string) {
  db.prepare(
    "DELETE FROM child_fts WHERE rowid IN (SELECT c.id FROM child c JOIN parent p ON p.id = c.parent_id WHERE p.so_hieu = ?)",
  ).run(soHieu);
  db.prepare("DELETE FROM van_ban WHERE so_hieu = ?").run(soHieu);
}

/** Chỉ sửa ngày tháng, không phải tính lại embedding. */
export function capNhatMetadata(db: DatabaseSync, v: VanBan) {
  db.prepare(
    "UPDATE van_ban SET loai = ?, ngay_ban_hanh = ?, ngay_hieu_luc = ?, ngay_het_hieu_luc = ?, file = ? WHERE so_hieu = ?",
  ).run(v.loai, v.ngayBanHanh, v.ngayHieuLuc, v.ngayHetHieuLuc, v.file, v.soHieu);
}

/** Văn bản cho embedding và BM25: thêm tên văn bản, tên điều để khoản đứng riêng vẫn rõ nghĩa. */
export const textTimKiem = (v: VanBan, p: Parent, i: number) =>
  `${v.ten} số ${v.soHieu}\n${p.dieu}. ${p.tieuDe}\n${p.children[i].text}`;

/** Ghi (hoặc ghi đè) một văn bản. vectors[i][j] là vector của child j thuộc parent i. */
export function luuVanBan(db: DatabaseSync, v: VanBan, hash: string, parents: Parent[], vectors: Float32Array[][]) {
  transaction(db, () => {
    xoaVanBan(db, v.soHieu);
    db.prepare("INSERT INTO van_ban VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
      v.soHieu, v.ten, v.loai, v.ngayBanHanh, v.ngayHieuLuc, v.ngayHetHieuLuc, v.file, hash,
    );
    const themParent = db.prepare("INSERT INTO parent (so_hieu, chuong, dieu, tieu_de, text) VALUES (?, ?, ?, ?, ?)");
    const themChild = db.prepare("INSERT INTO child (parent_id, khoan, embedding) VALUES (?, ?, ?)");
    const themFts = db.prepare("INSERT INTO child_fts (rowid, goc, khong_dau) VALUES (?, ?, ?)");

    parents.forEach((p, i) => {
      const parentId = themParent.run(v.soHieu, p.chuong, p.dieu, p.tieuDe, p.text).lastInsertRowid;
      p.children.forEach((c, j) => {
        const vec = vectors[i][j];
        const id = themChild.run(parentId, c.khoan, new Uint8Array(vec.buffer, vec.byteOffset, vec.byteLength)).lastInsertRowid;
        const text = textTimKiem(v, p, j);
        themFts.run(id, text, boDau(text));
      });
    });
  });
}
