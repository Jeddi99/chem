import { Suspense } from "react";
import { StudentApp } from "@/student/StudentApp";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <StudentApp />
    </Suspense>
  );
}
