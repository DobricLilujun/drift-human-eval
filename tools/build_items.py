#!/usr/bin/env python3
"""Regenerate data/items.js from the stratified sample CSV produced by the study's extractor.

    python3 tools/build_items.py <x9_items.csv>

The CSV columns are item_id, group, direction, automated_tag, word, context, evidence_hints. They are
written out under short keys (id/w/c/g/d/t/h) because the browser ships this file: the labels the page
hides are still in it, so keep it small and do not add free-text fields that could leak a run name.
Presentation order is a seeded Fisher-Yates shuffle, so items that share an automated tag never arrive
in a block. The seed is recorded in the header comment so the file can be reproduced byte for byte.
"""
from __future__ import annotations
import csv, json, sys

SEED = 20261226

def shuffle(items: list[dict], seed: int) -> list[dict]:
    order = list(range(len(items)))
    s = seed
    for i in range(len(order) - 1, 0, -1):
        s = (1103515245 * s + 12345) % (2 ** 31)
        j = int(s / 2 ** 31 * (i + 1))
        order[i], order[j] = order[j], order[i]
    return [items[i] for i in order]

def main() -> int:
    src = sys.argv[1]
    with open(src, newline="") as fh:
        rows = list(csv.DictReader(fh))
    recs = [{"id": r["item_id"], "w": r["word"], "c": r["context"], "g": r["group"],
             "d": r["direction"], "t": r["automated_tag"], "h": r["evidence_hints"]} for r in rows]
    out = shuffle(recs, SEED)
    body = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open("data/items.js", "w", encoding="utf-8") as fh:
        fh.write(f"/* {len(out)} items, seeded shuffle seed={SEED}, from {src.split('/')[-1]} "
                 f"-- regenerate with tools/build_items.py */\n")
        fh.write("window.X9_ITEMS = " + body + ";\n")
    print(f"data/items.js: {len(out)} items")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
