import type { NextConfig } from "next";

// หน้า /dev (จำลองครู/ผู้เล่นอื่นในโหมด mock) อยู่ในไฟล์ page.dev.tsx — เป็นหน้าเว็บเฉพาะนอก production
// ตอน `next build` NODE_ENV = "production" นามสกุล "dev.tsx" จึงไม่ถูกนับเป็นหน้า → ไม่ถูก build ไม่มี route /dev
const isProd = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  cacheComponents: true,
  devIndicators: false, // ป้าย "N" ของ next dev ไม่ติดภาพหน้าจอหลักฐาน
  partialPrefetching: true,
  // ธง Molecular X-Ray: ฝังค่าตอน build เสมอ (ไม่ตั้ง = "") เพื่อให้ bundler ย่อ `FEATURE_FLAGS.xray` เป็นค่าคงที่แล้วตัดโค้ด X-Ray ออกเมื่อปิด — ดู src/content/feature-flags.ts
  // ค่า ENV ของ Supabase ฝั่ง client: ตัดช่องว่างรอบค่าตอน build แล้ว (ไม่ตั้ง/ว่าง = "" → โหมด mock) เพื่อให้เงื่อนไขใน store/index.ts เป็นค่าคงที่ที่ bundler ตัดกิ่งได้
  env: {
    NEXT_PUBLIC_FEATURE_XRAY: process.env.NEXT_PUBLIC_FEATURE_XRAY ?? "",
    NEXT_PUBLIC_SUPABASE_URL: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim(),
  },
  pageExtensions: isProd ? ["tsx", "ts", "jsx", "js"] : ["tsx", "ts", "jsx", "js", "dev.tsx"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
