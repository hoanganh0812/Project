import { config } from "./config";
import { goiOllama } from "./ollama";

export const coLlm = () => config.llmModel !== "";

interface Dong {
  message?: { content?: string };
  done?: boolean;
  done_reason?: string;
  error?: string;
}

/** Gọi LLM trong Ollama, trả về từng mẩu chữ khi model viết ra. */
export async function* goiLlm(system: string, user: string, signal?: AbortSignal): AsyncGenerator<string> {
  const res = await goiOllama(
    "/api/chat",
    {
      model: config.llmModel,
      stream: true,
      think: false, // tắt phần suy nghĩ nháp, để máy yếu trả lời nhanh hơn
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      // Phải đặt num_ctx: mức mặc định có thể nhỏ, khi đó Ollama cắt bớt điều luật mà không báo.
      options: { num_ctx: config.numCtx, temperature: 0.1 },
    },
    signal,
  );

  res.setEncoding("utf8");
  let dem = "";
  for await (const chunk of res) {
    dem += chunk;
    const lines = dem.split("\n");
    dem = lines.pop()!;
    for (const line of lines) {
      if (!line.trim()) continue;
      const d = JSON.parse(line) as Dong;
      if (d.error) throw new Error(`Ollama báo lỗi: ${d.error}`);
      if (d.message?.content) yield d.message.content;
      if (d.done && d.done_reason === "length") throw new Error("Câu trả lời bị cắt giữa chừng. Tăng NUM_CTX hoặc giảm TOP_K trong .env.local.");
    }
  }
}
