# Review brief (the API reviewer)

The API reviewer is `.github/claude/review.mjs`: one Messages API call per reading, given the tier table from AGENTS.md section 1, `tests/REVIEW.md`, the pull request's diff and, for T3, the changed figure and record files whole. It posts one comment: model, head SHA, tier, findings, tokens used. Sonnet 5.5 for T1/T2, Opus 5.5 when a T3 file changes or a comment asks `@claude review opus`. Notes-only changes get "T1, no reading owed" without a call.

Since Dec 10, 2026 (#296) it reports blocking defects only (a plan lost or corrupted, a wrong figure, a wrong merge or sync, a leak, a crash, an unusable control) and reads a pull request at most once for T1/T2 and twice for T3. A second T3 reading is given the first and checks only whether its findings were mended or answered. Past the cap it posts "Round cap reached" and makes no call. Readings that were cut off or could not run do not count.
