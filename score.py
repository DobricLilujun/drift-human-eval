#!/usr/bin/env python3
"""X9 scoring: completed annotation sheets -> tag precision, inter-annotator kappa, corrected rates.

The corrected German-only rate answers: if only a fraction p of what we call German-only really is,
what does the audit's headline rate become? Estimator is the plain design weighting -- each decode
contributes (de_only_count * p_de) in place of the raw count -- reported as a bracket using the Wilson
95% bounds of p_de; the stratum proportions come from the full (unsampled) counts, which is why the
extractor keeps N fixed and known.
"""
from __future__ import annotations

import argparse
import csv
import re
import math
import sys
from collections import Counter, defaultdict


def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    if n == 0:
        return (0.0, 1.0)
    ph = k / n
    d = 1 + z * z / n
    c = (ph + z * z / (2 * n)) / d
    h = z * math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)) / d
    return (max(0.0, c - h), min(1.0, c + h))


def cohen_kappa(a: list[str], b: list[str]) -> float:
    if len(a) != len(b) or not a:
        raise ValueError("sheets must cover the same items, aligned")
    po = sum(x == y for x, y in zip(a, b)) / len(a)
    ca, cb = Counter(a), Counter(b)
    pe = sum(ca[k] * cb[k] for k in set(ca) | set(cb)) / (len(a) ** 2)
    return (po - pe) / (1 - pe) if pe < 1 else 1.0


# a human label counts as confirming each automated tag when it agrees on the language; "A" with
# the automated language among the stated pair counts as partial, scored 0.5 -- reported separately.
# "shared" is the tag for a form that is valid Luxembourgish AND identical in German, so either
# reading confirms it; leaving it out would report a precision of 0 for a category the tag defines as
# true in both languages.
CONFIRM = {"de": {"G"}, "lb": {"L"}, "en": {"E"}, "fr": {"F"}, "other": {"X"}, "shared": {"L", "G"}}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet_a")
    ap.add_argument("sheet_b")
    ap.add_argument("--de-strata", default="",
                    help="unsampled de_only counts per group as group=N pairs, from the tagger: "
                         "they fix the design weights for the corrected rate")
    a = ap.parse_args()

    def load(path):
        with open(path, newline="") as fh:
            return sorted((r for r in csv.DictReader(fh) if r["human_label"].strip()),
                          key=lambda r: r["item_id"])
    A, B = load(a.sheet_a), load(a.sheet_b)
    if [r["item_id"] for r in A] != [r["item_id"] for r in B]:
        raise SystemExit("sheets must cover the same items")
    if not A:
        print("no completed rows yet -- this is the shape of the report, not a result:")
        for tag in ("de", "other", "lb", "shared"):
            print(f"  {tag:6s}: n=0 precision=- kappa=-")
        return 1

    rows = list(zip(A, B))
    print(f"n={len(rows)} items; kappa(annotators) = {cohen_kappa([r[0]['human_label'] for r in rows], [r[1]['human_label'] for r in rows]):.3f}")
    bycat = defaultdict(list)
    for ra, rb in rows:
        bycat[ra["automated_tag"]].append((ra["human_label"], rb["human_label"]))
    for tag in sorted(bycat):
        pairs = bycat[tag]
        def agree(h1, h2, t):
            want = CONFIRM.get(t, set())
            s = [1.0 if h in want else (0.5 if h.startswith("A") and "language" in h else 0.0) for h in (h1, h2)]
            return None if None in s else (s[0] + s[1]) / 2
        scored = [v for v in (agree(x, y, tag) for x, y in pairs) if v is not None]
        n = len(scored)
        k = sum(scored)
        lo, hi = wilson(round(k), n) if n else (0, 0)
        print(f"  {tag:6s}: n={n:3d}  precision={k / n:.3f} [Wilson {lo:.3f}, {hi:.3f}]"
              f"   (A-vs-B exact agree on this category: {sum(x == y for x, y in pairs) / len(pairs):.3f})")
        if tag == "de" and a.de_strata:
            p_hat, plo, phi = k / n, lo, hi
            for pair in (x for x in re.split(r"[\s,]+", a.de_strata.strip()) if x):
                g, cnt = pair.split("=")
                cnt = float(cnt)
                print(f"      corrected de-only share in group '{g}': "
                      f"{cnt * p_hat:.0f} of {cnt:.0f}  [{cnt * plo:.0f}, {cnt * phi:.0f}]")
    return 0


if __name__ == "__main__":
    sys.exit(main())
