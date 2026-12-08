#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { formatJsonl, type JsonlRecord } from "./jsonl.ts";
import { parseSitemap, toIndex, type SitemapEntry } from "./sitemap.ts";

export type OutputFormat = "jsonl" | "text";

export type CliOptions = {
  oldPath: string;
  newPath: string;
  format: OutputFormat;
  outPath: string | null;
  includeLastmod: boolean;
  quiet: boolean;
};

export type DiffSummary = {
  added: SitemapEntry[];
  removed: SitemapEntry[];
  unchanged: number;
};

export function diffSitemaps(previous: SitemapEntry[], next: SitemapEntry[]): DiffSummary {
  const before = toIndex(previous);
  const after = toIndex(next);
  const added: SitemapEntry[] = [];
  const removed: SitemapEntry[] = [];
  let unchanged = 0;
  for (const [loc, entry] of after) {
    if (before.has(loc)) {
      unchanged += 1;
    } else {
      added.push(entry);
    }
  }
  for (const [loc, entry] of before) {
    if (!after.has(loc)) {
      removed.push(entry);
    }
  }
  const byLoc = (a: SitemapEntry, b: SitemapEntry): number => a.loc.localeCompare(b.loc);
  return { added: added.sort(byLoc), removed: removed.sort(byLoc), unchanged };
}

export function toRecords(summary: DiffSummary, includeLastmod: boolean): JsonlRecord[] {
  const build = (change: string, entry: SitemapEntry): JsonlRecord => {
    const record: JsonlRecord = { change, loc: entry.loc };
    if (includeLastmod) {
      record.lastmod = entry.lastmod;
    }
    return record;
  };
  return [
    ...summary.added.map((entry) => build("added", entry)),
    ...summary.removed.map((entry) => build("removed", entry)),
  ];
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    oldPath: "",
    newPath: "",
    format: "jsonl",
    outPath: null,
    includeLastmod: false,
    quiet: false,
  };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--format") {
      const value = argv[index + 1];
      if (value !== "jsonl" && value !== "text") {
        throw new Error("--format expects jsonl or text");
      }
      options.format = value;
      index += 1;
    } else if (arg === "--out") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("-")) {
        throw new Error("--out expects a file path");
      }
      options.outPath = value;
      index += 1;
    } else if (arg === "--include-lastmod") {
      options.includeLastmod = true;
    } else if (arg === "--quiet") {
      options.quiet = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown flag ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 2) {
    throw new Error("expected old.xml and new.xml");
  }
  options.oldPath = positional[0];
  options.newPath = positional[1];
  return options;
}

function renderText(summary: DiffSummary): string {
  const lines = [
    ...summary.added.map((entry) => `+ ${entry.loc}`),
    ...summary.removed.map((entry) => `- ${entry.loc}`),
  ];
  return lines.length === 0 ? "" : `${lines.join("\n")}\n`;
}

export async function run(argv: string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`smdiff: ${(error as Error).message}\n`);
    return 2;
  }
  try {
    const [oldXml, newXml] = await Promise.all([
      readFile(options.oldPath, "utf8"),
      readFile(options.newPath, "utf8"),
    ]);
    const summary = diffSitemaps(parseSitemap(oldXml), parseSitemap(newXml));
    const records = toRecords(summary, options.includeLastmod);
    const body = options.format === "jsonl" ? formatJsonl(records) : renderText(summary);
    if (options.outPath !== null) {
      await writeFile(options.outPath, body, "utf8");
    } else {
      process.stdout.write(body);
    }
    if (!options.quiet) {
      const changes = summary.added.length + summary.removed.length;
      process.stderr.write(
        `${changes} changes: ${summary.added.length} added, ${summary.removed.length} removed, ${summary.unchanged} unchanged\n`,
      );
    }
    return summary.added.length + summary.removed.length === 0 ? 0 : 1;
  } catch (error) {
    process.stderr.write(`smdiff: ${(error as Error).message}\n`);
    return 2;
  }
}

const entryPoint = process.argv[1];
if (entryPoint !== undefined && import.meta.url === pathToFileURL(entryPoint).href) {
  run(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
