/** Kết nối tới Ollama, chương trình chạy model AI ngay trên máy. */
import http from "node:http";
import https from "node:https";
import { config } from "./config";

/**
 * Dùng node:http thay cho fetch: máy không có card đồ họa có thể đọc prompt lâu hơn
 * 5 phút, mà fetch của Node tự ngắt sau 5 phút nếu chưa có phản hồi.
 */
export function goiOllama(duongDan: string, body: object, signal?: AbortSignal): Promise<http.IncomingMessage> {
  const url = new URL(duongDan, config.ollamaUrl);
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).request(
      url,
      { method: "POST", headers: { "Content-Type": "application/json" }, signal },
      (res) => {
        if (res.statusCode === 200) return resolve(res);
        docHet(res).then((text) => reject(loiTuOllama(text, res.statusCode)), reject);
      },
    );
    req.on("error", (e: NodeJS.ErrnoException) =>
      reject(
        e.code === "ECONNREFUSED"
          ? new Error(`Ollama chưa chạy ở ${config.ollamaUrl}. Mở ứng dụng Ollama lên rồi thử lại. Chưa có thì tải ở https://ollama.com/download`)
          : e,
      ),
    );
    req.end(JSON.stringify(body));
  });
}

export async function docHet(res: http.IncomingMessage): Promise<string> {
  res.setEncoding("utf8");
  let text = "";
  for await (const chunk of res) text += chunk;
  return text;
}

function loiTuOllama(text: string, status?: number): Error {
  let thongBao = text;
  try {
    thongBao = (JSON.parse(text) as { error?: string }).error ?? text;
  } catch {
    // không phải JSON thì giữ nguyên
  }
  const model = /model ["']?([^"'\s]+)["']? not found/.exec(thongBao)?.[1];
  return new Error(model ? `Chưa tải model ${model}. Chạy: ollama pull ${model}` : `Ollama báo lỗi ${status}: ${thongBao}`);
}
