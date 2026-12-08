# Review brief (the API reviewer)

The API reviewer is `.github/claude/review.mjs`: one Messages API call per reading, given the tier table from AGENTS.md section 1, `tests/REVIEW.md`, the pull request's diff and, for T3, the changed figure and record files whole. It posts one comment: model, head SHA, tier, findings, tokens used. Sonnet 5.5 for T1/T2, Opus 5.5 when a T3 file changes or a comment asks `@claude review opus`. Notes-only changes get "T1, no reading owed" without a call.
