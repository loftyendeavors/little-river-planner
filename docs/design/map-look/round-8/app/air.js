// The light on the ground (round 8): one wide soft light, that lies over the middle of the farm and goes where the work is. Open a garden and it draws together behind it; close it and it lies wide again. It moves by place, size and opacity alone, and never while the hand only points.
class Air{
 constructor(V){this.V=V;this.e=frag('<div class="air"><div></div></div>');V.lnd.after(this.e);const[x,y,w,h]=SBOX,i=this.i=this.e.firstChild;this.e.style.cssText=`left:${x}px;top:${y}px;width:${w}px;height:${h}px`;this.lit(V.key);
  this.sp=new Sp({x:0,y:0,k:1,o:1},[[i,v=>({transform:`translate3d(${r3(v.x)}px,${r3(v.y)}px,0) scale(${r5(v.k)})`,opacity:r3(cl(v.o))})]])}
 // the picture of the light, for a ground that has one
 lit(key){const on=GROUNDS[landKey(key).g].light;this.e.style.display=on?'':'none';if(on&&!this.i.firstChild)ST.ask('shine'+this.V.id,{t:'shine',key},4,b=>{const c=fill(document.createElement('canvas'),b);c.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%';this.i.append(c)})}
 come(){this.i.animate([{opacity:0,transform:'scale(.55)'},{opacity:1,transform:'none'}],{duration:900*SLOW,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'})}
 // q: the box, in the ground's own measure, the light is to lie behind; none: over the farm
 lean(q){const[x,y,w,h]=SBOX;this.sp.go(q?{x:q[0]+q[2]/2-x-w/2,y:q[1]+q[3]/2-y-h/2,k:cl(Math.max(q[2]*1.9/w,q[3]*1.9/h),.62,1.15),o:1}:{x:0,y:0,k:1,o:1},{d:q?.8:1})}
}
