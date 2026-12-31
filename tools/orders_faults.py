"""Each deliberate order defect must fail a test that passes on the original."""
from pathlib import Path
from shutil import copytree
from subprocess import run
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
faults = [
    ("book.mjs", "book.uses.splice(i,1);", "book.uses.pop();"),
    ("book.mjs", "check(i >= 0, 'This is already taken back.', 409);", "if (i < 0) return;"),
    ("quickbooks.mjs", "total > 0 && left >= 0 && left < total", "left >= 0 && left <= total"),
    ("quickbooks.mjs", "found.find(x => String(x.Id) === o.invoice.id)", "found[0]"),
    ("book.mjs", "pool.stock = Math.min(pool.demand,Math.max(0,s.free));", "pool.stock = pool.demand;"),
    ("book.mjs", "approved:0,reservationReason:decisions[i]", "approved:l.requested,reservationReason:decisions[i]"),
    ("book.mjs", "s.byDay?.[o.day]?.stock??0", "n"),
    ("book.mjs", "amounts:row.amounts", "amounts:row.amounts.map(n=>n+1)"),
    ("book.mjs", "row.buyer === order.buyer &&", ""),
    ("book.mjs", "if (order.state === 'reserved') {", "if (order.state === 'declined') {"),
    ("service.mjs", "if (expired(job,now)) {", "if (false) {"),
    ("quickbooks.mjs", "inv.CurrencyRef.value !== 'USD'", "false"),
    ("book.mjs", "o.dispatchedAt = now;", "o.dispatchedAt = undefined;"),
    ("book.mjs", "stock.get(slot(l,o.week))?.free >= 0", "true"),
    ("book.mjs", "o.state === 'final' && !o.dispatchedAt", "!o.dispatchedAt"),
    ("book.mjs", "row.remaining -= n;", "row.remaining -= 0;"),
    ("book.mjs", "if (o.state === 'reserved') s.held += l.approved ?? l.requested;", ""),
    ("book.mjs", "check(q <= ceiling &&", "check(q <= l.requested &&"),
    ("book.mjs", "s.out += l.final;", "s.out += l.requested;"),
    ("quickbooks.mjs", "Qty:l.final/1000", "Qty:l.requested/1000"),
    ("quickbooks.mjs", " + job.requestId;", " + crypto.randomUUID();"),
    ("service.mjs", "onlyIf:etag ? {etagMatches:etag} : new Headers({'if-none-match':'*'})", "onlyIf:undefined"),
    ("service.mjs", "if (await save(env,snapshot,false)) return;", "if (await save(env,snapshot)) return;"),
    ("service.mjs", "if (await save(env,snapshot,false)) {\n      claimed = job;", "if (await save(env,snapshot)) {\n      claimed = job;"),
    ("service.mjs", "if (await save(env,current,false)) return;", "if (await save(env,current)) return;"),
    ("service.mjs", "if (dirty && !await save(env,snap)) {\n      if (n < 3) {\n        snap = await read(env);\n        if (snap.book.revision === base) continue;\n      }", "if (dirty && !await save(env,snap)) {\n      if (false && n < 3) {\n        snap = await read(env);\n        if (snap.book.revision === base) continue;\n      }"),
    ("service.mjs", "queueNotice(book,book.orders[0],'submit',trial(env));\n          if (!await save(env,snap)) {\n            if (n < 3) {\n              snap = await read(env);\n              if (snap.book.revision === base) continue;\n            }", "queueNotice(book,book.orders[0],'submit',trial(env));\n          if (!await save(env,snap)) {\n            if (false && n < 3) {\n              snap = await read(env);\n              if (snap.book.revision === base) continue;\n            }"),
    ("service.mjs", "for (let n = 0; n < 4; n++) {\n    const snapshot = await read(env);", "for (let n = 0; n < 1; n++) {\n    const snapshot = await read(env);"),
    ("js/orders.js", "else error = text;", "else { error = text; data = null; }"),
    ("book.mjs", "o.buyer === sheet.restaurant.id && o.season", "o.season"),
    ("book.mjs", "check(o.state !== 'final', 'This order is packed. It can no longer be taken back.',409);", "o.state = 'declined';"),
    ("book.mjs", "check(others + same.reduce((n,x) => n + x.requested,0) <= cap,", "check(true,"),
    ("book.mjs", "check(others + same.reduce((n,x) => n + x.requested,0) <= cap,", "check(others + same.reduce((n,x) => n + (x.approved ?? x.requested),0) <= cap,"),
    ("book.mjs", "check(others + same.reduce((n,x) => n + x.requested,0) <= cap,", "check(others + same.reduce((n,x) => n + x.requested,0) < cap,"),
    ("book.mjs", "({ approved, share, sku, reservationReason, declineReason, ...asked }) => asked", "({ reservationReason, declineReason, ...asked }) => asked"),
    ("book.mjs", "    delete o.planned;\n", ""),
    ("notifications.mjs", "if (waiting) book.outbox = queue.filter(j=>j!==waiting);", "if (false) book.outbox = queue;"),
    ("notifications.mjs", "    else told = true;\n", ""),
    ("notifications.mjs", "order.notices = (order.notices || []).filter(k=>!['reserve','decline','change','reopen'].includes(k));", ""),
    ("notifications.mjs", "(order.reopened ? '-'+order.reopened : '')", "''"),
    ("notifications.mjs", "(kind==='change' ? '-c'+order.changed : '')", "''"),
    ("service.mjs", "!o?.invoice?.target?.startsWith('sandbox/') ||", ""),
    ("service.mjs", "j.state !== 'pending' || !j.id.startsWith(o.key+'-')", "true"),
    ("notifications.mjs", "|| relaySpent(env,snap.book,now)", ""),
    ("notifications.mjs", "return sent?.ok === true ? 'accepted' : 'check';", "return 'pending';"),
    ("lrf-plan-sync.js", "['approve','reserve','reopen','offers','change']", "['approve','reserve','offers','change']"),
    ("connection.mjs", "ask.state !== state", "false"),
    ("connection.mjs", "ask.until < now", "false"),
    ("connection.mjs", "  delete data.pending;\n", ""),
    ("connection.mjs", "if (!where || !data.confirmed) return base;", "if (!where) return base;"),
    ("connection.mjs", "data.mode === k.mode ?", "true ?"),
    ("connection.mjs", "...(same ? next.data : {})", "...next.data"),
    ("connection.mjs", "need(k.mode === 'sandbox',", "need(true,"),
    ("connection.mjs", "    await env.BOOK.delete(tokenFile(ctx,where));\n", ""),
    ("book.mjs", "c.unit ? c.kind || 'veg' : 'micro'", "c.kind || 'veg'"),
    ("quickbooks.mjs", "{SalesTermRef:{value:bill.term}}", "{}"),
    ("service.mjs", "if (!sameRecipients(input.to,emails))", "if (false)"),
    ("service.mjs", "if (job.mail && !(", "if (false && !("),
    ("service.mjs", "  await write(env,snap);\n  const outcome = await mailInvoice(env,job,emails,send);", "  const outcome = await mailInvoice(env,job,emails,send);"),
    ("quickbooks.mjs", "res && res.status < 500 && res.status !== 408 ? { state:'failed'", "true ? { state:'failed'"),
    ("connection.mjs", "const fallback = k.mode === 'sandbox' ? items.find(i => i.type === 'Service')?.id || '' : '';", "const fallback = items.find(i => i.type === 'Service')?.id || '';"),
    ("service.mjs", "if (target(env).startsWith('sandbox/')) throw", "if (false) throw"),
    ("service.mjs", "if (!contact?.checked) throw", "if (!emails.length) throw"),
    ("connection.mjs", "...(real && c?.checked ? {emails", "...(c?.checked ? {emails"),
    ("connection.mjs", "...(real && c?.checked ? {emails", "...(real && c ? {emails"),
    ("connection.mjs", "if (env.QBO_MAP || k?.mode !== 'production') return;", "if (env.QBO_MAP || !k) return;"),
    ("connection.mjs", "(replace || !lines.length)", "true"),
    ("connection.mjs", "(replace || !emails.length)", "true"),
    ("connection.mjs", "|| certain(names,free);", "|| likely(names,free);"),
    ("connection.mjs", "  await keepContacts(env);\n", ""),
    ("connection.mjs", "await matchBooks(env,kitchens,send);", "await matchBooks(env,kitchens.slice(0,20),send);"),
    ("service.mjs", "await findStandin(raw,send).catch(()=>{});", "null;"),
    ("billing.mjs", "checked:input.ok === true ? today : ''", "checked:input.ok === true ? today : contactOf(data,b.id)?.checked || ''"),
    ("billing.mjs", "input.revision === data.revision", "true"),
    ("billing.mjs", "need(!input.ok || emails.length && address,", "need(true,"),
    ("quickbooks.mjs", "...(bill.address ? {BillAddr:{...bill.address}} : {}),", ""),
    ("js/cheflinks.js", "return Math.max(0, Math.min(weekly[i], roundDown(share, unit)));", "return weekly[i];"),
    ("js/cheflinks.js", "return Math.max(0, Math.min(weekly[i], roundDown(share, unit)));", "const vn = Math.max(0, Math.min(weekly[i], roundDown(share, unit))); return vn >= min ? vn : 0;"),
    ("js/cheflinks.js", "if (row.thing || customerPrice(buyer, row.cropId, row.unit) > 0) return 0;", "if (row.thing) return 0;"),
    ("js/chefsnap.js", "item.weekly = Array.from({ length: weeks },", "if (false) item.weekly = Array.from({ length: weeks },"),
    ("js/chefsnap.js", "if (Number.isFinite(vp) && vp > 0) item.price = vp;", ""),
    ("lrf-plan-sync.js", "        item.weekly = v.weekly;\n", ""),
    ("lrf-plan-sync.js", ", ...(s.farm.phone && { phone: s.farm.phone })", ""),
    ("lrf-plan-sync.js", " && /^\\d{10}$/.test(s.farm.phone)", ""),
    ("lrf-plan-sync.js", "      if (v.price !== undefined) item.price = price(v.price);\n", ""),
    ("book.mjs", "const hasWeekly = v.weekly != null;", "const hasWeekly = false;"),
    ("book.mjs", "const vMin = hasWeekly && vCap > 0 ? Math.min(min, vCap) : min;", "const vMin = min;"),
    ("book.mjs", "const hasPrice = v.price != null;", "const hasPrice = false;"),
    ("book.mjs", "const limit = v ? Math.min(row.remaining, v.remaining) : row.remaining;", "const limit = v ? v.remaining : row.remaining;"),
    ("book.mjs", "(!v || claimed(book,o.buyer,l,o.week,l.variant) - (removedV.get(slot(l,o.week)+'|'+l.variant)||0) <= v.cap)", "true"),
    ("book.mjs", "(v ? v.cents : c.cents) === l.cents", "c.cents === l.cents"),
    ("book.mjs", "check(othersV + sameV.reduce((n,x) => n + x.requested,0) <= vCap,", "check(true,"),
    ("book.mjs", "check(now < closes(rule,day),", "check(true,"),
    ("book.mjs", "check(rule.days.includes(weekday(day)),", "check(true,"),
    ("book.mjs", "check(picked,", "check(true,"),
    ("book.mjs", "check(now < instant(day,picked.from),", "check(true,"),
    ("book.mjs", "return Math.min(instant(before,rule.by),", "return Math.min(instant(date,rule.by) - rule.before * dayMs,"),
    ("book.mjs", "...(time === undefined ? [] : [[time?.from,time?.to]])", ""),
    ("book.mjs", "check(input.revision === book.revision, 'Orders changed. Refresh before saving", "check(true, 'Orders changed. Refresh before saving"),
    ("book.mjs", "} else check(time === undefined,", "} else check(true,"),
    ("book.mjs", "check(o.state === 'reserved', 'Only an approved", "check(true, 'Only an approved"),
    ("book.mjs", "check(lines.some(l => l.approved), 'Cancel", "check(true, 'Cancel"),
    ("book.mjs", "(v || row).cents === item.cents, 'The offer changed. Refresh and check the crop", "true, 'The offer changed. Refresh and check the crop"),
    ("book.mjs", "check(n - (had.get(id) || 0) <= Math.max(0,before.get(id)?.free ?? 0),", "check(true,"),
    ("book.mjs", "Math.max(0,before.get(id)?.free ?? 0), 'There is", "Math.max(0,before.get(id)?.picked ?? 0), 'There is"),
    ("book.mjs", "  else o.asked = asked;\n", ""),
    ("book.mjs", "const asked = o.asked || {day", "const asked = {day"),
    ("book.mjs", "      if (time) o.time = time;\n      else delete o.time;\n", ""),
    ("book.mjs", "|| line.added ? 0 :\n  Math.min(line.requested,line.share ?? line.requested,line.final ?? line.approved ?? line.requested)", "? 0 :\n  line.final ?? line.approved ?? line.requested"),
    ("book.mjs", "(o.asked || o).week === week", "o.week === week"),
    ("book.mjs", "Object.assign(o,{lines,day,week});", "Object.assign(o,{lines,day});"),
    ("book.mjs", "    o.lines = o.lines.filter(l => !l.added);\n", ""),
    ("notifications.mjs", "if (waiting) book.outbox = book.outbox.filter(j=>j.id!==noticeId(order,waiting));", "if (false) book.outbox = [];"),
    ("lrf-plan-sync.js", "'reopen','offers','change']", "'reopen','offers']"),
    ("lrf-plan-sync.js", "if (choices.length !== 1 && optional) break;", ""),
    ("book.mjs", "check(!raised.size || sheet && !sheet.planning,", "check(true,"),
    ("book.mjs", "check(!raised.size || sheet && !sheet.planning,", "check(!raised.size || sheet,"),
    ("book.mjs", "check(!raised.size || sheet && !sheet.planning,", "check(sheet && !sheet.planning,"),
    ("book.mjs", "check(offer || !claimed(", "check(true || !claimed("),
    ("book.mjs", "check(offer || !claimed(", "check(offer || claimed("),
    ("book.mjs", "book.orders.filter(x => x !== o)", "book.orders"),
    ("book.mjs", "(offer ? offer.remaining : Infinity)", "0"),
    ("book.mjs", "(offer ? offer.remaining : Infinity)", "(offer ? offer.remaining : 0)"),
    ("book.mjs", "(offer ? offer.remaining : Infinity)", "Infinity"),
    ("book.mjs", "l.variant ? row?.varieties.find(v => v.id === l.variant) : row", "row"),
    ("book.mjs", "check(!sheet || sheet.restaurant.id === o.buyer && seasonOf(sheet) === o.season,", "check(true,"),
    ("lrf-plan-sync.js", "if (optional && (!obj ||", "if (false && (!obj ||"),
    ("book.mjs", "Math.min(line.requested,line.share ?? line.requested,", "Math.min(line.requested,"),
    ("book.mjs", "({ approved, share, sku, res", "({ approved, sku, res"),
    # No day on read as any day on an order; and days with no time to choose.
    ("book.mjs", "check(rule.days.includes(weekday(day)),", "check(!rule.days.length || rule.days.includes(weekday(day)),"),
    ("book.mjs", "(times.length || !days.length)", "true"),
    # A renewal refused because another came first.
    ("quickbooks.mjs", "const token = res.ok && await keep(", "if (!res.ok) return null;\n  const token = await keep("),
    # Each crop's own item in QuickBooks: made once, under the general item's account, and never over a name in use.
    ("items.mjs", "same ? last.req : crypto.randomUUID()", "crypto.randomUUID()"),
    ("items.mjs", "raw.replace(/[:\\s]+/g,' ')", "raw.replace(/\\s+/g,' ')"),
    ("items.mjs", "if (used.has(low(full))) {", "if (false) {"),
    ("items.mjs", "if (data.made[sku]) continue;", ""),
    ("items.mjs", "if (!active.has(m.id)) delete made[sku];", "if (false) delete made[sku];"),
    ("items.mjs", "if (!isKey(i.Sku) || made[i.Sku]) continue;", "continue;"),
    ("items.mjs", "'ExpenseAccountRef','Taxable',", ""),
    ("items.mjs", "need(input.company === data.company,", "need(true,"),
    ("items.mjs", "need(!names[sku] || names[sku] === base,", "need(true,"),
    ("items.mjs", "need(input.now === item.Name,", "need(true,"),
    ("items.mjs", "{...item,Name:made.name}", "{Id:item.Id,SyncToken:item.SyncToken,Name:made.name}"),
    ("items.mjs", "      stopped = done.reason;\n      break;", "      stopped = done.reason;"),
    ("items.mjs", "next.data.made = {...next.data.made,...made};", ""),
    ("items.mjs", "Object.values(data.made).some(m=>m.id === input.id)", "false"),
    ("items.mjs", "if (last && !same &&", "if (false &&"),
    ("items.mjs", "name:names[i.Sku] ? printed(i.Sku,names[i.Sku]) : trying", "name:trying"),
    ("items.mjs", "need(data.mode === 'sandbox',", "need(true,"),
    ("service.mjs", "await freshItems(raw,send).catch(()=>{});", "null;"),
    # A chef's link let through to the setting.
    ("service.mjs", "} else if (input.action !== 'menu') throw", "} else if (input.action === 'delivery-save') { saveDelivery(book,input); await save(env,snap); }\n      else if (input.action !== 'menu') throw"),
]

def test(folder):
    return run(["node", "--test", "tools/orders_test.mjs"], cwd=folder,
               text=True, capture_output=True, timeout=45)

if test(root).returncode:
    raise SystemExit("Original failed. Run node --test tools/orders_test.mjs first.")
with TemporaryDirectory() as temp:
    scratch = Path(temp)
    for directory in ["tools", "js", "worker"]:
        copytree(root / directory, scratch / directory, ignore=lambda d, names: [
            n for n in names if n not in ["fake_r2.mjs", "orders_test.mjs", "orders.js",
                "sales.js", "cheflinks.js", "planshape.js", "chefsnap.js", "engine.js", "forecast.js", "sowing.js", "library.js", "towers.js", "net.js", "features.js", "merge.js",
                "orders", "lrf-plan-sync.js", "book.mjs", "billing.mjs", "quickbooks.mjs", "connection.mjs", "items.mjs", "service.mjs", "notifications.mjs"]])
    farm_data = scratch / "tests" / "farm" / "data"
    farm_data.mkdir(parents=True)
    (farm_data / "backup-plan.json").write_bytes((root / "tests" / "farm" / "data" / "backup-plan.json").read_bytes())
    if test(scratch).returncode:
        raise SystemExit("Test fixture incomplete")
    for name, old, new in faults:
        file = scratch / name if "/" in name else scratch / "worker" / name if name.startswith("lrf-") else scratch / "worker" / "orders" / name
        source = file.read_text()
        assert source.count(old) == 1, old
        file.write_text(source.replace(old, new))
        result = test(scratch)
        file.write_text(source)
        if not result.returncode or "AssertionError" not in result.stdout:
            raise SystemExit("Check the fault: " + old)
        print("caught", old)
