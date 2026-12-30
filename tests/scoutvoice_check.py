"""Scout's voice and the live line on the page (js/scoutvoice.js), with a made-up microphone and a stand-in for the sync service."""
import datetime
import functools
import http.server
import json
import math
import os
import struct
import sys
import tempfile
import threading
import time
import wave
from pathlib import Path
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


app = Path(sys.argv[1]).resolve()
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(app)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed = [], []


def check(name, ok, detail=None):
    if ok:
        passed.append(name)
    else:
        failed.append([name, detail])


def sound(path, *parts):
    """parts: (seconds, loudness). The browser's made-up microphone plays this file over and over."""
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(48000)
        for seconds, loud in parts:
            f.writeframes(b"".join(struct.pack("<h", int(loud * 32000 * math.sin(i / 48000 * 2 * math.pi * 220))) for i in range(int(seconds * 48000))))
    return str(path)


CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
SERVICE = "https://lrf-plan-sync.example.workers.dev"
HEAR = """how => new Promise(done => {
  const log = [], t0 = performance.now(), say = (...x) => log.push(x);
  const tracks = () => window.mine.getTracks().map(t => t.readyState).join();
  const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async x => (window.mine = await get(x));
  const stop = LRFScoutVoice.hear({ base: '%s', key: 'farm-key' }, {
    began: () => { say('began'); if (how.finish) setTimeout(stop.finish, how.finish); if (how.stop) setTimeout(() => stop(), how.stop); },
    words: (text, soon) => say('words', text, soon),
    patience: how.patience,
    ended: (reason, more) => { say('ended', reason || '', tracks()); if (!more && how.patience) done(log); },
    heard: (text, cut) => { say('heard', text, cut); setTimeout(() => done(log), 300); },
    clip: async blob => { const b = new DataView(await blob.arrayBuffer()); let top = 0; for (let i = 44; i < b.byteLength; i += 2) top = Math.max(top, Math.abs(b.getInt16(i, true)));
      say('clip', blob.type, b.getUint32(24, true), +((b.byteLength - 44) / 32000).toFixed(1), top, Math.round(performance.now() - t0)); setTimeout(() => done(log), 300); } });
  if (how.stop) setTimeout(() => done(log), how.stop + 1500);
})""" % SERVICE


def run(p, mic, line, how=None):
    """line: what the live line does with the sound it is given, or None where the service has none."""
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-audio-capture={mic}", "--autoplay-policy=no-user-gesture-required"])
    page = browser.new_page()
    seen = {"bytes": 0, "loud": 0, "protocols": None, "closed": False, "key": None}

    def ticket(route):
        if line == "never":
            return   # the service takes the call and does not answer
        seen["key"] = route.request.headers.get("authorization")
        route.fulfill(status=200 if line else 429, headers={"access-control-allow-origin": "*"}, body=json.dumps({"ticket": "hear.1.a.b"}))

    page.route(SERVICE + "/hear", ticket)
    page.route_web_socket(SERVICE.replace("https", "wss") + "/hear", lambda ws: line(ws, seen))
    page.goto(f"http://127.0.0.1:{server.server_port}/manifest.webmanifest")
    page.add_script_tag(path=str(app / "js/scoutvoice.js"))
    log = page.evaluate(HEAR, how or {})
    browser.close()
    return log, seen


def listener(after, *answers):
    """Counts the sound it is given, and gives its answers once it has had this many bytes."""
    def line(ws, seen):
        def got(data):
            seen["bytes"] += len(data)
            seen["loud"] = max([seen["loud"], *map(abs, struct.unpack(f"<{len(data) // 2}h", data))])
            if seen["bytes"] >= after and not seen["closed"]:
                seen["closed"] = True
                for a in answers:
                    ws.send(json.dumps(a)) if a else ws.close(code=1011)
        ws.on_message(got)
    return line


with sync_playwright() as p, tempfile.TemporaryDirectory() as d:
    talk = sound(Path(d) / "talk.wav", (30, 0.5))
    pause = sound(Path(d) / "pause.wav", (1.5, 0.5), (28, 0.001))

    log, seen = run(p, talk, listener(48000, {"text": "eight pounds"}, {"text": "eight pounds of kale", "soon": True}, {"text": "Eight pounds of kale.", "done": True}))
    check("he stops talking: the words come with no press, once, after the microphone is off",
          log == [["began"], ["words", "eight pounds", False], ["words", "eight pounds of kale", True], ["ended", "", "ended"], ["heard", "Eight pounds of kale.", False]], log)
    check("the sound sent is his, and the farm's key goes only in a header", seen["loud"] > 12000 and seen["key"] == "Bearer farm-key", seen)

    log, _ = run(p, talk, listener(48000, {"text": "eight pounds", "done": True, "cut": True}))
    check("words the clock cut are said to be cut", log[-1] == ["heard", "eight pounds", True], log)

    log, _ = run(p, talk, listener(48000, {"text": "eight"}, None), {"finish": 3000})
    check("the line drops in the middle: the whole of what he said goes on as a recording, from its first word",
          log[-1][0] == "clip" and log[-1][1:3] == ["audio/wav", 16000] and log[-1][3] >= 2.7 and not any(x[0] == "heard" for x in log), log)

    log, _ = run(p, pause, None)
    check("no live line at all: a second or so of quiet ends the recording", log[-1][0] == "clip" and 1.3 < log[-1][3] < 4.5 and log[-1][4] > 12000, log)

    late = sound(Path(d) / "late.wav", (4.5, 0.5), (25, 0.001))
    log, _ = run(p, late, "never")
    check("a line that never opens is given up, and the recording still ends by itself", log[-1][0] == "clip" and log[-1][5] < 9000, log)

    log, seen = run(p, talk, listener(10**9), {"finish": 1500})
    check("the press that means finished, and a listener that stays silent: the recording is used", log[-1][0] == "clip" and [x[0] for x in log].count("ended") == 1, log)

    log, _ = run(p, talk, listener(48000, {"text": "eight pounds", "done": True}), {"stop": 700})
    check("stopping throws it away, and the microphone goes off", log == [["began"], ["ended", "", "ended"]], log)

    hush = sound(Path(d) / "hush.wav", (30, 0.001))
    for line in (listener(10**9), None):
        began = time.monotonic()
        log, _ = run(p, hush, line, {"patience": 1500})
        check("after her own question, silence ends it by itself and nothing is sent" + ("" if line else ", with no live line either"), log == [["began"], ["ended", "", "ended"]] and time.monotonic() - began < 12, log)

    # speaking
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    page = browser.new_page()
    asked, reply = [], {"status": 200, "body": Path(sound(Path(d) / "say.wav", (0.6, 0.2))).read_bytes(), "wait": 0}

    def say(route):
        asked.append(route.request.post_data)
        route.fulfill(status=reply["status"], headers={"access-control-allow-origin": "*", "content-type": "audio/mpeg"}, body=reply["body"])

    page.route(SERVICE + "/say", say)
    page.goto(f"http://127.0.0.1:{server.server_port}/manifest.webmanifest")
    page.add_script_tag(path=str(app / "js/scoutvoice.js"))
    SAY = "stop => new Promise(done => { const t = performance.now(); const off = LRFScoutVoice.say({ base: '%s', key: 'k' }, 'Want me to save it?', how => done([how, Math.round(performance.now() - t)])); if (stop) setTimeout(off, stop); })" % SERVICE
    got = page.evaluate(SAY, 0)
    check("Scout says it to its end, and then says so", got[0] is True and got[1] >= 850 and asked == ['{"text":"Want me to save it?"}'], [got, asked])
    got = page.evaluate(SAY, 200)
    check("stopping her stops her at once", got[0] is None and got[1] < 500, got)
    said = len(asked)
    page.evaluate("s => LRFScoutVoice.warm({ base: s, key: 'k' })", SERVICE)
    page.wait_for_timeout(200)
    check("the voice is not asked to warm up just after she has spoken", len(asked) == said, asked)
    got = page.evaluate("s => new Promise(done => LRFScoutVoice.say({ base: s, key: 'k', voice: 'sulafat' }, 'Hello.', done))", SERVICE)
    check("a sample is asked for in its own voice", got is True and json.loads(asked[-1]) == {"text": "Hello.", "voice": "sulafat"}, asked[-1])
    # several sentences as one reply (#1217): her own are made once and kept on the phone, the grower's are made each time
    PARTS = "s => new Promise(done => LRFScoutVoice.sayParts({ base: s, key: 'k' }, [{ text: 'Balanced.', own: false }, { text: 'Bed three, middle.', own: true }, { text: 'Anything else?', own: false }], (how, rest) => done([how, rest])))"
    texts = lambda since: sorted(json.loads(x)["text"] for x in asked[since:])
    said = len(asked)
    first, once = page.evaluate(PARTS, SERVICE), texts(said)
    said = len(asked)
    second, twice = page.evaluate(PARTS, SERVICE), texts(said)
    check("a reply in parts is said to its end, and the second time only the grower's own part is made", first == second == [True, []] and once == ["Anything else?", "Balanced.", "Bed three, middle."] and twice == ["Bed three, middle."], [first, once, second, twice])
    said = len(asked)
    page.evaluate("s => LRFScoutVoice.record({ base: s, key: 'k' }, ['Balanced.', 'Lush.'])", SERVICE)
    check("recording beforehand makes only what isn't kept yet", texts(said) == ["Lush."], texts(said))
    reply["status"] = 429
    got = page.evaluate(PARTS, SERVICE)
    check("a part that can't be made leaves it and what follows for the device's voice", got == [False, ["Bed three, middle.", "Anything else?"]], got)
    reply["status"] = 200
    kept = []
    page.route(SERVICE + "/voice", lambda route: (kept.append(route.request.post_data), route.fulfill(status=503 if len(kept) > 1 else 200, headers={"access-control-allow-origin": "*"}, body="{}")))
    got = page.evaluate("async s => [await LRFScoutVoice.keep({ base: s, key: 'k' }, 'aoede'), await LRFScoutVoice.keep({ base: s, key: 'k' }, 'aoede')]", SERVICE)
    check("a voice is kept only when the service says so", got == [True, False] and kept[0] == '{"voice":"aoede"}', [got, kept])
    check("another voice drops what was recorded in the one before", not page.evaluate("caches.has('scout-said')"))
    reply["status"] = 429
    got = page.evaluate(SAY, 0)
    check("no voice from the service: the page is told at once, to use the device's own", got[0] is False and got[1] < 1000, got)
    reply.update(status=200, body=b"not a sound")
    got = page.evaluate(SAY, 0)
    check("nor one that can't be played", got[0] is False, got)
    browser.close()

    # a voice being kept while the grower goes on with something else
    for ok, how in ((True, "kept"), (False, "refused"), (None, "missed")):
        browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        page = browser.new_page(timezone_id="America/New_York")
        page.clock.set_fixed_time(datetime.datetime(2027, 6, 27, 16, tzinfo=datetime.timezone.utc))   # tomatoes are being picked
        page.goto(f"http://127.0.0.1:{server.server_port}/index.html")
        page.wait_for_function("window.LRFApp?.state.ready")
        page.evaluate("""() => {
          LRFApp.linkService = () => ({ base: 'https://lrf-plan-sync.example.workers.dev', key: 'k' });
          LRFApp.sync = () => ({ riverEnabled: () => true });
          LRFScoutVoice.warm = () => {};
          const speak = LRFScoutDay.speak;
          LRFScoutDay.speak = (t, o) => (o.onMiss ? void (window.miss = o.onMiss) : speak(t, o));
          LRFScoutVoice.say = (s, t, done) => (done(true), () => {});
          LRFScoutVoice.keep = () => new Promise(done => { window.settle = done; });
        }""")
        ask = lambda text: (page.fill("#pinput", text), page.press("#pinput", "Enter"))
        page.keyboard.press("Alt+k")
        ask("change your voice")
        page.get_by_role("button", name="Sulafat").last.click()
        if ok is not None:
            page.get_by_role("button", name="Keep Sulafat").click()
            page.wait_for_function("!!window.settle")
        ask("I picked 8 lb tomatoes in House A bed 2")
        confirm = page.get_by_role("button", name="Confirm")
        confirm.wait_for()
        page.evaluate("ok => ok === null ? miss() : settle(ok)", ok)
        page.wait_for_timeout(100)
        before = page.evaluate("LRFApp.harvestEntries().length")
        there = confirm.count()
        if there:
            confirm.click()
        check(f"a voice {how} late leaves the harvest waiting to be confirmed, and it saves", there == 1 and page.evaluate("LRFApp.harvestEntries().length") == before + 1, there)
        browser.close()

print(json.dumps(dict(passed=len(passed), of=len(passed) + len(failed), failed=[f[0] for f in failed], details=failed)))
