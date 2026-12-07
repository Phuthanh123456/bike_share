# Benchmark set — Sang

Owner: **Sang** (`feature/frontend-testing`).

`queries.json` is the shared query set used to compare the **baseline** plan
(read every candidate fragment, filter at the coordinator) with the
**optimized** plan (prune proven fragments, push filter/projection down).

## Rules (from `project_rules.md`)

- Every reported number must come from a real run on the three Sites. Mock data
  is only for UI development.
- Baseline and optimized must use the same measurement method and return the
  same multiset of rows (`results_equal: true`).
- `network_bytes` counts real JSON request/response bytes between coordinator
  and peer; local executor traffic is excluded.
- `remote_requests` counts coordinator → peer HTTP requests.

## Real run (Phase 4/5)

```bash
node tests/benchmark/run.mjs http://127.0.0.1:8000
```

Run it from each Site as coordinator and keep the console log plus a screenshot
of the dashboard Benchmark tab for the report.
