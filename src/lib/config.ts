import { existsSync } from "node:fs";
import path from "node:path";

// Next tự nạp .env.local; các script chạy bằng tsx thì nạp ở đây.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const root = process.cwd();

export const config = {
  manifest: path.join(root, "data", "van-ban.json"),
  sourceDir: path.join(root, "data", "goc"),
  dbPath: process.env.DB_PATH?.trim() || path.join(root, "data", "luat.db"),

  ollamaUrl: process.env.OLLAMA_URL?.trim() || "http://127.0.0.1:11434",
  /** Viết "LLM_MODEL=" (để trống) thì app chỉ tra cứu, không viết câu trả lời. */
  llmModel: (process.env.LLM_MODEL ?? "qwen3.5:4b").trim(),
  embeddingModel: process.env.EMBEDDING_MODEL?.trim() || "bge-m3",

  /** Số token tối đa cho cả prompt lẫn câu trả lời. Càng lớn càng tốn RAM. */
  numCtx: Number(process.env.NUM_CTX) || 12288,
  topK: Number(process.env.TOP_K) || 5,
};
