"use client";

import type { CSSProperties } from "react";
import { ngayViet } from "@/lib/tieng-viet";
import type { VanBanDaNap } from "@/lib/vector-db";

const NGAY_MS = 86_400_000;
const sangSo = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / NGAY_MS;
const sangIso = (n: number) => new Date(n * NGAY_MS).toISOString().slice(0, 10);

/** Trục thời gian: kéo ngày áp dụng để thấy văn bản nào có hiệu lực vào ngày đó. */
export function HieuLuc({ vanBan, ngay, homNay, doiNgay }: {
  vanBan: VanBanDaNap[];
  ngay: string;
  homNay: string;
  doiNgay: (ngay: string) => void;
}) {
  const dau = Math.min(...vanBan.map((v) => sangSo(v.ngayHieuLuc))) - 60;
  const cuoi = Math.max(sangSo(homNay), ...vanBan.map((v) => sangSo(v.ngayHieuLuc))) + 120;
  const viTri = (n: number) => ((Math.min(Math.max(n, dau), cuoi) - dau) / (cuoi - dau)) * 100;
  const con = vanBan.filter((v) => v.ngayHieuLuc <= ngay && (!v.ngayHetHieuLuc || v.ngayHetHieuLuc > ngay));

  return (
    <section className="hieu-luc" aria-label="Hiệu lực văn bản">
      <label className="chon-ngay">
        <span>Áp dụng luật tại ngày</span>
        <input type="date" value={ngay} onChange={(e) => e.target.value && doiNgay(e.target.value)} />
      </label>
      {ngay !== homNay && (
        <button type="button" className="nut-chu" onClick={() => doiNgay(homNay)}>Về hôm nay</button>
      )}
      <p className="dem">{con.length} trên {vanBan.length} văn bản có hiệu lực</p>

      <div className="truc" style={{ "--ngay": `${viTri(sangSo(ngay))}%` } as CSSProperties}>
        <input
          type="range"
          aria-label="Kéo để đổi ngày áp dụng"
          aria-valuetext={ngayViet(ngay)}
          min={dau}
          max={cuoi}
          value={sangSo(ngay)}
          onChange={(e) => doiNgay(sangIso(Number(e.target.value)))}
        />
        <ul>
          {vanBan.map((v) => {
            const tu = viTri(sangSo(v.ngayHieuLuc));
            const den = v.ngayHetHieuLuc ? viTri(sangSo(v.ngayHetHieuLuc)) : 100;
            const hieuLuc = con.includes(v);
            return (
              <li key={v.soHieu} data-con={hieuLuc}>
                <span className="so-hieu">{v.soHieu}</span>
                <span className="ten">{v.ten}</span>
                <span className="thanh" aria-hidden="true">
                  <i data-mo={!v.ngayHetHieuLuc} style={{ left: `${tu}%`, width: `${den - tu}%` }} />
                </span>
                <span className="an">
                  {hieuLuc ? "Có hiệu lực" : "Không có hiệu lực"}, từ {ngayViet(v.ngayHieuLuc)}
                  {v.ngayHetHieuLuc && ` đến trước ${ngayViet(v.ngayHetHieuLuc)}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
