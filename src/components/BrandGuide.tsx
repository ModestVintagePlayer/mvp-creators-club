import { BRAND } from "@/lib/brand";

export function BrandSummary({ compact = false, showIntro = true }: { compact?: boolean; showIntro?: boolean }) {
  return (
    <section className={`brand-summary${compact ? " is-compact" : ""}`} aria-labelledby={compact ? "welcomeBrandTitle" : "hubBrandTitle"}>
      <p className="eyebrow">{BRAND.eyebrow}</p>
      <h3 id={compact ? "welcomeBrandTitle" : "hubBrandTitle"}>{BRAND.heading}</h3>
      {showIntro ? <p className="brand-intro">{BRAND.intro}</p> : null}
      <ul className="brand-pillars">
        {BRAND.pillars.map((pillar) => (
          <li key={pillar.title}>
            <strong>{pillar.title}.</strong> {pillar.copy}
          </li>
        ))}
      </ul>
      <p className="brand-creating-title">{BRAND.creatingTitle}</p>
      <ul className="brand-creating">
        {BRAND.creating.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="brand-close">{BRAND.close}</p>
    </section>
  );
}

export function BrandGuide() {
  return (
    <details className="brand-guide" id="brand">
      <summary>Read our brand guide</summary>
      <BrandSummary showIntro={false} />
    </details>
  );
}
