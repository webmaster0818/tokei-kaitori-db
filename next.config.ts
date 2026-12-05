import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // /ref/ の静的生成が混雑時に既定の60秒を超えて日次ビルドが落ちた（11/27・12/1・12/2）。
  // 12/1 に手動で一時的に入れた300秒を恒久化（2026-12-05 宣言済みの既定案）。
  // experimental.cpus は別判断（ここでは入れない）。
  staticPageGenerationTimeout: 300,
};

export default nextConfig;
