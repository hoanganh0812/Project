import { readFile } from "node:fs/promises";
import path from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import WordExtractor from "word-extractor";

/** Đọc .docx, .doc, .pdf, .txt thành danh sách đoạn văn (mỗi phần tử một đoạn). */
export async function docFile(file: string): Promise<string[]> {
  const ext = path.extname(file).toLowerCase();

  if (ext === ".docx" || ext === ".doc") {
    const doc = await new WordExtractor().extract(file);
    return lamSach(doc.getBody());
  }

  if (ext === ".pdf") {
    const pdf = await getDocumentProxy(new Uint8Array(await readFile(file)));
    const { text } = await extractText(pdf, { mergePages: false });
    const lines = lamSach(text.join("\n"));
    if (lines.join("").length < 200) {
      throw new Error("PDF này là ảnh scan, không có chữ để đọc. Hãy dùng bản .docx hoặc OCR trước.");
    }
    return noiDongPdf(lines);
  }

  if (ext === ".txt" || ext === ".md") return lamSach(await readFile(file, "utf8"));

  throw new Error(`Chưa hỗ trợ định dạng ${ext}. Dùng .docx, .doc, .pdf hoặc .txt.`);
}

/** Chuẩn hoá Unicode về NFC (rất quan trọng với tiếng Việt), bỏ khoảng trắng thừa và dòng trống. */
export function lamSach(text: string): string[] {
  return text
    .normalize("NFC")
    .split(/\r\n|[\r\n\v\f\u2028]/)
    .map((line) => line.replace(/[\s\u00a0\u200b]+/g, " ").trim())
    .filter(Boolean);
}

const DAU_MUC = /^(Chương [IVXLC\d]+|Mục \d+|Điều \d+[a-zđ]?\s*[.:]|\d{1,3}\.\s*(?!\d)\S|[a-zđ]\)|[-–+•] |PHỤ LỤC|Nơi nhận|TM\. )/u;

/** PDF ngắt dòng theo khổ giấy, nên phải nối các dòng bị ngắt lại thành đoạn. */
export function noiDongPdf(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    // Số trang và dòng đầu trang của Công báo
    if (/^\d+$/.test(line) || /^(\d+ )?CÔNG BÁO\/Số/.test(line)) continue;

    const prev = out.at(-1);
    const hetDoan =
      prev === undefined ||
      DAU_MUC.test(line) ||
      /[.;:]$/.test(prev) ||
      // Sau tên điều, dòng viết hoa đầu là nội dung; dòng viết thường là phần còn lại của tên điều
      (/^Điều \d+/u.test(prev) && /^\p{Lu}/u.test(line));

    if (hetDoan) out.push(line);
    else out[out.length - 1] = `${prev} ${line}`;
  }
  return out;
}
