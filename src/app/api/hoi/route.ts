import { config } from "@/lib/config";
import { hoi } from "@/lib/pipeline";
import { homNay, laNgay } from "@/lib/tieng-viet";
import type { SuKien } from "@/lib/types";
import { dbChung } from "@/lib/vector-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { cauHoi, ngay? } -> mỗi dòng một JSON kiểu SuKien */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { cauHoi?: unknown; ngay?: unknown } | null;
  const cauHoi = typeof body?.cauHoi === "string" ? body.cauHoi.trim() : "";
  const ngay = body?.ngay ?? homNay();

  if (!cauHoi || cauHoi.length > 1000) return loi(400, "Câu hỏi phải có từ 1 đến 1000 ký tự.");
  if (!laNgay(ngay)) return loi(400, "Ngày áp dụng không hợp lệ.");
  const db = dbChung(config.dbPath);
  if (!db) return loi(503, "Chưa có dữ liệu. Chạy: npm run ingest");

  const huy = new AbortController();
  req.signal.addEventListener("abort", () => huy.abort());
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const gui = (s: SuKien) => controller.enqueue(encoder.encode(`${JSON.stringify(s)}\n`));
      try {
        for await (const s of hoi(db, cauHoi, ngay, huy.signal)) gui(s);
      } catch (e) {
        if (huy.signal.aborted) return;
        console.error(e);
        gui({ loai: "loi", thongBao: `Không trả lời được: ${e instanceof Error ? e.message : e}` });
      }
      if (!huy.signal.aborted) controller.close();
    },
    cancel: () => huy.abort(),
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const loi = (status: number, thongBao: string) => Response.json({ loai: "loi", thongBao } satisfies SuKien, { status });
