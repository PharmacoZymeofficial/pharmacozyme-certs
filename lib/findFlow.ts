/**
 * State of the guided "find your certificate" flow, kept in the URL so the
 * browser Back button and shared links work:
 *
 *   program step  ->  (no params)
 *   name step     ->  ?program=<dbId|all>&q=<name>
 *   id step       ->  ?mode=id  (+ program/q kept)
 *   result step   ->  ?certId=<id>  (QR links land here directly)
 */

export type FindStep = "program" | "name" | "id" | "result";

export interface FindState {
  step: FindStep;
  /** null = all programs ("I'm not sure which program"). */
  programId: string | null;
  query: string;
  certId: string;
}

export type FindAction =
  | { type: "pickProgram"; id: string | null }
  | { type: "setQuery"; q: string }
  | { type: "useId" }
  | { type: "submitId"; certId: string }
  | { type: "back" };

const ALL = "all";

export function initFlow(params: URLSearchParams): FindState {
  const certId = (params.get("certId") || params.get("id") || "").trim();
  const program = params.get("program");
  const programId = program && program !== ALL ? program : null;
  const query = params.get("q") || "";
  if (certId) return { step: "result", programId, query, certId };
  if (params.get("mode") === "id") return { step: "id", programId, query, certId: "" };
  if (program) return { step: "name", programId, query, certId: "" };
  return { step: "program", programId: null, query: "", certId: "" };
}

export function findReducer(s: FindState, a: FindAction): FindState {
  switch (a.type) {
    case "pickProgram":
      return { ...s, step: "name", programId: a.id, certId: "" };
    case "setQuery":
      return { ...s, query: a.q };
    case "useId":
      return { ...s, step: "id", certId: "" };
    case "submitId": {
      const certId = a.certId.trim();
      return certId ? { ...s, step: "result", certId } : s;
    }
    case "back":
      if (s.step === "name") return { step: "program", programId: null, query: "", certId: "" };
      if (s.step === "id") return { ...s, step: "name" };
      if (s.step === "result") return { ...s, step: "id", certId: "" };
      return s;
  }
}

export function toParams(s: FindState): URLSearchParams {
  const out = new URLSearchParams();
  if (s.step === "program") return out;
  out.set("program", s.programId ?? ALL);
  if (s.query) out.set("q", s.query);
  if (s.step === "id") out.set("mode", "id");
  if (s.step === "result") out.set("certId", s.certId);
  return out;
}

/**
 * Query for /api/verify from the result step. No category on purpose: Official
 * certificates still arrive on /verify (QR codes from lib/urls, the certificate
 * page's "Verify Authenticity"), and must open on their result, as on main.
 */
export function verifyQuery(certId: string): URLSearchParams {
  return new URLSearchParams({ certId });
}

export function stepNumber(s: FindState): 1 | 2 | 3 {
  if (s.step === "program") return 1;
  if (s.step === "result") return 3;
  return 2;
}
