/** "Điều luật" -> "dieu luat" */
export const boDau = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

// Từ quá phổ biến, chỉ làm nhiễu điểm BM25
const TU_DUNG = new Set(
  "là và của có các những được bị cho với thì mà này đó khi nào gì sao như thế ra ở về theo trong tôi mình bạn không phải hay hoặc bao nhiêu ai".split(" "),
);
const TU_DUNG_KHONG_DAU = new Set([...TU_DUNG].map(boDau));

/**
 * Tạo câu truy vấn FTS5. Từ tiếng Việt thường gồm hai tiếng ("an ninh", "dữ liệu"),
 * nên ngoài từng tiếng còn tìm thêm cụm hai tiếng liền nhau để tăng điểm khi khớp cả cụm.
 * Người dùng gõ không dấu thì tìm ở cột không dấu.
 */
export function cauTruyVanFts(cauHoi: string): string | null {
  const q = cauHoi.normalize("NFC").toLowerCase();
  const coDau = boDau(q) !== q;
  const tuDung = coDau ? TU_DUNG : TU_DUNG_KHONG_DAU;

  const tieng = q.match(/[\p{L}\p{N}]+/gu) ?? [];
  const giuLai = (t: string) => !tuDung.has(t);
  const don = tieng.filter(giuLai);
  const cum = tieng.slice(1).flatMap((t, i) => (giuLai(tieng[i]) && giuLai(t) ? [`${tieng[i]} ${t}`] : []));

  const terms = [...new Set([...don, ...cum])].slice(0, 80);
  if (terms.length === 0) return null;
  return `${coDau ? "goc" : "khong_dau"} : (${terms.map((t) => `"${t}"`).join(" OR ")})`;
}

/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD */
export const homNay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

/** 2026-07-01 -> 01/07/2026 */
export const ngayViet = (iso: string) => iso.split("-").reverse().join("/");

/** Kiểm tra YYYY-MM-DD và ngày có thật (loại 2026-02-31) */
export function laNgay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}
