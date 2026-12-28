import { expect, test } from "vitest";
import { chunking } from "../src/lib/chunking";
import { lamSach, noiDongPdf } from "../src/lib/doc-file";
import { LUAT_MAU } from "./mau";

const { parents, canhBao } = chunking(lamSach(LUAT_MAU));
const dieu = (d: string) => parents.find((p) => p.dieu === d)!;

test("mỗi điều là một parent, không nhầm điều được trích lại", () => {
  expect(parents.map((p) => p.dieu)).toEqual(["Điều 1", "Điều 2", "Điều 3", "Điều 4"]);
  expect(canhBao).toEqual([]);
  expect(dieu("Điều 3").text).toContain("Đoạn được trích lại");
});

test("giữ chương, mục, kể cả tên chương dài hai dòng", () => {
  expect(dieu("Điều 1").chuong).toBe("Chương I. NHỮNG QUY ĐỊNH CHUNG");
  expect(dieu("Điều 3").chuong).toBe("Chương II. CHĂM SÓC MÈO VÀ BẢO QUẢN SÁCH > Mục 1. THỨC ĂN");
});

test("mỗi khoản là một child, điểm nằm trong khoản", () => {
  expect(dieu("Điều 2").children.map((c) => c.khoan)).toEqual([null, "1", "2"]);
  expect(dieu("Điều 2").children[2].text).toContain("đ) Thủ thư đêm.");
  expect(dieu("Điều 3").children.map((c) => c.khoan)).toEqual(["1", "2", "3"]);
});

test("bỏ khối chữ ký", () => {
  expect(dieu("Điều 4").text).not.toContain("CHỦ TỊCH");
  expect(dieu("Điều 4").text).not.toContain("Nguyễn Văn Mẫu");
});

test("báo khi thiếu điều", () => {
  expect(chunking(["Điều 1. A", "x", "Điều 3. B", "y"]).canhBao).toEqual(["Không thấy Điều 2"]);
});

test("điều và khoản quá dài được chia nhỏ mà không mất chữ", () => {
  const khoan = Array.from({ length: 30 }, (_, i) => `${i + 1}. Khoản số ${i + 1} ${"nội dung ".repeat(40)}hết${i + 1}.`);
  const diem = [..."abcdeghiklmn"].map((c) => `${c}) Điểm ${c} ${"chi tiết ".repeat(30)}xong-${c};`);
  const kq = chunking(["Điều 1. Dài", ...khoan, "Điều 2. Nhiều điểm", "1. Câu dẫn gồm:", ...diem]).parents;

  const phan = kq.filter((p) => p.dieu === "Điều 1");
  expect(phan.length).toBeGreaterThan(1);
  for (const p of phan) expect(p.text.length).toBeLessThan(6500);
  expect(phan.flatMap((p) => p.children.map((c) => c.khoan))).toEqual(khoan.map((_, i) => String(i + 1)));

  const con = kq.at(-1)!.children;
  expect(con.length).toBeGreaterThan(1);
  for (const c of con) expect(c.text.startsWith("1. Câu dẫn gồm:\n")).toBe(true);
  for (const c of "abcdeghiklmn") expect(con.some((x) => x.text.includes(`xong-${c};`))).toBe(true);
});

test("phụ lục là parent riêng", () => {
  const kq = chunking(["Điều 1. A", "x", "Nơi nhận:", "- Lưu: VT", "PHỤ LỤC I", "BIỂU MẪU", "Dòng một"]).parents;
  expect(kq.map((p) => [p.dieu, p.tieuDe])).toEqual([["Điều 1", "A"], ["Phụ lục I", "BIỂU MẪU"]]);
  expect(kq[0].text).not.toContain("Lưu: VT");
});

test("PDF: nối dòng bị ngắt, bỏ số trang và đầu trang Công báo", () => {
  expect(
    noiDongPdf([
      "12", "CÔNG BÁO/Số 499/Ngày 04-09-2026", "Điều 5. Trách nhiệm của", "chủ quản hệ thống", "Chủ quản có trách",
      "nhiệm sau đây:", "1. Bảo vệ hệ", "thống;", "2. Báo cáo.",
    ]),
  ).toEqual(["Điều 5. Trách nhiệm của chủ quản hệ thống", "Chủ quản có trách nhiệm sau đây:", "1. Bảo vệ hệ thống;", "2. Báo cáo."]);
});
