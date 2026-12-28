# Tra cứu luật an ninh mạng

Hỏi đáp trên văn bản luật bằng RAG: câu trả lời có dẫn điều khoản, và chỉ dùng văn bản còn hiệu lực tại ngày áp dụng.

Tất cả chạy trên máy, không cần API key, không tốn tiền, câu hỏi không gửi đi đâu.

## Chạy lần đầu

Cài sẵn ba thứ:

- [Node.js](https://nodejs.org) bản LTS (22.13 trở lên)
- [Ollama](https://ollama.com/download), để chạy model AI trên máy
- [Git](https://git-scm.com/downloads)

Mở thư mục này bằng VS Code rồi **bấm F5**. Nó tự cài thư viện, tải model, nạp luật và mở trang web. Lần đầu phải tải khoảng 5 đến 9 GB nên khá lâu, các lần sau chỉ mất vài giây.

Không dùng VS Code thì chạy `node scripts/bat-dau.mjs`.

## Đẩy code lên GitHub

Trong VS Code bấm `Ctrl+Shift+B` (Mac: `Cmd+Shift+B`). Nó lưu mọi thay đổi rồi đẩy lên. Lần đầu VS Code sẽ mở trình duyệt để đăng nhập GitHub.

## Mở trên máy khác

Trong VS Code bấm `Ctrl+Shift+P`, chọn "Git: Clone", dán link repo này, rồi bấm F5.

## Thêm nghị định

Chạy `npm run tai-van-ban`: lệnh này tải những văn bản có link sẵn và in ra tên file cần tải tay. Bỏ file vào `data/goc` rồi bấm F5 lại.

**PDF scan** (mở ra không bôi đen được chữ) thì app không đọc được, phải dùng bản .docx hoặc OCR trước.

### Về file luật có sẵn

`data/goc/116-2025-QH15.txt` được OCR từ bản scan có dấu đỏ rồi hiệu đính, không phải bản điện tử chính thức. Số điều, khoản, điểm đã được kiểm tra liên tục và đủ. Nếu muốn chắc tuyệt đối thì tải bản .docx ở link `trang` trong `data/van-ban.json`, bỏ vào `data/goc`, đổi tên file ở mục `file` rồi chạy lại `npm run ingest`.

## Sơ đồ ứng với file nào

| Trong sơ đồ | File |
|---|---|
| Knowledge, Document | `data/goc/`, `src/lib/doc-file.ts` |
| Metadata (hiệu lực, ngày tháng) | `data/van-ban.json` |
| Chunking structure-aware, parent-child | `src/lib/chunking.ts` |
| Embedding model hỗ trợ tiếng Việt | `src/lib/embedding.ts` |
| Vector database, BM25, cosine similarity | `src/lib/vector-db.ts` |
| Metadata filter, retrieval, top K | `src/lib/retrieval.ts` |
| Prompt system | `src/lib/prompt-system.ts` |
| LLM | `src/lib/llm.ts`, `src/lib/ollama.ts` |
| App (API, Next.js) | `src/app/`, `src/components/` |
| Giai đoạn index | `scripts/ingest.ts` |
| Giai đoạn hỏi đáp | `src/lib/pipeline.ts` |

## Các lựa chọn chính

- **Chunking:** child là một khoản, dùng để tìm. Parent là cả điều, dùng để đưa vào prompt. Điều dài hơn 6000 ký tự được chia thành nhiều phần, cắt ở ranh giới khoản.
- **Embedding:** `bge-m3`, chạy bằng Ollama. Đổi model trong `.env.local` rồi chạy lại `ingest`, dữ liệu cũ tự được thay.
- **LLM:** `qwen3.5:4b`, hoặc `qwen3.5:9b` nếu máy có từ 16 GB RAM. Đổi bằng `LLM_MODEL` trong `.env.local`, không cần nạp lại dữ liệu. Model nhỏ hay diễn giải sai hơn model lớn, nên luôn đọc lại điều luật được dẫn.
- **Database:** một file SQLite, `data/luat.db`. FTS5 lo BM25, sqlite-vec lo cosine, `WHERE` lo hiệu lực. Không cần cài máy chủ riêng.
- **Trộn kết quả:** điểm BM25 và cosine khác thang đo nên không cộng thẳng được. App trộn theo thứ hạng (Reciprocal Rank Fusion).
- **Soát trích dẫn:** sau khi LLM trả lời, app kiểm tra mọi số căn cứ và số điều có thật trong nguồn không, sai thì cảnh báo. Bước này không bắt được trường hợp dẫn đúng điều nhưng diễn giải sai.

## Thêm hoặc sửa văn bản

Thêm một mục vào `data/van-ban.json`, bỏ file vào `data/goc` (.docx, .doc, .pdf có chữ, .txt), chạy `npm run ingest`. Chỉ văn bản mới hoặc đã đổi mới được tính lại.

`ngayHetHieuLuc` là ngày đầu tiên văn bản **không còn** hiệu lực, hoặc `null`. App tin hoàn toàn vào các ngày này, nên hãy đối chiếu với văn bản gốc.

Hai văn bản cố ý chưa đưa vào: Nghị định 53/2022/NĐ-CP và 85/2016/NĐ-CP. Các nghị định mới có nhắc tới chúng trong điều khoản chuyển tiếp, nhưng chưa thấy chỗ nào nêu rõ ngày hết hiệu lực. Muốn thêm thì phải tự xác định ngày này trước.

App chưa xử lý trường hợp một văn bản chỉ hết hiệu lực một phần, hoặc bị sửa đổi vài điều.

## Lệnh khác

```bash
npm run hoi -- "Hành vi nào bị nghiêm cấm?"                   # hỏi trong terminal
npm run hoi -- "Hành vi nào bị nghiêm cấm?" --ngay 2025-01-01 # theo luật tại ngày khác
npm test
npm run typecheck
```

Dòng `ExperimentalWarning: SQLite is an experimental feature` là thông báo của Node, bỏ qua được.
