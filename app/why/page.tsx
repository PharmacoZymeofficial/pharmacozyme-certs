import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Icon from "@/components/ui/Icon";

// "Why our certificates matter": a copy of the PZ Academy page (pharmacozyme.com/certificates) for the
// verify portal. Same true wording only: the two recognition sentences, how each certificate is earned,
// and how to check one. Keep in step with src/lib/certificates/why-copy.ts in the PZ Academy app.

export const metadata: Metadata = {
  title: "Why our certificates matter | PharmacoZyme",
  description: "Every PZ Academy certificate is earned by taking part, carries its own ID and QR code, and can be checked online in seconds.",
};

const RECOGNITION = [
  { logo: "/logos/cpd-group.png", alt: "The CPD Group logo", text: "PharmacoZyme is an accredited member of The CPD Group." },
  { logo: "/logos/secp.png", alt: "SECP logo", text: "PharmacoZyme is a registered company with SECP (Pakistan)." },
];

const TYPES = [
  {
    code: "COP",
    name: "Certificate of Participation",
    how: "Attend at least 70% of the live classes, or finish every lesson if you study from recordings. Course students can earn one for each module and one for the whole course.",
  },
  { code: "COE", name: "Certificate of Excellence", how: "For the top 10 on the quiz leaderboard among students who earned their participation certificate." },
  { code: "MOP", name: "Master title", how: "For the top student of the batch: the best quiz score among students who earned their participation certificate." },
];

const TRUST = [
  { title: "Its own certificate ID", text: "Each certificate has a unique ID that belongs to one person and one program." },
  { title: "A QR code on every certificate", text: "Scan it with any phone to open the certificate's record." },
  { title: "Check it online", text: "Anyone, including an employer, can type the ID on this site and see that it is real." },
];

const FAQ = [
  {
    q: "Is the certificate recognised?",
    a: "PharmacoZyme is an accredited member of The CPD Group and a registered company with SECP (Pakistan). Every certificate carries its own ID and QR code so it can be checked.",
  },
  {
    q: "What is it worth for my job?",
    a: "It shows real learning you took part in: the program, your name and the date are on it, and anyone can confirm it online. Add it to your CV or profile and share the verify link.",
  },
  { q: "Can an employer check it?", a: "Yes. They scan the QR code or type the certificate ID on this site and see the record straight away." },
  {
    q: "Which certificate will I get?",
    a: "Everyone who takes part properly earns a Certificate of Participation. The best quiz scores also earn a Certificate of Excellence, and the top student earns the Master title.",
  },
  {
    q: "How do I earn it?",
    a: "Live students: attend the classes. Recorded students: finish every lesson in your portal. Webinars: certificates come with paid access.",
  },
];

export default function WhyPage() {
  return (
    <div className="pz-root min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <section className="bg-pz-solid-stage text-pz-stage-ink">
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-10 sm:py-16 grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-extrabold uppercase tracking-widest text-pz-lime">PZ Academy certificates</p>
              <h1 className="mt-3 text-[32px] leading-[38px] sm:text-[52px] sm:leading-[58px] font-black tracking-[-0.03em] max-w-[18ch]">
                Certificates you earn, and anyone can check
              </h1>
              <p className="mt-4 text-[17px] leading-7 sm:text-[19px] sm:leading-[31px] text-pz-stage-muted max-w-[52ch]">
                Every PZ Academy certificate is earned by taking part, carries its own ID and QR code, and can be checked online in seconds.
              </p>
              <Link
                href="/verify"
                className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-pz-lime px-7 font-extrabold text-pz-solid-deep hover:bg-pz-lime-hover"
              >
                <Icon name="search" size={18} /> Check a certificate
              </Link>
            </div>
            <div className="lg:col-span-5">
              <div className="-rotate-2 rounded-2xl bg-pz-solid-stage-card p-3 shadow-2xl ring-1 ring-pz-solid-stage-line transition-transform duration-500 hover:rotate-0 motion-reduce:transition-none">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/certificate-sample-course.jpg" alt="Sample PZ Academy certificate of completion" width={1400} height={990} className="block h-auto w-full rounded-lg" />
              </div>
              <p className="mt-3 text-center text-xs text-pz-stage-muted">Sample only: the name, signatures and numbers are placeholders.</p>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-12 sm:py-20 space-y-16 sm:space-y-24">
          <section aria-labelledby="rec-h" className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-widest text-pz-mid">Recognition</p>
            <h2 id="rec-h" className="mt-2 text-3xl sm:text-4xl font-black tracking-tight text-pz-ink">Who stands behind your certificate</h2>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 max-w-5xl mx-auto">
              {RECOGNITION.map((r) => (
                <li key={r.logo} className="flex items-center gap-5 rounded-2xl bg-pz-soft p-5 text-left ring-1 ring-pz-border">
                  <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.logo} alt={r.alt} width={64} height={64} className="h-16 w-16 object-contain" />
                  </span>
                  <span className="text-base font-semibold leading-relaxed text-pz-ink">{r.text}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="types-h">
            <h2 id="types-h" className="text-center text-3xl sm:text-4xl font-black tracking-tight text-pz-ink">Three certificates, each earned</h2>
            <ol className="mt-8 grid gap-5 md:grid-cols-3">
              {TYPES.map((t) => (
                <li key={t.code} className="flex flex-col gap-3 rounded-2xl bg-pz-surface p-6 ring-1 ring-pz-border">
                  <span className="flex items-center gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-pz-soft text-pz-mid"><Icon name="award" size={22} /></span>
                    <span className="rounded-full bg-pz-solid-deep px-2.5 py-1 text-xs font-black tracking-wider text-white">{t.code}</span>
                  </span>
                  <h3 className="text-lg font-extrabold text-pz-ink">{t.name}</h3>
                  <p className="text-sm leading-relaxed text-pz-muted">{t.how}</p>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="trust-h" className="grid gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 id="trust-h" className="text-3xl sm:text-4xl font-black tracking-tight text-pz-ink">Real, and anyone can prove it</h2>
              <p className="mt-4 max-w-lg text-pz-muted">Have a PZ Academy certificate, or want to check one? Type the certificate ID or find it by name.</p>
              <Link href="/verify" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-pz-solid-deep px-7 font-extrabold text-white hover:bg-pz-solid-forest">
                <Icon name="badge-check" size={18} /> Check a certificate
              </Link>
            </div>
            <ol className="space-y-4">
              {TRUST.map((t) => (
                <li key={t.title} className="flex gap-4 rounded-2xl bg-pz-soft p-5 ring-1 ring-pz-border">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-pz-mid"><Icon name="check" size={20} /></span>
                  <span>
                    <span className="block font-extrabold text-pz-ink">{t.title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-pz-muted">{t.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="faq-h" className="max-w-3xl mx-auto">
            <h2 id="faq-h" className="text-center text-3xl sm:text-4xl font-black tracking-tight text-pz-ink">Questions people ask</h2>
            <div className="mt-8 space-y-3">
              {FAQ.map((f, i) => (
                <details key={f.q} open={i === 0} className="group rounded-2xl bg-pz-surface p-5 ring-1 ring-pz-border">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-extrabold text-pz-ink">
                    {f.q}
                    <span aria-hidden="true" className="text-xl text-pz-mid transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-pz-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
