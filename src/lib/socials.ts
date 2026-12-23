export type SocialNetwork = "instagram" | "tiktok" | "youtube";

export type SocialLink = {
  network: SocialNetwork;
  label: string;
  href: string;
  display: string;
};

const NETWORKS: Record<SocialNetwork, { hosts: string[]; build: (handle: string) => string; prefixAt: boolean }> = {
  instagram: {
    hosts: ["instagram.com", "www.instagram.com"],
    build: (handle) => `https://instagram.com/${handle}`,
    prefixAt: false,
  },
  tiktok: {
    hosts: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com"],
    build: (handle) => `https://tiktok.com/@${handle}`,
    prefixAt: true,
  },
  youtube: {
    hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
    build: (handle) => `https://youtube.com/@${handle}`,
    prefixAt: true,
  },
};

function cleanHandle(value: string): string {
  return value.replace(/^@+/, "").replace(/\/+$/, "").trim();
}

function handleFromUrl(network: SocialNetwork, raw: string): string | null {
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    if (!NETWORKS[network].hosts.includes(host)) return null;
    const parts = url.pathname.split("/").map((part) => part.trim()).filter(Boolean);
    if (network === "youtube") {
      const marker = parts.findIndex((part) => part === "channel" || part === "c" || part === "user" || part.startsWith("@"));
      if (marker >= 0) {
        const value = parts[marker].startsWith("@") ? parts[marker] : parts[marker + 1] || parts[marker];
        return cleanHandle(value || "");
      }
    }
    const first = parts[0] || "";
    if (!first || first === "reel" || first === "p" || first === "watch" || first === "shorts") return null;
    return cleanHandle(first);
  } catch {
    return null;
  }
}

export function socialProfileUrl(network: SocialNetwork, raw: string | null | undefined): string | null {
  const value = raw?.trim() ?? "";
  if (!value) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:/i.test(value)) return null;

  const looksLikeUrl = /^https?:\/\//i.test(value) || NETWORKS[network].hosts.some((host) => value.toLowerCase().startsWith(`${host}/`) || value.toLowerCase() === host);
  const handle = looksLikeUrl ? handleFromUrl(network, value) : cleanHandle(value.split(/[/?#]/)[0] || "");
  if (!handle || !/^[A-Za-z0-9._-]{1,80}$/.test(handle)) return null;
  return NETWORKS[network].build(handle);
}

export function socialLinks(input: {
  instagram?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
}): SocialLink[] {
  const entries: Array<[SocialNetwork, string, string | null | undefined]> = [
    ["instagram", "Instagram", input.instagram],
    ["tiktok", "TikTok", input.tiktok],
    ["youtube", "YouTube", input.youtube],
  ];
  return entries.flatMap(([network, label, raw]) => {
    const href = socialProfileUrl(network, raw);
    if (!href) return [];
    const handle = href.split("/").filter(Boolean).at(-1) || "";
    const display = NETWORKS[network].prefixAt ? `@${handle.replace(/^@/, "")}` : `@${handle.replace(/^@/, "")}`;
    return [{ network, label, href, display }];
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function socialLinksHtml(input: {
  instagram?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
}): string {
  const links = socialLinks(input);
  if (links.length === 0) return "No social handles on file.";
  return links
    .map((link) => `<a href="${escapeHtml(link.href)}" target="_blank" rel="noopener noreferrer" style="color:#013308;">${escapeHtml(link.label)} ${escapeHtml(link.display)}</a>`)
    .join(" · ");
}

export function socialLinksText(input: {
  instagram?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
}): string {
  const links = socialLinks(input);
  if (links.length === 0) return "No social handles on file.";
  return links.map((link) => `${link.label}: ${link.href}`).join("\n");
}
