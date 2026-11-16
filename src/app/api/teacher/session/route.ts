import { handleTeacherSession } from "@/server/http";

// ไม่ cache: คำขอ POST เสมอ (ใช้คุกกี้/ฐานข้อมูล)
export async function POST(request: Request) {
  return handleTeacherSession(request);
}
