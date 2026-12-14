"""Deliberate faults for backup zip safety, restore carry, cloud clearBlob, and photo sync (#422).

usage: python3 -I mutate_backup_io.py <app-dir> <repo-dir> <scratch-dir> <old-js-dir> [node | list] [words...]
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

app, repo, scratch, old_dir = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]

FAULTS = [
    ("zip: stored entry skips compressedSize === size check", "js/zip.js",
     "if (entry.compressedSize !== entry.size || data.length !== entry.size) throw new Error('A zip entry did not unpack to its recorded size.');",
     "if (false) throw new Error('A zip entry did not unpack to its recorded size.');"),
    ("zip: truncated entry reaches decompressor before failing", "js/zip.js",
     "if (start + entry.compressedSize > bytes.length) throw new Error('A zip entry is truncated.');",
     "if (false) throw new Error('A zip entry is truncated.');"),
    ("zip: stored entry skips CRC-32 check", "js/zip.js",
     "if (entry.crc !== undefined && crc32(data) !== (entry.crc >>> 0)) throw new Error('A zip entry is damaged (CRC mismatch).');",
     "if (false && crc32(data) !== (entry.crc >>> 0)) throw new Error('A zip entry is damaged (CRC mismatch).');"),
    ("zip: deflated entry skips CRC-32 check", "js/zip.js",
     "if (entry.crc !== undefined && crc32(out) !== (entry.crc >>> 0)) throw new Error('A zip entry is damaged (CRC mismatch).');",
     "if (false && crc32(out) !== (entry.crc >>> 0)) throw new Error('A zip entry is damaged (CRC mismatch).');"),
    ("zip: inflation buffers stream past entry.size instead of canceling", "js/zip.js",
     "if (total > limit) {\n          await reader.cancel().catch(() => {});\n          throw new Error('A zip entry is larger than its recorded size.');\n        }",
     "if (false && total > limit) {\n          await reader.cancel().catch(() => {});\n          throw new Error('A zip entry is larger than its recorded size.');\n        }"),
    ("zip: entry larger than MAX_ENTRY starts inflating", "js/zip.js",
     "if (entry.size > ceiling) throw new Error('A zip entry is too large for the planner to read.');",
     "if (false) throw new Error('A zip entry is too large for the planner to read.');"),
    ("planio: carry drops sales from prev.lrfNext", "js/planio.js",
     "for (const key of ['sales', 'saleItems']) {",
     "for (const key of ['saleItems']) {"),
    ("planio: carry drops saleItems from prev.lrfNext", "js/planio.js",
     "for (const key of ['sales', 'saleItems']) {",
     "for (const key of ['sales']) {"),
    ("planio: carry lets empty local sales overwrite backup sales", "js/planio.js",
     "const hasLocal = Array.isArray(local) ? local.length > 0 : !!(local && typeof local === 'object' && Object.keys(local).length > 0);",
     "const hasLocal = !!local;"),
    ("planio: carry drops local-only sales when backup also has sales", "js/planio.js",
     "if (rec && rec.id != null && !seen.has(String(rec.id))) {",
     "if (false) {"),
    ("store: cloud clearBlob leaves part-* documents behind", "js/store.js",
     "for (let i = 0; i < n; i++) await db.doc(`blob-${name}/part-${String(i).padStart(3, '0')}`).delete();",
     "for (let i = 0; i < 0; i++) await db.doc(`blob-${name}/part-${String(i).padStart(3, '0')}`).delete();"),
    ("store: cloud clearBlob deletes parts before removing manifest", "js/store.js",
     "await db.doc(`blob-${name}/manifest`).delete();\n      for (let i = 0; i < n; i++) await db.doc(`blob-${name}/part-${String(i).padStart(3, '0')}`).delete();",
     "for (let i = 0; i < n; i++) await db.doc(`blob-${name}/part-${String(i).padStart(3, '0')}`).delete();\n      await db.doc(`blob-${name}/manifest`).delete();"),
    ("sync: deleting the last thumbnail uploads nothing to the cloud", "js/sync.js",
     "} else if (Object.keys(merged).length > 0 || !!(cfg.thumbsEtag || remoteThumbs)) {",
     "} else if (Object.keys(merged).length > 0) {"),
    ("sync: concurrent thumbnail additions overwrite cloud instead of merging", "js/sync.js",
     "merged = mergeThumbs(cfg.thumbBase || null, localThumbs, theirs);",
     "merged = localThumbs;"),
    ("sync: concurrent thumbnail delete on another device is resurrected on merge", "js/sync.js",
     "else if (!oChanged && tChanged) pick = th;",
     "else if (!oChanged && tChanged) pick = o || th;"),
    ("sync: concurrent map update from another device is ignored on photo sync", "js/sync.js",
     "} else if (!mapChangedHere && mapChangedRemote && remote && remote.map) {",
     "} else if (false) {"),
]

if mode == "list":
    print(json.dumps({"node": len(FAULTS)}))
    sys.exit(0)

selected = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
selected = selected[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]


def run_check(target, rel):
    if rel in ("js/zip.js", "js/planio.js"):
        cmd = ["node", str(repo / "tests/backup_io_test.cjs"), str(target)]
    elif rel == "js/store.js":
        cmd = ["node", str(repo / "tests/store_test.cjs"), str(target)]
    else:
        cmd = ["node", str(repo / "tools/sync_client_test.mjs"), str(target / "js"), str(old_dir)]
    proc = subprocess.run(cmd, cwd=repo, capture_output=True, text=True, timeout=120)
    out = proc.stdout + proc.stderr
    failed = [line[5:].strip()[:110] for line in out.splitlines() if line.startswith("FAIL ") and "the test ran to its end" not in line]
    ran = (" passed" in out or '"passed"' in out) and "the test ran to its end" not in out
    return proc.returncode, failed, ran


work = scratch / "mut-backup-io"
caught, missed, broken = [], [], []

# Clean baseline verify per distinct target suite
baselines = set(f[1] for f in selected)
for rel in baselines:
    if work.exists():
        shutil.rmtree(work)
    shutil.copytree(app, work, ignore=shutil.ignore_patterns(".git", "dev"))
    code, fails, ran = run_check(work, rel)
    if code != 0 or not ran or fails:
        print(f"with no fault in it the check for {rel} already fails: {fails}", flush=True)
        sys.exit(1)

for name, rel, old_s, new_s in selected:
    if work.exists():
        shutil.rmtree(work)
    shutil.copytree(app, work, ignore=shutil.ignore_patterns(".git", "dev"))
    path = work / rel
    src = path.read_text(encoding="utf-8")
    if src.count(old_s) != 1:
        broken.append(name)
        print(f"BROKEN {name} :: matched {src.count(old_s)} times", flush=True)
        continue
    path.write_text(src.replace(old_s, new_s, 1), encoding="utf-8")
    code, fails, ran = run_check(work, rel)
    if code != 0 and ran and fails:
        caught.append(name)
        print(f"caught {name} :: {fails[0]}", flush=True)
    else:
        missed.append(name)
        print(f"MISSED {name} :: code={code} ran={ran} fails={fails}", flush=True)

print(json.dumps({"mode": mode, "faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
