import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BREVO_SENDERS, buildEmailHtml, escapeHtml, fillPlaceholders, sendCertificateEmail } from "@/lib/emailSend";

const SENDER = "info@pzacademy.pharmacozyme.com";
const evil = `<img src=x onerror=1>`;
const html = (over = {}) => buildEmailHtml({ name: "Sara", certificateId: "PZ-1", emailMessage: "", email: "s@example.com", orgName: "PZ Academy", ...over });
const send = () => sendCertificateEmail({ sender: SENDER, toEmail: "s@example.com", toName: "Sara", subject: "Hi", html: "<p>x</p>", pdfBase64: "AAAA", fileName: "c.pdf" });

describe("the email itself", () => {
  it("escapes everything a student could have typed", () => {
    const out = html({ name: evil, email: `"${evil}"@x.com`, certificateId: evil });
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;img src=x onerror=1&gt;");
  });
  it("escapes the name placed inside a message, but keeps the admin's own HTML", () => {
    const m = fillPlaceholders("<b>Dear [Name]</b> [CertificateID] [VerificationLink]", { name: evil, certificateId: "PZ-1" });
    expect(m).toContain("<b>Dear &lt;img src=x onerror=1&gt;</b> PZ-1 ");
    expect(m).toContain("?certId=PZ-1");
  });
  it("does not treat $ signs in a name as a pattern", () => {
    expect(fillPlaceholders("[Name]", { name: "A$&B", certificateId: "" })).toBe("A$&amp;B");
  });
  it("only links to a certificate file over https", () => {
    expect(html({ driveLink: "javascript:alert(1)" })).not.toContain("javascript:");
    expect(html({ driveLink: "https://drive.google.com/x?a=1&b=2" })).toContain('href="https://drive.google.com/x?a=1&amp;b=2"');
  });
  it("has a heading that can change", () => {
    expect(html()).toContain("Certificate of Achievement");
    const own = html({ heading: "Certificate of Completion" });
    expect(own).toContain("Certificate of Completion");
    expect(own).not.toContain("Certificate of Achievement");
  });
  it("escapes quotes", () => {
    expect(escapeHtml(`"'&<>`)).toBe("&quot;&#39;&amp;&lt;&gt;");
  });
});

describe("sendCertificateEmail", () => {
  const key = BREVO_SENDERS[SENDER].apiKey;
  beforeEach(() => { BREVO_SENDERS[SENDER].apiKey = "k"; });
  afterEach(() => { BREVO_SENDERS[SENDER].apiKey = key; vi.unstubAllGlobals(); vi.useRealTimers(); });
  const plenty = { plan: [{ type: "free", creditsType: "sendLimit", credits: 300 }, { type: "sms", creditsType: "sendLimit", credits: 0 }] };
  /** Answers the "how many are left" question with `account`, and the sending itself with `status`. Returns the sending calls. */
  const answer = (status: number, body: unknown = {}, account: { status?: number; body?: unknown } = {}) => {
    const f = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => (url.endsWith("/account")
      ? new Response(JSON.stringify(account.body ?? plenty), { status: account.status ?? 200 })
      : f(url, init)));
    return f;
  };
  const left = (...credits: number[]) => ({ body: { plan: [...credits.map((c) => ({ type: "free", creditsType: "sendLimit", credits: c })), { type: "sms", creditsType: "sendLimit", credits: 500 }] } });

  it.each([
    [201, "sent"], [402, "limit"], [429, "limit"], [400, "refused"], [401, "refused"], [403, "refused"], [500, "unsure"], [503, "unsure"],
  ])("answer %i means %s", async (status, outcome) => {
    answer(status, { message: "why" });
    expect((await send()).outcome).toBe(outcome);
  });

  it("attaches the certificate and names the sender", async () => {
    const f = answer(201);
    await send();
    const body = JSON.parse(f.mock.calls[0][1].body as string);
    expect(body.attachment).toEqual([{ content: "AAAA", name: "c.pdf" }]);
    expect(body.sender).toEqual({ name: "PZ Academy", email: SENDER });
  });

  // Brevo accepts an email over the daily limit and holds it, so "accepted" would be a lie.
  it.each([[0], [9]])("does not send with %i emails left", async (n) => {
    const f = answer(201, {}, left(n));
    const out = await send();
    expect(out.outcome).toBe("limit");
    expect(out.detail).toContain("used up");
    expect(f).not.toHaveBeenCalled();
  });
  it("sends with 10 left, and adds bought emails to the free ones", async () => {
    answer(201, {}, left(10));
    expect((await send()).outcome).toBe("sent");
    answer(201, {}, left(0, 40));
    expect((await send()).outcome).toBe("sent");
  });
  it("waits when the number left cannot be asked", async () => {
    const f = answer(201, {}, { status: 500 });
    expect((await send()).outcome).toBe("limit");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("socket"); }));
    expect((await send()).outcome).toBe("limit");
    expect(f).not.toHaveBeenCalled();
  });
  it("is refused when the key is wrong", async () => {
    const f = answer(201, {}, { status: 401 });
    expect((await send()).outcome).toBe("refused");
    expect(f).not.toHaveBeenCalled();
  });
  it("sends on a plan without a limit", async () => {
    answer(201, {}, { body: { plan: [{ type: "unlimited" }] } });
    expect((await send()).outcome).toBe("sent");
  });

  it("is unsure when the connection breaks", async () => {
    answer(201).mockRejectedValue(new Error("socket"));
    expect((await send()).outcome).toBe("unsure");
  });

  it("is unsure when there is no answer in 20 seconds", async () => {
    vi.useFakeTimers();
    answer(201).mockImplementation((_u, init) => new Promise((_, no) => {
      init.signal!.addEventListener("abort", () => no(new Error("aborted")));
    }));
    const p = send();
    await vi.advanceTimersByTimeAsync(20_000);
    expect((await p).outcome).toBe("unsure");
  });

  it("does not try without a key or with an unknown sender", async () => {
    const f = answer(201);
    BREVO_SENDERS[SENDER].apiKey = undefined;
    expect((await send()).outcome).toBe("refused");
    expect((await sendCertificateEmail({ sender: "x@y.z", toEmail: "a@b.co", toName: "", subject: "", html: "", pdfBase64: "", fileName: "" })).outcome).toBe("refused");
    expect(f).not.toHaveBeenCalled();
  });
});
