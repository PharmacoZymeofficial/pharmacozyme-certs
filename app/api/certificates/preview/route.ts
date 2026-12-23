import { NextRequest, NextResponse } from "next/server";
import { findCertificate } from "@/lib/certLookup";
import { fileIdFromLink } from "@/lib/driveIds";
import { isIssued } from "@/lib/publicResult";
import { rateLimit } from "@/lib/rateLimit";

/**
 * Picture of a certificate's first page, from Google Drive's own thumbnail.
 * Takes a certificate ID, never a Drive file ID, so it can't be used to fetch
 * other files. Images only, from one fixed host.
 */
const TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

const none = (status: number) =>
  new NextResponse(null, { status, headers: { "Cache-Control": "private, max-age=60" } });

export async function GET(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
  if (!rateLimit(`preview:${ip}`, 60).ok) return none(429);

  const certId = (new URL(request.url).searchParams.get("certId") || "").trim();
  if (!certId) return none(400);

  try {
    const hit = await findCertificate(certId);
    if (!hit || !isIssued(String(hit.data.status || ""))) return none(404);
    const { driveFileId, driveLink, pdfUrl } = hit.data as Record<string, string | undefined>;
    const fileId = driveFileId || fileIdFromLink(driveLink) || fileIdFromLink(pdfUrl);
    if (!fileId) return none(404);

    const res = await fetch(`https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1600`, {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const type = (res.headers.get("content-type") || "").split(";")[0];
    if (!res.ok || !TYPES.has(type)) return none(404);

    return new NextResponse(await res.arrayBuffer(), {
      headers: {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        // The page adds the Drive file to the address, so a remade certificate gets a new picture.
        // Never in a shared cache: a revoked or deleted certificate must stop showing.
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (e) {
    console.error("Certificate picture failed", e);
    return none(502);
  }
}
