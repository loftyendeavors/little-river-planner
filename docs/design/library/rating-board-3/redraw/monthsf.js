// uses forecast
document.body.innerHTML=`<div class="sheet" style="--w:1480px;padding:0;background:none"><div class="lp" style="height:640px;overflow:hidden">${head}${ins}<div class="sheetw">${bar}${yr}${wkh}${tab(cellA,14)}</div></div></div>`;
const S=document.querySelector('.sheetw'),b0=S.getBoundingClientRect(),sp=[...S.querySelectorAll('.wkh>span')].slice(2),y0=S.querySelector('.yr').getBoundingClientRect().top-b0.top;
const st=[];WKS.forEach((w,i)=>{const m=w.split(' ')[0];if(!st.length||st[st.length-1][0]!=m)st.push([m,i])});
st.forEach((m,i)=>{if(!(i%2))return;const a=sp[m[1]].getBoundingClientRect(),z=sp[(st[i+1]||[0,38])[1]-1].getBoundingClientRect(),d=document.createElement('div');d.className='mb';d.style.cssText=`left:${a.left-b0.left}px;width:${z.right-a.left}px;top:${y0}px`;S.prepend(d)});
