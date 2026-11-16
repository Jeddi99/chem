import type { Metadata } from "next";
import { Suspense } from "react";
import { ResultsApp } from "@/teacher/results/ResultsApp";

export const metadata: Metadata = { title: "ผลวิจัย · ChemCraft Lab" };

export default function TeacherResults() {
  return (
    <Suspense fallback={null}>
      <ResultsApp />
    </Suspense>
  );
}
