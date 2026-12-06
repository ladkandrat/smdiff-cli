import { createReadStream, createWriteStream } from "node:fs";
import { once } from "node:events";
import { createInterface } from "node:readline";

export type JsonlRecord = Record<string, unknown>;

export async function readJsonl(path: string): Promise<JsonlRecord[]> {
  const records: JsonlRecord[] = [];
  const stream = createReadStream(path, { encoding: "utf8" });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  let lineNumber = 0;
  for await (const line of lines) {
    lineNumber += 1;
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue;
    }
    try {
      records.push(JSON.parse(trimmed) as JsonlRecord);
    } catch {
      throw new Error(`invalid JSONL at ${path}:${lineNumber}`);
    }
  }
  return records;
}

export function formatJsonl(records: JsonlRecord[]): string {
  if (records.length === 0) {
    return "";
  }
  return `${records.map((record) => JSON.stringify(record)).join("\n")}\n`;
}

export async function writeJsonl(path: string, records: JsonlRecord[]): Promise<void> {
  const stream = createWriteStream(path, { encoding: "utf8" });
  stream.write(formatJsonl(records));
  stream.end();
  await once(stream, "finish");
}
