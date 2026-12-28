"use client";

import { type FormEvent, useRef, useState } from "react";
import { ngayViet } from "@/lib/tieng-viet";
import type { Nguon, SuKien } from "@/lib/types";
import type { VanBanDaNap } from "@/lib/vector-db";
import { HieuLuc } from "./HieuLuc";
import { TraLoi } from "./TraLoi";

const GOI_Y = [
  "Những hành vi nào bị nghiêm cấm trên không gian mạng?",
  "Hệ thống thông tin được phân cấp độ như thế nào?",
  "Doanh nghiệp phải lưu trữ dữ liệu người dùng ở đâu?",
];

interface KetQua {
  cauHoi: string;
  ngay: string;
  nguon: Nguon[] | null;
  luuY: string[];
  traLoi: string;
  canhBao: string[];
  cheDo: "tra-loi" | "tra-cuu" | null;
  loi: string | null;
}

export function TraCuu({ vanBan, homNay }: { vanBan: VanBanDaNap[]; homNay: string }) {
  const [cauHoi, setCauHoi] = useState("");
  const [ngay, setNgay] = useState(homNay);
  const [kq, setKq] = useState<KetQua | null>(null);
  const [dangHoi, setDangHoi] = useState(false);
  const huy = useRef<AbortController | null>(null);

  async function gui(noiDung: string) {
    const hoi = noiDung.trim();
    if (!hoi) return;
    huy.current?.abort();
    const ctrl = (huy.current = new AbortController());
    setCauHoi(hoi);
    setDangHoi(true);
    setKq({ cauHoi: hoi, ngay, nguon: null, luuY: [], traLoi: "", canhBao: [], cheDo: null, loi: null });

    const nhan = (s: SuKien) =>
      setKq((k) => {
        if (!k || huy.current !== ctrl) return k;
        if (s.loai === "nguon") return { ...k, nguon: s.nguon, luuY: s.luuY };
        if (s.loai === "chu") return { ...k, traLoi: k.traLoi + s.text };
        if (s.loai === "xong") return { ...k, cheDo: s.cheDo, canhBao: s.canhBao };
        return { ...k, loi: s.thongBao };
      });

    try {
      const res = await fetch("/api/hoi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cauHoi: hoi, ngay }),
        signal: ctrl.signal,
      });
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let dem = "";
      for (;;) {
        const { done, value } = await reader.read();
        dem += value ?? "";
        const lines = dem.split("\n");
        dem = done ? "" : lines.pop()!;
        for (const line of lines) if (line.trim()) nhan(JSON.parse(line) as SuKien);
        if (done) break;
      }
    } catch {
      if (!ctrl.signal.aborted) nhan({ loai: "loi", thongBao: "Mất kết nối tới máy chủ. Kiểm tra npm run dev còn chạy không." });
    } finally {
      if (huy.current === ctrl) setDangHoi(false);
    }
  }

  function dung() {
    huy.current?.abort();
    setDangHoi(false);
  }

  function moNguon(so: number) {
    const el = document.getElementById(`can-cu-${so}`) as HTMLDetailsElement | null;
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ block: "start" });
    el.querySelector("summary")?.focus({ preventScroll: true });
  }

  return (
    <div className="trang">
      <aside>
        <HieuLuc vanBan={vanBan} ngay={ngay} homNay={homNay} doiNgay={setNgay} />
      </aside>

      <main>
        <h1>Tra cứu luật an ninh mạng</h1>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void gui(cauHoi); }}>
          <label htmlFor="cau-hoi">Câu hỏi</label>
          <textarea
            id="cau-hoi"
            rows={3}
            maxLength={1000}
            value={cauHoi}
            onChange={(e) => setCauHoi(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: đang gõ dở dấu tiếng Việt thì không gửi
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void gui(cauHoi);
              }
            }}
          />
          {dangHoi
            ? <button type="button" className="nut" onClick={dung}>Dừng</button>
            : <button type="submit" className="nut" disabled={!cauHoi.trim()}>Hỏi</button>}
        </form>

        {!kq && (
          <ul className="goi-y">
            {GOI_Y.map((g) => <li key={g}><button type="button" className="nut-chu" onClick={() => void gui(g)}>{g}</button></li>)}
          </ul>
        )}

        {kq && (
          <article aria-busy={dangHoi}>
            <h2>{kq.cauHoi}</h2>
            {kq.luuY.map((l) => <p key={l} className="bao">{l}</p>)}
            {kq.loi && <p className="bao" role="alert">{kq.loi}</p>}
            {dangHoi && !kq.nguon && <p className="cho">Đang tìm điều luật.</p>}
            {dangHoi && kq.nguon && !kq.traLoi && <p className="cho">Đang viết câu trả lời. Máy không có card đồ họa có thể mất vài phút, trong lúc chờ xem trước các điều luật bên dưới.</p>}

            {kq.traLoi && <div className="tra-loi"><TraLoi text={kq.traLoi} moNguon={moNguon} /></div>}
            {kq.canhBao.map((c) => <p key={c} className="bao">{c}</p>)}
            {kq.cheDo === "tra-cuu" && kq.nguon!.length > 0 && (
              <p className="cho">Đang tắt LLM nên chỉ hiện điều luật tìm được. Điền LLM_MODEL trong .env.local để có câu trả lời.</p>
            )}

            {kq.nguon && (kq.nguon.length === 0
              ? <p>Không có văn bản nào có hiệu lực tại ngày {ngayViet(kq.ngay)}. Chọn ngày khác.</p>
              : <section className="can-cu">
                  <h3>Căn cứ, theo văn bản có hiệu lực ngày {ngayViet(kq.ngay)}</h3>
                  {kq.nguon.map((n) => (
                    <details key={n.so} id={`can-cu-${n.so}`} open={kq.cheDo === "tra-cuu" && n.so === 1}>
                      <summary>
                        <b>{n.so}</b>
                        <span>
                          <strong>{n.dieu}. {n.tieuDe}</strong>
                          <small>{n.tenVanBan}, số {n.soHieu}</small>
                        </span>
                      </summary>
                      <div className="dieu-luat">
                        {n.dong.map((d, i) => <p key={i}>{d.khop ? <mark>{d.text}</mark> : d.text}</p>)}
                      </div>
                    </details>
                  ))}
                </section>)}
            <p className="chu-thich">Kết quả để tham khảo, không thay cho ý kiến tư vấn pháp lý. Đối chiếu văn bản gốc trước khi áp dụng.</p>
          </article>
        )}
      </main>
    </div>
  );
}
