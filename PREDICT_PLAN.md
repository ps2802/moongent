# /predict MVP plan

## New files
- `predict.js`
  - `searchMarkets(keyword)` → Gamma API query + filtering
  - `formatPredictMessage(market)` → title, odds, 24h movement, volume, bull/bear case
  - `loadPredictionPositions()` / `getPredictionPosition(keywordOrSlug)` → local storage using data pattern similar to positions.json

- `data/prediction_positions.json`
  - local read-only position/context store for prediction ideas

## Existing file changes
- `index.js`
  - add `/predict [keyword]` command handler
  - wire to `predict.js`
  - keep Moongent Solana wallet completely untouched
  - no execution paths, no Polygon keys, no cross-chain logic

## Command output
- market title
- yes/no odds
- 24h volume
- short bull case
- short bear case
- optional saved local position note if present

## Stage-first rule
- ship code to stage branch/runtime first
- trenches test in Telegram
- only then promote to prod
