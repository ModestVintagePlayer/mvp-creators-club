"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { BRAND } from "@/lib/brand";
import { BrandGuide } from "./BrandGuide";

export type LookbookItem = {
  src: string;
  alt: string;
  caption: string;
};

const LOOKBOOK: LookbookItem[] = [
  { src: "/assets/mvp-life-golf-carry-cream-bag-course.jpg", alt: "Golfer carrying a cream MVP golf bag across the course", caption: "Golf bag on course in natural light" },
  { src: "/assets/mvp-life-boxing-towel-strap-up.jpg", alt: "Boxer strapping leather boxing gloves with an MVP towel", caption: "Strapping leather boxing gloves before training" },
  { src: "/assets/mvp-leather-balls-football-hands-crest.jpg", alt: "Hands holding a heritage leather football with the MVP crest", caption: "Heritage leather football grain and stitching" },
  { src: "/assets/mvp-life-padel-freya-court.jpg", alt: "Player holding a padel racquet on an outdoor court", caption: "Padel racquet on court in natural daylight" },
  { src: "/assets/mvp-life-golf-glove-pocket.jpg", alt: "White MVP cabretta golf glove tucked into a trouser pocket", caption: "Golf glove leather grain and the MVP crest" },
  { src: "/assets/mvp-life-boxing-guard-court.jpg", alt: "Boxer in a guard stance wearing leather boxing gloves on court", caption: "Boxing gloves in a live guard on court" },
  { src: "/assets/mvp-leather-balls-basketball-court.jpg", alt: "Player holding a heritage leather basketball on an outdoor court", caption: "Heritage leather basketball on court" },
  { src: "/assets/mvp-life-golf-glove-club-course.jpg", alt: "Cabretta leather golf glove gripping a club on the course", caption: "Golf glove on the club in natural light" },
  { src: "/assets/mvp-life-boxing-loft-standing.jpg", alt: "Boxer standing in a brick loft beside a heritage leather heavy bag", caption: "Boxing gym prep beside a leather heavy bag" },
  { src: "/assets/mvp-leather-balls-soccer-ball-hands.jpg", alt: "Hands holding a heritage leather soccer ball with the MVP crest", caption: "Heritage leather soccer ball in hand" },
  { src: "/assets/mvp-life-padel-racquet-porsche.jpg", alt: "MVP padel racquet resting on a leather holdall in a vintage car", caption: "Padel racquet with leather kit after play" },
  { src: "/assets/mvp-life-golf-leather-covers-bag.jpg", alt: "Cream leather golf headcovers on a bag in the grass", caption: "Leather golf headcovers on the bag" },
  { src: "/assets/mvp-life-boxing-headgear-rest.jpg", alt: "Boxer resting in leather headgear, boxing gloves, and shin guards", caption: "Boxing gloves and headgear between rounds" },
  { src: "/assets/mvp-life-golf-tassel-covers-cart.jpg", alt: "Wool tassel golf headcovers in a leather bag on a golf cart", caption: "Golf headcovers in the cart on course" },
  { src: "/assets/mvp-life-boxing-man-net.jpg", alt: "Boxer leaning on a court net wearing leather boxing gloves", caption: "Boxing gloves after outdoor training" },
  { src: "/assets/mvp-life-golf-cart-bag-vintage-car.jpg", alt: "Golfer with a leather golf bag and wool headcovers beside a vintage car", caption: "Golf bag and headcovers before a round" },
  { src: "/assets/mvp-life-boxing-jumpsuit-heavy-bag.jpg", alt: "Boxer in leather boxing gloves standing beside a heavy punching bag", caption: "Boxing gloves beside a leather heavy bag" },
  { src: "/assets/mvp-life-golf-range-swing-wide.jpg", alt: "Golfer mid-swing on the range with an MVP golf bag nearby", caption: "Golf swing on the range with the bag in frame" },
  { src: "/assets/mvp-life-boxing-loft-gloves-bag.jpg", alt: "Boxer pulling on leather boxing gloves in a brick loft gym", caption: "Pulling on leather boxing gloves in the gym" },
  { src: "/assets/mvp-life-golf-stand-bag-range.jpg", alt: "MVP golf stand bag with wool headcovers on the driving range", caption: "Golf stand bag on the range" },
  { src: "/assets/mvp-life-boxing-dopp-bag-walk.jpg", alt: "Athlete carrying a leather holdall past a heavy punching bag", caption: "Leather holdall in a boxing gym" },
  { src: "/assets/mvp-life-golf-swing-finish-range.jpg", alt: "Golfer finishing a swing beside an MVP golf bag on the range", caption: "Golf swing finish with the bag on the range" },
  { src: "/assets/mvp-life-boxing-trio-court.jpg", alt: "Three athletes with a leather holdall and boxing gloves by the water", caption: "Boxing gloves and leather kit after training" },
  { src: "/assets/mvp-life-golf-glove-strap-course.jpg", alt: "Brown leather golf glove being fastened on the course", caption: "Leather golf glove fastened on course" },
  { src: "/assets/mvp-life-golf-carry.jpg", alt: "Close view of a golfer carrying an MVP golf bag with a golf glove in frame", caption: "Golf bag and glove in a clean vertical frame" },
];

const GUIDELINES = [
  "Natural light",
  "Real sport in use",
  "Vertical 9:16 or 4:5 framing",
  "Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays.",
];

export function HubLookbook() {
  const railRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : LOOKBOOK[open];

  useEffect(() => {
    if (open === null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setOpen((index) => (index === null ? index : (index + 1) % LOOKBOOK.length));
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setOpen((index) => (index === null ? index : (index - 1 + LOOKBOOK.length) % LOOKBOOK.length));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function scrollRail(direction: -1 | 1) {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({ left: direction * Math.max(180, rail.clientWidth * 0.7), behavior: "smooth" });
  }

  function onRailKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollRail(1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollRail(-1);
    }
  }

  function stepLightbox(direction: -1 | 1) {
    setOpen((index) => (index === null ? index : (index + direction + LOOKBOOK.length) % LOOKBOOK.length));
  }

  return (
    <section className="lookbook" aria-labelledby="lookbookTitle">
      <div className="wrap">
        <div className="lookbook-head">
          <div>
            <p className="eyebrow">Content Style &amp; Inspiration</p>
            <h2 id="lookbookTitle">The MVP <em>look.</em></h2>
            <p>{BRAND.intro}</p>
            <BrandGuide />
          </div>
          <a className="btn outline" href="https://www.instagram.com/modestvintageplayer/" target="_blank" rel="noreferrer">
            See latest on @modestvintageplayer →
          </a>
        </div>

        <div className="lookbook-rail-head">
          <p className="lookbook-rail-hint">Scroll sideways for more frames</p>
          <div className="lookbook-rail-nav">
            <button type="button" className="lookbook-rail-arrow" aria-label="Previous MVP look frames" onClick={() => scrollRail(-1)}>
              ‹
            </button>
            <button type="button" className="lookbook-rail-arrow" aria-label="Next MVP look frames" onClick={() => scrollRail(1)}>
              ›
            </button>
          </div>
        </div>

        <div
          className="lookbook-rail"
          ref={railRef}
          tabIndex={0}
          role="region"
          aria-label="MVP look reference frames"
          onKeyDown={onRailKey}
        >
          {LOOKBOOK.map((item, index) => (
            <button type="button" className="lookbook-shot" key={item.src} onClick={() => setOpen(index)}>
              <img src={item.src} alt={item.alt} loading="lazy" />
              <span>{item.caption}</span>
            </button>
          ))}
        </div>

        <div className="shoot-strip">
          <p className="eyebrow">Shooting Guidelines</p>
          <ul>
            {GUIDELINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>

      {current ? (
        <div className="lookbook-lightbox" role="dialog" aria-modal="true" aria-label={current.caption} onClick={() => setOpen(null)}>
          <figure onClick={(event) => event.stopPropagation()}>
            <button type="button" className="lookbook-lightbox-arrow prev" aria-label="Previous frame" onClick={() => stepLightbox(-1)}>
              ‹
            </button>
            <img src={current.src} alt={current.alt} />
            <figcaption>{current.caption}</figcaption>
            <button type="button" className="lookbook-lightbox-arrow next" aria-label="Next frame" onClick={() => stepLightbox(1)}>
              ›
            </button>
            <button type="button" className="lookbook-close" onClick={() => setOpen(null)}>Close</button>
          </figure>
        </div>
      ) : null}
    </section>
  );
}

export function HubInstagramEmbed({ embedUrl }: { embedUrl: string | null }) {
  if (!embedUrl) return null;
  return (
    <section className="ig-embed-section" aria-label="Latest from Instagram">
      <div className="wrap">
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
      </div>
    </section>
  );
}
