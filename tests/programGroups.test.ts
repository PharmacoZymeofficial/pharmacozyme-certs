import { describe, it, expect } from "vitest";
import { groupPrograms, type PublicDatabase } from "@/lib/programGroups";

const db = (id: string, name: string, subCategory: string, createdAt: string, topic = ""): PublicDatabase => ({
  id, name, subCategory, topic, category: "General", description: "", participantCount: 10, createdAt,
});

const list = [
  db("a", "PPC B3 COP", "PPC Batch 3", "2026-11-20", "COP"),
  db("b", "PPC B3 COE", "PPC Batch 3", "2026-11-01", "COE"),
  db("c", "Clinical Webinar", "", "2026-10-01"),
  db("d", "Ammar Workshop", "Workshops", "2026-09-01"),
];

describe("groupPrograms", () => {
  it("features the newest program when there is no filter", () => {
    const r = groupPrograms(list, "");
    expect(r.featured?.id).toBe("a");
  });

  it("puts the rest into A-Z groups by subCategory, blank as 'Other programs'", () => {
    const r = groupPrograms(list, "");
    expect(r.groups.map((g) => g.label)).toEqual(["Other programs", "PPC Batch 3", "Workshops"]);
    expect(r.groups.find((g) => g.label === "PPC Batch 3")?.items.map((i) => i.id)).toEqual(["b"]);
    expect(r.groups.find((g) => g.label === "Other programs")?.items.map((i) => i.id)).toEqual(["c"]);
  });

  it("filters by name, subCategory or topic, case-insensitively, without a featured item", () => {
    const r = groupPrograms(list, "  cop ");
    expect(r.featured).toBeNull();
    expect(r.groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(["a"]);
    expect(groupPrograms(list, "workshops").groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(["d"]);
    expect(groupPrograms(list, "COE").groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(["b"]);
  });

  it("matches every filter word, in any order", () => {
    expect(groupPrograms(list, "cop ppc").groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(["a"]);
  });

  it("returns nothing for an empty list or no match", () => {
    expect(groupPrograms([], "")).toEqual({ featured: null, groups: [] });
    expect(groupPrograms(list, "zzz")).toEqual({ featured: null, groups: [] });
  });

  it("keeps newest-first order inside a group", () => {
    const r = groupPrograms(list, "ppc");
    expect(r.groups[0].items.map((i) => i.id)).toEqual(["a", "b"]);
  });
});
