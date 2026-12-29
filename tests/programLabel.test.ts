import { describe, it, expect } from "vitest";
import { programLabel } from "@/lib/programLabel";

const l = (name: string, topic: string, subCategory = "Courses") => programLabel({ name, topic, subCategory });

// Real program names from the live list.
describe("programLabel", () => {
  it("turns a code into words", () => {
    expect(l("PV-B1-M3-COP", "Pharmacovigilance Course by Dr Shaista")).toEqual({
      title: "Pharmacovigilance Course by Dr Shaista",
      facts: ["Certificate of Completion", "Module 3", "Batch 1"],
      code: "PV-B1-M3-COP",
    });
  });
  it("does not repeat a batch already in the title", () => {
    expect(l("PPC-B3-COE", "PPC B3 By Dr Mehwish").facts).toEqual(["Certificate of Excellence"]);
  });
  it("reads the many ways modules and webinars are written", () => {
    expect(l("DMC-COP- B1-M4", "Diabetes Management Course").facts).toEqual(["Certificate of Completion", "Module 4", "Batch 1"]);
    expect(l("COP - Module 2 PPC B2 (Dr Mehwish Kanwal)", "PPC By Dr Mehwish Kanwal").facts).toEqual(["Certificate of Completion", "Module 2", "Batch 2"]);
    expect(l("COP - Weinar 16(Dr. Roha Razzaque)", "Mastering ECG", "Webinars").facts).toEqual(["Certificate of Participation", "Webinar 16"]);
    expect(l("COE - W-11 (Dr Ghazal Webinar)", "ICU", "Webinars").facts).toEqual(["Certificate of Excellence", "Webinar 11"]);
  });
  it("uses the program name when the topic is only a certificate type", () => {
    expect(l("MED-Q League JSMU 2026", "Certificate of Achievement", "MED-Q")).toEqual({
      title: "MED-Q League JSMU 2026", facts: ["Certificate of Achievement"], code: "",
    });
  });
  it("cleans a topic that is itself a code", () => {
    expect(l("COP M2 (AMS Programme) ", "COP M2 (AMS Programme) ")).toMatchObject({ title: "AMS Programme", facts: ["Certificate of Completion", "Module 2"] });
    expect(l("COE- PMH", "COE-PMH").title).toBe("PMH");
  });
  it("names the Master title and never guesses unknown codes", () => {
    expect(l("PPC B3 - Master of Pharmacology", "PPC B3 - Dr Mehwish Kanwal").facts).toEqual(["Master title"]);
    expect(l("COR - W1 PZ SUB-TEAM LUMHS", "COR - W1 PZ SUB-TEAM LUMHS", "Sub Team").facts).toEqual([]);
  });
  it("reads the names automatic lists get", () => {
    expect(l("Pharmacovigilance - Module 3 - COP", "Pharmacovigilance")).toMatchObject({ title: "Pharmacovigilance", facts: ["Certificate of Completion", "Module 3"] });
  });
  it("says Participation for webinars and workshops, as their designs do", () => {
    expect(l("ECG Basics - COP", "ECG Basics", "Webinars").facts).toEqual(["Certificate of Participation"]);
    expect(l("ECG Basics - COP", "ECG Basics", "Workshops").facts).toEqual(["Certificate of Participation"]);
    expect(l("ECG Basics - COE", "ECG Basics", "Workshops").facts).toEqual(["Certificate of Excellence"]);
  });
  it("falls back to the name when there is no topic", () => {
    expect(l("Summer Camp", "")).toEqual({ title: "Summer Camp", facts: [], code: "" });
  });
});
