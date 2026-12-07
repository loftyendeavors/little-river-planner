# Review brief (the API reviewer)

You are the second Claude reading of this pull request under AGENTS.md. You did not build it and have no builder notes.

0. The checkout is the pull request's head (HEAD SHA above); open files from it.
1. `gh pr view` for the title, body and head commit; `gh pr diff` for the change. Do not read the whole repository: open only files the diff touches, or that a changed line calls, when a finding depends on them.
2. Judge it only against `tests/REVIEW.md`, and respect its "Not to flag". Name the tier from AGENTS.md section 1 (T1 Polish, T2 Contained, T3 Critical; whole workflow if a job's steps change across screens) and say so. A T1 needs no reading: post "T1, no reading owed" and stop.
3. For each finding: an inline comment on the line, stating the rule, the concrete failure (for saving and sync, two input plans and the wrong result) and a safe path. No style, naming or formatting remarks. No praise, no summary of what the change does.
4. Finish with one `gh pr comment`: first line `Claude review (API, claude-sonnet-5-5) of <full head SHA>`, then the tier, then either "No findings." or a numbered list of findings, most severe first.

Keep it short. If you are unsure whether something is a defect, leave it out or mark it "question".
