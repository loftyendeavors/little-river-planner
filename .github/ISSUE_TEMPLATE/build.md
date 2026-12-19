---
name: Build
about: One change or batch for an agent to build
title: ""
labels: []
---

**Tier:** T1 Polish / T2 Contained or cross-area / T3 Critical  <!-- AGENTS.md, section 1. Fits two? Take the stricter. -->
**Lane:** `lane:gemini` (T1 or contained T2) / `lane:gpt` (cross-area T2 or T3) / `lane:claude` (spec or design decision)
**Area:** map / nursery / seeds / successions / tasks / forecast / water / saving / shell

## What the grower gets
<!-- One or two sentences in the grower's words. -->

## Reproduction or example
<!-- Search for the same fault first and add evidence there. Give an independent change its own issue. Include steps, actual result and expected result. -->

## Context pack
- **Files to touch:** <!-- e.g. js/map.js, js/mapgeo.js -->
- **Files to read only:** 
- **Already decided:** <!-- owner's decisions, links to earlier issues; do not reopen -->
- **Outside facts:** <!-- researched figures, API limits, versions, with sources; do not re-research -->

## Done when
<!-- The acceptance check: what to do in the app and what should happen. -->

## T3 only: design note
- **Goal (grower's words):** 
- **Baseline:** 
- **Scope:** 
- **Expected example (farming units):** 

## How to build
Claim the issue and files first (AGENTS.md §4). The API builder (`@claude build`) can help with T1 and contained T2 outside `.github/`. For T3, include the plan comparison, tests and deliberate faults, then request `review:claude`. Claude must read the exact final head independently and name the full SHA before merge.

## State
<!-- Updated at each stopping point: done, next, head commit, open findings. -->
