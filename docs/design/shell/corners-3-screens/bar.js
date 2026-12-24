// The one bar at three widths. Under 1400 the year goes; from 2400 Find stands open.
const barAt=(h,w)=>{if(w<1400)return h.replace(/ ?<small>2027<\/small>/,'');
 if(w>2400)return h.replace(/<span class="ac">(<svg[\s\S]*?<\/svg>)Find<\/span>/,'<span class="ac" style="width:460px;height:40px;border-radius:12px;background:#f1f4f2;color:#52645a;padding:0 14px;margin-right:8px">$1Find a crop, bed or page</span>');return h};
const shot=(id,h)=>`<div class="shot" id="${id}" style="display:inline-block;margin:0 0 40px">${h}</div><br>`;
