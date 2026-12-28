/**
 * CHUNKING: structure-aware + parent-child
 *
 * Tách theo cấu trúc văn bản luật Chương > Mục > Điều > Khoản > Điểm:
 *   parent = một điều (điều quá dài thì chia thành nhiều phần, cắt ở ranh giới khoản)
 *   child  = một khoản (khoản quá dài thì chia theo điểm, lặp lại câu dẫn của khoản)
 */
import type { Child, Parent } from "./types";

const CHILD_MAX = 1200; // ký tự
const PARENT_MAX = 6000;

const RE_CHUONG = /^Chương\s+([IVXLC]+|\d+)\s*[.:]?\s*(.*)$/iu;
const RE_MUC = /^Mục\s+(\d+)\s*[.:]?\s*(.*)$/iu;
const RE_DIEU = /^Điều\s+(\d+)([a-zđ]?)\s*[.:]\s*(.*)$/u;
const RE_KHOAN = /^(\d{1,3})\.\s*(?!\d)(\S.*)$/u;
const RE_PHU_LUC = /^PHỤ LỤC(?:\s+([IVXLC]+|\d+))?(?=$|[\s.:])\s*[.:]?\s*(.*)$/u;
const RE_CHU_KY = /^(Nơi nhận|TM\. |KT\. |TUQ\. |CHỦ TỊCH QUỐC HỘI|(?:Bộ luật|Luật|Nghị quyết) này (?:đã )?được Quốc hội |_{5,}|-{5,})/u;

const vietHoa = (s: string) => s === s.toUpperCase();

interface Dieu {
  chuong: string | null;
  dieu: string;
  tieuDe: string;
  lines: string[];
}

export interface KetQuaChunking {
  parents: Parent[];
  canhBao: string[];
}

export function chunking(paragraphs: string[]): KetQuaChunking {
  const { cacDieu, canhBao } = tachDieu(paragraphs);
  return { parents: cacDieu.flatMap(taoParent), canhBao };
}

function tachDieu(paragraphs: string[]) {
  const cacDieu: Dieu[] = [];
  const canhBao: string[] = [];
  let chuong = "";
  let muc = "";
  let soCuoi = 0;
  let hienTai: Dieu | null = null;
  /** Đang chờ tên: tên chương, mục và phụ lục thường nằm ở dòng kế tiếp */
  let choTen: "chuong" | "muc" | "phuluc" | null = null;
  let trongPhuLuc = false;

  for (const line of paragraphs) {
    let m = RE_PHU_LUC.exec(line);
    if (m && cacDieu.length > 0) {
      hienTai = { chuong: null, dieu: m[1] ? `Phụ lục ${m[1]}` : "Phụ lục", tieuDe: m[2], lines: [] };
      cacDieu.push(hienTai);
      trongPhuLuc = true;
      choTen = m[2] ? null : "phuluc";
      continue;
    }

    if (!trongPhuLuc) {
      m = RE_CHUONG.exec(line);
      if (m && vietHoa(m[2])) {
        chuong = `Chương ${m[1].toUpperCase()}${m[2] ? `. ${m[2]}` : ""}`;
        muc = "";
        hienTai = null;
        choTen = "chuong";
        continue;
      }

      m = RE_MUC.exec(line);
      if (m && vietHoa(m[2])) {
        muc = `Mục ${m[1]}${m[2] ? `. ${m[2]}` : ""}`;
        hienTai = null;
        choTen = "muc";
        continue;
      }

      // Chỉ nhận là điều mới khi số thứ tự nối tiếp, để không nhầm với
      // "Điều 5. ..." được trích lại trong phần sửa đổi luật khác.
      m = RE_DIEU.exec(line);
      if (m) {
        const so = Number(m[1]);
        const noiTiep = soCuoi === 0 || (so > soCuoi && so <= soCuoi + 3) || (so === soCuoi && m[2] !== "");
        if (noiTiep) {
          if (so > soCuoi + 1) canhBao.push(`Không thấy Điều ${soCuoi + 1}${so > soCuoi + 2 ? ` đến Điều ${so - 1}` : ""}`);
          soCuoi = so;
          hienTai = { chuong: [chuong, muc].filter(Boolean).join(" > ") || null, dieu: `Điều ${so}${m[2]}`, tieuDe: m[3], lines: [] };
          cacDieu.push(hienTai);
          choTen = null;
          continue;
        }
      }

      if (hienTai && RE_CHU_KY.test(line)) {
        hienTai = null;
        choTen = null;
        continue;
      }
    }

    if (choTen === "chuong") {
      if (vietHoa(line)) chuong += (chuong.includes(". ") ? " " : ". ") + line;
    } else if (choTen === "muc") {
      if (vietHoa(line)) muc += (muc.includes(". ") ? " " : ". ") + line;
    } else if (choTen === "phuluc" && hienTai) {
      hienTai.tieuDe = line;
      choTen = null;
    } else if (hienTai) {
      hienTai.lines.push(line);
    }
    // Các dòng trước Điều 1 (quốc hiệu, căn cứ) và khối chữ ký được bỏ qua.
  }

  if (cacDieu.length === 0) canhBao.push("Không nhận ra điều nào. Kiểm tra lại nội dung file.");
  return { cacDieu, canhBao };
}

interface Khoan {
  khoan: string | null;
  lines: string[];
}

/** Gom các dòng của một điều theo khoản. Dòng trước khoản 1 có khoan = null. */
export function tachKhoan(lines: string[]): Khoan[] {
  const out: Khoan[] = [];
  let so = 0;
  for (const line of lines) {
    const m = RE_KHOAN.exec(line);
    const n = m ? Number(m[1]) : 0;
    if (m && n > so && n <= so + (so === 0 ? 1 : 2)) {
      so = n;
      out.push({ khoan: m[1], lines: [line] });
    } else if (out.length > 0) {
      out[out.length - 1].lines.push(line);
    } else {
      out.push({ khoan: null, lines: [line] });
    }
  }
  return out;
}

function taoParent(d: Dieu): Parent[] {
  const heading = [d.dieu, d.tieuDe].filter(Boolean).join(". ");
  let khoans = d.dieu.startsWith("Phụ lục") ? [{ khoan: null, lines: d.lines }] : tachKhoan(d.lines);

  // Không có khoản: chia theo đoạn văn
  if (khoans.every((k) => k.khoan === null)) {
    khoans = gom(d.lines, CHILD_MAX).map((lines) => ({ khoan: null, lines }));
  }
  if (khoans.length === 0) khoans = [{ khoan: null, lines: [] }];

  const phan: Khoan[][] = [[]];
  let dai = 0;
  for (const k of khoans) {
    const len = k.lines.join("\n").length;
    if (dai > 0 && dai + len > PARENT_MAX) {
      phan.push([]);
      dai = 0;
    }
    phan.at(-1)!.push(k);
    dai += len;
  }

  return phan.map((ks) => ({
    chuong: d.chuong,
    dieu: d.dieu,
    tieuDe: d.tieuDe,
    text: [heading, ...ks.flatMap((k) => k.lines)].join("\n"),
    children: ks.flatMap((k) => taoChild(k, heading)),
  }));
}

function taoChild(k: Khoan, heading: string): Child[] {
  const text = k.lines.join("\n");
  if (!text) return [{ khoan: null, text: heading }];
  if (text.length <= CHILD_MAX) return [{ khoan: k.khoan, text }];

  if (k.khoan === null) return gom(k.lines, CHILD_MAX).map((ls) => ({ khoan: null, text: ls.join("\n") }));

  // Khoản dài: mỗi mẩu gồm câu dẫn của khoản và vài điểm
  const [dan, ...diem] = k.lines;
  if (diem.length === 0 || dan.length > CHILD_MAX / 2) {
    return gom(k.lines, CHILD_MAX).map((ls) => ({ khoan: k.khoan, text: ls.join("\n") }));
  }
  return gom(diem, CHILD_MAX - dan.length).map((ls) => ({ khoan: k.khoan, text: [dan, ...ls].join("\n") }));
}

/** Gom các dòng thành nhóm không quá max ký tự; dòng dài hơn max thì cắt theo câu. */
function gom(lines: string[], max: number): string[][] {
  const nho = lines.flatMap((line) => {
    if (line.length <= max) return [line];
    const parts: string[] = [];
    for (const cau of line.split(/(?<=[.;])\s+/u)) {
      const prev = parts.at(-1);
      if (prev !== undefined && prev.length + cau.length < max) parts[parts.length - 1] = `${prev} ${cau}`;
      else parts.push(cau);
    }
    return parts;
  });

  const out: string[][] = [];
  let dai = 0;
  for (const line of nho) {
    if (out.length === 0 || dai + line.length > max) {
      out.push([]);
      dai = 0;
    }
    out.at(-1)!.push(line);
    dai += line.length;
  }
  return out;
}
