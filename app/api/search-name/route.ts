import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase.admin";
import { rateLimit } from "@/lib/rateLimit";
import { parseCategoryParam } from "@/lib/category";
import { matchScore, rankParticipants, titleVariants } from "@/lib/nameMatch";
import { toPublicResult, type DbDoc, type ParticipantDoc, type PublicSearchResult } from "@/lib/publicResult";
import { gatherAcross } from "@/lib/gather";

// Public by design: this backs the "search by name" verification flow.
// High-Unicode sentinel used to match all strings with a given prefix in range queries.
const RANGE_SENTINEL = String.fromCharCode(0xf8ff); // U+F8FF, written out so no editor can strip it
const LIMIT = 20;
// Unscoped search gathers a few more candidates than it returns, then re-ranks.
const GATHER = 60;
// Databases searched at once in the unscoped path (each runs all name variants in parallel).
const DB_CONCURRENCY = 6;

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

  // ── Scoped: one program. Load its participant names once and match in memory,
  // so titles ("Dr."), dots, spacing and word order don't hide anyone.
  if (databaseId) {
    try {
      const dbSnap = await adminDb.collection("databases").doc(databaseId).get();
      if (!dbSnap.exists) return NextResponse.json({ results: [] });
      const dbData = (dbSnap.data() || {}) as DbDoc;
      if (category && dbData.category !== category) return NextResponse.json({ results: [] });
      if (subCategory && dbData.subCategory !== subCategory) return NextResponse.json({ results: [] });

      const snap = await adminDb
        .collection("databases")
        .doc(databaseId)
        .collection("participants")
        .select("name", "certificateId", "status", "issueDate", "createdAt", "driveLink")
        .get();
      const docs = snap.docs.map((d) => ({ ...(d.data() as ParticipantDoc), _docId: d.id }));
      const results = rankParticipants(name, docs, LIMIT).map((p) => toPublicResult(p, dbData, p._docId));
      return NextResponse.json({ results });
    } catch (e) {
      console.error("search-name scoped search failed", e);
      return NextResponse.json({ error: "Search failed" }, { status: 500 });
    }
  }

  // ── Unscoped ("I'm not sure which program"): Firestore prefix queries over the
  // title variants, then re-ranked with the same word matcher.
  const results: PublicSearchResult[] = [];
  const seen = new Set<string>();
  const variants = titleVariants(name);

  // Every prefix query below runs in parallel (variants at once; databases in
  // batches of DB_CONCURRENCY), not one round trip after another.
  const add = (r: PublicSearchResult) => {
    if (!r.uniqueCertId || seen.has(r.uniqueCertId)) return;
    seen.add(r.uniqueCertId);
    results.push(r);
  };

  // Search 1: certificates collection by recipientName prefix.
  try {
    const certRef = adminDb.collection("certificates");
    const snaps = await Promise.all(
      variants.map((variant) => {
        let certQuery = certRef
          .where("recipientName", ">=", variant)
          .where("recipientName", "<=", variant + RANGE_SENTINEL);
        if (category) certQuery = certQuery.where("category", "==", category);
        return certQuery.limit(15).get();
      })
    );
    for (const snap of snaps) {
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        if (subCategory && data.subCategory !== subCategory) continue;
        add({
          id: d.id,
          uniqueCertId: (data.uniqueCertId as string) || d.id,
          recipientName: (data.recipientName as string) || "",
          category: (data.category as string) || "",
          subCategory: (data.subCategory as string) || "",
          topic: (data.topic as string) || "",
          certType: (data.certType as string) || "",
          issueDate: ((data.issueDate || data.createdAt || "") as string),
          status: (data.status as string) || "generated",
          driveLink: (data.driveLink as string) || "",
        });
      }
    }
  } catch (e) {
    console.error("search-name Search-1 (certificates by recipientName) failed — missing composite index?", e);
  }

  // Search 2: participants subcollections.
  try {
    const dbSnap = await adminDb.collection("databases").get();
    const dbs = dbSnap.docs.filter((d) => {
      const dbData = d.data() as DbDoc;
      if (subCategory && dbData.subCategory !== subCategory) return false;
      if (category && dbData.category !== category) return false;
      return true;
    });
    const found = await gatherAcross(
      dbs,
      async (dbDoc) => {
        const dbData = dbDoc.data() as DbDoc;
        const participantsRef = adminDb.collection("databases").doc(dbDoc.id).collection("participants");
        const snaps = await Promise.all(
          variants.map((variant) =>
            participantsRef.where("name", ">=", variant).where("name", "<=", variant + RANGE_SENTINEL).limit(10).get()
          )
        );
        return snaps.flatMap((snap) =>
          snap.docs
            .map((p) => ({ data: p.data() as ParticipantDoc, id: p.id }))
            .filter((p) => !!p.data.certificateId) // not issued yet
            .map((p) => toPublicResult(p.data, dbData, p.id))
        );
      },
      { concurrency: DB_CONCURRENCY, stopAt: GATHER }
    );
    found.forEach(add);
  } catch (e) {
    console.error("search-name Search-2 (participants subcollections) failed", e);
  }

  const ranked = results
    .map((r) => ({ r, score: matchScore(name, r.recipientName) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.r.recipientName.localeCompare(b.r.recipientName))
    .slice(0, LIMIT)
    .map((x) => x.r);

  return NextResponse.json({ results: ranked });
}
