"""Scout on the fixed farm, with a local stand-in for the AI service.
usage: python3 -I river_check.py <app> [run] [guide] [picks] [moves]     no part named: all of them
"""
import datetime
import functools
import http.server
import json
import os
import re
import sys
import threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pages import as_typed


LATE_STAY = "(() => { let own; Object.defineProperty(window, 'LRFTodayMissed', { configurable: true, get: () => own, set: x => { own = x; x.wait = 1e4; } }); })();"   # every late sowing stays in the lists, for the checks of the late jobs' own workings; what leaves them after two weeks is today_check.py's


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/index.html"
passed, failed, errors = [], [], []


def check(name, ok, detail=None):
    if ok:
        passed.append(name)
    else:
        failed.append([name, detail])


# Every reading of this code found another word that Scout had skipped. So the check looks for them itself: each of these words is put
# in every place of sentences that work. The offer has to go, or the card has to show the difference (a day, or the note's own words).
HUNT = """() => {
  const R = LRFRiverActions, ignored = {};
  const sentences = ['I picked 8 lb tomatoes in House A bed 2', 'Count 30 seeds Sable Sprite', 'I sowed basil', 'I transplanted Juniper Rose in North Field bed 2',
    'Skip sow basil', 'Delay sow cabbage until tomorrow', 'Mark Ember Field in House A bed 2 for personal use', 'Set planting length of Ember Field in House A bed 2 to 40 ft'];
  const words = ('some most half part few several couple dozen lot lots plenty rest all every each none no not nearly almost about roughly maybe mostly partly another more less ' +
    'extra fewer first second last next before after since until up off out over under without except but or plus minus tomorrow friday week days ago later yet still would could should ' +
    'want need order chef bad culled damaged lost spare 5 20 1/2 25% trays rows plants boxes oz kg row house tower crate if when planned expected trying started failed forgot ' +
    '½ ¼ ¾ & + % × ~ foot feet line lines harvest window').split(' ');
  const card = q => {
    const d = R.parse(q), p = d && !d.reject && R.plan(d);
    return p && p.apply ? JSON.stringify([p.heading, p.rows, p.warning]) : null;
  };
  for (const sentence of sentences) {
    const mine = card(sentence), parts = sentence.split(' ');
    if (!mine) ignored[sentence] = 'gives no card';
    for (const word of words)
      for (let i = 0; i <= parts.length; i++) {
        const q = [...parts.slice(0, i), word, ...parts.slice(i)].join(' ');
        if (word === 'harvest' && /picked/.test(q)) continue;   // a word of the harvest command itself
        if (card(q) === mine) ignored[q] = 'the same card';
      }
  }
  return ignored;
}"""


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 840}, is_mobile=width < 500,
                            has_touch=width < 500, timezone_id="America/New_York")
    page.add_init_script(LATE_STAY)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(12000)
    page.clock.set_fixed_time(datetime.datetime(2027, 6, 27, 16, tzinfo=datetime.timezone.utc))
    page.goto(url)
    page.wait_for_function("window.LRFApp?.state.ready")
    ev = page.evaluate
    ev("LRFApp.setDate(LRFEngine.s2d('2027-06-27'))")
    ev("LRFApp.loadInventory()")
    page.wait_for_function("!document.getElementById('settleBadge').hidden")
    check("header fits and Scout is in reach", ev("""() => {
      const rect = s => document.querySelector(s).getBoundingClientRect();
      const r = rect('#priver');
      return r.right <= innerWidth && rect('#dataBtn').right <= r.left &&
        (innerWidth < 500 ? !!document.querySelector('#phoneBar [data-place="more"]') : Math.abs(r.height-rect('.np-words button').height)<1);
    }"""))
    field, body = page.locator("#pinput"), page.locator("#pbody")
    confirm = body.locator(".river-confirm")
    if width < 500:   # on a phone Scout stands on More, and on the key that starts the day
        page.click('#phoneBar [data-place="more"]'); page.click('#morePage .np-top .np-crest')
    else: page.click("#pmark")
    check("Scout opens as one card with no old sheet or confirm", page.is_visible("#pcard") and not confirm.count() and not page.locator("#psheet").count())
    field.fill("sow")
    check("suggestions follow typing", page.locator('[data-hook="scout-suggest"]').is_visible() and not confirm.count())

    def ask(q):
        field.fill(q)
        field.press("Enter")
        page.wait_for_function("!document.querySelector('#pbody').textContent.includes('Checking seed inventory')")
        return body.inner_text()

    def undo():
        body.get_by_role("button", name="Undo", exact=True).click()

    count = "LRFApp.harvestEntries().length"
    lot = "LRFFind.river.call('preview_seed_count',{variety:'Sable Sprite',quantity:30,unit:'seeds'}).before"
    old, initial = ev(count), ev("LRFApp.state.undo.length")
    # The example house has two different crops in early April. The map
    # can move to that date without changing the week used for present advice.
    before = ev("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")
    ev("LRFApp.setDate(LRFEngine.s2d('2027-04-05'))")
    expected = ev("""() => {
      const eng=LRFApp.seenEngine(), day=LRFEngine.d2s(LRFApp.state.date);
      const air=LRFCore.units(eng,'g-house-b',day).climate;
      const comparison=LRFCore.climateFor(air,{sun:0.5,lean:0,pace:0}).compromise;
      return {names:air.occupants.map(o=>eng.variety(o.varietyId)?.name||eng.calc(eng.planting(o.plantingId)).c.name),
        comparison:comparison.map(r=>[r.crop,r.dayOff,r.nightOff])};
    }""")
    txt = ask("Crop plan for House B")
    check("plan uses the visible beds on the map date", len(expected["names"])==2 and
          all(s in txt for s in expected["names"]) and "Apr" in txt and not confirm.count(), txt)
    txt = ask("Scout, crop fit for House B")
    check("crop comparison agrees with farmcore on both sides of the day",
          len(expected["comparison"])==2 and all(c in txt and str(day)+" °F" in txt and str(night)+" °F" in txt
          for c,day,night in expected["comparison"]) and not confirm.count(),txt)
    txt = ask("Disease risk for House B")
    check("disease checks do not assume the map date is today", "Jun" in txt and "Apr" not in txt and not confirm.count(),txt)
    txt = ask("Why this week's water plan for House B?")
    check("weekly answer stays on the farm day", "Jun" in txt and "Apr" not in txt and not confirm.count(),txt)
    ev("LRFApp.setDate(LRFEngine.s2d('2027-02-15'))")
    check("changed date retires the answer", "Water week" not in body.inner_text() and "Jun" not in body.inner_text(), body.inner_text())
    ask("Crop plan")
    body.get_by_role("button",name="House B",exact=True).click()
    check("a future crop stays out of the empty house until its planting date is chosen",
          all(s not in body.inner_text() for s in expected["names"]) and not confirm.count())
    body.locator('button').first.click()
    check("advance to the next planned planting without moving the map",
          "Apr" in body.inner_text() and any(s in body.inner_text() for s in expected["names"]) and
          ev("LRFEngine.d2s(LRFApp.state.date)")=="2027-02-15",body.inner_text())
    check("no saved edits from the crop questions", ev("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")==before and
          ev("LRFApp.state.undo.length")==initial)
    ev("LRFApp.setDate(LRFEngine.s2d('2027-06-27'))")
    check("an unmodeled neighbor prevents a whole-house fit claim","°F" not in ask("Crop fit House B"))
    ev("""() => {
      window.readHouse=(topic,water=true,rate=3,available=true)=>{
        const p=structuredClone(LRFApp.seenEngine().plan),g='g-house-a';
        const z={id:'demo',name:'Example valve',gardenId:g,beds:['house-a-1','house-a-2'],rate};
        p.lrfNext={waterFeed:{zones:available?{demo:z}:{}}};
        const eng=LRFEngine.create(p,LRFLibrary),day='2027-06-27';
        const a={seenEngine:()=>eng,today:()=>day,feature:key=>key!=='water'||water,state:{date:LRFEngine.s2d(day)}};
        const reply=LRFScoutGrow.read(LRFScoutGrow.request(topic+' House A'),a);
        const valve=LRFFarmWeek.farmWeek(eng,day).valves[g][0];
        return {reply,lead:valve?.consensus?.lead?.bed};
      };
    }""")
    check("limiting bed is the engine's pick on a shared valve",
          ev("""()=>{const {reply,lead}=readHouse("water week");
          return lead!=null && reply.lines.some(s=>s.includes("Example valve")&&s.includes("Bed "+lead));}"""))
    check("no invented valve or run length after losing the zone",
          ev("""()=>{const {reply}=readHouse("water week",true,3,false);
          return reply.page==="water"&&!/Example valve|[0-9]+ min/.test(reply.lines.join(" "));}"""))
    check("no limiting bed from a missing rate",
          ev("""()=>{const {reply,lead}=readHouse("water week",true,null);
          return lead==null&&!/Bed [12] sets/.test(reply.lines.join(" "));}"""))
    check("hidden water cannot leak a zone or link",
          ev("""()=>{const {reply}=readHouse("water week",false);
          return !reply.page&&!reply.options&&!JSON.stringify(reply).includes("Example valve");}"""))
    check("no crop steering measurement without a walk",
          ev("""()=>{const {reply}=readHouse("crop steering");
          return reply.page==="water" && /walk/i.test(reply.lines.join(' ')) && !/°F|[0-9]+ min/.test(reply.lines.join(' '));}"""))
    check("an unrelated inventory request is left to Scout's regular tools",
          ev("""!LRFScoutGrow.request("What's in seed stock?")"""))
    # The briefing reads current Tasks groups, never dictation or a remote voice.
    ev("""() => {
      window.said = [];
      Object.defineProperty(window, 'speechSynthesis', {configurable:true,value:{
        getVoices:()=>[{lang:'en-US',localService:false},{lang:'en-US',localService:true}],
        speak:u=>said.push([u.text,u.voice.localService]), cancel:()=>said.push('stop')
      }});
      window.SpeechSynthesisUtterance = class { constructor(text) {this.text=text} };
    }""")
    brief_txt = ask("Scout, morning briefing")
    check("morning briefing becomes what needs me with no speech and shows needs rows",
          ev("said.length===0") and page.locator('[data-hook="scout-needs"] .sc-row').count() >= 1 and
          page.locator('[data-hook="scout-needs"] .sc-row').count() <= 3 and
          "Seed counts, jobs and the season as planned" in brief_txt, brief_txt)
    ask("Read my field tasks")
    check("typed field briefing stays silent until Listen is pressed and does not change the plan",
          ev("said.length===0") and "Juniper Crown" in body.inner_text() and "99 plants" in body.inner_text() and
          not confirm.count() and ev("LRFApp.state.undo.length")==initial)
    body.locator('[data-hook="scout-listen"]').click()
    check("field detail reads aloud on Listen with a local voice and switches to Stop",
          ev("said.length===1 && said[0][1] && said[0][0].includes('Juniper Crown') && said[0][0].includes('99 plants') && !said[0][0].includes('basil')") and
          body.locator('[data-hook="scout-listen"]').inner_text() == "Stop")
    ask("Tomorrow's briefing")
    check("new typed briefing stops earlier speech and stays silent until Listen", ev("said.at(-1)==='stop' && said.length===2"))
    body.locator('[data-hook="scout-listen"]').click()
    check("tomorrow has its own jobs when Listen is pressed", ev("said.at(-1)[0].includes('scallion') && !said.at(-1)[0].includes('basil')"))
    ev("speechSynthesis.getVoices=()=>[{lang:'en-US',localService:false}]")
    ask("Read my tasks")
    check("text stays usable and silent with no error when only remote voices are installed",
          ev("said.at(-1)==='stop'") and "basil" in body.inner_text() and
          body.locator('[data-hook="scout-listen"]').inner_text() == "Listen")
    body.locator('[data-hook="scout-listen"]').click()
    check("pressing Listen with only remote voices says no voice on device",
          body.locator('[data-hook="scout-listen"]').inner_text() == "No voice on device" and "basil" in body.inner_text())
    ev("delete window.speechSynthesis")
    pick = "Hey Scout, I picked 8 lb tomatoes in House A bed 2"
    ev("""() => {
      window.SpeechRecognition = class {
        static async available(options) { return options.processLocally ? 'available' : 'unavailable'; }
        start() {
          const result = [{transcript:'Hey Scout, I picked 8 lb tomatoes in House A bed 2'}];
          result.isFinal = true;
          if (this.processLocally) this.onresult({ resultIndex:0, results:[result] });
          this.onend();
        }
      };
      SpeechRecognition.prototype.processLocally = false;
    }""")
    # Chrome without its English speech pack: the first press of the microphone gets it, once, then Scout listens.
    ev("""() => {
      window.packAsked = 0;
      const on = SpeechRecognition.available;
      SpeechRecognition.available = async o => window.packAsked ? on(o) : (o.processLocally ? 'downloadable' : 'unavailable');
      SpeechRecognition.install = async o => { window.packAsked++; if (window.fetching) await window.fetching; return o.processLocally === true; };
    }""")
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ask("I picked 9 lb tomatoes in House A bed 2")
    check("nothing is fetched before the microphone is pressed", ev("window.packAsked") == 0 and confirm.count() == 1)
    # The grower goes to another tab while Chrome is fetching: the microphone must not come on behind them.
    ev("""() => {
      window.starts = 0;
      const start = SpeechRecognition.prototype.start;
      SpeechRecognition.prototype.start = function () { window.starts++; return start.call(this); };
      window.fetching = new Promise(go => window.fetched = go);
    }""")
    page.click("#pmic")
    page.wait_for_function("window.packAsked === 1")
    ev("Object.defineProperty(document, 'hidden', {configurable:true, value:true}), document.dispatchEvent(new Event('visibilitychange')), fetched()")
    body.get_by_text("Speech is ready").wait_for()
    check("the microphone does not come on in a tab the grower has left", ev("window.starts") == 0 and page.locator("#pmic").get_attribute("aria-pressed") == "false")
    ev("delete document.hidden, window.fetching = null")
    check("a change waiting for review can still be corrected after the fetch", "8.5 lb" in ask("Actually 8.5 lb") and confirm.count() == 1, body.inner_text())
    ev("window.packAsked = 0")
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    page.click("#pmic")
    confirm.wait_for()
    check("the first press gets the pack once, listens, and sends the spoken words for review without saving",
          ev("window.packAsked") == 1 and pick in body.locator(".sc-said").inner_text() and confirm.count() == 1 and ev(count) == old,
          body.inner_text())
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    page.click("#pmic")
    confirm.wait_for()
    check("on-device speech sends spoken words cleanly to review without saving",
          pick in body.locator(".sc-said").inner_text() and confirm.count() == 1 and ev(count) == old)
    ask("I picked tomatoes in House A bed 2")
    check("missing amount cannot be confirmed", not confirm.count())
    ask("8 lb")
    check("correction replaces the quantity", "8.5 lb" in ask("Actually 8.5 lb"))
    ask("yes")
    check("typed yes does not commit", ev(count) == old)
    confirm.evaluate("b => { b.click(); b.click(); }")
    check("double tap records exactly one corrected harvest", ev(count) == old + 1 and
          ev("LRFApp.harvestEntries().at(-1).marketable") == 8.5)
    undo()
    check("scoped undo restores the harvest", ev(count) == old)
    ask(pick)
    ev("LRFApp.setDate(LRFEngine.s2d('2027-06-28'))")
    confirm.click()
    check("a stale confirmation does nothing", ev(count) == old and not confirm.count())
    ev("LRFApp.setDate(LRFEngine.s2d('2027-06-27'))")
    ask(pick)
    ev("LRFApp.state.joined = {rows:[{used:false}]}")
    confirm.click()
    check("a conflict arriving during review blocks the edit", not confirm.count() and ev(count) == old)
    ev("LRFApp.state.joined = null")
    ask("Count 30 seeds Sable Sprite")
    ignored = ev(HUNT) if width > 1000 else {}
    check("no word that changes a sentence is ever passed over", not ignored, ignored)
    check("stock is a preview", ev(lot) == 25)
    confirm.click()
    check("count replaces instead of adding", ev(lot) == 30)
    undo()
    check("undo restores the lot", ev(lot) == 25)
    for q in ["I sowed basil", "Task note sow basil: check tray", "Skip sow basil",
              "Delay sow cabbage until tomorrow", "Remind me to check trellis in House A bed 2 tomorrow",
              "Set planting length in House A bed 2 to 40 ft", "Set days to harvest for House A bed 2 to 75",
              "Set harvest window in House A bed 2 to 12 days", "Mark House A bed 2 for personal use",
              "Record 2 tape lines in House A bed 2"]:
        ask(q)
        if body.locator("button", has_text="Ember Field").count():
            body.locator("button", has_text="Ember Field").click()
        check("review " + q, confirm.count() == 1, body.inner_text())
        if confirm.count():
            confirm.click()
            check("native edit " + q, ev("LRFApp.state.undo.length") == initial + 1, body.inner_text())
            if body.get_by_role("button", name="Undo", exact=True).count():
                undo()
            check("native undo " + q, ev("LRFApp.state.undo.length") == initial, body.inner_text())
    ask("Delay sow basil until tomorrow")
    confirm.click()
    check("the planner refuses an overlapping move", ev("LRFApp.state.undo.length") == initial)
    # A late job moves on from today, as Tasks has it, and the same words give the same day.
    def delay_late(q):
        ask(q)
        if body.locator("button", has_text="Feb 15, 2027").count():
            body.locator("button", has_text="Feb 15, 2027").click()
        return body.inner_text()

    text = delay_late("Delay sow Ember Tide by 1 day")
    check("a late job is put off from today", "Jun 28, 2027" in text and confirm.count() == 1, text)
    text = delay_late("Delay sow Ember Tide until 2027-06-20")
    check("a job cannot be put off to a day already gone", not confirm.count(), text)
    text = delay_late("Delay sow Ember Tide until 2028-01-10")
    check("a job cannot be put off past the plan's year", not confirm.count(), text)
    ask("I sowed Orchard Moon 2027-01-02")
    check("work with no job near its day is asked about, not matched to today's", not confirm.count(), body.inner_text())
    body.locator(".sc-stack button").nth(-2).click()   # the latest job of those listed: the last button is Cancel
    check("work recorded months before its job is refused, even when the job is picked", "too long before" in body.inner_text() and not confirm.count(), body.inner_text())
    text = ask("I sowed Sable Sprite on Friday")
    check("work told with its day is the job of that day, not today's", text.count("Jun 25, 2027") == 2 and confirm.count() == 1, text)
    text = ask("Delay sow cabbage until Friday")
    check("a weekday means the next one for work to come", "Jul 2, 2027" in text and confirm.count() == 1, text)
    # The place the grower names decides the job, and the card always shows where it is.
    text = ask("I transplanted Juniper Rose in North Field")
    check("the card says which bed a finished job is in", "North Field bed 2" in text and confirm.count() == 1, text)
    text = ask("I transplanted Juniper Rose in Tower Line B")
    check("a job in another garden is never taken for the one named", "Tower Line B" in text and "North Field" not in text and not confirm.count(), text)
    for q in ["I transplanted Juniper Rose in House A", "I transplanted Juniper Rose in the Back Forty", "Skip plant out Juniper Rose in House A",
              "I picked 8 lb tomatoes in Back Field", "I transplanted Juniper Rose in North Field bed 40"]:
        text = ask(q)
        check("no job or pick in a place that does not hold it: " + q, not confirm.count(), text)
    text = ask("Task note sow lettuce Zephyr Glow 2027-07-02: use big trays")
    check("a note goes to the job of the day it names", "Jul 2, 2027" in text and "Jun 27, 2027" not in text, text)
    # Every number and every day that was said has to be understood, or nothing is offered.
    for q in ["I picked forty two lb tomatoes in House A bed 2", "I picked eighty five pounds of tomatoes in House A bed 2", "Count forty five seeds Sable Sprite",
              "I picked 2 lb 4 oz tomatoes in House A bed 2", "I picked 3 boxes of 8 lb tomatoes in House A bed 2", "We picked 8 lb tomatoes in House A bed 2 on the 20th",
              "We picked 8 lb tomatoes in House A bed 2 the other day", "We picked 8 lb tomatoes in House A bed 2 on Juneteenth",
              "Harvest 8 lb tomatoes in House A bed 2 for Friday order", "Pick 8 lb tomatoes in House A bed 2", "I have to sow 30 seeds Sable Sprite"]:
        text = ask(q)
        check("not offered: " + q, not confirm.count(), text)
    # A word Scout skipped is how part of a job became the whole of it. Each of these holds one it does not know.
    for q in ["I transplanted twenty Juniper Rose in North Field bed 2", "I transplanted most of the Juniper Rose in North Field bed 2",
              "I transplanted a dozen Juniper Rose in North Field", "I transplanted the rest of the Juniper Rose in North Field", "Skip half of sow cabbage",
              "Delay half the cabbage sowing until Friday", "Mark half of Ember Field in House A bed 2 for personal use", "I sowed Thai basil",
              "I picked 8 lb Sungold tomatoes in House A bed 2", "I transplanted Juniper Rose to the back field", "I transplanted Juniper Rose into House C",
              "We picked 8 lb tomatoes in House A bed 2 a week ago Friday", "I picked 8 lb tomatoes, Amber Glow, in House A bed 2", "I picked 40 lb onions in Crate Yard",
              "Skip some of the cabbage sowing", "I transplanted a lot of the Juniper Rose in North Field bed 2", "I transplanted a number of Juniper Rose in North Field bed 2",
              "Set 20 ft of Ember Field in House A bed 2 to personal use", "Mark 1/2 of Ember Field in House A bed 2 for personal use",
              "Mark Ember Field in House A bed 2 for personal use after Friday", "Set planting length of Ember Field in House A bed 2 to 40 ft after Friday",
              "I counted 30 Sable Sprite seeds on Friday", "Counted 30 seeds Sable Sprite 2027-06-01", "We picked 8 lb tomatoes in House A bed 2 the day before today",
              "Mark Sable Sprite lettuce in North Field bed 4 for personal use", "I transplanted Juniper Rose in the greenhouse",
              "I transplanted Juniper Rose in North Field bed 2, bed 3", "Finish sowing basil by Friday", "I picked up to 8 lb tomatoes in House A bed 2",
              "I would have picked 8 lb tomatoes in House A bed 2", "I picked 8 lb cherry tomatoes in House A bed 2",
              "Skip ½ of the cabbage sowing", "Mark ½ of Ember Field in House A bed 2 for personal use", "I sowed ¼ of the basil",
              "Set planting length of Ember Field in House A bed 2 to 40½ ft", "Mark a foot of Ember Field in House A bed 2 for personal use",
              "Mark a line of Ember Field in House A bed 2 for personal use", "Mark the harvest today of Ember Field in House A bed 2 for personal use",
              "Mark Ember Field in House A bed 2 for personal use until this evening", "Skip sow basil until this afternoon"]:
        text = ask(q)
        check("not offered: " + q, not confirm.count() and body.locator("button", has_text="planted").count() == 0, text)
    # A correction that names a bed may carry nothing else, or what else it said would be dropped from the card.
    for first, second in [("Mark Ember Field in House A bed 2 for personal use", "Only half of House A bed 2"),
                          ("Mark Ember Field in House A bed 2 for personal use", "Actually 20 ft of House A bed 2"),
                          ("Mark Ember Field in bed 2 for personal use", "House A bed 2, 20 ft only"),
                          ("Mark Ember Field in bed 2 for personal use", "House A bed 2 after Friday"),
                          ("I picked 8 lb tomatoes in House A bed 2", "House A bed 3, 6 lb on Friday")]:
        page.keyboard.press("Escape")
        page.keyboard.press("Alt+k")
        ask(first)
        text = ask(second)
        check("correction not offered: " + second, not confirm.count(), text)
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    text = ask("Mark Ember Field in bed 2 for personal use")
    text = ask("House A bed 2")
    check("a correction that only names the bed still works", confirm.count() == 1 and "Ember Field" in text, text)
    text = ask("I picked 24 heads lettuce in North Field bed 6")
    check("a crop sold by the head can be picked, the one being picked first", text.index("picking now") < text.index("first pick"), text)
    # Two sowings of one variety in one bed: the grower has to be able to tell them apart, before and after choosing.
    page.keyboard.press("Escape")
    page.clock.set_fixed_time(datetime.datetime(2027, 9, 10, 16, tzinfo=datetime.timezone.utc))
    page.keyboard.press("Alt+k")
    text = ask("I picked 10 bunches beets in South Field bed 11")
    rows = body.locator("button", has_text="Pewter Rose").all_inner_texts()
    check("two plantings that share a bed and a variety read differently", len(rows) == 2 and rows[0] != rows[1] and "picking now" in rows[0] and all("planted" in r for r in rows), text)
    body.locator("button", has_text="first pick").click()
    check("a pick from a planting that is not ready is questioned", "first pick is planned" in body.inner_text() and confirm.count() == 1, body.inner_text())
    page.keyboard.press("Escape")
    page.clock.set_fixed_time(datetime.datetime(2027, 6, 27, 16, tzinfo=datetime.timezone.utc))
    page.keyboard.press("Alt+k")
    for q, want in [("I picked forty lb tomatoes in House A bed two", "40 lb"), ("We picked 8 lb tomatoes in House A bed 2 on Fri", "Jun 25, 2027"),
                    ("We picked 8 lb tomatoes in House A bed 2 the day before yesterday", "Jun 25, 2027"),
                    ("I picked 8lb of ripe tomatoes from House A bed 2 this morning", "8 lb"), ("I counted 30 Sable Sprite seeds", "30 seeds"),
                    ("I sowed the basil in the greenhouse", "Orchard Moon"),
                    ("We've just picked 8 lb of tomatoes in House A bed 2 this morning", "8 lb"), ("Set stock of Sable Sprite to 30 seeds", "30 seeds"),
                    ("Put off sow cabbage for 2 days", "Jun 29, 2027"), ("We picked 8 lb tomatoes in House A bed 2 sat morning", "Jun 26, 2027"), ("Push back the cabbage sowing until Thursday", "Jul 1, 2027"),
                    ("Task note sow basil: check the tray and don't overwater", "don't overwater")]:
        text = ask(q)
        check("read right: " + q, want in text and confirm.count() == 1, text)
    text = ask("I picked 3 lb tomatoes in House A bed 2 on Sunday")
    check("a weekday means the last one for a pick", "Jun 27, 2027" in text and confirm.count() == 1, text)
    text = ask("I picked 3 lb tomatoes in House A bed 2 on Friday")
    check("and Friday was two days ago", "Jun 25, 2027" in text and confirm.count() == 1, text)
    text = ask("I picked 9000 lb tomatoes in House A bed 2")
    check("an amount past the whole planned harvest is questioned", "Check the amount" in text and confirm.count() == 1, text)
    check("an ordinary amount is not", "Check the amount" not in ask("I picked 8 lb tomatoes in House A bed 2"))
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    for q in ["Count 1.5 seeds Sable Sprite", "Count 5 to 10 seeds Sable Sprite", "I sowed half the basil",
              "I picked -3 lb tomatoes in House A bed 2", "I picked 12 lb but not from bed 2",
              "I picked 2 lb and 4 lb tomatoes", "Turn off irrigation", "Send an invoice"]:
        ask(q)
        check("no confirm for " + q, not confirm.count(), body.inner_text())

    # #1348: whole-word trailing garden suffixes, ambiguous asks naming gardens, full name wins, and varieties/crops untouched.
    g1348 = ev("""() => {
      const A = LRFApp, R = LRFRiverActions, plan = A.state.plan;
      const origGardens = plan.gardens.map(g => ({ ...g }));
      const origVarieties = plan.varieties.slice();
      const origEng = A.state.engine;
      const rename = { 'House A': 'Production House A', 'House B': 'Production House B', 'North Field': 'Front Field North', 'South Field': 'Front Field South', 'Kitchen Garden': 'Hill Garden' };
      const rebuild = (gardens, varieties = origVarieties) => {
        plan.gardens = gardens;
        plan.varieties = varieties;
        A.state.engine = LRFEngine.create(plan, LRFLibrary);
      };
      const tryQ = q => {
        const d = R.parse(q);
        return d && !d.reject ? { d, p: R.plan(d, null) } : { d, p: { heading: 'REJECT', hint: d && d.reject } };
      };
      try {
        // Rename gardens to match the owner's farm names and leave Shade House inactive so only Production House A & B hold "House"
        const baseGardens = origGardens.map(g => rename[g.name] ? { ...g, name: rename[g.name] } : g.name === 'Shade House' ? { ...g, active: false } : { ...g });
        const withVars = [...origVarieties, { id: 'v_north_star_1348', cropId: 'tomato', name: 'North Star', active: true }, { id: 'v_red_house_1348', cropId: 'tomato', name: 'Red House', active: true }];
        rebuild(baseGardens, withVars);
        const houseA = tryQ('I picked 8.5 pounds of tomatoes in House A, bed two');
        const theHouse = tryQ('I picked 8.5 pounds of tomatoes in the house');
        const theHouseBed = tryQ('I picked 8.5 pounds of tomatoes in the house, bed two');
        const houseFollow = theHouseBed.p.choices ? R.revise(theHouseBed.d, 'House A', theHouseBed.p) : null;
        const houseDone = houseFollow ? R.plan(houseFollow, null) : null;
        const northOne = tryQ('I transplanted Juniper Rose in North');
        const houseB = tryQ('I picked 8.5 pounds of tomatoes in Production House B');
        const houseC = tryQ('I picked 8.5 pounds of tomatoes in House C');
        const houseCBed = tryQ('I picked 8.5 pounds of tomatoes in House C, bed two');
        const emberField = tryQ('I picked 8.5 pounds of Ember Field');
        const northStar = tryQ('I picked 8.5 pounds of North Star');
        const redHouse = tryQ('I picked 8.5 pounds of Red House');
        const northStarInHouseA = tryQ('I picked 8.5 pounds of Ember Field in House A, bed two');
        // Second garden ending in North -> asks which, naming both
        rebuild([...baseGardens, { id: 'g_glass_north_1348', name: 'Glass GH Garden North', type: 'greenhouse', active: true }], withVars);
        const northTwo = tryQ('I picked 8.5 pounds of tomatoes in North');
        // Full name "North" wins over short name of "Front Field North"
        rebuild([...baseGardens, { id: 'g_exact_north_1348', name: 'North', type: 'field', active: true }], withVars);
        const fullWins = tryQ('I picked 8.5 pounds of tomatoes in North');
        const locRow = p => (p && p.rows && p.rows.find(r => ['Location', 'Bed', 'Where'].includes(r[0])) || [])[1] || '';
        return {
          houseA: { heading: houseA.p.heading, loc: locRow(houseA.p), apply: !!houseA.p.apply },
          theHouse: { heading: theHouse.p.heading, choices: (theHouse.p.choices || []).map(c => c.label), apply: !!theHouse.p.apply },
          houseDone: { heading: houseDone && houseDone.heading, loc: locRow(houseDone), apply: !!(houseDone && houseDone.apply) },
          northOne: { heading: northOne.p.heading, loc: locRow(northOne.p), apply: !!northOne.p.apply },
          northTwo: { heading: northTwo.p.heading, choices: (northTwo.p.choices || []).map(c => c.label), apply: !!northTwo.p.apply },
          houseB: { heading: houseB.p.heading, hint: houseB.p.hint, apply: !!houseB.p.apply },
          houseC: { heading: houseC.p.heading, hint: houseC.p.hint, apply: !!houseC.p.apply },
          houseCBed: { heading: houseCBed.p.heading, hint: houseCBed.p.hint, apply: !!houseCBed.p.apply },
          fullWins: { heading: fullWins.p.heading, hint: fullWins.p.hint, apply: !!fullWins.p.apply },
          emberField: { heading: emberField.p.heading, loc: locRow(emberField.p), apply: !!emberField.p.apply },
          northStar: { heading: northStar.p.heading, hint: northStar.p.hint, choices: (northStar.p.choices || []).map(c => c.label) },
          redHouse: { heading: redHouse.p.heading, hint: redHouse.p.hint, choices: (redHouse.p.choices || []).map(c => c.label) },
          northStarInHouseA: { heading: northStarInHouseA.p.heading, loc: locRow(northStarInHouseA.p), apply: !!northStarInHouseA.p.apply },
        };
      } finally {
        plan.gardens = origGardens;
        plan.varieties = origVarieties;
        A.state.engine = origEng;
      }
    }""")
    check("#1348: in House A, bed two resolves to Production House A bed 2 and names it in full",
          g1348["houseA"]["apply"] and g1348["houseA"]["loc"] == "Production House A bed 2", g1348["houseA"])
    check("#1348: in the house offers nothing and asks which, naming Production House A and Production House B",
          not g1348["theHouse"]["apply"] and g1348["theHouse"]["heading"] == "Which garden?" and set(g1348["theHouse"]["choices"]) == {"Production House A", "Production House B"}, g1348["theHouse"])
    check("#1348: replying House A to Which garden? resolves to Production House A bed 2",
          g1348["houseDone"]["apply"] and g1348["houseDone"]["loc"] == "Production House A bed 2", g1348["houseDone"])
    check("#1348: in North resolves to Front Field North when unique, and asks which when a second garden ends in North",
          g1348["northOne"]["apply"] and "Front Field North bed 2" in g1348["northOne"]["loc"] and not g1348["northTwo"]["apply"] and g1348["northTwo"]["heading"] == "Which garden?" and set(g1348["northTwo"]["choices"]) == {"Front Field North", "Glass GH Garden North"},
          [g1348["northOne"], g1348["northTwo"]])
    check("#1348: full garden name Production House B and full name North over Front Field North both win",
          not g1348["houseB"]["apply"] and "Tomato isn’t in the ground there" in (g1348["houseB"]["hint"] or "") and "Scout can’t record in North yet" in (g1348["fullWins"]["hint"] or ""),
          [g1348["houseB"], g1348["fullWins"]])
    check("#1348: in House C is rejected as no such garden, as before",
          not g1348["houseC"]["apply"] and g1348["houseC"]["heading"] == "REJECT" and "house c" in (g1348["houseC"]["hint"] or "") and g1348["houseCBed"]["heading"] == "REJECT",
          [g1348["houseC"], g1348["houseCBed"]])
    check("#1348: a variety holding a garden word (Ember Field, North Star, Red House) is not taken as a place",
          g1348["emberField"]["apply"] and g1348["emberField"]["loc"] == "Production House A bed 2" and g1348["northStarInHouseA"]["apply"] and g1348["northStarInHouseA"]["loc"] == "Production House A bed 2" and "North Star" in (g1348["northStar"]["hint"] or "") and not g1348["northStar"]["choices"] and "Red House" in (g1348["redHouse"]["hint"] or "") and not g1348["redHouse"]["choices"],
          [g1348["emberField"], g1348["northStar"], g1348["redHouse"], g1348["northStarInHouseA"]])

    ask("Open Map")
    check("navigation opens the actual planner page", ev("LRFApp.state.view") == "map" and not page.is_visible("#pcard"))
    page.keyboard.press("Alt+k")
    ask("Show me tomorrow's field tasks")
    check("task date and scope come from the existing Tasks screen",
          ev("LRFApp.state.view === 'sow' && LRFSowView.scope() === 'field' && LRFSowView.where().day === '2027-06-28'"))
    page.keyboard.press("Alt+k")

    # No real credentials or remote calls. Capture the entire request and try to smuggle in an edit.
    ev("""() => {
      window.calls = [];
      // her own voice and the live line are out of reach here: the device's voice and the recording do the work
      window.LRFScoutVoice = { wake() {}, warm() {}, canHear: () => false, say: (s, text, done) => (done(false), () => {}) };
      LRFApp.sync = () => ({ riverEnabled:() => true });
      LRFApp.linkService = () => ({ base:'https://lrf-plan-sync.test-account.workers.dev', key:'fixture' });
      const original = window.fetch;
      window.fetch = (url, opts) => {
        if (!String(url).endsWith('/river')) return original(url,opts);
        calls.push(JSON.parse(opts.body));
        if (window.script) return Promise.resolve(Response.json({model:'claude-sonnet-5.6', ...script.shift()}));
        if (calls.length === 2) return Promise.resolve(Response.json({topic:'recordHarvest', answer:'Try 999 lb'}));
        return Promise.resolve(Response.json({ topic:'map', answer:'<b>Review</b>', action:'harvest', quantity:999 }));
      };
    }""")
    question = "Why are the leaves curling?"
    ask(question)
    body.get_by_text("<b>Review</b>", exact=True).wait_for()
    check("only submitted text is sent and the reply is inert", ev("calls") == [{"text": question, "steering": True, "today": "2027-06-27", "reads": []}] and
          "<b>Review</b>" in body.inner_text() and not confirm.count() and ev(count) == old, [width, ev("calls"), body.inner_text(), ev(count), old])
    check("the planner can still be searched for the same words", body.locator("button", has_text="Search the planner").count() == 1)
    # Nobody looks the words over before they go: a customer, a customer's request or money is never sent, nor is a search.
    ev("LRFApp.state.plan.customers = [...(LRFApp.state.plan.customers || []), {id:'c-test', name:'The Tern Restaurant'}, {id:'c-test2', name:'Hartwood Bistro'}, {id:'c-test3', name:'Tomato House'}]")
    for q in ("Does the Tern like bitter greens?", "Does Hartwood want chard this week?", "The chef wants 8 lb tomatoes by Tuesday", "Is $4 fair for a head of lettuce?",
              "Is 4.50 a pound fair for lettuce?", "I'm getting 3 each for heads", "Should heads go for four a pound", "Find Moon Rocket"):
        ask(q)
        kept = "stay in the planner" in body.inner_text()
        check("not sent to the AI: " + q, ev("calls.length") == 1 and kept == (not q.startswith("Find")) and body.locator("button", has_text="Search the planner").count() == 1, body.inner_text())
    ev("window.script = [{topic:'map', answer:'Two leaves.'}]")
    ask("Why do my tomato leaves in House A curl at 6 weeks?")
    body.get_by_text("Two leaves.").wait_for()
    check("a crop or garden word inside a customer's name does not hold a question back", ev("calls.length") == 2)
    ev("window.script = null; calls.length = 1")
    ev("LRFApp.state.plan.customers = LRFApp.state.plan.customers.filter(c => !String(c.id).startsWith('c-test'))")
    ask("We brought in 8 lb tomatoes from House A bed 2")
    body.locator("button", has_text="Review harvest").click()
    check("AI can suggest a workflow but its number cannot enter the local draft",
          "8 lb" in body.inner_text() and "999" not in body.inner_text() and confirm.count() == 1 and ev(count) == old)
    ev("calls.length = 1")   # the stand-in answers its second call with recordHarvest
    ask("They want 8 lb tomatoes by Tuesday")
    body.get_by_text("Try 999 lb").wait_for()
    check("an order is never offered as a pick, whatever the AI calls it", not body.locator("button", has_text="Review harvest").count(), body.inner_text())
    # The AI asks for a record, the planner reads it here, and only that record goes back.
    plan_before = ev("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")
    ev("""calls.length = 0; window.script = [{look:{kind:'bed',name:'House A bed 2',day:''}}, {look:{kind:'stock',name:'Sable Sprite',day:''}},
      {topic:'map', answer:'Ember Field tomatoes, 64 plants.'}]""")
    ask("Tell me about House A bed 2 and my Sable Sprite")
    body.get_by_text("Ember Field tomatoes, 64 plants.").wait_for()
    sent = ev("calls")
    check("each look-up is read here and sent back alone", len(sent) == 3 and [r["kind"] for r in sent[2]["reads"]] == ["bed", "stock"] and
          sent[2]["reads"][0]["plantings"][0]["variety"] == "Ember Field" and sent[2]["reads"][1]["rows"][0]["onHand"] == 25, sent)
    check("no price, note or customer is in what was sent", not any(w in json.dumps(sent).lower() for w in ['"price', '"note', '"customer', '"grown', '"order', '$']), sent)
    check("the answer has no line on what was sent, and offers nothing to confirm", "Anthropic" not in body.inner_text() and "Cloudflare" not in body.inner_text() and "backup AI" not in body.inner_text() and not confirm.count(), body.inner_text())
    # With no credits, or when Sonnet is slow, the older AI answers, and the line says whose words these are.
    for first in ("credits", "slow"):
        ev("first => { calls.length = 0; window.script = [{topic:'map', answer:'Ember Field, ' + first, model:'gpt-oss-120b', first}] }", first)
        ask("Tell me about House A bed 2 and my Sable Sprite")
        body.get_by_text("Ember Field, " + first).wait_for()
        check("the line names the AI that answered when Sonnet did not: " + first, "backup AI" in body.inner_text() and "Anthropic" not in body.inner_text(), body.inner_text())
    ev("calls.length = 0; window.script = [{look:{kind:'bed',name:'House A bed 2',day:''}, model:'gpt-oss-120b', first:'slow'}, {topic:'map', answer:'After a slow one.', model:'gpt-oss-120b', first:'slow'}]")
    ask("Tell me about House A bed 2 and my Sable Sprite")
    body.get_by_text("After a slow one.").wait_for()
    check("Claude is not waited for twice in one question", ev("calls.map(c => c.older === true)") == [False, True], ev("calls"))
    ev("calls.length = 0; window.script = [{look:{kind:'bed',name:'House A bed 9',day:''}}, {look:{kind:'bed',name:'House A bed 9',day:''}}, {topic:'map', answer:'I don\\'t have that.'}]")
    ask("Tell me about the ninth bed of House A")
    body.get_by_text("I don't have that.").wait_for()
    check("a missing bed is sent as a gap, and asking twice ends the looking", ev("calls.at(-1).last === true && calls.at(-1).reads.length === 1 && !!calls.at(-1).reads[0].gap"), ev("calls"))
    ev("calls.length = 0; window.script = [{look:{kind:'prices',name:'lettuce',day:''}}]")
    ask("Tell me what lettuce is worth")
    body.get_by_text("AI unavailable").wait_for()
    check("a look-up Scout does not have is never read", ev("calls.length") == 1)
    check("asking changed nothing in the plan", ev("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)") == plan_before)
    ev("window.script = null")
    # A device with no speech of its own, such as an iPhone: one clip goes to the farm's own service and the words wait in the box.
    # The microphone, the recorder and the service are stand-ins; the clip is Safari's kind.
    ev("""() => {
      delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
      Object.assign(window, { heard:[], reply:[200, {text:'I picked 8 lb tomatoes in House A bed 2'}], lights:0, denied:false });
      Object.defineProperty(navigator, 'mediaDevices', {configurable:true, value:{ getUserMedia:async () => {
        if (window.denied) throw Object.assign(Error(), {name:'NotAllowedError'});
        if (window.slow) await window.slow;
        window.lights++;
        return { getTracks:() => [{ stop:() => window.lights-- }] };
      }}});
      window.MediaRecorder = class {
        static isTypeSupported(t) { return t === 'audio/mp4'; }
        constructor(stream, opts) { this.mimeType = opts.mimeType; this.state = 'inactive'; }
        start() { this.state = 'recording'; }
        stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable({data:new Blob(['clip'])}); this.onstop(); }); }
      };
      const before = window.fetch;
      window.fetch = async (url, opts) => {
        if (!String(url).endsWith('/listen')) return before(url, opts);
        window.heard.push([opts.headers['Content-Type'], await opts.body.text()]);
        if (window.held) await window.held;
        return Response.json(window.reply[1], {status:window.reply[0]});
      };
    }""")
    use = body.get_by_role("button", name="Use the microphone")
    listening = lambda: page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true' && /Listening/.test(document.querySelector('#pbody').innerText)")
    wrote = lambda: page.wait_for_function("document.querySelector('#pinput').value.length > 0")
    field.fill("")
    page.click("#pmic")
    use.wait_for()
    check("a device that has to send its clip asks first, and records nothing until then", ev("lights") == 0 and "cloud account" in body.inner_text() and "kept" in body.inner_text())
    use.click()
    listening()
    check("nothing is sent while the grower is speaking", ev("heard.length") == 0 and ev("lights") == 1)
    page.click("#pmic")
    confirm.wait_for()
    check("the second press sends one clip, turns the mic off, and opens a review without saving",
          ev("heard") == [["audio/mp4", "clip"]] and "I picked 8 lb tomatoes in House A bed 2" in body.locator(".sc-said").inner_text() and
          "8 lb" in body.inner_text() and confirm.count() == 1 and ev(count) == old and ev("lights") == 0,
          [ev("heard"), body.inner_text(), ev("lights")])
    ev("reply = [200, {text:'Actually 8.5 lb'}]")
    page.click("#pmic")
    listening()
    check("the device is asked once", not use.count())
    page.click("#pmic")
    page.wait_for_function("/8\\.5 lb/.test(document.querySelector('#pbody').innerText)")
    check("a correction can be spoken on a change waiting for review",
          confirm.count() == 1 and "Actually 8.5 lb" in body.locator(".sc-said").inner_text() and ev(count) == old,
          body.inner_text())
    sent = ev("heard.length")
    # typing, Escape and leaving the page each throw the clip away
    page.click("#pmic")
    listening()
    field.press_sequentially("m")
    page.wait_for_timeout(60)
    check("typing instead throws the clip away", ev("heard.length") == sent and ev("lights") == 0 and page.locator("#pmic").get_attribute("aria-pressed") == "false" and field.input_value() == "m")
    field.fill("")
    page.click("#pmic")
    listening()
    page.keyboard.press("Escape")
    page.wait_for_timeout(60)
    check("closing Scout throws the clip away and turns the microphone off", ev("heard.length") == sent and ev("lights") == 0)
    page.keyboard.press("Alt+k")
    page.click("#pmic")
    listening()
    ev("() => { Object.defineProperty(document, 'hidden', {configurable:true, value:true}); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }")
    page.wait_for_timeout(60)
    check("leaving the page throws the clip away and turns the microphone off", ev("heard.length") == sent and ev("lights") == 0)
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ev("() => { window.slow = new Promise(go => window.allow = go); }")
    page.click("#pmic")
    page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true'")
    page.keyboard.press("Escape")
    ev("() => { allow(); window.slow = null; }")
    page.wait_for_timeout(60)
    check("a microphone allowed after Scout was closed does not stay on", ev("lights") == 0 and ev("heard.length") == sent)
    page.keyboard.press("Alt+k")
    ev("() => { window.held = new Promise(go => window.answer = go); }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window.heard.length === " + str(sent + 1))
    page.click("#pmic")
    page.wait_for_timeout(60)
    check("a press while the words are being written down does not throw them away", ev("lights") == 0 and "Writing" in body.inner_text(), body.inner_text())
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ev("() => { answer(); window.held = null; }")
    page.wait_for_timeout(60)
    check("words that arrive after Scout was closed are not put in the box", field.input_value() == "")

    def spoken(status, reply):
        ev("r => { window.reply = r; }", [status, reply])
        page.click("#pmic")
        listening()
        page.click("#pmic")
        page.wait_for_function("!/Listening|Writing|Starting/.test(document.querySelector('#pbody').innerText) && document.querySelector('#pbody').innerText")
        return body.inner_text()

    check("the day's limit is said", "Daily AI limit" in spoken(429, {"error": "x"}) and field.input_value() == "")
    check("a clip with no voice in it puts nothing in the box", "No words" in spoken(200, {"text": ""}) and field.input_value() == "")
    check("a service that cannot be reached is said", "unavailable" in spoken(502, {"error": "x"}) and page.is_visible("#pmic"))
    # the 20 seconds, without waiting for them
    ev("() => { window._realSetTimeout = window.setTimeout; window.setTimeout = (f, ms, ...a) => window._realSetTimeout(f, ms === 20000 ? 40 : ms, ...a); }")
    long = "I picked 8 lb tomatoes in House A bed 2 and the lower leaves on the row by the door are starting to curl up at the edges"
    ev("text => { window.reply = [200, {text}]; }", long)
    page.click("#pmic")
    wrote()
    ev("() => { window.setTimeout = window._realSetTimeout; delete window._realSetTimeout; }")
    check("a clip ends by itself after 20 seconds and is written down", field.input_value() == long and ev("lights") == 0)
    check("on a phone, words longer than the box can be read in full before they are sent", width > 1000 or long in body.inner_text(), body.inner_text())
    field.fill("")
    ev("window.denied = true")
    page.click("#pmic")
    page.wait_for_function("/blocked/.test(document.querySelector('#pbody').innerText)")
    check("a blocked microphone is said, and can be pressed again", page.locator("#pmic").get_attribute("aria-pressed") == "false" and page.is_visible("#pmic"))
    # Scout one-place (#1157): open subject, follow-up place switch, 4 folded turns, local engine Q&A, map clearance, focus return, 390px layout.
    page.keyboard.press("Escape")
    ev("() => { window.calls.length = 0; LRFApp.setView('map'); LRFApp.setDate(LRFEngine.s2d('2027-06-27')); }")
    pair = ev("""() => {
      const eng = LRFApp.seenEngine(), d = LRFApp.state.date, seen = new Set(), out = [];
      for (const b of eng.plan.beds) {
        if (b.active === false || !eng.isSoilBed(b)) continue;
        const g = eng.gardenOf(b);
        if (!g || g.active === false) continue;
        const hit = eng.cropsAt(b.id, d).find(x => x.planting.varietyId && !seen.has(x.planting.varietyId));
        if (!hit) continue;
        const v = eng.variety(hit.planting.varietyId);
        const st = LRFFind.river.call('seed_stock', { variety: v.name });
        if (st.status !== 'stock' || !st.summary.length) continue;
        seen.add(v.id);
        out.push({ pid: hit.planting.id, bid: b.id, garden: g.name, bed: String(b.bed), variety: v.name, plants: hit.plants });
        if (out.length === 2) break;
      }
      return out;
    }""")
    check("found two planted beds with seed stock for subject checks", len(pair) == 2, pair)
    if len(pair) == 2:
        p1, p2 = pair[0], pair[1]
        ev("id => LRFApp.select({ type: 'planting', id })", p1["pid"])
        # Keyboard open & Escape returns focus to where it was before Alt+K.
        ev("() => { window._was = [...document.querySelectorAll('#phoneBar button, #phoneBack, #dataBtn')].find(b => b.getClientRects().length); window._was.focus(); }")
        page.keyboard.press("Alt+k")
        check("Alt+K opens Scout on the open planting", page.is_visible("#pcard") and
              page.locator('[data-hook="scout-subject"]').is_visible() and
              p1["variety"] in page.locator('[data-hook="scout-subject"]').inner_text(),
              page.locator('[data-hook="scout-subject"]').inner_text())
        if width > 1000:
            # measured against where the card comes to rest: while it still slides in from the right it stands clear of anything
            BESIDE = """sel => {
              const s = document.getElementById('pocket').getBoundingClientRect(), c = [...document.querySelectorAll(sel)].find(x => x.offsetParent);
              return !!c && s.left >= 0 && s.right <= c.offsetParent.getBoundingClientRect().left + c.offsetLeft;
            }"""
            def beside(card):
                try:
                    page.wait_for_function(BESIDE, arg=card, timeout=5000)
                except Exception:
                    return False
                return True
            check("with both open on desktop, Scout stands to the left of the planting card", beside('.np-drawer'))
            ev("LRFApp.select(null)")
            ev("id => LRFApp.select({ type: 'planting', id })", p2["pid"])
            check("another planting picked while Scout is open: its card isn't covered either", beside('.np-drawer'))
            ev("id => { LRFApp.setView('timeline'); LRFApp.select({ type: 'planting', id }); }", p1["pid"])
            check("on the Timeline too, Scout stands to the left of the card", beside('#tlSide'))
            ev("id => { LRFApp.setView('map'); LRFApp.select({ type: 'planting', id }); }", p1["pid"])
            check("back on the Map, Scout stands beside the card again", beside('.np-drawer'))
            page.wait_for_timeout(350)
            clear_map = ev("""bid => {
              const s = document.getElementById('pocket').getBoundingClientRect();
              const b = LRFMapPage.boxOf(bid);
              return !!(b && b.right <= s.left + 4);
            }""", p1["bid"])
            check("the bed talked about is brought clear of Scout on the map", clear_map)
        else:
            phone_fit = ev("""() => {
              const card = document.getElementById('pcard');
              const btns = [...card.querySelectorAll('button')].filter(b => b.offsetWidth > 0 && b.offsetHeight > 0);
              const minH = Math.min(...btns.map(b => b.getBoundingClientRect().height));
              return { overflow: card.scrollWidth > card.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1, minH, count: btns.length };
            }""")
            check("on a phone nothing runs off the side and every key is at least 44 px",
                  not phone_fit["overflow"] and phone_fit["count"] > 0 and phone_fit["minH"] >= 43.5, phone_fit)
        # Escape returns focus to where it was: the farm's name, or on a phone what stands in its place
        page.keyboard.press("Escape")
        check("Escape closes Scout and returns focus back to where it was",
              not page.is_visible("#pcard") and ev("document.activeElement === window._was"),
              ev("document.activeElement?.id"))
        page.keyboard.press("Alt+k")
        # Ask "Enough seed?" on first bed, then "and <second bed>?"
        t1 = ask("Enough seed?")
        check("enough seed answered locally for first planting without AI",
              ev("calls.length") == 0 and (p1["variety"] in t1 or "needs" in t1 or "Yes, enough" in t1), t1)
        t2 = ask(f"and {p2['garden']} {p2['bed']}?")
        subj_after = page.locator('[data-hook="scout-subject"]').inner_text()
        sel_after = ev("LRFApp.state.sel")
        card_title = ev("document.querySelector('.np-drawer')?.innerText || ''")
        check("follow-up place switches subject, repeats question, and opens second bed on the map",
              ev("calls.length") == 0 and
              p2["variety"] in subj_after and
              p2["bed"] in subj_after and
              sel_after == {"type": "planting", "id": p2["pid"]} and
              (width < 1000 or p2["variety"] in card_title) and
              (p2["variety"] in t2 or "needs" in t2 or "Yes, enough" in t2),
              {"subj": subj_after, "sel": sel_after, "card": card_title, "ans": t2})
        # Ask three more local engine questions (total 5 turns -> capped at 4: 3 folded + 1 open).
        t3 = ask("When is it ready?")
        t4 = ask("What comes after?")
        t5 = ask("How many plants?")
        check("local engine answers cover ready, after, and plants with nothing sent",
              ev("calls.length") == 0 and
              "First picking" in t3 and
              ("Nothing yet" in t4 or "after the last picking" in t4) and
              str(p2["plants"]) in t5,
              [t3, t4, t5])
        folded = page.locator('[data-hook="scout-history"] button.sc-was')
        check("last four questions are kept with older three folded to one line each",
              folded.count() == 3 and "Enough seed?" not in page.locator('[data-hook="scout-history"]').inner_text(),
              page.locator('[data-hook="scout-history"]').inner_text())
        folded.first.click()
        check("clicking a folded question reopens its answer",
              folded.count() == 2 and page.locator('[data-hook="scout-history"] .sc-hist-open').count() == 1)
        t6 = ask("Which beds are open?")
        t7 = ask("What's next?")
        check("open beds and what's next answer locally with nothing sent",
              ev("calls.length") == 0 and "open" in t6.lower() and ("Next is" in t7 or "No jobs" in t7), [t6, t7])
        # Review finding 1: naming a different crop never returns the open planting's or another bed crop's figures.
        ev("() => { window.calls.length = 0; }")
        t_wrong_bed = ask(f"How many artichoke plants in {p2['garden']} {p2['bed']}?")
        check("asking for a crop absent from a named bed does not fall back to another crop in that bed",
              ev("calls.length") == 0 and "no artichoke" in t_wrong_bed.lower() and str(p2["plants"]) not in t_wrong_bed,
              t_wrong_bed)
        field.fill("How many artichoke plants?")
        field.press("Enter")
        page.wait_for_function("window.calls.length === 1 && !document.querySelector('#pbody').textContent.includes('Scout is looking')")
        t_wrong_plants = body.inner_text()
        field.fill("When is the artichoke ready?")
        field.press("Enter")
        page.wait_for_function("window.calls.length === 2 && !document.querySelector('#pbody').textContent.includes('Scout is looking')")
        t_wrong_ready = body.inner_text()
        check("naming another crop than the open planting falls through instead of returning the open crop's figures",
              ev("calls.length") == 2 and "This planting’s spacing" not in t_wrong_plants and
              "This planting’s own dates" not in t_wrong_ready,
              [t_wrong_plants, t_wrong_ready])
        # Clearing subject via cross button clears map selection too
        page.click("#psubjClear")
        check("subject cross clears both Scout subject and map selection",
              not page.locator('[data-hook="scout-subject"]').is_visible() and ev("LRFApp.state.sel") is None)
        # Closing Scout clears the session turns
        page.keyboard.press("Escape")
        page.keyboard.press("Alt+k")
        check("closing Scout clears the question history",
              not page.locator('[data-hook="scout-history"]').is_visible())
        page.keyboard.press("Escape")
    check("speaking and local questions changed nothing in the plan", ev("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)") == plan_before)
    # Review findings 2 & 3 (in-memory only, restored before reload):
    # (2) "What comes after?" must not call an occupied bed free when an overlapping planting stays past r.last.
    # (3) A 26-day gap (Jun 27 to Jul 22, planted Jul 23) must not pass the 30-day open-bed threshold.
    overlap_setup = ev("""() => {
      const plan = LRFApp.state.plan;
      window._savedPlantings = plan.plantings.slice();
      const eng = LRFApp.seenEngine();
      const soilBed = plan.beds.find(b => b.active !== false && eng.isSoilBed(b) && eng.gardenOf(b)?.active !== false);
      const crops = eng.crops();
      const cropA = crops.find(c => !c.perennial && c.dtm > 0 && c.dtm <= 50 && c.harvestDays > 0) || crops[0];
      const cropB = crops.find(c => c.id !== cropA.id && !c.perennial && c.dtm >= 60 && c.harvestDays >= 30) || crops[1];
      if (!soilBed || !cropA || !cropB) return null;
      const pA = { id: 'p-test-overlap-a', bedId: soilBed.id, cropId: cropA.id, date: '2027-05-15', len: soilBed.l || 50 };
      const rA = eng.calc(pA);
      if (!rA || !LRFEngine.validDate(rA.last)) return null;
      const overlapStart = LRFEngine.d2s(LRFEngine.addDays(rA.last, -10));
      const pB = { id: 'p-test-overlap-b', bedId: soilBed.id, cropId: cropB.id, date: overlapStart, len: soilBed.l || 50 };
      const rB = eng.calc(pB);
      if (!rB || !(rB.last > rA.last)) return null;
      plan.plantings = plan.plantings.filter(p => p.bedId !== soilBed.id).concat([pA, pB]);
      LRFApp.state.engine = LRFEngine.create(plan, eng.lib);
      LRFApp.emit('plan');
      LRFApp.select({ type: 'planting', id: pA.id });
      return { bid: soilBed.id, bedName: eng.gardenOf(soilBed).name + ' ' + soilBed.bed, cropB: cropB.name };
    }""")
    check("prepared overlapping plantings for after-bed check", bool(overlap_setup), overlap_setup)
    if overlap_setup:
        page.keyboard.press("Alt+k")
        t_after = ask("What comes after?")
        check("what comes after reports an overlapping planting that stays past last picking instead of calling the bed free",
              "free" not in t_after.lower() and "nothing yet" not in t_after.lower() and "stays" in t_after.lower(),
              t_after)
        page.keyboard.press("Escape")
    gap_setup = ev("""() => {
      const plan = LRFApp.state.plan;
      const eng = LRFApp.seenEngine();
      const soilBeds = plan.beds.filter(b => b.active !== false && eng.isSoilBed(b) && eng.gardenOf(b)?.active !== false);
      const crops = eng.crops();
      const longCrop = crops.find(c => !c.perennial && (c.dtm || 0) + (c.harvestDays || 0) >= 70) || crops[0];
      if (!soilBeds.length || !longCrop) return null;
      const target = soilBeds[0];
      // Empty Jun 27..Jul 22 (26 days), planted Jul 23 through past Sep 15. Every other soil bed planted Jun 20 through past Sep 15.
      const keep = plan.plantings.filter(p => !soilBeds.some(b => b.id === p.bedId));
      keep.push({ id: 'p-test-gap-26', bedId: target.id, cropId: longCrop.id, date: '2027-07-23', len: target.l || 50 });
      for (const b of soilBeds.slice(1)) {
        keep.push({ id: 'p-test-full-' + b.id, bedId: b.id, cropId: longCrop.id, date: '2027-06-20', len: b.l || 50 });
      }
      plan.plantings = keep;
      LRFApp.state.engine = LRFEngine.create(plan, eng.lib);
      LRFApp.emit('plan');
      LRFApp.select(null);
      return { bed: String(target.bed), garden: eng.gardenOf(target).name };
    }""")
    check("prepared 26-day summer gap check", bool(gap_setup), gap_setup)
    if gap_setup:
        page.keyboard.press("Alt+k")
        t_gap = ask("Which beds are open?")
        check("a 26-day summer gap is not overstated as a month open",
              "No bed stands open a month" in t_gap, t_gap)
        page.keyboard.press("Escape")
    # Scout what-needs-me (#1158): empty opening list (<= 3 items + more line), speed < 200 ms,
    # What needs me / Daily briefing, orange ring on/off, and open-planting early warning row.
    ev("() => { if (window._savedPlantings) { const eng = LRFApp.seenEngine(); LRFApp.state.plan.plantings = window._savedPlantings; delete window._savedPlantings; LRFApp.state.engine = LRFEngine.create(LRFApp.state.plan, eng.lib); LRFApp.emit('plan'); } LRFApp.select(null); window.calls.length = 0; }")
    open_ms = ev("() => { const t0 = performance.now(); document.getElementById('pmark').click(); return performance.now() - t0; }")
    needs_open = ev("""() => ({
      rows: document.querySelectorAll('[data-hook="scout-needs"] .sc-row').length,
      text: document.getElementById('pbody').innerText,
      markHot: document.getElementById('pmark').classList.contains('scout-hot'),
      crestHot: document.getElementById('pcrest').classList.contains('scout-hot'),
    })""")
    check("empty Scout opens under 200 ms with up to 3 needs rows and lights the orange ring when hot",
          open_ms < 200 and 1 <= needs_open["rows"] <= 3 and needs_open["markHot"] and needs_open["crestHot"],
          {"open_ms": round(open_ms, 1), **needs_open})
    t_needs = ask("What needs me?")
    t_daily = ask("Daily briefing")
    check("What needs me and Daily briefing answer locally with the same needs list and zero AI calls",
          ev("calls.length") == 0 and "Seed counts, jobs and the season as planned" in t_needs and
          "Seed counts, jobs and the season as planned" in t_daily and
          page.locator('[data-hook="scout-needs"] .sc-row').count() >= 1,
          [t_needs, t_daily])
    page.keyboard.press("Escape")
    # Early-planting warning row on an open planting & orange ring off when nothing is late/settle/within 28 days (in-memory only)
    ring_early = ev("""() => {
      const plan = LRFApp.state.plan;
      const eng0 = LRFApp.seenEngine();
      window._saved1158 = { plantings: plan.plantings.slice(), frostLast: plan.settings.frostLast, firstWarmField: plan.settings.firstWarmField };
      const fieldG = plan.gardens.find(g => g.active !== false && g.type === 'field');
      const soilBeds = plan.beds.filter(b => b.active !== false && eng0.isSoilBed(b) && eng0.gardenOf(b)?.active !== false);
      const targetBed = soilBeds.find(b => b.gardenId === fieldG.id);
      if (!fieldG || !targetBed) return null;
      fieldG.frost = true;
      fieldG.frostOffset = 0;
      plan.settings.frostLast = '09-12';
      plan.settings.firstWarmField = '09-10';
      // Planted Sep 10 (sown Aug 1: neither sowing nor planting is late or within 28 days of Jun 27 -> NOT hot!),
      // 2 days before Sep 12 frost -> early row on both empty list and planting card!
      const pEarly = { id: 'p-test-early-1158', bedId: targetBed.id, cropId: 'tomato', date: '2027-09-10', sowOn: '2027-08-01', ft: targetBed.l || 40 };
      plan.plantings = [pEarly];
      LRFApp.state.engine = LRFEngine.create(plan, eng0.lib);
      LRFApp.emit('plan');
      LRFApp.select(null);
      document.getElementById('pmark').click();
      const emptyState = {
        markHot: document.getElementById('pmark').classList.contains('scout-hot'),
        crestHot: document.getElementById('pcrest').classList.contains('scout-hot'),
        emptyText: document.getElementById('pbody').innerText,
      };
      LRFApp.select({ type: 'planting', id: pEarly.id });
      const plantingText = document.getElementById('pbody').innerText;
      document.getElementById('pclose').click();
      plan.plantings = window._saved1158.plantings;
      plan.settings.frostLast = window._saved1158.frostLast;
      plan.settings.firstWarmField = window._saved1158.firstWarmField;
      delete window._saved1158;
      LRFApp.state.engine = LRFEngine.create(plan, eng0.lib);
      LRFApp.emit('plan');
      LRFApp.select(null);
      return { ...emptyState, plantingText };
    }""")
    check("orange ring turns off when nothing is late, unsettled, or within 28 days, and an early planting shows its days-early row",
          bool(ring_early) and not ring_early["markHot"] and not ring_early["crestHot"] and
          "2 days early" in ring_early["emptyText"] and "2 days early" in ring_early["plantingText"],
          ring_early)
    # Scout talks back (#1210): auto-send spoken words, natural speech read-back, formatSpeech,
    # Listen/Stop on typed and folded turns, all Rule 8 stop triggers, voiceschanged wait,
    # missing-bed follow-up, Rule 11 spoken yes/no/correction/unclear/silence/undo/planting refusal,
    # cloud slow "Let me look." and backup-AI exclusion, and quiet-end recording.
    ev("""() => {
      window._voices = [{ lang: 'en-US', localService: true, default: true }];
      window._vListeners = new Set();
      window._said = [];
      window._cancels = 0;
      window._utter = null;
      window._micStarts = 0;
      window._heardQueue = [];
      window.finishSpeech = () => { const u = window._utter; window._utter = null; u?.onend?.(); };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        getVoices: () => window._voices,
        addEventListener: (ev, fn) => { if (ev === 'voiceschanged') window._vListeners.add(fn); },
        removeEventListener: (ev, fn) => { if (ev === 'voiceschanged') window._vListeners.delete(fn); },
        speak: u => { window._utter = u; window._said.push(u.text); },
        cancel: () => { window._cancels++; window._utter = null; },
      }});
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      window.SpeechRecognition = class {
        static async available(o) { return o.processLocally ? 'available' : 'unavailable'; }
        abort() { this._aborted = true; }
        start() {
          window._micStarts++;
          const next = window._heardQueue.shift();
          if (next && typeof next === 'object' && next.hold) return;
          setTimeout(() => {
            if (this._aborted) return;
            const txt = typeof next === 'string' ? next : next?.text || '';
            if (txt && this.processLocally) {
              const r = [{ transcript: txt }];
              r.isFinal = true;
              this.onresult?.({ resultIndex: 0, results: [r] });
            }
            this.onend?.();
          }, 12);
        }
      };
      SpeechRecognition.prototype.processLocally = false;
    }""")
    # Rule 6: formatSpeech converts dates, units, arrows, and middle dots to spoken English
    fmt = ev("LRFScoutDay.formatSpeech('Jul 10 · 8.5 lb · 40 row-ft · 2027-07-12 · 72 °F')")
    check("formatSpeech says dates, units, and separators as words",
          fmt == "July 10, 8.5 pounds, 40 row feet, July 12, 72 degrees", fmt)
    # Rule 9: voiceschanged wait when voice list starts empty
    ev("() => { window._voices = []; LRFApp.select(null); }")
    page.keyboard.press("Alt+k")
    ask("What’s next?")
    check("typed local question stays silent until Listen is pressed", ev("_said.length") == 0 and body.locator('[data-hook="scout-listen"]').inner_text() == "Listen")
    body.locator('[data-hook="scout-listen"]').click()
    page.wait_for_timeout(30)
    still_waiting = ev("_said.length") == 0
    ev("() => { window._voices = [{ lang: 'en-US', localService: true, default: true }]; for (const fn of [...window._vListeners]) fn(); }")
    check("waits for voiceschanged when voice list starts empty, then speaks once",
          still_waiting and ev("_said.length") == 1 and body.locator('[data-hook="scout-listen"]').inner_text() == "Stop")
    ev("finishSpeech()")
    check("Listen button returns to Listen when speech ends", body.locator('[data-hook="scout-listen"]').inner_text() == "Listen")
    # Rule 1, 2, 5, 7: spoken question goes out with no press, answered aloud once, mic off while speaking, folded turn Listen works
    if len(pair) == 2:
        ev("id => { window._said.length = 0; LRFApp.select({ type: 'planting', id }); }", pair[0]["pid"])
        ask("When is it ready?")
        check("typed planting answer stays silent", ev("_said.length") == 0)
        ev("() => { window._heardQueue.push('What comes after?'); }")
        page.click("#pmic")
        page.wait_for_function("window._said.length === 1")
        check("spoken question auto-sends with no press, is answered aloud once, and mic is off while speaking",
              "What comes after?" in body.locator(".sc-said").inner_text() and
              page.locator("#pmic").get_attribute("aria-pressed") == "false" and
              body.locator('[data-hook="scout-listen"]').inner_text() == "Stop" and
              ev("_said[0].length > 5 && !_said[0].includes('Listen')"),
              ev("_said"))
        ev("finishSpeech()")
        # Reopen folded typed turn and press its Listen button
        page.locator('[data-hook="scout-history"] button.sc-was').first.click()
        hist_listen = page.locator('[data-hook="scout-history"] [data-hook="scout-listen"]').first
        hist_listen.click()
        check("folded turn reopened has working Listen button",
              ev("_said.length === 2 && /should be ready/i.test(_said[1])") and hist_listen.inner_text() == "Stop", ev("_said"))
        # Rule 8: every stop trigger stops speech at once
        c0 = ev("_cancels")
        hist_listen.click()
        c_stop = ev("_cancels") == c0 + 1 and hist_listen.inner_text() == "Listen"
        body.locator('[data-hook="scout-listen"]').click()
        c1 = ev("_cancels")
        ev("() => { window._heardQueue.push({ hold: true }); }")
        page.click("#pmic")
        page.wait_for_timeout(30)
        c_mic = ev("_cancels") == c1 + 1 and ev("_utter === null")
        page.click("#pmic")
        body.locator('[data-hook="scout-listen"]').click()
        c2 = ev("_cancels")
        field.press_sequentially("a")
        c_type = ev("_cancels") == c2 + 1 and ev("_utter === null")
        field.fill("")
        body.locator('[data-hook="scout-listen"]').click()
        c3 = ev("_cancels")
        ask("How many plants?")
        c_new = ev("_cancels") == c3 + 1 and ev("_utter === null")
        body.locator('[data-hook="scout-listen"]').click()
        c4 = ev("_cancels")
        page.keyboard.press("Escape")
        c_esc = ev("_cancels") == c4 + 1 and not page.is_visible("#pcard")
        page.keyboard.press("Alt+k")
        ask("When is it ready?")
        body.locator('[data-hook="scout-listen"]').click()
        c5 = ev("_cancels")
        page.click("#pclose")
        c_close = ev("_cancels") == c5 + 1 and not page.is_visible("#pcard")
        page.keyboard.press("Alt+k")
        ask("When is it ready?")
        body.locator('[data-hook="scout-listen"]').click()
        c6 = ev("_cancels")
        ev("() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }")
        c_vis = ev("_cancels") == c6 + 1 and ev("_utter === null")
        check("every stop trigger in rule 8 stops speech at once",
              all([c_stop, c_mic, c_type, c_new, c_esc, c_close, c_vis]),
              dict(stop=c_stop, mic=c_mic, typing=c_type, new_q=c_new, esc=c_esc, close=c_close, vis=c_vis))
    # Rule 4 & 5: slow cloud AI says "Let me look." and excludes heading/buttons/backup-AI line from spoken answer
    ev("""() => {
      window._said.length = 0;
      window._realTO = window.setTimeout;
      window.setTimeout = (f, ms, ...a) => window._realTO(f, ms === 1000 ? 20 : ms, ...a);
      window._origFetch1210 = window.fetch;
      window.fetch = (url, opts) => {
        if (!String(url).endsWith('/river')) return window._origFetch1210(url, opts);
        return new Promise(go => window._realTO(() => go(Response.json({
          topic: 'map', model: 'gpt-oss-120b', first: 'credits', answer: 'Water early before the sun hits.'
        })), 70));
      };
      window._heardQueue.push('Why do leaves wilt at noon?');
    }""")
    page.click("#pmic")
    page.wait_for_function("window._said.some(s => s.includes('Water early before the sun hits.'))")
    ev("() => { window.setTimeout = window._realTO; delete window._realTO; window.fetch = window._origFetch1210; delete window._origFetch1210; finishSpeech(); }")
    check("slow AI answer says Let me look and speaks only the answer without heading or backup-AI line",
          ev("_said.includes('Let me look.') && _said.at(-1) === 'Water early before the sun hits.'") and
          "backup AI" in body.inner_text(), ev("_said"))
    # Rule 3: harvest told without its bed asks "Which bed?" and nothing else, then listens again without another press
    page.keyboard.press("Escape")
    ev("() => { LRFApp.select(null); window._said.length = 0; window._micStarts = 0; }")
    page.keyboard.press("Alt+k")
    ev("() => { window._heardQueue.push('I picked 8 lb tomatoes', 'House A bed 2'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    asked_bed = ev("_said[0]")
    mic_while_asking = page.locator("#pmic").get_attribute("aria-pressed")
    starts_before_end = ev("_micStarts")
    ev("finishSpeech()")
    page.wait_for_function("window._said.length === 2")
    check("harvest without bed asks Which bed only, waits until speech ends, listens again, and reads back review",
          asked_bed == "Which bed?" and mic_while_asking == "false" and starts_before_end == 1 and
          ev("_micStarts") == 2 and confirm.count() == 1 and ev(count) == old and
          ev("/bed 2 in House A.*save it\\?$/i.test(_said[1])"),
          [asked_bed, mic_while_asking, starts_before_end, ev("_micStarts"), ev("_said")])
    ev("finishSpeech()")
    # Rule 11: spoken yes/no/correction/unclear/silence/no-review yes/planting refusal/spoken undo -> exact contentKey()
    page.keyboard.press("Escape")
    key0 = ev("LRFApp.contentKey()")
    page.keyboard.press("Alt+k")
    # Spoken yes with no review open saves nothing
    ev("() => { window._said.length = 0; window._heardQueue.push('yes'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    check("spoken yes with no review open saves nothing", ev("LRFApp.contentKey()") == key0 and ev(count) == old and not confirm.count())
    ev("finishSpeech()")
    # Expected example -> correction ("no, nine and a half") -> automatic follow-up silence -> unclear -> "no" -> nothing saved
    ev("() => { window._said.length = 0; window._heardQueue.push('eight and a half pounds of tomatoes from House A bed 2', 'no, nine and a half', ''); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    first_readback = ev("_said[0]")
    confirm_85 = confirm.count() == 1 and "8.5 lb" in body.inner_text() and ev(count) == old
    ev("finishSpeech()")
    page.wait_for_function("window._said.length === 2")
    second_readback = ev("_said[1]")
    confirm_95 = confirm.count() == 1 and "9.5 lb" in body.inner_text() and ev(count) == old
    # Automatic follow-up hears silence -> turns mic off silently, keeps Confirm, saves nothing
    ev("finishSpeech()")
    page.wait_for_timeout(40)
    silence_ok = ev(count) == old and confirm.count() == 1 and page.locator("#pmic").get_attribute("aria-pressed") == "false"
    # Unclear words save nothing and keep Confirm
    ev("() => { window._heardQueue.push('maybe later'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 3")
    unclear_ok = ev(count) == old and confirm.count() == 1 and "nothing was saved" in ev("_said[2]").lower()
    ev("finishSpeech()")
    # Spoken "no" clears review and saves nothing
    ev("() => { window._heardQueue.push('no'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 4")
    no_ok = ev(count) == old and not confirm.count() and ev("LRFApp.contentKey()") == key0
    ev("finishSpeech()")
    check("spoken correction, unclear words, silence, and no each save nothing and revise cleanly",
          confirm_85 and confirm_95 and unclear_ok and silence_ok and no_ok and
          "8.5 pounds" in first_readback and "save it?" in first_readback and
          "9.5 pounds" in second_readback and "save it?" in second_readback,
          [first_readback, second_readback, confirm_85, confirm_95, unclear_ok, silence_ok, no_ok])
    # Spoken "yes" saves harvest once, then spoken "undo" returns to exact contentKey()
    ev("() => { window._said.length = 0; window._heardQueue.push('eight and a half pounds of tomatoes from House A bed 2', 'yes'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("finishSpeech()")
    page.wait_for_function("window._said.length === 2")
    saved_harvest = (ev(count) == old + 1 and ev("LRFApp.harvestEntries().at(-1).marketable") == 8.5 and
                     "harvest log" in ev("_said[1]").lower())
    ev("finishSpeech()")
    ev("() => { window._heardQueue.push('undo'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 3")
    ev("finishSpeech()")
    undid_harvest = ev("LRFApp.contentKey()") == key0 and ev(count) == old
    check("spoken yes saves harvest once and spoken undo returns the exact contentKey",
          saved_harvest and undid_harvest, [saved_harvest, undid_harvest, ev("_said")])
    # Spoken "yes" saves seed count and finished job, and spoken "undo" puts each back
    ev("() => { window._said.length = 0; window._heardQueue.push('Count 30 seeds Sable Sprite', \"that's right\"); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("finishSpeech()")
    page.wait_for_function("window._said.length === 2")
    saved_count = ev(lot) == 30
    ev("finishSpeech()")
    ev("() => { window._heardQueue.push('undo'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 3")
    ev("finishSpeech()")
    undid_count = ev(lot) == 25 and ev("LRFApp.contentKey()") == key0
    ev("() => { window._said.length = 0; window._heardQueue.push('I sowed basil', 'save it'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("finishSpeech()")
    page.wait_for_function("window._said.length === 2")
    saved_done = ev("LRFApp.state.undo.length") == initial + 1
    ev("finishSpeech()")
    ev("() => { window._heardQueue.push('undo'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 3")
    ev("finishSpeech()")
    undid_done = ev("LRFApp.state.undo.length") == initial and ev("LRFApp.contentKey()") == key0
    check("spoken yes and spoken undo work on seed counts and finished tasks too",
          saved_count and undid_count and saved_done and undid_done,
          [saved_count, undid_count, saved_done, undid_done])
    # Planting edit is NEVER saved by spoken "yes", and does not auto-listen
    ev("() => { window._said.length = 0; window._micStarts = 0; window._heardQueue.push('Set planting length of Ember Field in House A bed 2 to 40 ft'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("finishSpeech()")
    page.wait_for_timeout(30)
    no_auto_listen = ev("_micStarts") == 1
    ev("() => { window._heardQueue.push('yes'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 2")
    ev("finishSpeech()")
    check("a planting change is never saved by spoken yes and asks for the press",
          no_auto_listen and confirm.count() == 1 and ev("LRFApp.contentKey()") == key0 and
          "Press Confirm" in ev("_said[0]") and "Press Confirm" in ev("_said[1]"),
          [no_auto_listen, ev("_said")])
    # Typed review is NEVER saved by spoken "yes", and interrupted readback is NEVER saved by spoken "yes"
    ask("I picked 8 lb tomatoes in House A bed 2")
    ev("() => { window._said.length = 0; window._heardQueue.push('yes'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("finishSpeech()")
    typed_refused = ev(count) == old and confirm.count() == 1
    ev("() => { window._said.length = 0; window._heardQueue.push('I picked 8 lb tomatoes in House A bed 2'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    # Interrupt readback before finishSpeech() and say yes
    ev("() => { window._heardQueue.push('yes'); }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 2")
    ev("finishSpeech()")
    interrupted_refused = ev(count) == old and confirm.count() == 1
    check("typed review and interrupted readback cannot be saved by spoken yes",
          typed_refused and interrupted_refused, [typed_refused, interrupted_refused, ev("_said")])
    # Rule 10: no voice on device shows answer with no error; only pressing Listen says No voice on device
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ev("() => { window._voices = []; window._said.length = 0; window._heardQueue.push('What needs me?'); }")
    page.click("#pmic")
    page.wait_for_function("document.querySelectorAll('[data-hook=\"scout-needs\"] .sc-row').length >= 1")
    page.wait_for_timeout(650)
    no_voice_silent = ev("_said.length") == 0 and body.locator('[data-hook="scout-listen"]').inner_text() == "Listen" and "No voice" not in body.inner_text()
    body.locator('[data-hook="scout-listen"]').click()
    page.wait_for_timeout(650)
    no_voice_clicked = body.locator('[data-hook="scout-listen"]').inner_text() == "No voice on device"
    check("with no voice on device, spoken answer shows with no error and only Listen reports no voice",
          no_voice_silent and no_voice_clicked, [no_voice_silent, no_voice_clicked])
    # Rule 1: quiet-end recording (~1s of quiet after speech ends recording automatically without pressing square)
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ev("""() => {
      delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
      window.denied = false;
      window.reply = [200, { text: 'What needs me?' }];
      window._heardBefore = window.heard.length;
      window._audioClosed = 0;
      window._ticks = 0;
      window._origAC = window.AudioContext;
      window.AudioContext = class {
        createMediaStreamSource() { return { connect() {} }; }
        createAnalyser() {
          return {
            fftSize: 512,
            getByteTimeDomainData(buf) {
              window._ticks++;
              buf.fill(window._ticks <= 2 ? 200 : 128);
            },
          };
        }
        close() { window._audioClosed++; return Promise.resolve(); }
      };
    }""")
    page.click("#pmic")
    page.wait_for_function("window.heard.length === window._heardBefore + 1 && document.querySelector('#pbody .sc-said')?.textContent?.includes('What needs me?')", timeout=5000)
    ev("() => { window.AudioContext = window._origAC; delete window._origAC; }")
    check("recording ends by itself after about a second of quiet, stops tracks, closes AudioContext, and sends clip",
          ev("lights === 0 && _audioClosed >= 1") and "What needs me?" in body.locator(".sc-said").inner_text(),
          [ev("lights"), ev("_audioClosed"), ev("_ticks"), body.inner_text()])
    # Spoken numbers:
    # (1) Compound spoken numbers ("twenty five and a half" -> 25.5 lb, "no, twenty-five and three quarters" -> 25.75 lb),
    #     pack unit "12 half pints" NOT rewritten to 0.5, stray adjacent number word rejected.
    ev("() => { window._voices = [{ lang: 'en-US', localService: true, default: true }]; window._said.length = 0; window.reply = [200, { text: 'I picked twenty five and a half pounds of tomatoes in House A bed 2' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    got_255 = confirm.count() == 1 and "25.5 lb" in body.inner_text() and "25.5 pounds" in ev("_said[0]")
    ev("() => { window.reply = [200, { text: 'no, twenty-five and three quarters' }]; finishSpeech(); }")
    page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true'")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 2")
    got_2575 = confirm.count() == 1 and "25.75 lb" in body.inner_text() and "25.75 pounds" in ev("_said[1]")
    ev("finishSpeech()")
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ev("() => { window._said.length = 0; window.reply = [200, { text: 'I picked 12 half pints of tomatoes in House A bed 2' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    half_pints_rejected = not confirm.count() and "0.5" not in body.inner_text()
    ev("finishSpeech()")
    ev("() => { window._said.length = 0; window.reply = [200, { text: 'I picked two twenty five and a half lb tomatoes in House A bed 2' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    stray_num_rejected = not confirm.count() and "0.5" not in body.inner_text() and "25.5" not in body.inner_text()
    ev("finishSpeech()")
    ev("() => { window._said.length = 0; window.reply = [200, { text: 'I picked eight and half pound of tomatoes in House A bed 2' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    got_85_no_a = confirm.count() == 1 and "8.5 lb" in body.inner_text() and "8.5 pounds" in ev("_said[0]")
    ev("finishSpeech()")
    check("compound spoken numbers parse in full while 12 half pints and stray adjacent numbers are refused",
          got_255 and got_2575 and got_85_no_a and half_pints_rejected and stray_num_rejected,
          [got_255, got_2575, got_85_no_a, half_pints_rejected, stray_num_rejected, body.inner_text()])
    # (2) MediaRecorder path clears "Writing it down…" and keeps live Confirm + inline note on refused spoken yes and unclear reply
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ask("I picked 8 lb tomatoes in House A bed 2")
    ev("() => { window._said.length = 0; window.reply = [200, { text: 'yes' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    mr_typed_yes = (confirm.count() == 1 and "Writing it down" not in body.inner_text() and
                    "Press Confirm" in body.locator('[data-hook="scout-voice-note"]').inner_text() and
                    "Press Confirm" in ev("_said[0]") and ev(count) == old)
    ev("finishSpeech()")
    # (2b) MediaRecorder unclear follow-up + (3) follow-up 502 and missing service keep Confirm live and speak+show failure
    ev("() => { window._said.length = 0; window.reply = [200, { text: 'I picked 8 lb tomatoes in House A bed 2' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("() => { window.reply = [200, { text: 'maybe later' }]; finishSpeech(); }")
    page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true'")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 2")
    mr_unclear = (confirm.count() == 1 and "Writing it down" not in body.inner_text() and
                  "nothing was saved" in body.locator('[data-hook="scout-voice-note"]').inner_text().lower() and
                  ev(count) == old)
    ev("finishSpeech()")
    # Follow-up 502 after spoken read-back is never swallowed and leaves Confirm live and mic usable
    ev("() => { window._said.length = 0; window.reply = [200, { text: 'I picked 8 lb tomatoes in House A bed 2' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("() => { window.reply = [502, { error: 'down' }]; finishSpeech(); }")
    page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true'")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 2")
    mr_502 = (confirm.count() == 1 and ev(count) == old and
              "I couldn’t hear that, so nothing was saved. Press Confirm to save it." in body.locator('[data-hook="scout-voice-note"]').inner_text() and
              "I couldn’t hear that, so nothing was saved. Press Confirm to save it." in ev("_said[1]"))
    ev("finishSpeech()")
    # Missing service on follow-up also keeps Confirm live and reports failure
    ev("() => { window._said.length = 0; window.reply = [200, { text: 'I picked 8 lb tomatoes in House A bed 2' }]; }")
    page.click("#pmic")
    listening()
    page.click("#pmic")
    page.wait_for_function("window._said.length === 1")
    ev("() => { finishSpeech(); }")
    page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true'")
    ev("() => { window._origLink1210 = LRFApp.linkService; LRFApp.linkService = () => null; }")
    page.click("#pmic")
    page.wait_for_function("window._said.length === 2")
    ev("() => { LRFApp.linkService = window._origLink1210; delete window._origLink1210; finishSpeech(); }")
    mr_nosvc = (confirm.count() == 1 and ev(count) == old and
                "I couldn’t hear that, so nothing was saved. Press Confirm to save it." in body.locator('[data-hook="scout-voice-note"]').inner_text())
    check("MediaRecorder clears Writing it down and reports refused yes, unclear replies, 502, and lost service beside live Confirm",
          mr_typed_yes and mr_unclear and mr_502 and mr_nosvc,
          [mr_typed_yes, mr_unclear, mr_502, mr_nosvc, body.inner_text(), ev("_said")])
    # a yes saves only what is on the screen and was read back, whole
    def told(words):   # on the recording path; ends with her reply said to its end, and the microphone open again if she asked something
        ev("t => { window._said.length = 0; window.reply = [200, { text: t }]; }", words)
        page.click("#pmic")
        listening()
        page.click("#pmic")
        page.wait_for_function("window._said.length === 1")
        ev("finishSpeech()")
    told("I picked 8 lb tomatoes in House A bed 2")
    page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true'")
    ask("How many Sable Sprite seeds do I have?")
    body.get_by_text("Seed stock", exact=True).wait_for()
    told("Yes.")
    check("a yes saves nothing once something else has taken the review's place", ev(count) == old and not confirm.count() and "waiting" in ev("_said[0]"), ev("_said"))
    told("I picked 8 lb tomatoes in House A bed 2")
    page.wait_for_function("document.querySelector('#pmic').getAttribute('aria-pressed') === 'true'")
    ev("() => { window.reply = [200, { text: 'Yes.' }]; window._heardBefore = window.heard.length; window.held = new Promise(go => window.answer = go); }")
    page.click("#pmic")
    page.wait_for_function("window.heard.length === window._heardBefore + 1")
    field.press_sequentially("no, 9 lb")
    ev("() => { answer(); window.held = null; }")
    page.wait_for_timeout(100)
    check("a correction being typed outlives a yes still being written down", ev(count) == old and field.input_value() == "no, 9 lb", [ev(count), field.input_value()])
    field.fill("")
    told("I transplanted Juniper Rose in North Field")
    job = ev("_said[0]")
    check("a finished job is read back with its variety and its bed", all(w in job for w in ("Juniper Rose", "North Field, bed 2", "save it?")), job)
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    # the other lot is empty, so the total says nothing about there being two
    ev("""() => {
      const key = 'v:' + LRFApp.state.plan.varieties.find(v => v.name === 'Sable Sprite').id;
      LRFApp.editStock('two lots', (lib, ctx) => {
        for (const l of lib.lots.filter(l => l.key === key && l.status === 'usable')) lib = LRFSeedLib.updateLot(lib, l.id, { quantity: 0 }, 'count', ctx);
        return LRFSeedLib.addLot(lib, { key, unit: 'seeds', quantity: 50, status: 'usable', lotNumber: 'T1' }, ctx);
      }, 'Sable Sprite');
    }""")
    told("Count 30 seeds Sable Sprite lot T1")
    check("a count is read back with its lot", "30 seeds" in ev("_said[0]") and "lot T1" in ev("_said[0]") and "save it?" in ev("_said[0]"), [ev("_said"), body.inner_text()])
    ev("LRFApp.undo()")
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    # Her film voice and the live line, joined to the bar (#1216). Both are stand-ins here; js/scoutvoice.js has a check of its own.
    page.keyboard.press("Escape")
    page.keyboard.press("Alt+k")
    ev("""() => {
      const film = window._film = [], lines = window._lines = [];
      window.LRFScoutVoice = {
        wake() {}, warm() {}, canHear: () => true,
        say(s, text, done) { const one = { text, done, stopped: false }; film.push(one); return () => { one.stopped = true; }; },
        hear(s, on) {
          const line = { on, stopped: false, off: false };
          lines.push(line);
          queueMicrotask(on.began);
          return Object.assign(() => { line.stopped = true; if (!line.off) { line.off = true; on.ended(undefined, false); } }, { finish() {} });
        }
      };
      window.micOff = () => { const l = lines.at(-1); l.off = true; l.on.ended(undefined, true); };
      window.hears = (text, cut) => { micOff(); lines.at(-1).on.heard(text, !!cut); };
      window.saidIt = how => film.at(-1).done(how);
      window._said.length = 0;
    }""")
    picked = "I picked 8 lb tomatoes in House A bed 2"
    page.click("#pmic")
    listening()
    ev("t => hears(t)", picked)
    page.wait_for_function("_film.length === 1")
    check("a task told on the live line is said back in her own voice, and the device stays quiet",
          "8 pounds" in ev("_film[0].text") and "save it?" in ev("_film[0].text") and confirm.count() == 1 and ev("_said.length") == 0, ev("_film"))
    page.click("#pmic")   # the grower speaks over her: she stops, and a yes to a question she never finished saves nothing
    page.wait_for_function("_lines.length === 2")
    ev("hears('Yes.')")
    page.wait_for_function("_film.length === 2")
    check("a yes before she has read it to its end saves nothing", ev("_film[0].stopped") and ev(count) == old and confirm.count() == 1 and "Press Confirm" in ev("_film[1].text"), ev("_film"))
    page.click("#pmic")
    page.wait_for_function("_lines.length === 3")
    ev("t => hears(t)", picked)
    page.wait_for_function("_film.length === 3")
    ev("saidIt(true)")
    page.wait_for_function("_lines.length === 4")
    waits = ev("_lines[3].on.patience > 0")
    ev("hears('Yes.')")
    page.wait_for_function("_film.length === 4")
    saved = ev(count) == old + 1 and "harvest log" in ev("_film[3].text")
    page.click("#pmic")
    page.wait_for_function("_lines.length === 5")
    ev("hears('Undo.')")
    page.wait_for_function("_film.length === 5")
    check("once she has read it to its end she listens by herself, a yes saves it once, and undo takes it back",
          waits and saved and ev(count) == old and ev("LRFApp.contentKey()") == key0, [waits, saved, ev(count), old, ev("_film")])
    page.click("#pmic")
    page.wait_for_function("_lines.length === 6")
    ev("t => hears(t)", picked)
    page.wait_for_function("_film.length === 6")
    ev("saidIt(false)")
    page.wait_for_function("_said.length === 1")
    same = ev("_said[0] === _film[5].text")
    ev("finishSpeech()")
    page.wait_for_function("_lines.length === 7")
    check("when her voice can't be reached the device's voice says the same words once, and she still listens", same and ev("_said.length") == 1, [ev("_said"), ev("_film")])
    ev("() => { micOff(); }")
    page.keyboard.press("Escape")
    gone = ev("_lines[6].stopped")
    page.keyboard.press("Alt+k")
    page.click("#pmic")
    page.wait_for_function("_lines.length === 8")
    check("closing Scout while the words are on their way drops them, and the microphone works again", gone)
    ev("() => { window.reply = [200, { text: 'eight pounds of' }]; micOff(); _lines.at(-1).on.clip(new Blob(['live'], { type: 'audio/wav' }), true); }")
    wrote()
    check("the live line fails: the recording is written down, and words the clock cut wait in the box",
          ev("heard.at(-1)") == ["audio/wav", "live"] and field.input_value() == "eight pounds of", ev("heard.at(-1)"))
    field.fill("")
    ev("() => { _film.length = _said.length = 0; LRFApp.state.plan.customers = [...(LRFApp.state.plan.customers || []), { id: 'c-1216', name: 'Hartwood Bistro' }]; }")
    for answer in ("Hartwood took most of it last week.", "It went for $4 a pound."):
        ev("a => { window.script = [{ topic: 'map', answer: a }]; }", answer)
        ask("Why are the leaves curling?")
        body.get_by_text(answer, exact=True).wait_for()
        body.locator('[data-hook="scout-listen"]').click()
    check("a customer or a price is said by the device, and never sent to be spoken", ev("_film.length") == 0 and ev("_said.length") == 2, [ev("_film"), ev("_said")])
    ev("() => { window.script = null; finishSpeech(); LRFApp.state.plan.customers = LRFApp.state.plan.customers.filter(c => c.id !== 'c-1216'); }")
    page.keyboard.press("Escape")
    check("all #1210 voice checks left the plan unchanged", ev("LRFApp.contentKey()") == key0 and ev(count) == old)
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready")
    page.keyboard.press("Alt+k")
    check("after reload no draft, undone harvest, or prior questions reappear",
          not page.locator('[data-hook="scout-history"]').is_visible() and ev(count) == old)
    page.keyboard.press("Escape")
    check("Scout closes cleanly after reload", not page.is_visible("#pcard"))
    page.close()


def day_page(browser, width, day=datetime.date(2027, 6, 14)):
    """A day on the fixed farm, all work before the last two days recorded, on Tasks, with a stand-in for Scout's voice and for his (#1259)."""
    page = browser.new_page(viewport={"width": width, "height": 844}, is_mobile=width < 500, has_touch=width < 500,
                            timezone_id="America/New_York", reduced_motion="reduce")
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(12000)
    page.clock.set_fixed_time(datetime.datetime(day.year, day.month, day.day, 16, tzinfo=datetime.timezone.utc))
    page.goto(url)
    page.wait_for_function("window.LRFApp?.state.ready")
    page.evaluate("""async ([before, done]) => {
      await LRFApp.loadInventory();
      const items = LRFSowView.tasks().filter(t => ['open', 'part'].includes(t.state) && t.due < before).flatMap(t => t.items().map(i => ({ ...i, date: t.due })));
      LRFApp.recordWork(items, { date: done, follow: false });
      LRFApp.setView('sow');
      const s = { base: 'https://lrf-plan-sync.example.workers.dev', key: 'k' };
      LRFApp.linkService = () => s;
      const sync = LRFApp.sync();
      LRFApp.sync = () => ({ ...sync, riverEnabled: () => true });
      LRFRiverWalk.state = async () => 'unavailable';
      localStorage.setItem('lrf-scout-clips', 'yes');
      const film = window._film = [], lines = window._lines = [];
      window.LRFScoutVoice = {
        wake() {}, warm() {}, canHear: () => true,
        say(s, text, done) { const one = { text, stopped: false, done }; film.push(one); return () => { one.stopped = true; }; },
        hear(s, on) { const line = { on, off: false }; lines.push(line); queueMicrotask(on.began); return Object.assign(() => { if (!line.off) { line.off = true; on.ended(undefined, false); } }, { finish() {} }); }
      };
      window.spoke = () => film.at(-1).done(true);
      window.hears = text => { const l = lines.at(-1); l.off = true; l.on.ended(undefined, true); l.on.heard(text, false); };
      window.work = () => JSON.stringify(LRFApp.state.plan.plantings.map(p => [p.id, p.done || null, p.date]));
      window.doneOf = items => items.map(i => LRFWeek.step(LRFApp.state.engine, LRFApp.state.engine.planting(i.id), i.kind)?.done || null);
      window.openNow = () => LRFSowView.tasks().filter(t => ['open', 'part'].includes(t.state) && !t.before && t.due <= LRFApp.today() && t.items().length);
      LRFApp.state.plan.customers = [...(LRFApp.state.plan.customers || []), { id: 'c-1259', name: 'Hartwood Bistro' }];
    }""", [(day - datetime.timedelta(days=n)).isoformat() for n in (2, 3)])
    return page


def whole_day(browser, width, aloud):
    """The whole run, yes to everything but the second question, by voice or by pressing alone. Returns the plan's work and the seed left."""
    page = day_page(browser, width)
    ev, hook = page.evaluate, lambda h: page.locator(f'[data-hook="{h}"]')
    if not aloud:           # no voice and no microphone
        ev("""() => { LRFScoutVoice.say = (s, t, done) => { done(false); return () => {}; }; LRFScoutVoice.canHear = () => false; LRFRiverWalk.canRecord = () => false; LRFApp.linkService = () => null;
          if (window.speechSynthesis) speechSynthesis.getVoices = () => []; }""")
    hook("guide-start").click()
    hook("guide-ask").wait_for()
    asked, yes, left = [], {}, {}
    for _ in range(40):
        if hook("guide-yes").inner_text() == "Close":
            break
        question = hook("guide-ask").inner_text()
        if question != "Save it anyway?":
            asked.append(question)
        no = len(asked) == 2
        for i in ev("""() => { const rows = new Set(JSON.parse(document.querySelector('[data-hook="today-asked"]')?.dataset.jobs || '[]'));
          return LRFSowView.tasks().filter(t => rows.has(t.key)).flatMap(t => t.items()); }"""):
            (left if no else yes)[f"{i['id']} {i['kind']}"] = i
        if aloud:
            n, m = ev("[_film.length, _lines.length]")
            ev("spoke()")
            page.wait_for_function("m => _lines.length === m + 1", arg=m)
            ev("t => hears(t)", "Not yet." if no else "Yes.")
            page.wait_for_function("n => _film.length > n", arg=n)
        else:
            page.wait_for_function("document.querySelector('#pguide').dataset.mode === 'waiting'")
            page.wait_for_selector('#pguide[data-ready="yes"]')
            hook("guide-no" if no else "guide-yes").click()
    end = hook("guide-ask").inner_text() + " " + hook("guide-lead").inner_text()
    out = ev("() => [work(), JSON.stringify(LRFApp.stockNow())]")
    said = ev("_film.map(f => f.text)")
    record = lambda some: sorted({str(d) for d in ev("i => doneOf(i)", list(some.values()))})
    check(f"every planting of each job he said yes to is recorded, and none of the one he left, {width} wide, {'by voice' if aloud else 'by pressing'}",
          len(yes) > len(asked) and record(yes) == ["2027-06-14"] and record(left) == ["None"], [len(yes), record(yes), record(left)])
    page.wait_for_selector('#pguide[data-ready="yes"]')
    hook("guide-yes").click()
    line = hook("guide-line").inner_text()
    check(f"after the run the list says how it went and offers nothing more that day, {width} wide, {'by voice' if aloud else 'by pressing'}",
          page.locator("#pguide").is_hidden() and "done" in line and "left for later" in line and "left for later" in end and hook("guide-start").count() == 0 and not hook("today-asked").count() and hook("tasks-left").count() == 1, [end, line])
    page.close()
    return asked, out, said


def guide(browser, width):
    """Scout goes through the day's jobs (#1259). The day has late jobs and groups."""
    page = day_page(browser, width)
    ev = page.evaluate
    name = lambda text: f"{text}, {width} wide"
    hook = lambda h: page.locator(f'[data-hook="{h}"]')
    ask, lead = hook("guide-ask"), hook("guide-lead")

    def said_to_end():      # her sentence out, and the microphone on
        n = ev("_lines.length")
        ev("spoke()")
        page.wait_for_function("n => _lines.length === n + 1", arg=n)

    def reply(text):        # the grower answers aloud, and she has begun her next sentence
        n = ev("_film.length")
        ev("t => hears(t)", text)
        page.wait_for_function("n => _film.length > n", arg=n)

    def asked_now():
        return ev("""JSON.parse(document.querySelector('[data-hook="today-asked"]')?.dataset.jobs || '[]')""")

    def items():            # what the question up now is about
        return ev("""() => { const rows = new Set(JSON.parse(document.querySelector('[data-hook="today-asked"]')?.dataset.jobs || '[]'));
          return LRFSowView.tasks().filter(t => rows.has(t.key)).flatMap(t => t.items()); }""")

    plan0, key0, all0 = ev("work()"), ev("LRFApp.contentKey()"), ev("openNow().map(t => t.key)")
    # on a phone the offer is a key beside the title, whose own line has the counts
    offer = hook("guide-start").get_attribute("aria-label") if width < 500 else hook("guide-line").inner_text()
    check(name("Tasks offers the run in writing, and she says nothing before the press"),
          hook("guide-start").count() == 1 and sum(int(w) for w in offer.replace(",", "").split() if w.isdigit()) == len(all0) and ev("_film.length") == 0, offer)
    listed = ev("""() => LRFScoutGuide.day().list.map(q => { const v = q.look(), ts = LRFSowView.tasks().filter(t => (v.rows || []).includes(t.key));
      return { place: q.place, due: ts.map(t => t.due), act: [...new Set(ts.map(t => t.title.split(' ')[0]))], half: ts.map(t => t.half), order: ts[0]?.half === 'field' ? LRFSowView.areaOf(ts[0]).order || 0 : -1,
        out: ts.some(t => t.id === 'out'), beds: ts.flatMap(t => t.line.open.map(m => m.r.b.id)), rows: v.rows, ask: v.ask }; })""")
    dues = [q["due"][0] for q in listed]
    today = [q for q in listed if q["due"][0] == "2027-06-14"]
    asked = [r for q in listed for r in q["rows"]]
    check(name("late jobs come first by their day, then the nursery, then the gardens in the plan's order; each job is asked once"),
          dues == sorted(dues) and [q["order"] for q in today] == sorted(q["order"] for q in today) and sorted(asked) == sorted(all0)
          and all(len(set(q["due"])) == 1 and len(q["act"]) == 1 or q["place"] == "the nursery" for q in listed) and len(listed) < len(all0), listed)
    check(name("a bed is pulled out before it is planted again"),
          all(not (q["out"] and set(q["beds"]) & set(p["beds"])) for i, q in enumerate(listed) for p in listed[:i] if p["place"] == q["place"] and p["due"][0] == q["due"][0]))

    heard = ev("""() => Object.fromEntries(Object.entries({
      yes: ['Yes.', 'Yep, all done.', 'Okay, yes.', 'Yes, all three trays.', 'Yes, I moved them out.', "That's right."],
      '2027-06-13': ['Yes, I did them yesterday.', 'Yes, on Sunday.'], '2027-06-11': ['Yes, we planted them on Friday.'],
      no: ['No.', 'Not yet.', "No, I'll do it later.", "I haven't."], part: ['Yes, all but the basil.', 'Only two trays.', 'Yes, mostly.', 'Not all of them.', 'Yes, but not the lettuce.'],
      wait: ['Hang on.', "Yes, I'm doing it now.", "Not yet, I'm sowing them now."], undo: ['Undo.', 'Take that back.'], stop: ['Stop.'],
      nothing: ['Yes, no.', 'Yeah, not yet.', "Yes, they're not out.", 'Yes, I think so.', 'Yes, last week.', 'Yes, last night.', 'Yes, if it stops raining.', 'Yes, Monday or Tuesday.', 'No, I did them yesterday.', 'Save it for later.', 'Maybe.', '']
    }).map(([want, all]) => [want, all.filter(t => { const a = LRFScoutGuide.read(t); return (a ? a.date || Object.keys(a)[0] : 'nothing') !== want; })]).filter(x => x[1].length))""")
    check(name("every word after a yes has to be understood, or it is no yes"), not heard, heard)
    hook("guide-start").click()
    page.wait_for_function("_film.length === 1")
    first = ask.inner_text()
    heard_last = lambda: ev("_film.at(-1).text")
    check(name("she says how many jobs there are and asks one whole question, with those jobs large at the top and out of the list"),
          first.endswith("?") and not ev("k => k.some(x => document.querySelector(`#tkRows [data-line='${x}']`))", asked_now()) and ev("q => _film[0].text.endsWith(LRFScoutGuide.aloud(q))", listed[0]["ask"]) and sorted(asked_now()) == sorted(listed[0]["rows"]) and not any(c.isdigit() for c in ev("_film[0].text").replace("June 12", "").replace("June 13", "")), [first, ev("_film[0].text"), asked_now()])
    box = page.locator("#pguide .sg-card").bounding_box()
    row = hook("today-asked").bounding_box()
    check(name("her card is on the screen, and it does not cover the job she means"),
          box["x"] >= 0 and box["x"] + box["width"] <= width and box["y"] + box["height"] <= 844 and hook("guide-yes").bounding_box()["height"] >= 54 and
          (row["y"] + row["height"] <= box["y"] or box["y"] + box["height"] <= row["y"] or row["x"] + row["width"] <= box["x"]), [box, row])

    # each picture goes to where it comes from, and she waits meanwhile
    seen = []
    for picture, view in (("guide-photo", "seeds"), ("guide-trays", "trays")):
        hook(picture).click()
        seen.append(ev("LRFApp.state.view") == view and hook("guide-wait").is_visible())
        hook("guide-go").click()
        seen.append(ev("LRFApp.state.view") == "sow" and ask.inner_text() == first and sorted(asked_now()) == sorted(listed[0]["rows"]))
    check(name("a picture opens the page it comes from while she waits, and Go on comes back to the same job"), all(seen) and ev("work()") == plan0, seen)

    # a yes from before her question ended counts for nothing
    page.click('#pguide [aria-label="Answer out loud"]')
    page.wait_for_function("_lines.length === 1")
    reply("Yes.")
    check(name("a yes heard before the question ended saves nothing, and she asks it again"), ev("work()") == plan0 and ask.inner_text() == first, ev("_film.at(-1).text"))
    page.wait_for_selector('#pguide[data-ready="yes"]')
    ev("() => { const no = document.querySelector('[data-hook=\"guide-no\"]'); no.click(); no.click(); }")
    check(name("a second press at once does not answer the next question"), hook("guide-count").inner_text().startswith("2 of") and ask.inner_text() != first, hook("guide-count").inner_text())
    said_to_end()
    reply("Undo.")
    check(name("a number that is not all of the job leaves it for Tasks, and one that is counts as a yes"),
          ev("() => [LRFScoutGuide.read('Yes, all ten trays.').all, LRFScoutGuide.read('Yes, all 5 of them.').all, LRFScoutGuide.read('Yes, all four beds.').unit, LRFScoutGuide.aloud('1.05 and 0.25 and 12')].join()") == "10,5,bed,1.05 and 0.25 and twelve")
    twice = ev("() => { const t = LRFSowView.tasks().find(t => t.sow && t.line.variety); return LRFScoutGuide.about([t, t]).says; }")
    check(name("one of two sowings of a variety is not all of it"), twice == [2], twice)
    for words in ("Yes, all ten trays.", "Yes, all but the first one.", "Maybe.", "Yes, on the fifth."):
        said_to_end()
        reply(words)
        if words.startswith("Yes, all"):
            check(name(f"part of a job is left for Tasks: {words}"), "in Tasks" in lead.inner_text() and ev("work()") == plan0, lead.inner_text())
            said_to_end()
            reply("Undo.")
    said_to_end()
    n = ev("_film.length")
    ev("() => { const l = _lines.at(-1); l.off = true; l.on.ended(undefined, false); }")   # silence
    page.wait_for_function("n => _film.length === n + 1", arg=n)
    check(name("unclear words and silence change nothing, and after three she waits"), ev("work()") == plan0 and "I’ll wait" in heard_last() and ask.inner_text() == first, heard_last())
    ev("spoke()")

    # a late sowing moves later work: the first yes doesn't record it
    mine = first_items = items()
    n = ev("_film.length")
    page.click('#pguide [aria-label="Answer out loud"]')
    page.wait_for_function("() => !_lines.at(-1).off")
    reply("Yes.")
    warned = ask.inner_text() == "Save it anyway?" and "That moves" in heard_last() and "Seed on hand" in page.locator("#pguide .sg-facts").inner_text() and ev("work()") == plan0
    check(name("a job that brings a warning is not recorded by the first yes, and she says what it does"), warned, [heard_last(), ask.inner_text()])
    said_to_end()
    reply("Yes.")
    done = ev("i => doneOf(i)", mine)
    touched = ev("""p => { const was = new Map(JSON.parse(p).map(x => [x[0], JSON.stringify(x[1])]));
      return LRFApp.state.plan.plantings.filter(x => JSON.stringify(x.done || null) !== was.get(x.id)).map(x => x.id).sort(); }""", plan0)
    check(name("the second yes records exactly those jobs, today"), set(done) == {"2027-06-14"} and touched == sorted({i["id"] for i in mine}), [done, touched])
    said_to_end()
    reply("Undo.")
    check(name("undo puts the plan back to the same content key and returns to that job"), ev("LRFApp.contentKey()") == key0 and ev("work()") == plan0 and ask.inner_text() == first, [lead.inner_text(), ask.inner_text()])
    # Enter held down on Yes: its repeats come long after the 600 ms are over
    page.wait_for_selector('#pguide[data-ready="yes"]')
    hook("guide-yes").focus()
    page.keyboard.down("Enter")
    page.wait_for_function("() => document.querySelector('[data-hook=\"guide-ask\"]').textContent === 'Save it anyway?'")
    page.wait_for_selector('#pguide[data-ready="yes"]')
    page.keyboard.down("Enter")
    page.keyboard.down("Enter")
    check(name("a key held down answers one question, and never the warning that follows"), ask.inner_text() == "Save it anyway?" and ev("work()") == plan0, [ask.inner_text(), hook("guide-count").inner_text()])
    page.keyboard.up("Enter")
    hook("guide-no").click()
    said_to_end()
    reply("Undo.")
    said_to_end()
    n = ev("_film.length")
    ev("i => LRFApp.updatePlanting(i, { ft: LRFSowView.tasks().flatMap(t => t.line.members || []).find(m => m.p.id === i).r.len * 0.9 })", mine[0]["id"])   # fewer plants, as many trays
    page.wait_for_function("n => _film.length > n", arg=n)
    changed = lead.inner_text() == "This one changed" and ask.inner_text() == first and not ev("i => doneOf(i)", mine)[0]
    n = ev("_film.length")
    ev("LRFApp.undo()")
    page.wait_for_function("n => _film.length > n", arg=n)
    check(name("an amount changed under the question makes it a new question"), changed and ev("work()") == plan0 and ask.inner_text() == first, [lead.inner_text(), ask.inner_text()])
    said_to_end()
    reply("Yes, tomorrow.")
    check(name("a day that hasn't come is refused, and asked again"), ev("work()") == plan0 and "hasn’t come" in lead.inner_text() and ask.inner_text() == first, lead.inner_text())
    said_to_end()
    reply("Yes, I did them yesterday.")
    if ask.inner_text() == "Save it anyway?":
        said_to_end()
        reply("Yes.")
    check(name("yes, yesterday records yesterday, and she says the day"), set(ev("i => doneOf(i)", mine)) == {"2027-06-13"} and "yesterday" in lead.inner_text(), [ev("i => doneOf(i)", mine), lead.inner_text()])

    # not yet, then she waits while the grower works
    held = ev("work()")
    said_to_end()
    reply("Not yet.")
    check(name("not yet changes nothing on the plan and goes on"), ev("work()") == held and "stays on your list" in heard_last() and hook("guide-count").inner_text().startswith("3 of"), [heard_last(), hook("guide-count").inner_text()])
    third, mine = ask.inner_text(), items()
    kinds, filled = len(asked_now()), ev("k => LRFTrayMapView.traysFor(k, 0).n", asked_now())
    said_to_end()
    reply(f"Yes, all {kinds} trays.")
    check(name("as many trays as there are kinds is not all the trays"), kinds != filled and "in Tasks" in lead.inner_text() and ev("work()") == held, [kinds, filled, lead.inner_text()])
    said_to_end()
    reply("Undo.")
    said_to_end()
    reply("Hang on, I’m doing it now.")
    waiting = hook("guide-wait").is_visible() and not asked_now() and not ev("_lines.some(l => !l.off)")
    hook("guide-go").click()
    page.wait_for_function("() => _film.at(-1).text.startsWith('Welcome back')")
    check(name("she waits with the microphone off, and Go on asks about the same job"), waiting and ask.inner_text() == third, [waiting, ask.inner_text()])
    hook("guide-pause").click()
    ev("i => LRFApp.recordWork(i, { date: '2027-06-14', follow: true })", mine)
    hook("guide-go").click()
    page.wait_for_function("() => document.querySelector('[data-hook=\"guide-lead\"]').textContent.includes('Already ticked')")
    check(name("a job ticked by hand while she waited is said, and passed"), ask.inner_text() != third and items() != mine)
    said_to_end()
    reply("Stop.")
    check(name("stop ends the run, and what was recorded stays"), "stop there" in heard_last() and "not asked" in lead.inner_text() and ev("work()") != plan0 and set(ev("i => doneOf(i)", first_items)) == {"2027-06-13"}, lead.inner_text())
    page.close()
    if width < 500:
        spoken, pressed = whole_day(browser, width, True), whole_day(browser, width, False)
        check("the whole run by pressing alone asks the same and leaves the same plan and seed as by voice", spoken[:2] == pressed[:2] and len(spoken[0]) == len(listed), [spoken[0], pressed[0], len(listed)])
        page = day_page(browser, width)
        mixed = page.evaluate("""() => { const A = LRFApp, today = () => LRFSowView.tasks().filter(t => t.id === 'harden' && t.due === A.today() && t.line.open.every(m => !m.r.ct));
          const p = today()[0].line.open[0].p, crate = A.state.plan.plantings.map(x => A.state.engine.calc(x)).find(r => r && r.ct).b;
          A.addPlantings([{ ...p, id: 'test-crates', bedId: crate.id, ft: 5 }], 'Test crates', { quiet: true });
          const t = LRFSowView.tasks().find(t => t.line.open.some(m => m.p.id === 'test-crates') && t.id === 'harden'), v = LRFScoutGuide.day().list.map(q => q.look()).find(v => (v.rows || []).includes(t.key));
          return { plantings: t.line.open.length, crates: t.line.containers, all: v.totals('container') }; }""")
        check("a job with crates and a bed is not all of it by its crates", mixed["plantings"] == 2 and mixed["crates"] == 5 and mixed["crates"] not in mixed["all"], mixed)
        page.close()
        check("no sentence she said holds a customer", len(spoken[2]) > len(listed) and not any(w in t for t in spoken[2] for w in ("Hartwood", "Bistro")))


PICK_BOOK = """() => {
  const A = LRFApp, { base } = A.linkService(), week = '2027-06-14', day = '2027-06-15';
  const asks = [['lettuce_head', 'Lettuce', 'head', 32], ['broccoli', 'Broccoli', 'lb', 28], ['beet', 'Beets', 'bunch', 8]];
  window.view = { orders: [{ id: 'o1', name: 'Hartwood Bistro', state: 'reserved', week, day, lines: asks.map(([row, name, unit, n]) => ({ row, name, unit, variant: '', approved: n * 1000, requested: n * 1000 })) }],
    stock: asks.map(([row, , unit, n]) => ({ week, row, unit, picked: 0, byDay: { [day]: { demand: n * 1000, stock: 0 } } })) };
  const real = A.sync();
  A.sync = () => ({ ...real, chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => 'plan-1', run: async () => {} });
}"""   # one delivery tomorrow: 32 heads, 28 lb and 8 bunches


def picks(browser, width):
    """What is ordered and still to pick, asked for by its amount (js/scoutpick.js)."""
    page = day_page(browser, width)
    ev, hook = page.evaluate, lambda h: page.locator(f'[data-hook="{h}"]')
    name = lambda text: f"{text}, {width} wide"
    ask, lead, block = hook("guide-ask"), hook("guide-lead"), hook("today-asked")
    page.route("**/orders", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}, body=json.dumps(ev("window.view"))))
    ev(PICK_BOOK)
    page.wait_for_function("LRFHarvestPage.freshOrders().then(() => LRFHarvestPage.deliveries().days.length > 0)")

    def said_to_end():
        n = ev("_lines.length")
        ev("spoke()")
        page.wait_for_function("n => _lines.length === n + 1", arg=n)

    def reply(text):
        said_to_end()
        n = ev("_film.length")
        ev("t => hears(t)", text)
        page.wait_for_function("n => _film.length > n", arg=n)

    log = lambda: ev("LRFApp.harvestEntries().map(h => ({ id: h.id, crop: h.cropId, n: h.marketable, date: h.date, bed: LRFApp.state.engine.planting(h.plantingId)?.bedId, unit: h.unit }))")
    line = lambda crop: ev("c => { const x = LRFHarvestPage.toPick().lines.find(l => l.cropId === c); return { need: x.need, have: x.have, done: x.done }; }", crop)
    spoken = lambda: ev("_film.at(-1).text")
    # 8 of the 28 lb are in the log before she starts
    ev("""() => LRFHarvestPage.write(LRFHarvestPage.toPick().lines.find(x => x.cropId === 'broccoli'), 8)""")
    had = log()
    order = ev("""() => LRFScoutGuide.day().list.map(q => { const v = q.look(), key = (v.rows || [])[0] || '', job = LRFSowView.tasks().find(t => t.key === key);
      return { pick: key.startsWith('pick:'), garden: key.startsWith('pick:') ? q.garden : job && LRFSowView.areaOf(job)?.id, late: !!q.late, rows: v.rows }; })""")
    first = [next(i for i, q in enumerate(order) if q["garden"] == g and not q["late"]) for g in {q["garden"] for q in order if q["pick"]}]
    check(name("each crop that is ordered is asked for once, before the other work of its garden and after the late jobs"),
          sum(q["pick"] for q in order) == 3 and all(order[i]["pick"] for i in first) and not any(q["late"] for q in order[order.index(next(q for q in order if q["pick"])):]), order)
    hook("guide-start").click()
    page.wait_for_function("_film.length === 1")
    check(name("she says how many crops there are to pick"), "three crops to pick as well" in ev("_film[0].text"), ev("_film[0].text"))
    for _ in range(60):
        if "broccoli" in lead.inner_text().lower() or "broccoli" in (block.inner_text().lower() if block.count() else ""): break
        reply("Not yet.")
    page.wait_for_function("document.querySelector('[data-hook=\"today-asked\"]')?.textContent.includes('broccoli')")
    at = log()
    check(name("not yet to a picking records nothing"), at == had and any("stays on the Harvest page" in t for t in ev("_film.map(f => f.text)")), len(at))
    shown = " ".join(block.inner_text().split())
    check(name("the picking is large on Today: what is still to go, where, and what is picked"), "Pick broccoli" in shown and "20 lb" in shown and "8 lb picked" in shown and "20 to go" in shown and "bed" in shown, shown)
    check(name("she asks how much, and says what is still needed and by when"), ask.inner_text() == "How many pounds?" and "twenty more pounds of broccoli by tomorrow" in spoken() and hook("guide-yes").inner_text() == "All 20 lb", [ask.inner_text(), spoken(), hook("guide-yes").inner_text()])
    if sys.argv[-1].endswith("shots"):
        page.screenshot(path=f"{sys.argv[-1]}/pick-{width}.png")
    box, row = page.locator("#pguide .sg-card").bounding_box(), block.bounding_box()
    check(name("her card doesn't cover the picking"), row["y"] + row["height"] <= box["y"] or box["y"] + box["height"] <= row["y"] or row["x"] + row["width"] <= box["x"], [box, row])
    for words in ("Yes.", "Twenty of the thirty.", "Eight bunches."):
        reply(words)
        check(name(f"no amount in it, so nothing is saved: {words}"), log() == at and ask.inner_text() == "How many pounds?", [ask.inner_text()])
        if words == "Twenty of the thirty.":   # she waits after three in a row
            ev("""() => document.querySelector('[data-hook="guide-pause"]')?.click()""")
            hook("guide-go").click()
            page.wait_for_function("() => _film.at(-1).text.startsWith('Welcome back')")
    reply("I picked twelve and a half pounds.")
    check(name("the amount is said back and nothing is saved before a yes"), log() == at and ask.inner_text() == "12.5 lb, is that right?" and "12.5 pounds of broccoli" in spoken() and hook("guide-yes").inner_text() == "Yes, save 12.5 lb", [ask.inner_text(), spoken()])
    if sys.argv[-1].endswith("shots"):
        page.screenshot(path=f"{sys.argv[-1]}/back-{width}.png")
    reply("All of it.")
    check(name("all of it, said to a smaller amount, is no yes to that amount"), log() == at and ask.inner_text() == "20 lb, is that right?", [ask.inner_text(), len(log())])
    reply("No, eleven.")
    check(name("another amount is said back in its turn"), log() == at and ask.inner_text() == "11 lb, is that right?", ask.inner_text())
    reply("No.")
    check(name("no to it asks how much again"), log() == at and ask.inner_text() == "How many pounds?", ask.inner_text())
    reply("Twelve and a half.")
    reply("Yes.")
    new = log()[len(at):]
    check(name("the yes records it once, today, and the harvest before it stays"), log()[:len(at)] == at and round(sum(h["n"] for h in new), 2) == 12.5 and {(h["crop"], h["date"]) for h in new} == {("broccoli", "2027-06-14")}, new)
    check(name("she says how much is left, and the Harvest sheet has the same"), "7.5 to go" in spoken() and line("broccoli")["need"] == 7.5 and line("broccoli")["have"] == 20.5, [spoken(), line("broccoli")])
    reply("Undo.")
    check(name("undo takes back that picking alone and asks it again"), log() == at and ask.inner_text() == "How many pounds?" and line("broccoli")["need"] == 20, [len(log()), ask.inner_text()])
    reply("Four pounds yesterday.")
    reply("No, five.")
    reply("Yes.")
    check(name("a day is said back with the amount, and one of the week before, which this delivery can't count, is sent to the Harvest page"), any("five pounds of broccoli, picked yesterday" in t for t in ev("_film.map(f => f.text)")) and log() == at and "Harvest page" in spoken() and ask.inner_text() == "How many pounds?", [spoken(), len(log())])
    reply("Five pounds tomorrow.")
    reply("Yes.")
    check(name("a day that hasn't come is refused, and asked again"), log() == at and "hasn’t come" in lead.inner_text() and ask.inner_text() == "How many pounds?", [lead.inner_text(), ask.inner_text()])
    hook("guide-photo").click()
    there = ev("LRFApp.state.view") == "pick" and "broccoli" in page.locator("#pickWrap").inner_text().lower() and hook("guide-wait").is_visible()
    save, bar = hook("pick-save").bounding_box(), hook("guide-wait").bounding_box()
    check(name("while she waits there, her bar leaves the key that records it free"), save["y"] + save["height"] <= bar["y"] or bar["y"] + bar["height"] <= save["y"] or save["x"] + save["width"] <= bar["x"], [save, bar])
    if sys.argv[-1].endswith("shots"):
        page.screenshot(path=f"{sys.argv[-1]}/there-{width}.png")
    hook("guide-go").click()
    page.wait_for_function("() => document.querySelector('[data-hook=\"today-asked\"]')?.textContent.includes('broccoli')")
    check(name("its picture opens the crop on the Harvest sheet while she waits, and Go on comes back to it"), there and ev("LRFApp.state.view") == "sow" and ask.inner_text() == "How many pounds?" and log() == at, there)
    reply("Six pounds.")
    ev("""() => LRFHarvestPage.write(LRFHarvestPage.toPick().lines.find(x => x.cropId === 'broccoli'), 4)""")   # someone else records in the meantime
    page.wait_for_function("document.querySelector('[data-hook=\"guide-yes\"]').textContent === 'All 16 lb'")
    check(name("what was picked meanwhile makes it a new question"), len(log()) == len(at) + 1 and ask.inner_text() == "How many pounds?", [ask.inner_text(), lead.inner_text()])
    ev("LRFApp.undo()")
    page.wait_for_function("document.querySelector('[data-hook=\"guide-yes\"]').textContent === 'All 20 lb'")
    # by pressing
    page.wait_for_selector('#pguide[data-ready="yes"]')
    hook("guide-yes").click()
    check(name("a press for all of it is said back too"), log() == at and ask.inner_text() == "20 lb, is that right?", ask.inner_text())
    page.wait_for_selector('#pguide[data-ready="yes"]')
    hook("guide-yes").click()
    page.wait_for_function("LRFHarvestPage.toPick().lines.find(x => x.cropId === 'broccoli').done")
    check(name("the second press records all of it"), round(sum(h["n"] for h in log()[len(at):]), 2) == 20 and line("broccoli")["done"], log()[len(at):])
    texts = ev("_film.map(f => f.text)")
    # what is not hers to ask about
    ev("""() => { const m = document.querySelector('[data-hook="guide-pause"]'); m?.click(); }""")
    asks = lambda: ev("LRFScoutPick.questions().length")
    left = asks()
    ev("LRFHarvestPage.setDay('2027-06-14')")
    turned = asks()
    page.clock.set_fixed_time(datetime.datetime(2027, 6, 15, 16, tzinfo=datetime.timezone.utc))
    had = log()
    got = ev("() => { const q = LRFScoutPick.questions()[0]; return q.save(q.look(), '2027-06-14', null, 3); }")
    new = log()[len(had):]
    check(name("said on Tuesday, a picking of Monday is recorded on Monday"), sum(h["n"] for h in new) == 3 and {h["date"] for h in new} == {"2027-06-14"} and "yesterday" in got["said"] and got["part"], [got, new])
    page.clock.set_fixed_time(datetime.datetime(2027, 6, 14, 16, tzinfo=datetime.timezone.utc))
    ev("""() => { const o = window.view.orders[0]; o.day = '2027-06-17'; window.view.stock.forEach(s => { s.byDay = { '2027-06-17': s.byDay['2027-06-15'] }; }); return LRFOrders.readBook(LRFApp, LRFForecast); }""")
    far = [asks(), ev("LRFHarvestPage.toPick({ next: true }).day")]
    check(name("the page turned to another day changes nothing, and a delivery three days off has no question"), left > 0 and turned == left and far == [0, "2027-06-17"], [left, turned, far])
    check(name("she never says whose order it is, or a price"), not any(w in t for t in texts for w in ("Hartwood", "Bistro", "$", "dollar")))
    page.close()


def moves(browser, width):
    """A planting moved in words (#1159): shown first, moved only by the press, and put back to the letter."""
    page = day_page(browser, width, datetime.date(2027, 2, 15))
    ev, body = page.evaluate, page.locator("#pbody")
    name = lambda text: f"{text}, {width} wide"
    ev("LRFApp.setView('map')")
    # Two plantings of one garden, alone in their beds, and a bed with two: each can go in a week later.
    two, pair = ev("""() => {
      const A = LRFApp, eng = A.seenEngine(), R = LRFRiverActions, week = id => R.plan({ ...R.moving('a week later'), plant: id }).apply;
      const beds = eng.plan.beds.map(b => ({ b, g: eng.gardenOf(b), ps: eng.plantingsIn(b.id).filter(p => eng.calc(p) && !eng.neverInGround(p, eng.calc(p))) }));
      const alone = beds.filter(x => x.ps.length === 1 && week(x.ps[0].id));
      const two = alone.map(x => alone.filter(y => y.g.id === x.g.id).slice(0, 2)).find(l => l.length === 2);
      const pair = beds.find(x => x.ps.length === 2 && x.ps.every(p => week(p.id)));
      const tell = x => ({ bed: `${x.g.name} ${x.b.bed}`, ids: x.ps.map(p => p.id) });
      return [two.map(tell), tell(pair)];
    }""")
    first, second = two[0]["ids"][0], two[1]["ids"][0]
    goes_in = lambda i: ev("id => LRFEngine.d2s(LRFApp.seenEngine().calc(LRFApp.seenEngine().planting(id)).field)", i)
    later = lambda d, n: (datetime.date.fromisoformat(d) + datetime.timedelta(days=n)).isoformat()
    key0, was, other = ev("LRFApp.contentKey()"), goes_in(first), goes_in(second)
    ev("id => { LRFApp.select({ type: 'planting', id }); LRFRiverBar.open(''); }", first)
    move, undo = body.get_by_role("button", name="Move it", exact=True), body.get_by_role("button", name="Undo", exact=True)

    def ask(q):
        page.fill("#pinput", q)
        page.press("#pinput", "Enter")

    def says(text):       # whether the card comes to say it: a line of its own fails, and the walk goes on
        try:
            body.get_by_text(text).first.wait_for(timeout=4000)
            return True
        except Exception:
            return False

    page.wait_for_function("day => LRFEngine.d2s(LRFApp.state.date) === day", arg=was)     # the map has slid to the planting's day, which ends any listening
    ask("a week later")
    move.wait_for()
    check(name("a move is shown before it is made"), ev("LRFApp.contentKey()") == key0 and "First picking" in body.inner_text(), body.inner_text())
    page.click("#pmic")
    page.wait_for_function("_lines.length && !_lines.at(-1).off")
    ev("hears('Yes.')")
    check(name("a spoken yes moves nothing"), says("Press Move it") and ev("LRFApp.contentKey()") == key0, body.inner_text())
    # Something else about the planting changes while the move is up: the press shows it again and moves nothing.
    ev("id => LRFApp.updatePlanting(id, { notes: 'by the door' })", first)
    move.click()
    check(name("a press on a move that no longer stands moves nothing"), says("Something changed") and goes_in(first) == was, goes_in(first))
    ev("LRFApp.undo({ quiet: true })")
    move.click()
    move.click()
    check(name("the press moves the one planting"), says("Moved.") and goes_in(first) == later(was, 7) and goes_in(second) == other, [was, goes_in(first), other, goes_in(second)])
    # The planner's own Undo stands in the head of a wide page; a phone has only the one on the card.
    undos = page.get_by_role("button", name="Undo", exact=True).filter(visible=True).count() - (width > 1000)
    check(name("the page's message adds no second Undo"), undos == 1, undos)
    ev("id => LRFApp.updatePlanting(id, { notes: 'by the gate' })", second)
    check(name("Undo stands only while the move is the last step"), not undo.count() or not undo.is_visible())
    ev("LRFApp.undo({ quiet: true })")
    undo.click()
    check(name("Undo puts the plan back as it was, and says so"), says("Put back.") and ev("LRFApp.contentKey()") == key0)
    ask("and " + two[1]["bed"])
    page.wait_for_function("id => LRFApp.state.sel?.id === id", arg=second)
    ask("2 days later")
    ev("LRFApp.setDate(LRFEngine.s2d('2027-07-01'))")      # the map slides on by itself after a bed is named: the move stands
    move.click()
    check(name("after another bed is named, that bed is the one moved"), says("Moved.") and goes_in(second) == later(other, 2) and goes_in(first) == was, [goes_in(first), goes_in(second)])
    undo.click()
    ask(f"Move {pair['bed']} a week later")
    check(name("two plantings in one bed: it is asked which"), says("Which planting?"), body.inner_text())
    body.locator(".sc-stack button").nth(1).click()
    move.click()
    moved = says("Moved.") and ev("LRFApp.state.undo.at(-1).ops.map(o => o.after.id)")
    check(name("and the one picked is the one moved"), moved == sorted(pair["ids"], key=goes_in)[1:], moved)
    undo.click()
    # Words that answer another request are its answer, though a planting is open behind it.
    ask("Remind me to check trellis in House A bed 2")
    says("When is it due?")
    ask("make it Friday")
    check(name("a day typed to a waiting job is the job's, not the planting's"), body.get_by_role("button", name=re.compile("^Confirm")).count() == 1 and not move.count(), body.inner_text())
    body.get_by_role("button", name="Cancel", exact=True).click()
    ask("Task note")
    body.locator(".sc-stack button").first.click()
    asked = says("What should the task say?")
    ask(f"Move trays to {two[1]['bed']} on Friday")
    check(name("what a job should say is taken as it is"), asked and body.get_by_role("button", name=re.compile("^Confirm")).count() == 1, body.inner_text())
    body.get_by_role("button", name="Cancel", exact=True).click()
    # A question about another bed is stopped before its answer, and the move's card comes back: its press asks again, under its own planting's name.
    ask(f"Move {two[0]['bed']} a week later")
    ev("() => { window._load = LRFApp.loadInventory; LRFApp.loadInventory = () => new Promise(() => {}); }")
    ask(f"Enough seed for {two[1]['bed']}?")
    says("Checking seed inventory")
    page.click("#pmic")
    says("Listening")
    ev("() => { const l = _lines.at(-1); l.off = true; l.on.ended(undefined, false); }")   # nothing was said
    top = lambda: ev("LRFApp.state.sel?.id")
    away = top()
    move.click()
    check(name("a move that comes back under another planting's name is asked again under its own"), [away, top(), goes_in(first)] == [second, first, was], [away, top(), goes_in(first)])
    ev("() => { LRFApp.loadInventory = window._load; }")
    move.click()
    check(name("and its next press moves it"), says("Moved.") and [goes_in(first), goes_in(second)] == [later(was, 7), other], [goes_in(first), goes_in(second)])
    undo.click()
    # More typed and not sent: the press waits for it and says so.
    ask(f"Move {two[0]['bed']} a week later")
    page.fill("#pinput", "2 weeks later")
    move.click()
    check(name("a press with more typed in the box moves nothing, and says why"), says("There is more in the box") and goes_in(first) == was, body.inner_text())
    page.fill("#pinput", "")
    # The planting's name is taken off the card first: the move is still the one shown, and its Undo still says how it ended.
    page.click("#psubjClear")
    move.click()
    says("Moved.")
    undo.click()
    check(name("with the name taken off, Undo still says it is put back"), says("Put back.") and goes_in(first) == was, body.inner_text())
    # Another device moves the same planting on: Undo keeps that, and the card doesn't say it was put back.
    ask("a week later")
    move.click()
    says("Moved.")
    ev("""([id, date]) => {
      const A = LRFApp, plan = { ...A.state.plan, plantings: A.state.plan.plantings.map(p => (p.id === id ? { ...p, date } : p)) };
      Object.assign(A.state, { plan, engine: LRFEngine.create(plan, LRFLibrary) });
    }""", [first, "2027-07-20"])
    undo.click()
    check(name("an Undo that took nothing back doesn't say it did"), says("Another device has changed it") and not undo.is_visible(), body.inner_text())
    page.close()


def corrects(browser, width):
    """A harvest recorded wrong, put right by telling Scout (#770): shown first, saved by a press or a spoken yes, and put back by one Undo."""
    page = day_page(browser, width, datetime.date(2027, 6, 25))
    ev, body = page.evaluate, page.locator("#pbody")
    name = lambda text: f"{text}, {width} wide"
    log = lambda: ev("LRFApp.harvestEntries().map(x => [x.id, x.marketable, x.culls])")
    for i, good, bad in (("first", 3, 1), ("second", 8, 2)):
        ev("a => LRFApp.recordHarvest(a)", {"id": i, "plantingId": "p0140", "date": "2027-06-25", "thing": "", "unit": "lb", "marketable": good, "culls": bad})
    ev("LRFRiverBar.open('')")
    key0, start = ev("LRFApp.contentKey()"), log()
    save, undo = body.get_by_role("button", name="Save 5 lb", exact=True), body.get_by_role("button", name="Undo", exact=True)

    def ask(q):
        page.fill("#pinput", q)
        page.press("#pinput", "Enter")

    def comes(wanted):    # whether the plan comes to hold these harvests
        try:
            page.wait_for_function("want => JSON.stringify(LRFApp.harvestEntries().map(x => [x.id, x.marketable, x.culls])) === want", arg=json.dumps(wanted, separators=(",", ":")), timeout=4000)
            return True
        except Exception:
            return False

    ask("The basil was 5 lb, not 3")
    save.wait_for()
    check(name("a harvest put right is shown before it is saved"), ev("LRFApp.contentKey()") == key0, body.inner_text())
    save.click()
    check(name("the press puts that one harvest right and leaves the other"), comes([["first", 5, 1], ["second", 8, 2]]) and undo.is_visible(), log())
    undo.click()
    check(name("and one Undo puts it back to the letter"), comes(start) and ev("LRFApp.contentKey()") == key0, log())
    ask("the basil was 5 lb")
    body.locator(".sc-stack button").nth(1).click()
    save.click()
    check(name("where two fit, the one picked is the one put right"), comes([["first", 3, 1], ["second", 5, 2]]), log())
    undo.click(); comes(start)
    # the harvest changed on another device while the change was shown
    ask("The basil was 5 lb, not 3")
    save.wait_for()
    ev("""() => { const s = LRFApp.state, plan = structuredClone(s.plan); plan.lrfNext.harvestEntries.find(x => x.id === 'first').marketable = 4;
      Object.assign(s, { plan, engine: LRFEngine.create(plan, LRFLibrary) }); }""")
    save.click()
    page.wait_for_timeout(300)
    check(name("a press on an amount another device has changed since saves nothing"), log() == [["first", 4, 1], ["second", 8, 2]], log())
    # one said out loud: she records it, "make it five" is about that one, and a yes saves it
    ask("I picked 3 lb of basil in House B bed 3")
    body.get_by_role("button", name=re.compile("^Confirm")).click()
    page.wait_for_function("LRFApp.harvestEntries().length === 3")
    page.click("#pmic")
    page.wait_for_function("_lines.length && !_lines.at(-1).off")
    heard = ev("_lines.length")
    ev("hears('Make it five.')")
    save.wait_for()
    shown = ev("LRFApp.harvestEntries().at(-1).marketable")
    page.wait_for_function("_film.length > 0")
    ev("spoke()")
    page.wait_for_function("n => _lines.length > n && !_lines.at(-1).off", arg=heard)
    ev("hears('Yes.')")
    page.wait_for_function("LRFApp.harvestEntries().at(-1).marketable !== 3", timeout=4000)
    check(name("said out loud, 'it' is the harvest just recorded, and a yes saves it"), shown == 3 and [x[1] for x in log()] == [4, 8, 5], log())
    page.close()


with sync_playwright() as pw:
    chromium = as_typed(pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]))
    for size in [1440, 390]:
        for part, what in [(run, "Scout"), (guide, "the day's jobs"), (picks, "what is to pick"), (moves, "moving a planting"), (corrects, "correcting a harvest")]:
            if sys.argv[2:] and part.__name__ not in sys.argv[2:]: continue
            try:
                part(chromium, size)
            except Exception as ex:
                failed.append([f"{what}, {size}", str(ex)[:450]])
    chromium.close()
server.shutdown()
check("no unhandled errors", not errors, errors)
print(json.dumps(dict(passed=len(passed), of=len(passed)+len(failed), failed=[s[0] for s in failed], details=failed)))
