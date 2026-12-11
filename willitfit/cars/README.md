# Generated car guides

Add collector JSON files to `willitfit/data/cars/<id>.json`, then run from the repository root:

```sh
node tools/wif-car-pages.mjs --write
node tools/wif-car-pages.mjs
node tools/wif-tables.mjs
node tools/check-coherence.mjs
node --test willitfit/tests/*.test.mjs arcamera/tests/*.test.mjs assets/eco/*.test.mjs
```

The compiler has no dependencies. Without `--write`, it reports stale/missing output and exits 1. It reads only non-underscore `.json` files; an absent data directory is an empty collection. Invalid measured values or missing source references fail before any writes. Only fixture data is included in this implementation branch. After merging the collectors, run `--write` and commit the resulting pages, directory, guide counts and sitemap together.

## Restyling

`_template.html` holds the entire car page: head/social metadata, navigation, dimension cards, simulator mount, seat/unit controls, static table, FAQ, related links, store button and footer. Edit this HTML and the existing shared `guide.css` / `boot3d.css`, then regenerate. No script changes are needed for layout or styling. Keep the `{{tokens}}`, `car-content` boundary comments, script references and interactive `data-*` hooks. Ordinary text tokens are HTML escaped; JSON tokens are script-safe. The directory uses the template's outer shell and replaces the content between the boundary comments with its make-grouped list.

## Measurements and estimates

The cards preserve `null` as “Not reported”. Each reported dimension links to its indexed source and carries its `estimated` flag and optional note. Volumes, when supplied, also link to their source; volume is never converted into linear dimensions.

For calculations only, missing fields use the app's documented generic presets in `fit-core.js`: city, compact (default), generic estate, SUV (including crossover/pickup), or van (including MPV). A van without a folded length keeps its seats-up length, as in the existing simulator. These are category estimates, not measurements of the named vehicle. Every resolved input is shown separately with its source and estimate label. Each affected verdict carries “estimated inputs” and a link to this list; package dimensions link to the shared app package catalogue. The simulator uses exactly these resolved values. Its car readout links to the same inputs.

The table is rendered through the shared `carRowsHtml` / `checkBoxInCar` engine in `fit-matrix.js`, backed by `fit-core.js`. It ships all common-package rows in the HTML and keeps source annotations when switching units or seat positions. Existing curated guides and their short tables remain intact.

## Canonicals and discovery

Every collected id gets `/willitfit/cars/<id>/`. If its make/model and year range include the existing manual guide's reference year, its canonical points to that manual URL. Other generations self-canonicalize. Existing URLs and sitemap entries stay intact. The directory is linked from the home page and each generated guide; each object guide gets “See all N cars”. Related links prioritize the same make, then body type, plus four object guides.

The first market selects `trunk` for US/CA and `boot` otherwise. Titles include make, model and years; duplicate model/year entries also include generation/id so they remain unique. File ids must match the JSON id and contain only lowercase letters, digits and hyphens.

## Fixture example (no real car data)

Title: `Honda CR-V (2024–2026) trunk dimensions: what fits?`

Description: `Honda CR-V (2024–2026) trunk: opening width 111.3 cm; opening height 83 cm; floor length (seats up) 88 cm; narrowest floor width 100.5 cm; usable interior height 70 cm (estimated); floor length (seats folded) 186 cm. Compare TVs, IKEA boxes and appliances using sourced fit estimates.`

The static table contains ten rows: TV boxes, BILLY, two-box KALLAX, PAX, washer, fridge-freezer, sofa and stroller. For this fixture the TV 65 box likely fits; the TV 75 box does not fit; the fridge-freezer is tight. All verdicts disclose the estimated height. These are synthetic test inputs, not newly verified vehicle measurements.
