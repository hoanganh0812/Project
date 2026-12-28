/** Một dòng trong data/van-ban.json. Ngày viết dạng YYYY-MM-DD. */
export interface VanBan {
  soHieu: string;
  ten: string;
  loai: string;
  ngayBanHanh: string;
  ngayHieuLuc: string;
  /** Ngày đầu tiên văn bản KHÔNG còn hiệu lực; null nếu còn hiệu lực. */
  ngayHetHieuLuc: string | null;
  /** Tên file trong data/goc */
  file: string;
  /** Link tải thẳng file, dùng cho "npm run tai-van-ban" */
  taiVe?: string;
  /** Trang có nút tải, khi không có link tải thẳng */
  trang?: string;
}

/** Child: mẩu nhỏ (thường là một khoản), dùng để tìm kiếm. */
export interface Child {
  khoan: string | null;
  text: string;
}

/** Parent: cả điều luật, dùng để đưa vào prompt. */
export interface Parent {
  chuong: string | null;
  /** "Điều 7" hoặc "Phụ lục I" */
  dieu: string;
  tieuDe: string;
  text: string;
  children: Child[];
}

/** Điều luật tìm được, trả về cho giao diện và cho LLM. */
export interface Nguon {
  so: number;
  soHieu: string;
  tenVanBan: string;
  chuong: string | null;
  dieu: string;
  tieuDe: string;
  text: string;
  /** Các dòng của điều luật; khop = true nếu thuộc khoản khớp câu hỏi */
  dong: { text: string; khop: boolean }[];
}

/** Từng dòng JSON mà /api/hoi gửi về. */
export type SuKien =
  | { loai: "nguon"; nguon: Nguon[]; luuY: string[] }
  | { loai: "chu"; text: string }
  | { loai: "xong"; cheDo: "tra-loi" | "tra-cuu"; canhBao: string[] }
  | { loai: "loi"; thongBao: string };
