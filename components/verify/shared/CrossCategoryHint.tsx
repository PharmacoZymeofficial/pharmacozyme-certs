"use client";

import Icon from "@/components/ui/Icon";
import { LinkButton } from "@/components/ui/Button";

interface CrossCategoryHintProps {
  actualCategory: "General" | "Official";
  certId: string;
  currentCategory: "General" | "Official";
}

export default function CrossCategoryHint({ actualCategory, certId }: CrossCategoryHintProps) {
  const href =
    actualCategory === "Official"
      ? `/official?certId=${encodeURIComponent(certId)}`
      : `/verify?certId=${encodeURIComponent(certId)}`;

  return (
    <div className="rounded-3xl border border-pz-border bg-pz-surface p-5 sm:p-7" role="status">
      <p className="flex items-start gap-3 text-pz-ink">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pz-pale text-pz-solid-deep">
          <Icon name="award" />
        </span>
        <span className="pt-2">
          This is an <span className="font-semibold text-pz-deep">{actualCategory}</span> certificate.
        </span>
      </p>
      <div className="mt-5">
        <LinkButton href={href} icon="chevron-right" iconEnd fullWidth className="sm:w-auto">
          Verify on the {actualCategory} page
        </LinkButton>
      </div>
    </div>
  );
}
