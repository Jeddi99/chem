import type { Metadata } from "next";
import { LoginApp } from "@/teacher/login/LoginApp";

export const metadata: Metadata = {
  title: "หน้าครู — ChemCraft Lab",
  robots: { index: false, follow: false },
};

export default function TeacherHome() {
  return <LoginApp />;
}
