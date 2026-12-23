"use client";

import { useEffect, useState } from "react";

const LOOKBOOK = [
  {
    src: "/assets/mvp-life-golf-carry-cream-bag-course.jpg",
    alt: "Golfer carrying a cream MVP golf bag across the course in natural daylight",
    caption: "Natural daylight, product in real play",
  },
  {
    src: "/assets/mvp-life-golf-glove-pocket.jpg",
    alt: "White MVP cabretta golf glove tucked into a trouser pocket",
    caption: "Close-up leather grain and the MVP crest",
  },
  {
    src: "/assets/mvp-life-boxing-loft-standing.jpg",
    alt: "Boxer standing in a brick loft beside a heritage leather heavy bag",
    caption: "Unstaged gym prep and atmosphere",
  },
  {
    src: "/assets/mvp-life-boxing-towel-strap-up.jpg",
    alt: "Boxer strapping heritage leather gloves with an MVP towel over one shoulder",
    caption: "Hands on leather, quiet prep before the round",
  },
  {
    src: "/assets/mvp-leather-balls-football-hands-crest.jpg",
    alt: "Close-up of hands holding a heritage leather football with the MVP crest",
    caption: "Close-up leather grain and stitching",
  },
  {
    src: "/assets/mvp-life-golf-carry.jpg",
    alt: "Close view of a golfer carrying an MVP bag, glove and leather trim in frame",
    caption: "Clean vertical framing, zero clutter",
  },
];

const GUIDELINES = [
  "Natural light",
  "Real sport in use",
  "Clean vertical 9:16 or 4:5 framing",
  "Clean files, with no baked-in text or copyrighted music overlays, so clips stay eligible for the US$200 Paid Ad Bonus",
];

export function HubLookbook({ embedUrl }: { embedUrl: string | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : LOOKBOOK[open];

  useEffect(() => {
    if (open === null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <section className="lookbook" aria-labelledby="lookbookTitle">
      <div className="wrap">
        <div className="lookbook-head">
          <div>
            <p className="eyebrow">Content Style &amp; Inspiration</p>
            <h2 id="lookbookTitle">The MVP <em>look.</em></h2>
            <p>Reference these frames before you shoot and upload. Real sport, real leather, and room for the product to be seen.</p>
          </div>
          <a className="btn outline" href="https://www.instagram.com/modestvintageplayer/" target="_blank" rel="noreferrer">
            See latest on @modestvintageplayer →
          </a>
        </div>

        <ul className="lookbook-grid">
          {LOOKBOOK.map((item, index) => (
            <li key={item.src}>
              <button type="button" className="lookbook-shot" onClick={() => setOpen(index)}>
                <img src={item.src} alt={item.alt} />
                <span>{item.caption}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="shoot-strip">
          <p className="eyebrow">Shooting Guidelines</p>
          <ul>
            {GUIDELINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        {embedUrl ? (
          <div className="ig-embed">
            <p className="eyebrow">Latest from Instagram</p>
            <iframe
              title="Latest from Modest Vintage Player on Instagram"
              src={embedUrl}
              loading="lazy"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            />
          </div>
        ) : null}
      </div>

      {current ? (
        <div className="lookbook-lightbox" role="dialog" aria-modal="true" aria-label={current.caption} onClick={() => setOpen(null)}>
          <figure onClick={(event) => event.stopPropagation()}>
            <img src={current.src} alt={current.alt} />
            <figcaption>{current.caption}</figcaption>
            <button type="button" className="lookbook-close" onClick={() => setOpen(null)}>Close</button>
          </figure>
        </div>
      ) : null}
    </section>
  );
}
