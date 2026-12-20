"""Round 23 patch: a leak on the Water map (Water, PhoneWater, TheMap). A red marker on House A bed 3, middle, that pulses
while the leak is Likely (a soft ring grows and fades every 2 s), stays solid under reduce motion, draws no line, and opens the
leak card in the map's corner when pointed at or pressed. Usage: mappatch.py BOARD.dc.html [state]"""
import sys
MARK = r'''
<style id="r23leak">
.lkm{position:absolute;transform:translate(-50%,-50%);z-index:7;width:24px;height:24px;border-radius:50%;border:0;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center;background:#d92d20;box-shadow:0 0 0 2.5px #fff,0 2px 6px rgba(19,36,28,.45)}
.lkm.possible{background:#fff;box-shadow:inset 0 0 0 2.5px #d92d20,0 0 0 2px #fff,0 2px 6px rgba(19,36,28,.35)}
.lkm.found{border-radius:7px}
.lkm svg{width:12px;height:14px;display:block}
.lkm.likely::before{content:"";position:absolute;inset:-2px;border-radius:50%;background:#d92d20;opacity:.5;animation:lkp 2s ease-out infinite;z-index:-1}
@keyframes lkp{0%{transform:scale(1);opacity:.55}80%{transform:scale(2.6);opacity:0}100%{transform:scale(2.6);opacity:0}}
@media (prefers-reduced-motion:reduce){.lkm.likely::before{animation:none;opacity:0}}
.lkc{position:absolute;right:10px;top:10px;width:250px;z-index:9;background:#fff;border-radius:16px;padding:12px 14px;box-shadow:0 1px 2px rgba(19,36,28,.05),0 10px 30px rgba(19,36,28,.18);font-family:'Instrument Sans',system-ui,sans-serif;color:#13241c;display:none}
.lkc.on{display:block}
.lkleg{display:flex;align-items:center;gap:6px}
.lkleg i{width:12px;height:12px;border-radius:50%;background:#d92d20;box-shadow:0 0 0 1.5px #fff,0 0 0 2.5px rgba(217,45,32,.35)}
</style>
<script>
(function(){
 const STATE = '%STATE%';
 const DROP = '<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M6 0.6C6 0.6 1 6.4 1 9.2A5 5 0 0 0 11 9.2C11 6.4 6 0.6 6 0.6Z" fill="COL"/></svg>';
 const WORD = {possible: 'Possible leak', likely: 'Likely leak', found: 'Leak found'}[STATE];
 const LINE = {possible: 'Tank A drew 128% of what its minutes allow. One sign past its line.',
  likely: 'Tank A drew 141% of what its minutes allow, and bed 3\u2019s meter rose 12 points overnight with no run.',
  found: 'Tape split, bed 3 middle. Found on the walk Monday 8:40 am.'}[STATE];
 const ACT = {possible: 'Watch it on the next fill', likely: 'Check it on the walk', found: 'Mend it: on To do'}[STATE];
 function add(){
  document.querySelectorAll('button[aria-label^="House A"]').forEach(b => {
   const box = b.parentElement; if (!box || box.querySelector('.lkm')) return;
   const m = document.createElement('button'); m.className = 'lkm ' + STATE; m.setAttribute('aria-label', WORD + ', House A full size, bed 3 middle');
   m.style.left = '76.6%'; m.style.top = '78.5%'; m.innerHTML = DROP.replace('COL', STATE === 'possible' ? '#d92d20' : '#fff');
   const c = document.createElement('div'); c.className = 'lkc';
   c.innerHTML = '<div style="font-size:11px;line-height:14px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#66756d">House A full size \u00b7 bed 3, middle</div>'
    + '<b style="display:block;font-size:20px;line-height:25px;margin-top:2px;color:#b42318">' + WORD + '</b>'
    + '<div style="font-size:13px;line-height:18px;margin-top:4px;color:#36453d">' + LINE + '</div>'
    + '<div style="margin-top:8px;font-size:12px;font-weight:700">' + ACT + ' \u203a</div>';
   const on = () => c.classList.add('on'), off = () => c.classList.remove('on');
   m.addEventListener('mouseenter', on); m.addEventListener('mouseleave', off); m.addEventListener('click', e => { e.stopPropagation(); c.classList.toggle('on'); });
   box.appendChild(m); box.appendChild(c);
  });
  document.querySelectorAll('span').forEach(s => {
   if (s.textContent.trim() !== 'Point at anything for its card.' || s.parentElement.querySelector('.lkleg')) return;
   const l = document.createElement('span'); l.className = 'lkleg'; l.innerHTML = '<i></i>Leak' + (STATE === 'likely' ? ', pulses while likely' : '');
   s.parentElement.insertBefore(l, s.previousElementSibling || s);
  });
 }
 new MutationObserver(add).observe(document.documentElement, {childList: true, subtree: true});
 window.addEventListener('load', () => setTimeout(add, 300));
})();
</script>
'''


def patch(path, state='likely'):
    s = open(path).read()
    if 'id="r23leak"' in s:
        s = s[:s.find('\n<style id="r23leak">')] + s[s.find('</script>', s.find('id="r23leak"')) + 10:]
    s = s.replace('</body>', MARK.replace('%STATE%', state) + '</body>', 1)
    open(path, 'w').write(s)


if __name__ == '__main__':
    patch(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'likely')
