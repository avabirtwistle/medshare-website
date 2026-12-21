# MedShare research microsite

From this directory, run `python -m http.server 8000 --bind 127.0.0.1` and open http://127.0.0.1:8000/ in a browser. The site is a dependency-free ES module application with four hash routes (`#project`, `#laboratory`, `#results`, `#method`). Internet access is optional, for the portfolio's Google Fonts. System font fallbacks are included.

## Research provenance

`data.js` embeds the actual repository files `results/research_report/v2_strategy_summary.csv`, `results/research_report/verified_headline_numbers.json`, and the six A/E/F trace and metrics pairs from `results/hedging/endgame/v2/traces/`. The primary experiment is `results/hedging/endgame/final_v2_symmetric_accounting.csv`. The research repository is https://github.com/avabirtwistle/project-fileshare-.

Recorded mode visualizes the reported timestamps directly. Browser simulation mode is an illustrative deterministic model of the six documented policies, using a shared seeded service workload. Its times are independent of the measured TCP experiment results. All original C research files and experiment outputs remain in the research repository.

The reference portfolio uses Syne, DM Sans, IBM Plex Mono, near-black surfaces and teal accents. The microsite uses these fonts and palette alongside shared-axis scientific timelines and charts.

## Checks

Use `node --check app.js`, `node --check simulation.js`, and `node --check data.js` to verify JavaScript syntax.
