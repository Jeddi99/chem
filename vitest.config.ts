import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    // เทสต์ core "ลำดับยาว 2,100 action" ใช้ ~2-6 วินาทีตามโหลดเครื่อง — ค่าเริ่มต้น 5 วินาทีทำให้หลุดเป็นครั้งคราว
    testTimeout: 30000,
  },
});
