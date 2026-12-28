import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { chunking } from "../src/lib/chunking";
import { lamSach } from "../src/lib/doc-file";

const { parents, canhBao } = chunking(lamSach(readFileSync("data/goc/116-2025-QH15.txt", "utf8")));

test("Luật 116/2025/QH15 tách đủ 45 điều, 8 chương", () => {
  expect(canhBao).toEqual([]);
  expect([...new Set(parents.map((p) => p.dieu))]).toEqual(Array.from({ length: 45 }, (_, i) => `Điều ${i + 1}`));
  expect(new Set(parents.map((p) => p.chuong)).size).toBe(8);
});

test("Điều 43 có đủ 17 khoản, Điều 45 không dính phần chữ ký", () => {
  const khoan = parents.filter((p) => p.dieu === "Điều 43").flatMap((p) => p.children.map((c) => c.khoan));
  expect([...new Set(khoan)]).toEqual(Array.from({ length: 17 }, (_, i) => String(i + 1)));
  expect(parents.at(-1)!.text).not.toMatch(/Quốc hội nước|CHỦ TỊCH/);
});
