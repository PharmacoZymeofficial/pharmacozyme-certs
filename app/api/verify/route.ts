import { NextRequest, NextResponse } from "next/server";
import { findCertificate } from "@/lib/certLookup";
import { toPublicCertificate } from "@/lib/publicResult";
import { rateLimit } from "@/lib/rateLimit";
import { normalizeCertId } from "@/lib/certificateId";
import { isCategoryMismatch, parseCategoryParam } from "@/lib/category";

// Public route by design — verification is the product. Kept unauthenticated, but it
// reads through the Admin SDK because firestore.rules is now deny-by-default.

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
      { error: "Too many requests. Please wait before verifying again." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawCertId = searchParams.get("certId") || "";
    const certId = normalizeCertId(rawCertId);
    const filterCategory = parseCategoryParam(searchParams.get("category")) ?? "";
    const filterSubCategory = searchParams.get("subCategory") || "";

    if (!certId) {
      return NextResponse.json({ error: "Certificate ID is required" }, { status: 400 });
    }

    function validateCategoryMatch(certData: Record<string, unknown>): boolean {
      if (filterCategory && certData.category !== filterCategory) return false;
      if (filterSubCategory && certData.subCategory !== filterSubCategory) return false;
      return true;
    }

    function categoryMismatch(certData: Record<string, unknown>) {
      if (isCategoryMismatch(filterCategory, String(certData.category || ""))) {
        return NextResponse.json(
          {
            error: `This certificate belongs to the ${certData.category} category.`,
            mismatch: true,
            actualCategory: certData.category,
            certId,
          },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { error: "Certificate found but does not match the selected category/subcategory." },
        { status: 404 }
      );
    }

    const hit = await findCertificate(rawCertId);
    if (hit) {
      if (!validateCategoryMatch(hit.data)) return categoryMismatch(hit.data);
      return NextResponse.json({ certificate: toPublicCertificate(hit.id, hit.data, hit.program) });
    }

    return NextResponse.json(
      { error: "Certificate not found. Please check the Certificate ID and try again." },
      { status: 404 }
    );
  } catch (error) {
    console.error("Verification error:", error);
    return NextResponse.json(
      { error: "An error occurred while verifying. Please try again later." },
      { status: 500 }
    );
  }
}
