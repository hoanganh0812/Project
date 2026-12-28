/**
 * EMBEDDING MODEL: bge-m3 (đa ngôn ngữ, có tiếng Việt, 1024 chiều), chạy bằng Ollama
 *
 * Lúc nạp dữ liệu và lúc hỏi phải dùng cùng một model.
 */
import { config } from "./config";
import { docHet, goiOllama } from "./ollama";

/** Tên model lưu kèm database, để phát hiện khi đổi model mà chưa nạp lại. */
export const embeddingId = () => `ollama:${config.embeddingModel}`;

export async function embedding(texts: string[]): Promise<Float32Array[]> {
  // truncate: false để báo lỗi thay vì âm thầm cắt bớt điều luật
  const res = await goiOllama("/api/embed", { model: config.embeddingModel, input: texts, truncate: false });
  const { embeddings } = JSON.parse(await docHet(res)) as { embeddings: number[][] };
  if (embeddings.length !== texts.length) throw new Error("Ollama trả về thiếu vector.");
  return embeddings.map((v) => Float32Array.from(v));
}
