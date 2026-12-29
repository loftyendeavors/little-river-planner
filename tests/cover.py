"""Runs one browser check and writes down which of the planner's own functions and style rules it used.

    LRF_COVER=<folder> sh tests/b.sh <check> …       b.sh starts each check through this file (the environment names the folder)
    node tests/touches.mjs <folder> <kit>            writes tests/touches.json from what the folder holds

tests/pick.mjs reads tests/touches.json to run, for a pull request, the checks its change can affect. The check itself is not
changed: this only listens to its pages through the browser's own tools, and what cannot be heard is left out.
"""
import atexit, inspect, json, os, re, runpy, sys

OUT = os.environ['LRF_COVER']
scripts, rules, heard = {}, {}, {}


async def got(answer):
    """A check may use the browser's driver with or without "await": one answer for both."""
    return await answer if inspect.isawaitable(answer) else answer


def at_once(work):
    """Runs one of the functions below for a check that awaits nothing."""
    try:
        work.send(None)
    except StopIteration:
        pass


async def listen(page):
    if page in heard:
        return
    try:
        cdp, sheets = await got(page.context.new_cdp_session(page)), {}
        cdp.on('CSS.styleSheetAdded', lambda e: sheets.__setitem__(e['header']['styleSheetId'], e['header'].get('sourceURL', '')))
        await got(cdp.send('Profiler.enable'))
        await got(cdp.send('Profiler.startPreciseCoverage', {'callCount': False, 'detailed': False}))
        for start in ('DOM.enable', 'CSS.enable', 'CSS.startRuleUsageTracking'):
            await got(cdp.send(start))
        heard[page] = cdp, sheets
    except Exception:
        pass


async def take(page):
    if page not in heard:
        return
    cdp, sheets = heard[page]
    try:
        for script in (await got(cdp.send('Profiler.takePreciseCoverage')))['result']:
            file = re.search(r'/(js/[\w.-]+\.js)(?:\?|$)', script['url'])
            if file:
                ran = scripts.setdefault(file.group(1), set())
                ran.update(f"{f['functionName']}@{f['ranges'][0]['startOffset']}" for f in script['functions'] if f['ranges'][0]['count'])
        for rule in (await got(cdp.send('CSS.takeCoverageDelta')))['coverage']:
            file = re.search(r'/(css/[\w.-]+\.css)(?:\?|$)', sheets.get(rule['styleSheetId'], ''))
            if file and rule['used']:
                rules.setdefault(file.group(1), set()).add(int(rule['startOffset']))
    except Exception:
        pass


async def take_all(context):
    for page in context.pages:
        await take(page)


async def take_heard(driver):
    for page in list(heard):
        await take(page)


async def take_each(browser):
    for context in browser.contexts:
        await take_all(context)


def around(cls, name, before=None, after=None):
    was = getattr(cls, name)

    async def later(self, *args, **more):
        if before:
            await before(self)
        made = await was(self, *args, **more)
        if after:
            await after(made)
        return made

    def now(self, *args, **more):
        if before:
            at_once(before(self))
        made = was(self, *args, **more)
        if after:
            at_once(after(made))
        return made
    setattr(cls, name, later if inspect.iscoroutinefunction(was) else now)


def write():
    if scripts:
        name = f"{os.path.basename(sys.argv[0]).removesuffix('.py')}.{os.getpid()}.json"
        with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
            json.dump({'js': {k: sorted(v) for k, v in scripts.items()}, 'css': {k: sorted(v) for k, v in rules.items()}}, f)


def main():
    import playwright.async_api, playwright.sync_api  # noqa: E401, F401 (loads the classes below)
    for kind in ('sync', 'async'):
        made = sys.modules[f'playwright.{kind}_api._generated']

        async def opened(context, at_once=at_once if kind == 'sync' else None):
            for page in context.pages:
                await listen(page)
            context.on('page', (lambda page: at_once(listen(page))) if at_once else listen)
        around(made.BrowserContext, 'new_page', after=listen)
        around(made.Browser, 'new_page', after=listen)
        for leaving in ('goto', 'reload', 'close'):
            around(made.Page, leaving, before=take)
        around(made.BrowserContext, 'close', before=take_all)
        around(made.Browser, 'close', before=take_each)
        around(made.BrowserType, 'launch_persistent_context', after=opened)
        # a check that closes nothing ends with its driver
        driver = sys.modules[f'playwright.{kind}_api._context_manager'].PlaywrightContextManager
        around(driver, '__exit__' if kind == 'sync' else '__aexit__', before=take_heard)
    stop = os._exit

    def leave(code):   # most checks end this way, past every "at exit"
        for page in list(heard):
            at_once(take(page))
        write()
        stop(code)
    os._exit = leave
    atexit.register(write)
    sys.argv = sys.argv[1:]
    sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
    runpy.run_path(sys.argv[0], run_name='__main__')


main()
