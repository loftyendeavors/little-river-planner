"""Scout on the fixed farm, with a local stand-in for the AI service."""
import datetime
import functools
import http.server
import json
import os
import sys
import threading
from playwright.sync_api import sync_playwright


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
        (innerWidth < 500 ? rect('#pmark').height >= 44 : Math.abs(r.height-rect('.views button').height)<1);
    }"""))
    field, body = page.locator("#pinput"), page.locator("#pbody")
    confirm = body.locator(".river-confirm")
    page.click("#pmark")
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
    before = ev("JSON.stringify(LRFApp.state.plan)")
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
    check("no saved edits from the crop questions", ev("JSON.stringify(LRFApp.state.plan)")==before and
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
    check("field detail follows the three open plantings without changing the plan",
          ev("said.length===1 && said[0][1] && said[0][0].includes('Juniper Crown') && said[0][0].includes('99 plants') && !said[0][0].includes('basil')") and
          not confirm.count() and ev("LRFApp.state.undo.length")==initial)
    ask("Tomorrow's briefing")
    check("tomorrow has its own jobs", ev("said.at(-1)[0].includes('scallion') && !said.at(-1)[0].includes('basil')"))
    ev("speechSynthesis.getVoices=()=>[{lang:'en-US',localService:false}]")
    ask("Read my tasks")
    check("text stays usable when only remote voices are installed", ev("said.at(-1)==='stop'") and "basil" in body.inner_text())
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
    page.wait_for_function("document.querySelector('#pinput').value.length > 0")
    check("the first press gets the pack once and then listens", ev("window.packAsked") == 1 and field.input_value() == pick and not confirm.count(), body.inner_text())
    field.fill("")
    page.click("#pmic")
    page.wait_for_function("document.querySelector('#pinput').value.length > 0")
    check("on-device speech leaves an editable transcript without submitting", field.input_value() == pick and
          not confirm.count() and ev(count) == old)
    ask("I picked tomatoes in House A bed 2")
    check("missing amount cannot be confirmed", not confirm.count())
    ask("8 lb")
    check("correction replaces the quantity", "8.5 lb" in ask("Actually 8.5 lb"))
    ask("yes")
    check("words do not commit", ev(count) == old)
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
    body.locator("button").nth(-2).click()   # the latest job of those listed: the last button is Cancel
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
    check("only submitted text is sent and the reply is inert", ev("calls") == [{"text": question, "today": "2027-06-27", "reads": []}] and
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
    plan_before = ev("JSON.stringify(LRFApp.state.plan)")
    ev("""calls.length = 0; window.script = [{look:{kind:'bed',name:'House A bed 2',day:''}}, {look:{kind:'stock',name:'Sable Sprite',day:''}},
      {topic:'map', answer:'Ember Field tomatoes, 64 plants.'}]""")
    ask("Tell me about House A bed 2 and my Sable Sprite")
    body.get_by_text("Ember Field tomatoes, 64 plants.").wait_for()
    sent = ev("calls")
    check("each look-up is read here and sent back alone", len(sent) == 3 and [r["kind"] for r in sent[2]["reads"]] == ["bed", "stock"] and
          sent[2]["reads"][0]["plantings"][0]["variety"] == "Ember Field" and sent[2]["reads"][1]["rows"][0]["onHand"] == 25, sent)
    check("no price, note or customer is in what was sent", not any(w in json.dumps(sent).lower() for w in ['"price', '"note', '"customer', '"grown', '"order', '$']), sent)
    check("the answer says what was sent and to whom, and offers nothing to confirm", "Sent to Anthropic: " in body.inner_text() and "Cloudflare" not in body.inner_text() and "House A bed 2, Sable Sprite seed" in body.inner_text() and not confirm.count(), body.inner_text())
    # With no credits the older AI answers, and the line says whose words these are and who was sent them.
    for first, anthropic in (("credits", False), ("slow", True)):
        ev("first => { calls.length = 0; window.script = [{topic:'map', answer:'Ember Field, ' + first, model:'gpt-oss-120b', first}] }", first)
        ask("Tell me about House A bed 2 and my Sable Sprite")
        body.get_by_text("Ember Field, " + first).wait_for()
        check("the line names the AI that answered when Sonnet did not: " + first, "gpt-oss-120b" in body.inner_text() and ("Anthropic" in body.inner_text()) == anthropic, body.inner_text())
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
    check("asking changed nothing in the plan", ev("JSON.stringify(LRFApp.state.plan)") == plan_before)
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
    wrote()
    check("the second press sends one clip and the words wait in the box, unsent", ev("heard") == [["audio/mp4", "clip"]] and field.input_value() == "I picked 8 lb tomatoes in House A bed 2" and
          not confirm.count() and ev(count) == old and ev("lights") == 0, [ev("heard"), field.input_value(), ev("lights")])
    page.keyboard.press("Enter")
    confirm.wait_for()
    check("sent by hand, they are a change to review, not a change made", "8 lb" in body.inner_text() and ev(count) == old, body.inner_text())
    ev("reply = [200, {text:'Actually 8.5 lb'}]")
    page.click("#pmic")
    listening()
    check("the device is asked once", not use.count())
    page.click("#pmic")
    wrote()
    page.keyboard.press("Enter")
    page.wait_for_function("/8\\.5 lb/.test(document.querySelector('#pbody').innerText)")
    check("a correction can be spoken on a change waiting for review", confirm.count() == 1 and ev(count) == old, body.inner_text())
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
    ev("() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms === 20000 ? 40 : ms, ...a); }")
    long = "I picked 8 lb tomatoes in House A bed 2 and the lower leaves on the row by the door are starting to curl up at the edges"
    ev("text => { window.reply = [200, {text}]; }", long)
    page.click("#pmic")
    wrote()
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
        ev("() => document.getElementById('dataBtn').focus()")
        page.keyboard.press("Alt+k")
        check("Alt+K opens Scout on the open planting", page.is_visible("#pcard") and
              page.locator('[data-hook="scout-subject"]').is_visible() and
              p1["variety"] in page.locator('[data-hook="scout-subject"]').inner_text(),
              page.locator('[data-hook="scout-subject"]').inner_text())
        if width > 1000:
            beside = ev("""() => {
              const s = document.getElementById('pocket').getBoundingClientRect();
              const c = document.querySelector('.stage > .lrf-card:not(.leaving)')?.getBoundingClientRect();
              return !!(c && s.right <= c.left + 1 && s.left >= 0);
            }""")
            check("with both open on desktop, Scout stands to the left of the planting card", beside)
            page.wait_for_timeout(350)
            clear_map = ev("""bid => {
              const s = document.getElementById('pocket').getBoundingClientRect();
              const bedEl = LRFMap.element(bid)?.querySelector('.bed-base');
              const b = bedEl?.getBoundingClientRect();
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
        # Escape returns focus back to #dataBtn
        page.keyboard.press("Escape")
        check("Escape closes Scout and returns focus back to where it was",
              not page.is_visible("#pcard") and ev("document.activeElement?.id") == "dataBtn",
              ev("document.activeElement?.id"))
        page.keyboard.press("Alt+k")
        # Ask "Enough seed?" on first bed, then "and <second bed>?"
        t1 = ask("Enough seed?")
        check("enough seed answered locally for first planting without AI",
              ev("calls.length") == 0 and (p1["variety"] in t1 or "needs" in t1 or "Yes, enough" in t1), t1)
        t2 = ask(f"and {p2['garden']} {p2['bed']}?")
        subj_after = page.locator('[data-hook="scout-subject"]').inner_text()
        sel_after = ev("LRFApp.state.sel")
        card_title = ev("document.querySelector('.stage > .lrf-card:not(.leaving) [data-hook=\"card-title\"]')?.textContent || ''")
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
    check("speaking and local questions changed nothing in the plan", ev("JSON.stringify(LRFApp.state.plan)") == plan_before)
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
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready")
    page.keyboard.press("Alt+k")
    check("after reload no draft, undone harvest, or prior questions reappear",
          not page.locator('[data-hook="scout-history"]').is_visible() and ev(count) == old)
    page.keyboard.press("Escape")
    check("Scout closes cleanly after reload", not page.is_visible("#pcard"))
    page.close()


with sync_playwright() as pw:
    chromium = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for size in [1440, 390]:
        try:
            run(chromium, size)
        except Exception as ex:
            failed.append([size, str(ex)[:450]])
    chromium.close()
server.shutdown()
check("no unhandled errors", not errors, errors)
print(json.dumps(dict(passed=len(passed), of=len(passed)+len(failed), failed=[s[0] for s in failed], details=failed)))
