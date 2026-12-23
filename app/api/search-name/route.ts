import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase.admin";
import { rateLimit } from "@/lib/rateLimit";
import { parseCategoryParam } from "@/lib/category";
import { matchScore, rankParticipants, titleVariants } from "@/lib/nameMatch";
import { toPublicResult, type DbDoc, type PublicSearchResult } from "@/lib/publicResult";
import { programNames } from "@/lib/nameIndex";

// Public by design: this backs the "search by name" verification flow.
// High-Unicode sentinel used to match all strings with a given prefix in range queries.
const RANGE_SENTINEL = String.fromCharCode(0xf8ff); // U+F8FF, written out so no editor can strip it
const LIMIT = 20;

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const { ok, retryAfter } = rateLimit(ip);
  if (!ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait before searching again." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const name = (searchParams.get("name") || "").trim();
  const databaseId = (searchParams.get("databaseId") || "").trim();
  const subCategory = (searchParams.get("subCategory") || "").trim();
  const category = parseCategoryParam(searchParams.get("category"));

  if (!name || name.length < 2) {
    return NextResponse.json({ error: "Name must be at least 2 characters" }, { status: 400 });
  }

  const adminDb = getAdminDb();

  // ── Scoped: one program. Matching runs in memory over its cached name list, so
  // titles ("Dr."), dots, spacing and word order don't hide anyone.
  if (databaseId) {
    try {
      const dbSnap = await adminDb.collection("databases").doc(databaseId).get();
      if (!dbSnap.exists) return NextResponse.json({ results: [] });
      const dbData = (dbSnap.data() || {}) as DbDoc;
      if (category && dbData.category !== category) return NextResponse.json({ results: [] });
      if (subCategory && dbData.subCategory !== subCategory) return NextResponse.json({ results: [] });

      const docs = await programNames(databaseId);
      const results = rankParticipants(name, docs, LIMIT).map((p) => toPublicResult(p, dbData, p._docId));
      return NextResponse.json({ results });
    } catch (e) {
      console.error("search-name scoped search failed", e);
      return NextResponse.json({ error: "Search failed" }, { status: 500 });
    }
  }

  // ── Unscoped ("I'm not sure which program"): the same word matching over every
  // program's cached name list, plus the certificates collection for records that
  // have no participant.
  const fromPrograms = async (): Promise<PublicSearchResult[]> => {
    const dbSnap = await adminDb.collection("databases").get();
    const perProgram = await Promise.all(
      dbSnap.docs.map(async (d) => {
        const dbData = d.data() as DbDoc;
        if (subCategory && dbData.subCategory !== subCategory) return [];
        if (category && dbData.category !== category) return [];
        try {
          const names = await programNames(d.id);
          return rankParticipants(name, names, LIMIT).map((p) => toPublicResult(p, dbData, p._docId));
        } catch (e) {
          // One unreadable program must not fail the whole search.
          console.error(`search-name: program ${d.id} could not be read`, e);
          return [];
        }
      })
    );
    return perProgram.flat();
  };

  const fromCertificates = async (): Promise<PublicSearchResult[]> => {
    const certRef = adminDb.collection("certificates");
    const snaps = await Promise.all(
      titleVariants(name).map((variant) => {
        let certQuery = certRef
          .where("recipientName", ">=", variant)
          .where("recipientName", "<=", variant + RANGE_SENTINEL);
        if (category) certQuery = certQuery.where("category", "==", category);
        return certQuery.limit(15).get();
      })
    );
    return snaps
      .flatMap((snap) => snap.docs)
      .map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
      .filter(({ data }) => !subCategory || data.subCategory === subCategory)
      .map(({ id, data }) => ({
        id,
        uniqueCertId: (data.uniqueCertId as string) || id,
        recipientName: (data.recipientName as string) || "",
        category: (data.category as string) || "",
        subCategory: (data.subCategory as string) || "",
        topic: (data.topic as string) || "",
        certType: (data.certType as string) || "",
        issueDate: (data.issueDate || data.createdAt || "") as string,
        status: (data.status as string) || "generated",
        driveLink: (data.driveLink as string) || "",
        program: "",
      }));
  };

  const [certs, programs] = await Promise.allSettled([fromCertificates(), fromPrograms()]);
  if (certs.status === "rejected") {
    console.error("search-name: certificates search failed — missing composite index?", certs.reason);
  }
  if (programs.status === "rejected") {
    console.error("search-name: programs search failed", programs.reason);
  }
  if (certs.status === "rejected" && programs.status === "rejected") {
    // "No results" would tell someone their certificate doesn't exist.
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }

  const byCertId = new Map<string, PublicSearchResult>();
  // Programs first: those results also say which program the certificate is for.
  for (const part of [programs, certs]) {
    if (part.status !== "fulfilled") continue;
    for (const r of part.value) {
      if (r.uniqueCertId && !byCertId.has(r.uniqueCertId)) byCertId.set(r.uniqueCertId, r);
    }
  }

  const ranked = [...byCertId.values()]
    .map((r) => ({ r, score: matchScore(name, r.recipientName) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.r.recipientName.localeCompare(b.r.recipientName))
    .slice(0, LIMIT)
    .map((x) => x.r);

  return NextResponse.json({ results: ranked });
}
