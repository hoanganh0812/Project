import { TraCuu } from "@/components/TraCuu";
import { config } from "@/lib/config";
import { homNay } from "@/lib/tieng-viet";
import { cacVanBan, dbChung } from "@/lib/vector-db";

export const dynamic = "force-dynamic";

export default function Page() {
  const db = dbChung(config.dbPath);
  const vanBan = db ? cacVanBan(db) : [];

  if (vanBan.length === 0) {
    return (
      <main className="trong">
        <h1>Chưa có văn bản nào</h1>
        <p>Bỏ file luật vào thư mục data/goc, chạy lệnh dưới đây rồi tải lại trang.</p>
        <pre>npm run ingest</pre>
      </main>
    );
  }
  return <TraCuu vanBan={vanBan} homNay={homNay()} />;
}
