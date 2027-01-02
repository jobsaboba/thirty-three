# 33% — Filtered Hot Trainers

A daily PWA showing **only the filtered hot-trainer bets** from the
**horseracing.net** daily snapshots.

## The filter
A runner is shown and staked only when all three apply:

1. **Hot trainer:** 33%+ strike rate and at least 2 wins in the last 14 days.
2. **Odds:** snapshot odds from **2.0 to 32.9** (no odds-on / under Evs, and no
   33/1 or bigger).

Field-size filter removed (January 2027) — all declared field sizes are now included.

This is the rule that tested positively over 2017–2026 in the 10-year
reconstruction (`../racing-scripts/T33_BACKTEST.md`): +9.9% PP ROI over 14,018
bets, positive in all 10 years. Newspaper tips were tested separately and do
not improve ROI (`T33_TIPS.md`).

## What it shows
- **Today's picks** — only qualifying bets, sorted by time, with horse, time,
  course, jockey, snapshot odds, field size and result box once settled.
- **Hot 33%** — only hot trainers with a qualifying bet, showing only their
  qualifying runners.
- **Filtered rolling bank** — starts at **£10 on 28 Dec 2026** and is rebuilt
  from the filtered picks only. Every qualifying bet is staked **1% of that
  day's opening bank** as a single **Bet365 Position Payout** bet (same model
  as Hard Luck / Sandstorm): 1st pays 80% of the win total W (min 1.0),
  2nd/3rd/4th pay the published PP place tables (~40% / 20% / 15% of PP1);
  paid places use the race's place terms. Settled at SP; non-runners void;
  the bank rolls into the next day.
- The summary shows how many hot-trainer runners were filtered out (odds or
  field) each day. Store days without a qualifier show "No qualifying bets
  today".

## Dates
Daily snapshots are collected from **28 Dec 2026** onwards. The date strip and
calendar picker let you go back through every stored day. The bank history for
28–31 Dec 2026 was rebuilt under the filter using stored field sizes from the
full results archive.

## Runner source + cross-check
From **3 Jan 2027**, runners, trainers, jockeys, field sizes and odds are taken
from the **official Sporting Life racecard snapshot** (frozen each morning).
horseracing.net is used only for the 14-day hot-trainer stats (33%+, 2+ wins).
Trainer-name aliases (e.g. George Boughey → G Boughey) are learned by matching
the trainer's listed runners to the official cards, so every runner of a hot
trainer is found — including the winner after horseracing.net drops them from
its live page. Any runner missing from horseracing.net is added from the
official card and flagged in the app.

## Data + publishing
- Standalone database: `/media/dave/WII/all-info-videos/database/hrnet_stats.sqlite`
  (includes `race_fields` for the field-size filter).
- Daily snapshot: `/home/dave/awimprovers/stats_history.py` (`hrnet-stats.sh`, 05:00 UK daily).
- This site's JSON: `/home/dave/awimprovers/publish_thirtythree.py`
  (run after each snapshot; writes `data/<date>.json` + `data/index.json`,
  commits/pushes this repo to GitHub Pages). On the day's first publish it
  fetches active field sizes for hot-trainer races from
  `https://www.horseracing.net/racecards` and stores them in `race_fields`.
- Results: `/home/dave/awimprovers/settle_thirtythree.py` (`thirtythree-results.sh`,
  every 20 min 11:00–23:40 UK) fetches finishing positions from Sporting Life
  full results into `race_results` and republishes the day's JSON.
- Raw HTML archive: `/media/dave/WII/all-info-videos/database/hrnet_raw/<date>/`
- 10-year evidence & tipster cross-reference:
  `/home/dave/racing-scripts/T33_BACKTEST.md` and `T33_TIPS.md`.

Installable PWA — "33%" icon. This is a shortlist aid, not a tip.
