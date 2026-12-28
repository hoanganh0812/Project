/** Lưu mọi thay đổi và đẩy lên GitHub. Không bao giờ ghi đè (không dùng --force). */
import { spawnSync } from "node:child_process";
import path from "node:path";

process.chdir(path.join(import.meta.dirname ?? ".", ".."));

const git = (...args) => spawnSync("git", args, { stdio: "inherit" }).status === 0;
const doc = (...args) => spawnSync("git", args, { encoding: "utf8" }).stdout?.trim() ?? "";
const dung = (s) => {
  console.error(`\n${s}`);
  process.exit(1);
};

if (!doc("--version")) dung("Chưa có Git. Tải ở https://git-scm.com/downloads rồi mở lại VS Code.");
if (!doc("remote", "get-url", "origin")) dung("Thư mục này chưa nối với GitHub.");

// Máy chưa khai tên cho Git thì lấy theo người tạo repo.
if (!doc("config", "user.email")) {
  const root = doc("rev-list", "--max-parents=0", "HEAD").split("\n")[0];
  git("config", "user.name", doc("log", "-1", "--format=%an", root));
  git("config", "user.email", doc("log", "-1", "--format=%ae", root));
}

git("add", "-A");
if (doc("status", "--porcelain")) {
  const tin = process.argv.slice(2).join(" ").trim() || `Cập nhật ${new Date().toLocaleString("vi-VN")}`;
  if (!git("commit", "-q", "-m", tin)) dung("Không lưu được thay đổi.");
  console.log(`Đã lưu: ${tin}`);
} else console.log("Không có thay đổi mới.");

const nhanh = doc("branch", "--show-current");
if (doc("ls-remote", "--heads", "origin", nhanh) && !git("pull", "--rebase", "origin", nhanh)) {
  git("rebase", "--abort");
  dung("Trên GitHub có thay đổi trùng chỗ với máy này. Chưa đẩy gì lên. Mở tab Source Control trong VS Code để xử lý.");
}
if (!git("push", "-u", "origin", nhanh)) dung("Chưa đẩy lên được. Nếu VS Code hỏi đăng nhập, chọn đúng tài khoản có quyền với repo này rồi chạy lại.");
console.log(`\nXong: ${doc("remote", "get-url", "origin").replace(/\.git$/, "")}`);
