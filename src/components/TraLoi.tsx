import { Fragment, type ReactNode } from "react";

/** Hiện câu trả lời: đoạn văn, gạch đầu dòng, chữ đậm và số căn cứ [1] bấm được. */
export function TraLoi({ text, moNguon }: { text: string; moNguon: (so: number) => void }) {
  const khoi: ReactNode[] = [];
  let muc: string[] = [];
  const dongDanhSach = () => {
    if (muc.length === 0) return;
    khoi.push(<ul key={khoi.length}>{muc.map((m, i) => <li key={i}><Dong text={m} moNguon={moNguon} /></li>)}</ul>);
    muc = [];
  };

  for (const line of text.split("\n")) {
    const m = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (m) muc.push(m[1]);
    else {
      dongDanhSach();
      if (line.trim()) khoi.push(<p key={khoi.length}><Dong text={line} moNguon={moNguon} /></p>);
    }
  }
  dongDanhSach();
  return <>{khoi}</>;
}

function Dong({ text, moNguon }: { text: string; moNguon: (so: number) => void }) {
  return text.split(/(\[\d+\]|\*\*[^*]+\*\*)/).map((part, i) => {
    const so = /^\[(\d+)\]$/.exec(part)?.[1];
    if (so) {
      return (
        <button key={i} type="button" className="dan" onClick={() => moNguon(Number(so))} aria-label={`Xem căn cứ ${so}`}>
          {so}
        </button>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}
