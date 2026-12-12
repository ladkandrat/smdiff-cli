# smdiff-cli

`smdiff` compares two `sitemap.xml` files and prints the URLs that appeared or disappeared between crawls. The default output is JSONL so the result can be appended to a log archive or streamed into another tool.

## Quick start

```sh
node --experimental-strip-types src/smdiff.ts archive/2024-05-01.xml archive/2024-05-08.xml
```

```text
+ https://catalog.test/products/desk-lamp
- https://catalog.test/products/old-stool
2 changes: 1 added, 1 removed, 118 unchanged
```

The `+` and `-` lines go to stdout; the count line goes to stderr. Exit code is `1` when anything changed, so the command can gate a scheduled job.

## Flags

| Flag | Default | Meaning |
| --- | --- | --- |
| `--format jsonl` or `--format text` | `jsonl` | One record per change, or `+`/`-` lines |
| `--out PATH` | stdout | Write the rendered output to PATH |
| `--include-lastmod` | off | Add the `lastmod` value from the sitemap to each JSONL record |
| `--quiet` | off | Suppress the summary line on stderr |

Positional arguments are the old and new sitemap, in that order.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | No added or removed URLs |
| `1` | At least one change |
| `2` | Usage error, unreadable file, or invalid flag value |

## JSONL records

```json
{"change":"added","loc":"https://catalog.test/products/desk-lamp"}
{"change":"removed","loc":"https://catalog.test/products/old-stool","lastmod":"2024-04-18"}
```

Locations are normalized: fragments are dropped, trailing slashes are trimmed, and duplicates inside one file collapse to the first entry. `lastmod` appears only with `--include-lastmod`.

## Tests

```sh
node --experimental-strip-types --test tests/smdiff.test.ts
```

Tests cover normalization, duplicate handling, the added/removed split, flag parsing, and JSONL round trips.
