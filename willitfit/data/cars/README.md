# Will It Fit — car cargo dimensions

This branch's checked-out dataset, read on **2026-12-11**: **124 generation/body files**, **124 distinct source URLs** (126 source entries): 1 brochure, 54 comparator, 1 manufacturer, 11 press-kit, 59 ridc. All local files include the US market. Pass 2 retains **59 new files** beyond the original 65-file baseline. Another collector merged 176 European records while this pass ran; 21 overlapping generations were removed from this branch instead of duplicating them or editing their markets. The combined count requires integration with current main; 124 is the local snapshot, not the merged-site total. See [_missing.md](_missing.md) for the exact skips and remaining priorities.

Run the dependency-free validator from anywhere:

```sh
node tools/wif-cars-check.mjs
```

The script resolves the data directory relative to itself. For validation fixtures, an optional first argument selects a different directory. It exits 1 on invalid JSON, schema errors, missing minimum dimensions, bad source indices or implausible measurements.

## Reading the figures

- One file represents one generation and body. US model years determine the ID/year range; they can start a year later than European registration years. `years` is the covered model-year range, not a promise that every trim/year has been measured. The source and notes identify the sampled vehicle. A refresh is not automatically a new generation; the Tesla entries deliberately cover only the earlier body/update state.
- **63 files consist entirely of estimated US transfers from European measurements/specifications.** Every populated dimension in those files has `estimated: true` and explains the transfer. Two Rogue files combine US lengths/heights with estimated X-Trail widths/apertures. A shared generation does not establish identical cargo trim, floor, spare, battery or seat positions. These are starting points for later US verification.
- **26 files have at least one directly published/measured US opening dimension.** Other files use a disclosed floor-width proxy where an aperture was unavailable. A proxy is not a measured opening or a guaranteed minimum clearance. Do not turn it into an unconditional fit verdict.
- Floor width normally comes from published wheelhouse clearance, RiDC's narrowest floor width or km77's minimum trunk width, never exterior vehicle width. Two weak estimates need particular care: Murano 2025 uses Nissan's general cargo width because its narrowest width is unknown; Defender 130 uses the smaller general width because its manufacturer's two width figures conflict. Both floor widths and their aperture proxies are explicitly estimated and may not establish usable clearance. Internal cargo height and aperture height are distinct. RiDC aperture height is not copied into internal `height`.
- For three-row vehicles, `floorLengthSeatsUp` means behind the upright third row when known. Some sources measured only with the third row folded: their `floorLengthSeatsUp` stays null and `floorLengthSeatsDown` explicitly says **third row ONLY folded, second row upright**. Read that note; it is not the all-rear-seats-down length. The fixed shared schema has no separate second-row field.
- Centimetres are rounded to one decimal: inches × 2.54; millimetres ÷ 10. Original measurements appear in notes. Volumes retain original cubic feet; litres converted from them use 1 cu ft = 28.316846592 L, rounded to one decimal. Null volumes mean unavailable/not collected, not zero. Published volume methods differ and volumes do not establish that a rigid object fits.
- SteadyHome's individual vehicle pages attribute their US tape measurements to Dominick Prevete, July 2026. They measure floor length inside the sill lip and disclose floor position, drivetrain and unmeasured configurations. Source scope and measurement conditions are retained; their scooter verdicts are not imported. See each linked page for its attribution/licence. Car and Driver's pages are published specifications, not our own tape measurements.
- The older Tahoe source reports 11.10 in (28.2 cm) behind row three, below the requested 30 cm length range. That field remains null with the original figure in its note, pending verification; its folded length qualifies the file.
- Ford's Explorer sheet gives 48.1 in between wheelhouses and 47.6 in at the lower opening. The comparator conflates them; the file uses the primary sheet. The Bronco Sport file uses the MY2025 standard 1.5L/tire-mobility-kit column; spare/Sasquatch variants differ. RAV4 uses the non-Prime MY2024 LE floor, not the higher Prime floor.

`estimated: false` means the cited source actually reports that dimension on its specified variant. It does not mean every example of that generation was measured. Unknown dimensions are `{ "value": null }`. Do not infer linear dimensions from cargo volume.

## US pass 2 scope and verification

- **59 retained new files**: 41 rely entirely on disclosed European-to-US estimates; 18 include published US dimensions. Seven of the additions have directly published US apertures (CX-50, CX-70, CX-90, Expedition/MAX and Navigator/L). The other US-spec additions use clearly marked aperture proxies. Source-backed figures are not our own tape measurements.
- European donors are identified in every populated dimension note. Outlander Sport uses the original Mitsubishi ASX (not the Renault-derived 2023 European ASX), and European registration years differ from US model-year IDs. These donor measurements require US verification before a purchase/loading decision.
- Mazda's CX-70 sheet distinguishes its **42.0 in opening** from **43.7 in wheelhouse clearance**; the comparator conflates them. CX-70/CX-90 maximum folded lengths require the **front seats fully forward**. Those conditions are retained in the data. The CX-90 all-seats-up length is unreported and remains null.
- GLB and the current GLE samples are explicitly two-row/five-seat configurations. Defender 130 is eight-seat; Model X is seven-seat. No unmeasured third-row layout is silently substituted. Model X's retained folded length is behind row two with only row three folded. EV9 provides a separate all-rear-rows-folded length, which is used.
- km77's height is measured to the luggage cover, not to the roof. It is labelled as such where retained; absent heights stay null. km77 VDA volumes were not transferred to US variants.
- Existing schema validation and all `willitfit/tests/*.test.mjs` tests are run alongside generation. `node tools/wif-car-pages.mjs --write` is the only writer of page HTML. No device is needed for this data-only collection.

```sh
node tools/wif-cars-check.mjs
node tools/wif-car-pages.mjs --write
node --test willitfit/tests/*.test.mjs
```

## Shared format

IDs are lowercase kebab-case `make-model-generation`, with a body qualifier where necessary: `honda-civic-hatchback-2022`, `jeep-grand-cherokee-l-2021`. The following is the shared illustrative format supplied for this collection; the numbers and placeholder links are an example, not the collected CR-V record.

```json
{
  "id": "honda-cr-v-2023",
  "make": "Honda",
  "model": "CR-V",
  "generation": "6th generation (2023–)",
  "years": "2023–2026",
  "body": "suv",
  "markets": ["US", "CA"],
  "names": { "en-US": "Honda CR-V", "en-GB": "Honda CR-V", "fr-FR": "Honda CR-V" },
  "trunkWord": { "en-US": "trunk", "en-GB": "boot", "fr-FR": "coffre" },
  "cm": {
    "openingWidth": { "value": 103.1, "estimated": false, "src": 0, "note": "liftgate opening width, max" },
    "openingHeight": { "value": 79.0, "estimated": false, "src": 0 },
    "floorLengthSeatsUp": { "value": 99.6, "estimated": false, "src": 0, "note": "SAE L204 converted from 39.2 in" },
    "floorWidth": { "value": 104.9, "estimated": false, "src": 0, "note": "between wheel arches" },
    "height": { "value": null },
    "floorLengthSeatsDown": { "value": 183.4, "estimated": false, "src": 1 }
  },
  "volume": { "litresSeatsUp": 1113, "cuFtSeatsUp": 39.3, "src": 0 },
  "sources": [
    { "name": "Honda News – 2025 CR-V specifications", "kind": "manufacturer", "url": "https://…", "read": "2026-12-11" },
    { "name": "Wayback copy of …", "kind": "archive", "url": "https://web.archive.org/web/2025…/https://…", "read": "2026-12-11" }
  ]
}
```

`body`: `hatchback | sedan | estate | suv | mpv | van | pickup | coupe`.
`markets`: country codes such as `US`, `CA`, `UK`, `FR`, `DE`; list only where that name is sold. Source country is described in notes and does not by itself add a market. The Rogue files therefore do not list UK, where the related vehicle is named X-Trail.

`kind`: `manufacturer | press-kit | brochure | comparator | open-data | ridc | archive`. An archived RiDC page remains `ridc`. `src` is a zero-based index into that file's `sources`. Every populated centimetre measurement needs a boolean `estimated` and valid `src`; every derived estimate needs a note explaining its method. Optional translations need not exist for uncollected locales. Both volume values may be null; `src` is then optional.

A publishable record needs a floor length (upright or folded), floor width and at least one opening dimension. Keep incomplete candidates in `_missing.md`. Skip an existing ID owned by another collector; do not overwrite it to add a market. Pickups are excluded from this pass. Read public sources; use another source/public archive when blocked, and do not bypass bot walls, CAPTCHA or logins. Collect these few dimensions per vehicle, not complete third-party databases.

Validation covers openings 40–200 cm, lengths 30–350 cm, floor width 40–200 cm and internal height 30–200 cm. It checks structure and ranges, not source truth, market equivalence, or actual loading clearance. The existing generator writes the car pages, related links, hub and sitemap from these records. The native app is unchanged. Generated fit tables also use disclosed generic presets for absent dimensions; a qualifying data file does not establish a measured fit for every object.
