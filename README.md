# 33% — Hot Trainers

A simple daily PWA showing every runner whose trainer has a **33%+ strike rate**
according to the daily **horseracing.net** snapshots.

## What it shows
- **Today's picks** — every runner today from a qualifying trainer, sorted by
  time, with horse, time, course, jockey, odds and a result box (1st, 2nd, 3rd
  … or NR / PU / F) once the race has settled.
- **Hot 33%** — trainers on horseracing.net's Hot Trainers table: **33%+ strike
  rate and at least 2 wins in the last 14 days**, plus their runners today.

Only the 14-day rule is used — no 30-day list, odds filter, bank or other data.

## Dates
Daily snapshots are collected from **28 Dec 2026** onwards. The date strip and
calendar picker let you go back through every stored day.

## Data + publishing
- Standalone database: `/media/dave/WII/all-info-videos/database/hrnet_stats.sqlite`
- Daily snapshot: `/home/dave/awimprovers/stats_history.py` (`hrnet-stats.sh`, 05:00 UK daily)
- This site's JSON: `/home/dave/awimprovers/publish_thirtythree.py`
  (run after each snapshot; writes `data/<date>.json` + `data/index.json` and
  commits/pushes this repo to GitHub Pages).
- Results: `/home/dave/awimprovers/settle_thirtythree.py` (`thirtythree-results.sh`,
  every 20 min 11:00–23:40 UK) fetches finishing positions from Sporting Life
  full results into `race_results` and republishes the day's JSON.
- Raw HTML archive: `/media/dave/WII/all-info-videos/database/hrnet_raw/<date>/`

Installable PWA — "33%" icon. This is a shortlist aid, not a tip.
