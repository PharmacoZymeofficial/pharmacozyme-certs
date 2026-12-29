"use client";

import { useEffect, useState } from "react";

/** Draws the first page of a PDF as a picture, so it also shows on phones. */
export default function PdfPicture({ pdf, label }: { pdf: Blob; label: string }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    let close = () => {};
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const task = pdfjs.getDocument({ data: await pdf.arrayBuffer() });
        close = () => { void task.destroy(); };
        const page = await (await task.promise).getPage(1);
        // Drawn aside first: the old picture stays until the new one is complete.
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1400 / Math.max(size.width, size.height) });
        const fresh = document.createElement("canvas");
        fresh.width = Math.round(viewport.width);
        fresh.height = Math.round(viewport.height);
        await page.render({ canvas: fresh, viewport }).promise;
        // As an image and not the canvas itself: browsers shrink images smoothly, so small text stays readable.
        const picture = await new Promise<Blob | null>((done) => fresh.toBlob(done));
        if (stopped) return;
        if (!picture) throw new Error("No picture came out");
        setSrc(URL.createObjectURL(picture));
        setFailed(false);
      } catch (e) {
        if (stopped) return;
        console.error("The certificate picture could not be drawn", e);
        setFailed(true);
      } finally {
        close();
      }
    })();
    return () => { stopped = true; };
  }, [pdf]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- made in the browser, nothing to optimise */}
      {src && !failed && <img src={src} alt={label} className="block w-auto h-auto max-w-full max-h-[70vh] mx-auto" />}
      {failed && <p className="p-6 text-sm text-on-surface-variant">The picture could not be shown here. Use “Open full size”.</p>}
    </>
  );
}
