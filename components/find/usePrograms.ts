"use client";

import { useCallback, useEffect, useState } from "react";
import type { PublicDatabase } from "@/lib/programGroups";

export type ProgramsLoad =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; dbs: PublicDatabase[] };

/** Live programs for one category, loaded once and shared by every step. */
export function usePrograms(category: "General" | "Official") {
  const [load, setLoad] = useState<ProgramsLoad>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/databases/public?category=${category}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => !cancelled && setLoad({ state: "ready", dbs: d.databases || [] }))
      .catch(() => !cancelled && setLoad({ state: "error" }));
    return () => {
      cancelled = true;
    };
  }, [category, attempt]);

  const retry = useCallback(() => {
    setLoad({ state: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  return { load, retry };
}
