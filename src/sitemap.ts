export type SitemapEntry = {
  loc: string;
  lastmod: string | null;
};

const ENTITIES: Array<[RegExp, string]> = [
  [/&amp;/g, "&"],
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&quot;/g, '"'],
  [/&#39;/g, "'"],
];

export function decodeEntities(value: string): string {
  return ENTITIES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    value,
  );
}

export function normalizeLoc(loc: string): string {
  const trimmed = loc.trim();
  if (trimmed.length === 0) {
    return "";
  }
  try {
    const url = new URL(trimmed);
    url.hash = "";
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.slice(0, -1);
    }
    return url.toString();
  } catch {
    return trimmed;
  }
}

function firstTag(block: string, tag: string): string | null {
  const open = block.indexOf(`<${tag}>`);
  if (open === -1) {
    return null;
  }
  const close = block.indexOf(`</${tag}>`, open);
  if (close === -1) {
    return null;
  }
  const raw = block.slice(open + tag.length + 2, close);
  return decodeEntities(raw).trim();
}

export function parseSitemap(xml: string): SitemapEntry[] {
  const entries: SitemapEntry[] = [];
  const seen = new Set<string>();
  for (const block of xml.split(/<url>/i).slice(1)) {
    const loc = firstTag(block, "loc");
    if (loc === null) {
      continue;
    }
    const normalized = normalizeLoc(loc);
    if (normalized.length === 0 || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    entries.push({ loc: normalized, lastmod: firstTag(block, "lastmod") });
  }
  return entries.sort((a, b) => a.loc.localeCompare(b.loc));
}

export function toIndex(entries: SitemapEntry[]): Map<string, SitemapEntry> {
  return new Map(entries.map((entry) => [entry.loc, entry]));
}
