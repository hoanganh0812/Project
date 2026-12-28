/** Nối các bước hỏi đáp: embedding câu hỏi -> retrieval -> prompt -> LLM -> soát trích dẫn. */
import type { DatabaseSync } from "node:sqlite";
import { config } from "./config";
import { embedding, embeddingId } from "./embedding";
import { coLlm, goiLlm } from "./llm";
import { chonCanCu, kiemTraTrichDan, PROMPT_SYSTEM, promptCauHoi } from "./prompt-system";
import { luuYHieuLuc, timKiem } from "./retrieval";
import type { SuKien } from "./types";
import { docMeta } from "./vector-db";

export async function* hoi(db: DatabaseSync, cauHoi: string, ngay: string, signal?: AbortSignal): AsyncGenerator<SuKien> {
  const daNap = docMeta(db, "embedding");
  if (daNap !== embeddingId()) {
    yield { loai: "loi", thongBao: `Dữ liệu được nạp bằng ${daNap ?? "model khác"} nhưng cấu hình đang là ${embeddingId()}. Chạy lại: npm run ingest` };
    return;
  }

  const [vector] = await embedding([cauHoi]);
  const nguon = chonCanCu(timKiem(db, { cauHoi, vector, ngay, topK: config.topK }));
  yield { loai: "nguon", nguon, luuY: luuYHieuLuc(db, cauHoi, ngay) };

  if (!coLlm() || nguon.length === 0) {
    yield { loai: "xong", cheDo: "tra-cuu", canhBao: [] };
    return;
  }

  let traLoi = "";
  for await (const text of goiLlm(PROMPT_SYSTEM, promptCauHoi(cauHoi, ngay, nguon), signal)) {
    traLoi += text;
    yield { loai: "chu", text };
  }
  if (!traLoi.trim()) {
    yield { loai: "loi", thongBao: "LLM trả về câu trả lời rỗng. Hỏi lại, hoặc đổi LLM_MODEL." };
    return;
  }
  yield { loai: "xong", cheDo: "tra-loi", canhBao: kiemTraTrichDan(traLoi, nguon) };
}
