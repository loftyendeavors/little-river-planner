from lib import *
import json,subprocess,uuid
T="/home/claude/a-print/tests";DAY,WEEK="2027-07-30","2027-07-26";NOW=1816948800000
import datetime
NOW=int(datetime.datetime(2027,7,30,10,0,tzinfo=datetime.timezone.utc).timestamp()*1000)
V=lambda *a:[{"id":i,"name":n,"photo":"","weeks":[0]} for i,n in a]
CROPS=[("lettuce_head","Lettuce","head",2.75,120,V(("jr","Juniper Rose"),("wt","Willow Tide"))),
("carrot","Carrots","bunch",4,60,[]),("kale","Kale","bunch",3,40,V(("wb","Willow Brook"))),
("tomato_cherry","Cherry tomatoes","lb",6,40,V(("gs","Gable Star"),("pb","Pewter Bell"))),
("tomato","Tomatoes","lb",4,60,V(("pp","Pewter Pearl"),("fp","Fallow Pearl"))),
("cucumber","Cucumbers","lb",2.5,60,[]),("basil","Basil","lb",12,8,V(("om","Orchard Moon"),("md","Marsh Drift"))),
("eggplant_asian","Asian eggplant","lb",3.5,30,[]),("parsley","Parsley","bunch",2.5,30,[]),("zinnia","Zinnias","stem",.6,200,V(("cl","Cinder Lace"),("qr","Quill Rose")))]
BY={c[0]:c for c in CROPS};K={"guest":"Guest Kitchen","harbor":"Harbor Café","dune":"Dune House"}
def sheet(i):return {"v":1,"updated":DAY,"farm":{"name":"Example Farm"},"restaurant":{"id":i,"name":K[i]},"mondays":[WEEK],"trays":{"mixes":[]},"crops":[{"id":a,"kind":"veg","name":n,"unit":u,"min":.5 if u=="lb" else 1,"price":p,"weekly":[cap],"photo":"","varieties":v} for a,n,u,p,cap,v in CROPS]}
node=subprocess.Popen(["node",T+"/orders_service.mjs"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def ask(**l):
    node.stdin.write(json.dumps({"now":NOW,**l})+"\n");node.stdin.flush();return json.loads(node.stdout.readline())
ask(setup={k:sheet(k) for k in K})
def order(k,*lines,note=""):
    got=ask(path="/kitchen",kitchen=k,input={"action":"submit","id":str(uuid.uuid4()),"day":DAY,"note":note,"items":[{"row":r,"variant":v,"unit":BY[r][2],"amount":round(n*1000),"cents":round(BY[r][3]*100)} for r,v,n in lines]});print(k,str(got)[:200])
order("guest",("lettuce_head","jr",40),("lettuce_head","wt",20),("tomato_cherry","gs",8),("tomato_cherry","pb",4),("cucumber","",12),("basil","om",2),("carrot","",16),("zinnia","cl",60),note="Back door, please")
order("harbor",("lettuce_head","jr",24),("tomato","pp",15),("tomato","fp",10),("kale","wb",12),("cucumber","",6),("basil","md",1),("parsley","",10),("eggplant_asian","",8))
order("dune",("tomato_cherry","gs",6),("tomato","pp",10),("carrot","",12),("kale","wb",8),("eggplant_asian","",5),("zinnia","qr",40),("lettuce_head","",18),note="Before 11 am")
JOIN="""()=>{const A=LRFApp,base=location.origin+'/';const w={chefOrigin:()=>base,ordersEnabled:()=>true,chefBase:()=>'plan-1',run:async()=>{}};A.linkService=()=>({base,key:'made-up'});A.sync=()=>w;A.emit('sync');LRFOrders.open(A)}"""
with sync_playwright() as p:
    b,g=app(p,"2027-07-30T06:00:00",1500)
    hv=[None];last=[None]
    def h(route):
        body=json.loads(route.request.post_data);hv[0]=body["harvest"];got=ask(path="/farm",input=body["input"],harvest=body["harvest"]);last[0]=got
        route.fulfill(status=got.get("status",200) if "error" in got else 200,content_type="application/json",body=json.dumps(got))
    g.route("**/orders",h);g.evaluate(JOIN);g.wait_for_selector(".fo-tabs")
    for i in range(3):
        g.wait_for_timeout(500);o=g.locator('.fo [data-go="reserve"]');print('reserve',o.count(),o.first.is_enabled() if o.count() else '')
        if not o.count():
            n=g.locator('.fo-say [data-go=choose]')
            if n.count(): n.first.click();g.wait_for_timeout(300);o=g.locator('.fo [data-go="reserve"]')
        o.first.click();g.wait_for_timeout(600)
        n=g.locator('.fo-say [data-go=choose]')
        if n.count(): n.first.click();g.wait_for_timeout(300)
    v=ask(path="/farm",input={"action":"list"},harvest=hv[0]);print([(o['name'],o['state']) for o in v['orders']])
    s=g.evaluate("v=>LRFOrders.harvestSheet(v,'2027-07-30')",v)
    beds=g.evaluate("""()=>{const e=LRFApp.state.engine,d=LRFEngine.s2d('2027-07-30'),o=[];for(const p of LRFApp.state.plan.plantings){const r=e.calc(p);if(!r||!r.b||!(r.harvestDays>0)||!e.pickingOn(p,r,d))continue;const g=e.gardenOf(r.b)||{};o.push({crop:p.cropId,variety:r.c.vname,garden:g.name,order:+g.order||0,bed:r.b.bed})}return o}""")
    json.dump({"sheet":s,"beds":beds,"orders":v['orders']},open('orders.json','w'),indent=1)
    g.evaluate("window.print=()=>{};const st=window.setTimeout.bind(window);window.setTimeout=(f,t,...a)=>t===1500?0:st(f,t||0,...a);0")
    g.locator('.fo [data-go="sheet"]').first.click();g.wait_for_timeout(500);g.screenshot(path='before/orders-screen.png')
    g.locator('.fo [data-go="print"]').first.click();g.wait_for_timeout(200)
    g.pdf(path="before/5-harvest-sheet.pdf",prefer_css_page_size=True,format="Letter")
    for r in s['rows']:print(r['name'],r['unit'],r['total'],r['need'],r['cells'])
    b.close()
node.kill()
