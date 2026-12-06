import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // /ref/ の静的生成が混雑時に既定の60秒を超えて日次ビルドが落ちた（11/27・12/1・12/2）。
  // 12/1 に手動で一時的に入れた300秒を恒久化（2026-12-05 宣言済みの既定案）。
  staticPageGenerationTimeout: 300,
  // 静的生成のワーカー数を4に固定（既定は CPU 数−1＝11 workers で、混雑日にメモリを奪い合い
  // 300秒でも /ref/ が落ちた＝12/2。12/1 夜・12/2・12/3 に一時設定で成功した組み合わせ）。
  // 2026-12-06 宣言済みの既定案（12/5 宣言）で恒久化。
  experimental: {
    cpus: 4,
  },
};

export default nextConfig;
