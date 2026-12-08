# Բլոտի դպրոց · Blot School

An Armenian-only, local-first Bazar-Blot school. Built with React, TypeScript and Vite. Start from the deck and partnerships, then learn trump rules, bidding, declarations, team play, counting and endgames.

## Խաղալ Բլոտ

`blot` պանակում գործարկեք `npm install`, ապա՝ `npm run play`։ Բացեք հրամանի ցուցադրած հասցեն։ Սովորաբար այն [տեղային 4191 հասցեն](http://localhost:4191/) է։ Կարող եք մենակ խաղալ երեք համակարգչային խաղացողների հետ կամ ստեղծել ընկերների սենյակ։ Յուրաքանչյուր բաժանումից հետո տեսնում եք ձեր հայտերի ու քայլերի վերլուծությունը։

Ընկերների հետ նույն Wi-Fi ցանցում խաղալու համար ստեղծեք սենյակ և փոխանցեք հրավերի հղումը։ Սենյակի ստեղծողը սկսում է խաղը, իսկ ազատ տեղերը զբաղեցնում են համակարգչային խաղացողները։ Էջը նույն ներդիրում թարմացնելիս խաղացողը վերադառնում է իր տեղը։ Սենյակները պահվում են սերվերի հիշողության մեջ և փակվում են սերվերը վերագործարկելիս կամ 12 ժամ անգործությունից հետո։

Տարբեր ցանցերից խաղալու համար տեղակայեք `blot/play` պանակը Node.js աշխատեցնող սերվերում և գործարկեք `node blot-server.mjs`։ Հասարակական HTTPS հասցեն ուղղեք այդ սերվերին։ Ծրագիրն ընդունում է հոսթինգի `PORT` փոփոխականը։ Խաղի վիճակի համար օգտագործեք մեկ աշխատող սերվերային գործընթաց։

`npm run build` հրամանը հավաքում է դպրոցը և մենախաղի ֆայլերը դնում `dist/play/` պանակում։ Ստատիկ հոսթինգում աշխատում են մենախաղն ու վերլուծությունը։ Ընկերների սենյակների համար նույն հասցեում պետք է հասանելի լինի նաև `/api/rooms` սերվերը։ Շարժիչը առանձին վերակառուցելու համար գործարկեք `npm run build:engine`, իսկ խաղն ու սենյակները ստուգելու համար՝ `npm run test:play`։

## Run

Requires Node.js 20.19+ or 22.12+ and npm.

```sh
cd blot
npm install
npm run dev
```

Open the URL printed by Vite (normally http://localhost:5173). From inside the `blot` directory, omit `cd blot`.

```sh
npm run build      # TypeScript check and static production build in dist/
npm run preview    # Serve the production build
npm test           # Rules, scoring, AI fairness, curriculum and storage tests
npm run test:e2e   # Real-browser learning, practice and mobile checks
```

Browser tests use an installed Google Chrome when available, otherwise Playwright Chromium. If neither is installed, run `npx playwright install chromium` first. The test server is started automatically; an existing server on port 5173 is reused locally.

## Watch with Armenian narration

The [9-minute video guide](https://areg06.github.io/randomprojects/blot/#video) explains the rules and learning tools with Armenian synthetic narration, illustrated examples, 16 chapters, captions, and a transcript. The video player saves your position with the rest of your progress, including in export/import backups. You can also [download the MP4](https://areg06.github.io/randomprojects/blot/video/blot-guide.mp4).

Video production sources and credits are documented in [video/README.md](video/README.md).

## Start with the visual tutorials

Open the [visual guide](https://areg06.github.io/randomprojects/blot/#guide) to explore the seating map, card strength and points, trick replays, legal-move decision paths, and the complete deal cycle. Then try the [guided first hand](https://areg06.github.io/randomprojects/blot/#walkthrough): every bid, card and collection waits for your action and explains what changed.

The home screen's learning map links all 24 lessons and marks your next step. Lessons include clickable vocabulary, common confusions and focused interactive diagrams. Exercises offer two levels of hints and rule-specific feedback.

The guided hand resumes at its saved action and is included in progress backups. It is separate from the ordinary practice match; completing it does not claim a match win or automatically pass lessons. Existing version-one saves and backups remain compatible.

## Included

- 24 fully authored Armenian lessons in six chapters, 48 exercises and 72 checkpoint questions.
- 12 replayable strategy challenges, a searchable 24-term glossary and a complete rules reference.
- Full four-player solo matches: you and Ani versus Aram and Davit.
- Three bot difficulty/coaching levels. Advanced bots sample possible unseen hands using public history; they cannot access actual hidden opponent hands.
- Bidding, Boy, Kontra/Rekontra, declarations, Blot-Reblot, Kaput, reverse Kaput, and 101/301-point matches.
- Per-hand scoring explanations, decision review and revealed hands after a deal ends.
- Local progress, skill accuracy, saved matches, responsive layouts, keyboard support and reduced motion.

## Rules profile

The app uses **Ուսուցողական բազար բլոտ v1**, based on Reblot's published Armenian rules with explicit app conventions. See [RULES.md](RULES.md) and the in-app reference. Other tables may use different house rules. The same deterministic rules engine powers the table and exercise validation.

The educational profile uses four consecutive passes, strict integer bid raises, mandatory undertrumping when required, half-down score conversion, automatic reveal of announced combinations, and a consistent target-score finish rule. It omits Reblot's delayed-finish restrictions; reverse Kaput still ends the match immediately.

## Data and architecture

Everything runs in the browser. No account, API key, server, paid AI service or external runtime request is needed. Armenian fonts are bundled locally. Course progress and the unfinished match use versioned localStorage keys `blot-school-progress-v1` and `blot-school-match-v1`. Browser storage settings or clearing site data affect saved progress.

`src/game` holds the pure engine, observation boundary and bots; `src/content` contains authored lessons and scenarios; `src/components` contains teaching, playing and reference screens. Hash navigation works on a static host without special route rewrites. Course badges reflect completed learning and practice milestones; they are not a claim of tournament-level playing strength.

This project is self-contained in `blot/`; neighboring projects are untouched.
