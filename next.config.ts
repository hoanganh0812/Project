import type { NextConfig } from "next";

const config: NextConfig = {
  // Gói này có file nhị phân, phải để Node tự nạp chứ không đóng gói vào bundle.
  serverExternalPackages: ["sqlite-vec"],
  // Không cho Next tự sinh file AGENTS.md vào repo
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
