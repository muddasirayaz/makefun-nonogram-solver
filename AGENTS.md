# GitHub efficiency — binding agent instructions

Apply before using GitHub or modifying code. Existing project-specific, clinical, security and validation requirements remain binding.

- **Zero paid usage:** never enable paid plans, larger runners, extra paid storage, paid AI credits or other metered overages without explicit owner approval. Do not bypass quotas or make private code public for free compute.
- **Local-first:** develop, lint, test and build on existing authorized no-cost infrastructure. GitHub is for version control, coordination, required independent checks and releases—not an always-on agent runtime or arbitrary compute service.
- **Coordinate:** inspect existing issues/PRs, branch status and workflow triggers before work. Use a task-specific branch/worktree, reuse clones, fetch at start and before integration, avoid unnecessary full-history fetches (preserve provenance where required), and never force-push shared branches.
- **Batch:** group related independently reviewable commits into one push when ready; retain mandatory preregistration/provenance commit boundaries. Avoid duplicate agent work, empty commits, needless pushes and polling. Inspect prior check results before rerunning; diagnose failures and retry only failed jobs where possible.
- **CI:** targeted local checks during iteration; all required checks at review/release boundaries. For new workflows use standard Linux runners where suitable, safe event/path filters, bounded timeouts, included dependency caching and cancellation of superseded disposable PR runs. Do not cancel production/rollback jobs, bypass required clinical/security gates or skip checks required on every commit.
- **Storage:** short retention (3–7 days) for disposable artifacts; preserve required release, clinical, audit and reproducibility evidence. Avoid committing build outputs, caches or large generated binaries unless required. Never delete evidence or rewrite history to save space.
- **Security:** least-privilege tokens. Never upload secrets, patient data or sensitive material without authorization.
- **Quota:** inspect actual quota where accessible; preserve capacity for urgent fixes. If low or unknown, continue productive local work and report the limitation. Stop before paid operations. A policy is not a billing control; do not claim zero-spend enforcement until account budgets are verified.

## Handoff
Report branch/PR, changed files, actual tests and results, outstanding checks, and observed/estimated remote resource use. Distinguish committed, reviewed, merged, deployed and verified.
