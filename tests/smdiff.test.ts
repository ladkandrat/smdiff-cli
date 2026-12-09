import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { formatJsonl, readJsonl, writeJsonl } from "../src/jsonl.ts";
import { diffSitemaps, parseArgs, toRecords } from "../src/smdiff.ts";
import { normalizeLoc, parseSitemap } from "../src/sitemap.ts";

const OLD_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://catalog.test/a</loc><lastmod>2024-01-02</lastmod></url>
  <url><loc>https://catalog.test/b/</loc><lastmod>2024-01-05</lastmod></url>
  <url><loc>https://catalog.test/c</loc></url>
</urlset>`;

const NEW_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://catalog.test/a</loc><lastmod>2024-02-01</lastmod></url>
  <url><loc>https://catalog.test/b</loc></url>
  <url><loc>https://catalog.test/d</loc><lastmod>2024-02-03</lastmod></url>
  <url><loc>https://catalog.test/d</loc></url>
</urlset>`;

test("normalizeLoc drops fragments and trailing slashes", () => {
  assert.equal(normalizeLoc("https://catalog.test/path/#top"), "https://catalog.test/path");
  assert.equal(normalizeLoc("https://catalog.test/"), "https://catalog.test/");
});

test("parseSitemap sorts and dedupes locations", () => {
  const entries = parseSitemap(NEW_XML);
  assert.deepEqual(entries.map((entry) => entry.loc), [
    "https://catalog.test/a",
    "https://catalog.test/b",
    "https://catalog.test/d",
  ]);
  assert.equal(entries[0].lastmod, "2024-02-01");
});

test("diffSitemaps reports added and removed urls", () => {
  const summary = diffSitemaps(parseSitemap(OLD_XML), parseSitemap(NEW_XML));
  assert.deepEqual(summary.added.map((entry) => entry.loc), ["https://catalog.test/d"]);
  assert.deepEqual(summary.removed.map((entry) => entry.loc), ["https://catalog.test/c"]);
  assert.equal(summary.unchanged, 2);
});

test("toRecords keeps lastmod only when requested", () => {
  const summary = diffSitemaps(parseSitemap(OLD_XML), parseSitemap(NEW_XML));
  assert.deepEqual(toRecords(summary, false), [
    { change: "added", loc: "https://catalog.test/d" },
    { change: "removed", loc: "https://catalog.test/c" },
  ]);
  const withLastmod = toRecords(summary, true);
  assert.equal(withLastmod[0].lastmod, "2024-02-03");
  assert.equal(withLastmod[1].lastmod, null);
});

test("parseArgs reads flags and positionals", () => {
  const options = parseArgs([
    "old.xml",
    "new.xml",
    "--format",
    "text",
    "--include-lastmod",
    "--quiet",
  ]);
  assert.equal(options.format, "text");
  assert.equal(options.includeLastmod, true);
  assert.equal(options.quiet, true);
  assert.throws(() => parseArgs(["only-one.xml"]), /expected old.xml and new.xml/);
  assert.throws(() => parseArgs(["a.xml", "b.xml", "--format", "yaml"]), /--format expects/);
});

test("jsonl helpers round trip through a file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "smdiff-"));
  const path = join(dir, "changes.jsonl");
  const records = [{ change: "added", loc: "https://catalog.test/d" }];
  await writeJsonl(path, records);
  assert.deepEqual(await readJsonl(path), records);
  assert.equal(formatJsonl([]), "");
  const text = await readFile(path, "utf8");
  assert.ok(text.endsWith("\n"));
});
