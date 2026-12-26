export PAGE="file:///tmp/shop-bed/m/${1:-The Map - press it.html}"; T=${2:-n}
HS="document.querySelector('.sw').style.display='none'"
flock /tmp/chrome.lock python3 m/app/shot.py shots/$T-l1.png 1707 842 2 "$HS||LAP.garden(2)||1||LAP.bed('b21')||1" shots/$T-l2.png 1707 842 2 "$HS||LAP.garden(2)||1||LAP.bed('b26')||1" shots/$T-p1.png 390 844 2 "#phone||$HS||PHO.garden(2)||PHO.bed('b21')||1" shots/$T-p2.png 390 844 2 "#phone||$HS||PHO.garden(2)||PHO.bed('b21')||PHO.arrange('b21');PHO.ln.i=1;PHO.dripTo(PHO.ln.at[1]+4)||1" 2>&1 | grep -E "ERR|CON|FAIL|png"
