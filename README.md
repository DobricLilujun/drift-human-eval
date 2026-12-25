# Word audit (double-blind human validation)

A self-contained web page for the word-level audit: two reviewers independently judge single words
inside model output, so an automatic language tag can be measured against human judgement instead of
asserted. No build step, no server, no accounts — the whole app is three files plus the item list.

**Live site:** https://marvelous-llama-5851e9.netlify.app
(the repository is connected to Netlify — a push here becomes a new version.)

## What a reviewer does

1. Opens the page, picks reviewer **A** or **B**.
2. Reads a word and the sentence it actually appeared in, and answers one of `L G E F X A`
   (Luxembourgish / German / English / French / neither / ambiguous). Keys work, so a row goes fast.
3. Progress and answers are kept in the browser's `localStorage` — the page can be closed at any point
   and resumed on the same device.
4. Presses *download my answers* to get `x9_annotator_A.csv` (or `_B.csv`) and sends that file back.

Nothing is uploaded anywhere: there is no backend, no analytics and no network call in `app.js`.
The only way answers leave the browser is the CSV the reviewer downloads.

## Blinding

The page renders only the item id, the word and its context. The automated tag, the machine's
dictionary hints, the run group and the translation direction are carried in the data file purely so
the exported CSV is self-describing for scoring, and they are never displayed. Item order is shuffled
at build time (`lcg` seed in `tools/build_items.py`) so that items sharing an automated tag are not
presented in blocks.

This is **blind by presentation, not by cryptography**: a reviewer determined to look can open the
data file. The point of the design is that an honest reviewer never sees the machine's guess, and the
answer key stays out of the reviewer's way.

## Layout

```
index.html      the three screens: instructions, item, menu (+ help overlay)
styles.css      presentation; no framework, no fonts fetched
app.js          state, keyboard control, CSV export — no dependencies
data/items.js   window.X9_ITEMS: 1,600 items in presentation order
tools/build_items.py   regenerates data/items.js from the extracted sample (stratified)
score.py        scoring: tag precision per category, Cohen's kappa, design-weighted corrected rate
```

## Scoring a returned pair of sheets

```sh
python3 score.py x9_annotator_A.csv x9_annotator_B.csv \
    --de-strata behaviour=NNN,intervention=NNN
```

Reports, per automated category, the precision the humans grant it, the agreement between the two
reviewers, and the corrected rate with a Wilson 95% interval. Only rows with a `human_label` count;
the two sheets must cover the same items.

`--de-strata` takes the *unsampled* per-group counts from the tagger output — they are what turn a
sampled precision into a corrected rate over the whole corpus, so they must come from the full run,
not from this sample.

## Privacy

The word list is derived from a public benchmark's public sentences plus model output; it contains no
accounts, no names and no paths. Reviewers' identities are just the letters A and B.
