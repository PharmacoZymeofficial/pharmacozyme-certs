import { SAMPLE_VALUES, type AutoKind, type IssueRequest } from "@/lib/auto/types";

/** Made-up details for a sample. "long" shows whether the longest texts still fit. */
export function sampleRequest(kind: AutoKind, size: "short" | "long"): IssueRequest {
  const long = size === "long";
  return {
    kind, courseId: "sample", personId: "sample", signerId: "sample", email: "sample@example.com", allowResend: false,
    studentName: long ? "Syeda Fatima Noor Ul Ain Yousafzai" : "Ayesha Khan",
    programTitle: long ? SAMPLE_VALUES["Program Title"] : "Pharmacovigilance",
    masterTitle: long ? SAMPLE_VALUES["Master Title"] : "Master of Pharmacovigilance",
    module: { id: "sample", number: long ? Number(SAMPLE_VALUES["Module Number"]) : 3, title: long ? SAMPLE_VALUES["Module Title"] : "Signal Detection" },
    quizPlace: long ? SAMPLE_VALUES["Quiz Place"] : "1st place", batch: long ? "Batch 12 of 2026" : "Batch 3 of 2026",
  };
}
