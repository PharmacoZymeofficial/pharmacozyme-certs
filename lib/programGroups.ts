import { programLabel } from "@/lib/programLabel";

/** Programs (live databases) as /api/databases/public returns them. */
export interface PublicDatabase {
  id: string;
  name: string;
  category: string;
  subCategory: string;
  topic: string;
  description: string;
  participantCount: number;
  createdAt: string;
  coverImageId?: string;
  coverUpdatedAt?: string;
}

export interface ProgramGroups {
  featured: PublicDatabase | null;
  groups: { label: string; items: PublicDatabase[] }[];
}

const OTHER = "Other programs";

function fold(s: string): string {
  return s.toLowerCase().replace(/[.,\-_]/g, " ").replace(/\s+/g, " ").trim();
}

function time(d: PublicDatabase): number {
  const t = new Date(d.createdAt).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Newest program featured (only when not filtering); the rest grouped by
 * subCategory A-Z, newest first inside each group. Every filter word must
 * appear in the name, subCategory or topic.
 */
export function groupPrograms(dbs: PublicDatabase[], filter: string): ProgramGroups {
  const words = fold(filter).split(" ").filter(Boolean);
  const matches = dbs
    .filter((d) => {
      if (words.length === 0) return true;
      // The plain words count too: "module 3" finds "PV-B1-M3-COP".
      const hay = fold(`${d.name} ${d.subCategory} ${d.topic} ${programLabel(d).facts.join(" ")}`);
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => time(b) - time(a));

  if (matches.length === 0) return { featured: null, groups: [] };

  const featured = words.length === 0 ? matches[0] : null;
  const rest = featured ? matches.slice(1) : matches;

  const byLabel = new Map<string, PublicDatabase[]>();
  for (const d of rest) {
    const label = d.subCategory.trim() || OTHER;
    byLabel.set(label, [...(byLabel.get(label) || []), d]);
  }
  const groups = [...byLabel.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, items]) => ({ label, items }));

  return { featured, groups };
}
