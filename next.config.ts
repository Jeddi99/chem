import type { NextConfig } from "next";

// หน้า /dev (จำลองครู/ผู้เล่นอื่นในโหมด mock) อยู่ในไฟล์ page.dev.tsx — เป็นหน้าเว็บเฉพาะนอก production
// ตอน `next build` NODE_ENV = "production" นามสกุล "dev.tsx" จึงไม่ถูกนับเป็นหน้า → ไม่ถูก build ไม่มี route /dev
const isProd = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  cacheComponents: true,
  devIndicators: false, // ป้าย "N" ของ next dev ไม่ติดภาพหน้าจอหลักฐาน
  partialPrefetching: true,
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
