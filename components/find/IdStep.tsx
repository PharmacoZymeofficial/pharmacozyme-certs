"use client";

import { useState } from "react";
import Field from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";

interface Props {
  onSubmit: (certId: string) => void;
}

/** Step 2 (alternative): verify by certificate ID. */
export default function IdStep({ onSubmit }: Props) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = value.trim().toUpperCase();
    if (!id) {
      setError("Enter the ID printed on your certificate.");
      return;
    }
    onSubmit(id);
  };

  return (
    <section aria-labelledby="id-step-title">
      <h2 id="id-step-title" className="text-2xl sm:text-[32px] sm:leading-[38px] font-black tracking-[-0.02em] text-pz-deep">
        Enter your certificate ID
      </h2>
      <p className="mt-2 text-base text-pz-muted max-w-[60ch]">
        You&apos;ll find it on the certificate, usually near the QR code.
      </p>
      <form className="mt-6 max-w-[560px] space-y-4" onSubmit={submit} noValidate>
        <Field
          label="Certificate ID"
          icon="hash"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="e.g. PZ-PPC-B3-COP-064"
          className="[&_input]:font-mono"
          value={value}
          error={error}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
        />
        <Button type="submit" icon="badge-check" fullWidth className="sm:w-auto">
          Verify certificate
        </Button>
      </form>
    </section>
  );
}
