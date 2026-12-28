# 33% — Hot Trainers

A simple daily PWA showing every runner whose trainer has a **33%+ strike rate**
according to the daily **horseracing.net** snapshots.

## What it shows
- **Today's picks** — every runner today from a qualifying trainer, sorted by
  time, with horse, time, course, jockey, odds and the trainer's strike rates.
- **Hot 33%** — trainers on horseracing.net's Hot Trainers table (last 14 days,
  minimum 2 wins) with a 33%+ strike rate, plus their runners today.
- **30-day 33%** — trainers with a 33%+ strike rate over the last 30 days
  (minimum 5 runs), plus their runners today.

No odds filter, no bank, no settlement — just the daily snapshot.

## Dates
Daily snapshots are collected from **28 Dec 2026** onwards. The date strip and
calendar picker let you go back through every stored day.

## Data + publishing
- Standalone database: `/media/dave/WII/all-info-videos/database/hrnet_stats.sqlite`
- Daily snapshot: `/home/dave/awimprovers/stats_history.py` (`hrnet-stats.sh`, 07:30 UK)
- This site's JSON: `/home/dave/awimprovers/publish_thirtythree.py`
  (run after each snapshot; writes `data/<date>.json` + `data/index.json` and
  commits/pushes this repo to GitHub Pages).
- Raw HTML archive: `/media/dave/WII/all-info-videos/database/hrnet_raw/<date>/`

Installable PWA — "33%" icon. This is a shortlist aid, not a tip.
