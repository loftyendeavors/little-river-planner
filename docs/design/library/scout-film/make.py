import re
s=open('../scout-guide-2/guide.js',encoding='utf8').read()
def r(a,b):
    global s
    assert s.count(a)>=1,a[:90]; s=s.replace(a,b)
def rx(a,b):
    global s
    s,n=re.subn(a,lambda m:b,s,count=1,flags=re.S); assert n==1,a[:80]
r(s.split('\n')[0],"// Scout, the film to share: the same day as scout-guide-2, slower, with the farm beside the phone. draw(t) sets the picture t seconds in. Written by make.py.")
M=dict(l.split(' ',1) for l in open('lines.txt').read().strip().split('\n'))
i=s.index('const S_=[');j=s.index('];\n',i);lines=s[i:j].split('\n')[1:]
sets=[dict(qa=5.2),dict(al=2.45,qa=4.5),dict(al=1.88,qa=6.45),dict(qa=2.45),dict(al=2.4,qa=4.18),dict(al=.92,qa=6.68),dict(al=4.45,qa=5.65),{},dict(qa=.95),dict(qa=1.2),dict(qa=0),dict(qa=3.1),{}]
out=[]
for n,(l,st) in enumerate(zip(lines,sets)):
    d,e=M['m'+str(n+1)].split(' ');l=re.sub(r"d:[\d.]+,e:'\d+'",f"d:{d},e:'{e}'",l,count=1)
    for k,v in st.items(): l=re.sub(rf'\b{k}:[\d.]+',f'{k}:{v}',l,count=1)
    out.append(l)
s=s[:i]+'const S_=[\n'+'\n'.join(out)+s[j:]
Y=['Yes, I did them yesterday.','No, not yet.','Twenty-two pounds.','Yes, that’s right.','Yep, all done.','I’m picking them right now.','Yes, every one of them.','Yes, it’s all in.','Yep, just now.','I’ll do that one later.']
rx(r"const Y_=\[.*?\]\];","const Y_=["+','.join("[%s,'%s','%s']"%(M['y%d'%n].split(' ')[0],w,M['y%d'%n].split(' ')[1]) for n,w in enumerate(Y))+"];")
r("const T0=3.0,","const MI={d:%s,e:'%s'},MO={d:%s,e:'%s'},MI0=1.3,FLY=MI0+MI.d+.1,T0=FLY+3.9,"%tuple(M['m0'].split(' ')+M['m14'].split(' ')))
r("c_+=.5;yt[i]=c_;c_+=Y_[i][0]+.9}","c_+=.55;yt[i]=c_;c_+=Y_[i][0]+.85}")
r("const PA=c_;c_+=4.6;const RE=c_;c_+=.75;","const PA=c_;c_+=6.6;const RE=c_;c_+=.95;")
r("const FI=c_;const END=Math.ceil((c_+3.2)*10)/10","const FI=c_,OUT=c_+1.7,MO0=OUT+1.0;const END=Math.ceil((MO0+MO.d+2.6)*10)/10")
r("const G0=2.25;","const G0=T0-.85;")
rx(r"const J=\[\{.*?\}\];\n","""const J=[{c:'hotw',a:'Nursery, 2 days late',b:'Sow Chameleon kale',s:'3 trays, 198 seeds, for Berry Patch',i:0,o:st_[1]+2.2,w:'Sown yesterday',tk:yE(0)+.45,h:146},{c:'hotw',a:'House B, 2 days late',b:'Pull out the cucumbers',s:'80 plants',i:st_[1]+2.25,o:st_[2]+1.6,h:182},{c:'dk',a:'Cuke Tunnel, by Friday',b:'Pick 20 lb of cucumbers',s:'For a restaurant order',i:st_[2]+1.68,o:st_[4]+2.2,w:'Saved',tk:yE(3)+.45,pick:1,h:232},{c:'dk',a:'House A, 1 of 2',b:'Treat the thrips',s:'Bed 2, by the door',i:st_[4]+2.25,o:st_[5]+.75,w:'Treated',tk:yE(4)+.45,h:146},{dial:1,i:st_[5]+.8,o:st_[6]+4.2,h:432},{c:'dk',a:'Towers, 1 of 2',b:'Pick 265 heads of lettuce',s:'Both tower rows',i:st_[6]+4.25,o:st_[9]+.95,w:'Picked',tk:yE(6)+.45,h:182},{c:'dk',a:'Towers, 2 of 2',b:'Plant out Salanova',s:'294 plants, Tower Row 2',i:st_[9]+1.0,o:st_[10]+.05,w:'Planted',tk:yE(7)+.35,h:146},{c:'dk',a:'Nursery',b:'Sow Salanova',s:'4 sheets, 385 seeds',i:st_[10]+.1,o:st_[11]+.05,w:'Sown',tk:yE(8)+.35,h:146},{c:'dk',a:'Water',b:'Water 7 zones more',s:'45 to 60 min more on Saturday',i:st_[11]+.1,o:st_[12]+.5,look:1,h:206}];
""")
r("Cuke Tunnel. For Wicked Oyster","Cuke Tunnel. By Friday")
r("eo(q(t,j.i,.42))","eq(q(t,j.i,.72))");r("eio(q(t,J[k].i,.42))","eq(q(t,J[k].i,.72))");r("eo(q(t,j.o,left?.26:.2))","eio(q(t,j.o,left?.5:.36))");r("eio(q(t,J[8].o,.4))","eq(q(t,J[8].o,.7))");r("eo(q(t,J[1].o+.1,.42))","eq(q(t,J[1].o+.1,.72))");r("eo(q(t,J[8].o+.05,.42))","eq(q(t,J[8].o+.05,.72))")
r("eio(q(t,G0,.45))","eq(q(t,G0,.8))");r("eio(q(t,PA,.45))","eq(q(t,PA,.8))");r("eio(q(t,RE+.1,.45))","eq(q(t,RE+.1,.8))");r("eio(q(t,FI,.45))","eq(q(t,FI,.8))");r("1-eio(q(t,G0,.4))","1-eq(q(t,G0,.75))");r("eio(q(t,a,.5))","eq(q(t,a,.9))")
r("Math.min(1,q(t,j.i,.05))","Math.min(1,q(t,j.i,.16))")
r("env=(e,t)=>{const x=t*10,i=Math.floor(x),g=k=>+(e[k]||0);return x<0||i>=e.length?0:mix(g(i),g(i+1),x-i)/6};","eq=x=>x<.5?8*x*x*x*x:1-Math.pow(-2*x+2,4)/2,env=(e,t)=>{const g=k=>+(e[k]||0);let n=0,w=0;for(let k=-3;k<=3;k++){const x=t*20+k*.6,i=Math.floor(x),c=Math.exp(-k*k/4);n+=c*(x<0||i>=e.length?0:mix(g(i),g(i+1),x-i));w+=c}return n/w/6};")
r("return[b.left-pr.left+b.width/2,b.top-pr.top+b.height/2]};","return[(b.left-pr.left+b.width/2)/SC,(b.top-pr.top+b.height/2)/SC]};")
r("let PB='A',","const SC=1.195;let PB='A',")
rx(r" // forty minutes of picking\n.*?\n"," st('later',{opacity:0});\n")
rx(r" // what changed, one at a time\n.*$"," side(t,{k,s,u,talk,his,hs,y,v,hv,g,last,dn,lf})}\n")
rx(r"<div id=\"tx\">\$\{CO\.map.*?</div></div>`;","</div>`;")
rx(r"const CO=\[.*?\];\n","")
r("`<div id=\"film\"><div id=\"ph\">","`<div id=\"film\"><div id=\"pane\"><canvas id=\"map\" width=\"1140\" height=\"640\"></canvas><svg id=\"ov\"></svg><div id=\"scene\"></div><div id=\"tag\"></div></div><div id=\"sub\"></div><div id=\"ph\">")
r("<div id=\"later\">40 minutes later</div><i id=\"fg\"></i></div>","<div id=\"later\"></div><i id=\"fg\"></i></div><div id=\"veil\"></div><div id=\"ttl\"></div><div id=\"hero\"><span class=\"crest\">${CREST}</span></div>")
r("say(9);ans(7);say(10);ans(8);say(11)","say(9);ans(7);c_+=.9;say(10);ans(8);c_+=.5;say(11)")
r("o:st_[11]+.05,w:'Sown'","o:st_[11]+1.15,w:'Sown'");r("i:st_[11]+.1,o:st_[12]+.5","i:st_[11]+1.2,o:st_[12]+.5")
open('film.js','w',encoding='utf8').write(s)
