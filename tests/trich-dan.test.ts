import { expect, test } from "vitest";
import { kiemTraTrichDan } from "../src/lib/prompt-system";
import type { Nguon } from "../src/lib/types";

const nguon = [{ so: 1, text: "Điều 7. Hành vi bị cấm\nTheo khoản 1 Điều 12 của Luật này." }] as Nguon[];

test("trích dẫn đúng thì không cảnh báo", () => {
  expect(kiemTraTrichDan("Theo khoản 1 Điều 7, bị cấm [1]. Xem thêm điều 12 [1].", nguon)).toEqual([]);
});

test("bắt số căn cứ và số điều không có thật", () => {
  const cb = kiemTraTrichDan("Theo Điều 1 thì bị cấm [3].", nguon);
  expect(cb).toHaveLength(2);
  expect(cb[1]).toContain("Điều 1 ");
});

test("bắt câu trả lời không dẫn nguồn, trừ khi nói không tìm thấy", () => {
  expect(kiemTraTrichDan("Bị cấm.", nguon)).toHaveLength(1);
  expect(kiemTraTrichDan("Không tìm thấy quy định phù hợp trong các văn bản đã nạp.", nguon)).toEqual([]);
});
