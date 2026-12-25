# Film Ledger · private code review

Film Ledger helps two people choose a movie based on what they have seen, which films they own, and how many film lists a viewing would advance. This standalone review edition uses fictional profiles **Kai** and **Ava**. The sample ratings, viewing dates, watchlists, purchases, streaming changes and theater schedules are illustrative.

## Run locally

Use Node.js 22 or 24. From this directory, run the following commands. The preview and tests need no package installation or credentials.

```sh
node test/smoke.cjs
node preview.cjs
```

Open [the local preview](http://127.0.0.1:4173) in a browser. Stop the server with Ctrl+C. Use a fresh browser profile if you want a clean state. The app stores edits on this origin. Clearing site data for the preview resets the sample. Poster artwork and links can contact public sites directly. The local preview uses fixtures for backend data and does not forward API credentials.

## Five-minute walkthrough

1. Open **Discover**. The default shows movies neither viewer has seen, ranked by list overlap. Switch to **Library** and select **Show all** to see six sample purchases.
2. Open **Lists**. Scroll to **Collection progress** and compare Kai, Ava, Both and At least one. Tap an underlined year to inspect the diary records credited that year.
3. In **Diary**, compare the same-day viewing of Spirited Away with the two different viewing dates for The Matrix. A rewatch of Casablanca should add a diary record without increasing unique list progress.
4. Visit **Data** for comparisons and **Settings** for local imports, backups and library management. Please use synthetic inputs for reviews.

## How the pieces fit

| Component | Responsibility |
| --- | --- |
| `index.html` | Mobile UI, shared state, bundled list snapshots, import flows and view rendering. Search for `discoverResults`, `libraryRows`, `annualProgress`, `diaryContext` and `scanOnDevice`. |
| `analytics-core.js` | Diary merges, rating summaries, runtime totals and completion calculations. |
| `netlify/functions/` | Optional adapters for public feeds, lists, film metadata, artwork, theaters, upcoming releases and image recognition. |
| `sw.js` and `manifest.webmanifest` | Installable app and cached assets. The review edition has its own storage and cache keys. |
| `preview.cjs` | Loopback server with sample responses for the review. |
| `test/smoke.cjs` | Offline checks of the inline app using a stub DOM and in-memory storage. |

The 16 bundled public list snapshots contain 5,882 memberships across 3,425 films. The household viewing collection is excluded from those totals. A movie on three lists contributes three entries and one unique film. Progress uses the first recorded viewing per person. The shared views credit the earlier or later first viewing depending on the selection. Each chart scale follows its own metric. Percentages use the full corresponding collection.

## Optional integrations

For local screenshot OCR, run `npm install` followed by `npm run build`, restart the preview and use a test screenshot. This generates the reader and language data under `ocr-v1/`. The private poster reference set is omitted. OCR, manual entry, duplicate review and the optional cloud adapter remain in the code.

The standalone preview does not run live serverless integrations. To review those separately, use an isolated local functions environment with your own settings. The adapter code recognizes `TMDB_READ_TOKEN` or `TMDB_API_KEY`, optional `REVIEW_FEED_A` and `REVIEW_FEED_B` for public handles, and optional numeric `REVIEW_VENUE_<ID>` values for the five demo venues. The optional cloud scanner needs both `OPENAI_API_KEY` and `OPENAI_BASE_URL` and can incur charges. Keep credentials outside Git. No publishing or connection to an existing site is needed.

## Review questions

- How should list editions be stored so that refreshing a list does not change historical reports unexpectedly?
- How would you keep provider offers separate for subscriptions, rentals and ownership?
- Where would you separate data loading from rendering and cache repeated catalog calculations?
- How would you migrate title-and-year matching to durable IDs without losing local edits?

Please keep this review copy private. Share feedback as suggested changes or issues and avoid attaching personal data, backups or credentials.
