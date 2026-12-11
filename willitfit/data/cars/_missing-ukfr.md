# Missing UK & France car boot dimensions

Checked on **2026-12-11** (Pass 1 + Pass 2 on `gemini/wif-cars-ukfr2`). Pass 2 added **113 new generation/body JSON files** (bringing the repository from 300 to **413 car files**), resolving **22 of the 24 models** originally listed in Pass 1's `_missing-ukfr.md` via public Wayback Machine copies of `km77.com` (`mediciones-propias`) and `ridc.org.uk`.

## Remaining incomplete UK/FR/European models (need linear boot dimensions in a future pass)

| Car (generation) | Markets | What was found | What is still missing |
| --- | --- | --- | --- |
| **Škoda Kodiaq** (2nd gen, 2024–) | UK, FR, DE | Official Skoda Storyboard PDF gives VDA volume `910 L` (5-seat) / `845 L` (7-seat, 3rd row down) and loading sill `757–759 mm`. Wayback copy of `km77.com` (`20260306181118`) had empty (`-`) boot cells. | Linear floor length, width between arches, and tailgate opening dimensions. |
| **MINI Countryman** (3rd gen U25, 2024–) | UK, FR | Live `km77.com` / `ridc.org.uk` sit behind bot walls (not bypassed); no Wayback snapshot found for `mini-countryman/2024/mediciones-propias`. Previous F60 (`mini-countryman-2017.json`) and R60 (`mini-countryman-2011.json`) are included. | All linear boot dimensions. |
| **Peugeot Traveller** (2016–) | UK, FR | Wayback copy of `km77.com` (`20260311204857`) had no Maletero measurement table. Sibling Citroën SpaceTourer XL (`citroen-spacetourer-2016.json`) is included from Wayback RiDC (not silently copied to Traveller). | Direct linear boot dimensions. |
| **Toyota Proace City Verso / Proace Verso** (2016– / 2020–) | UK, FR | No Wayback snapshots found for km77 `mediciones-propias` or RiDC pages under tested slugs. | All linear boot dimensions. |
| **Renault Trafic Passenger** (3rd gen, 2014–) | UK, FR | No Wayback snapshot found for km77 `mediciones-propias` or RiDC. | All linear boot dimensions. |
| **Nissan Townstar** (2022–) | UK, FR | No Wayback snapshot found for km77 `mediciones-propias` or RiDC. | All linear boot dimensions. |
| **Dacia Logan MCV** (2nd gen, 2013–2020) | UK, FR | No Wayback snapshot found for km77 `mediciones-propias`; live `ridc.org.uk` sits behind bot wall (not bypassed). | All linear boot dimensions. |
| **Fiat Doblò** (2nd gen 2010–2022 & 3rd gen 2022–) | UK, FR, IT | Wayback RiDC copy of 7-seat Doblò Family (`fiat-doblo-multijet-family-13-5dr-estate`) reports opening `1198 × 1174 mm`, floor width `1152 mm`, behind 3rd row `220 mm` (below 30 cm plausibility threshold), 3rd row folded `530 mm`, 2nd row folded `1350 mm`. Needs 5-seat Doblò measurement for standard configuration. | Standard 5-seat floor length (2nd gen) and all linear dimensions for 3rd gen (2022–). |
| **Fiat Tipo Estate / Station Wagon** (2016–) | UK, FR, IT | Hatchback (`fiat-tipo-2016.json`) is included; Station Wagon `mediciones-propias` was not archived on Wayback under tested slugs. | Estate linear boot dimensions. |
| **MG5 EV** (2020–) & **MG Marvel R** (2021–) | UK, FR | Official volumes `464–578 L` (MG5) and `357 L` (Marvel R); no Wayback km77 `mediciones-propias` or RiDC copies found. | All linear boot dimensions. |
| **MG HS** (1st gen, 2019–2024) | UK, FR | 2nd gen (`mg-hs-2024.json`) is included; 1st gen (`463 L` VDA) not archived in Wayback km77/RiDC under tested slugs. | 1st gen linear boot dimensions. |
| **SEAT Alhambra** (2nd gen, 2010–2020) | UK, FR, DE | Wayback km77 copy (`20260309101703`) lists only VDA volume `658–809 L` with `-` for linear dimensions. Twin VW Sharan (`volkswagen-sharan-2010.json`) is included from Wayback RiDC (not silently copied). | Direct linear boot dimensions. |
| **Volkswagen Up!** (2011–2023) | UK, FR, DE | Wayback km77 copy (`20201203015037`) lists only VDA volume `213–251 L` with `-` for linear dimensions. | Direct linear boot dimensions. |
| **Opel / Vauxhall Meriva B** (2010–2017) | UK, FR, DE | Wayback km77 copy (`20260212220855`) contained transposed depth/width cells (`103` depth × `64` width) and was intentionally skipped. | Clean RiDC or manufacturer linear measurements. |
| **BMW 5 Series Touring** (8th gen G61, 2024–) | UK, FR, DE | Wayback km77 copy for i5 Touring (`20260208013420`) reported an anomalous `80 cm` width (114 × 80 × 44 cm) and was skipped pending verification. Previous G31 (`bmw-5-series-touring-2017.json`) is included. | Verified floor width and opening dimensions. |
| **BMW 2 Series Active Tourer** (F45, 2014–2021) & **Gran Tourer** (F46, 2015–2022) | UK, FR, DE | 2nd gen U06 Active Tourer (`bmw-2-series-active-tourer-2022.json`) is included; F45/F46 not archived under tested km77 slugs. | Direct linear boot dimensions. |
| **Mercedes-Benz Vito Tourer** (W447, 2014–) | UK, FR, DE | Passenger V-Class Long (`mercedes-v-class-2014.json`) is included; Vito Tourer not separately archived. | Direct linear boot dimensions. |
| **Audi A4 Avant** (B8, 2008–2015) | UK, FR, DE | Wayback km77 copy (`20240815054433`) listed only `490 L` with `-` for linear dimensions. B9 Avant (`audi-a4-avant-2015.json`) is included. | Direct linear boot dimensions. |
| **Renault Mégane** (3rd gen, 2008–2016) & **Clio** (3rd gen, 2005–2012) | UK, FR | Wayback km77 copy for Mégane 3 (`20260416144237`) listed only `372 L` with `-` for linear dimensions. Clio 4/5 and Mégane 4/E-Tech are included. | Direct linear boot dimensions. |
| **Nissan Qashqai** (1st gen J10, 2007–2013) | UK, FR | Wayback km77 copy (`20260416173822`) listed only `400 L` with `-` for linear dimensions. J11 and J12 are included. | Direct linear boot dimensions. |
| **Honda Jazz** (3rd gen GK, 2015–2020) | UK, FR | 4th gen GR (`honda-jazz-2020.json`) is included; 3rd gen not archived under tested km77 slugs. | Direct linear boot dimensions. |
| **Kia Carens** (4th gen RP, 2013–2019) | UK, FR | Wayback km77 copy (`20260418134603`) reported `27 cm` behind 3rd row (below 30 cm threshold) and `137 cm` max width rather than narrowest wheel-arch width; skipped. | Narrowest floor width and 5-seat floor length. |

## Pass 2 resolved records from Pass 1's `_missing-ukfr.md`

Resolved via public Wayback Machine copies of `km77.com` (`mediciones-propias`):
- `renault-scenic-e-tech-2024.json`, `renault-megane-e-tech-2022.json`, `dacia-duster-2024.json`, `citroen-c3-2024.json`, `citroen-c3-aircross-2024.json`, `peugeot-5008-2024.json`, `peugeot-408-2022.json`, `skoda-octavia-2020.json`, `mg-mg4-2022.json`, `mg-hs-2024.json`, `mg-zs-2024.json`, `byd-seal-u-2024.json`, `byd-dolphin-2023.json`, `toyota-c-hr-2023.json`, `volkswagen-tiguan-2024.json`, `opel-grandland-2024.json`, `fiat-500e-2020.json`, `fiat-600-2023.json`, `bmw-1-series-2024.json`, `mini-cooper-2024.json`, `audi-q4-e-tron-2021.json`, `cupra-born-2021.json`, `mercedes-eqa-2021.json`, `ford-explorer-ev-2024.json`.

> **Upgrade note for future passes:** The 105 files sourced from Wayback Machine copies of `km77.com` (`kind: "archive"`) carry measured `floorLengthSeatsUp`, measured narrowest `floorWidth`, and measured parcel-shelf `height`, with `openingWidth` explicitly flagged `"estimated": true` from narrowest floor width and `openingHeight` / `floorLengthSeatsDown` set to `null`. Replacing those estimates with direct RiDC Wayback snapshots or manufacturer technical sheets will further tighten aperture and folded-seat verdicts.

## Skipped because already covered on `origin/main` (US / Pass 1 collectors)

- **Tesla Model Y (pre-Juniper)** (`tesla-model-y-2020.json` — Juniper refresh added as `tesla-model-y-2025.json`)
- **Tesla Model 3** (`tesla-model-3-2017.json`)
- **Toyota RAV4** (`toyota-rav4-2019.json`, `toyota-rav4-2013.json`)
- **Honda CR-V** (`honda-cr-v-2023.json`, `honda-cr-v-2017.json`, `honda-cr-v-2012.json`)
- **Honda HR-V** 2nd gen (`honda-hr-v-2016.json` — European 3rd gen e:HEV added as `honda-hr-v-2021.json`)
- **BMW X3** F25 & G01 (`bmw-x3-2011.json`, `bmw-x3-2018.json` — 4th gen G45 added as `bmw-x3-2024.json`)
- **Mercedes-Benz GLC** (`mercedes-benz-glc-2016.json`, `mercedes-benz-glc-2023.json`) & **GLB** (`mercedes-benz-glb-2020.json`)
- **Mazda 3 Hatchback** BP (`mazda-3-hatchback-2019.json` — previous 3rd gen BM/BN added as `mazda-3-2013.json`)
- **Hyundai Tucson** (`hyundai-tucson-2016.json`, `hyundai-tucson-2020.json`, `hyundai-tucson-2022.json`)
- **Kia Sportage** (`kia-sportage-2011.json`, `kia-sportage-2017.json`, `kia-sportage-2021.json`)
- **Mazda CX-5** (`mazda-cx-5-2017.json`, `mazda-cx-5-2013.json`)
- **Audi Q5** (`audi-q5-2018.json`, `audi-q5-2009.json`)
