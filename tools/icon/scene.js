function icon(N,part){const cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d'),and=part!=='full',k=N/1024,old=C;
 // android layers are cropped to the middle two thirds, so the same scene is drawn at .72 round the middle
 g.setTransform(k,0,0,k,0,0);if(and){g.translate(512,512);g.scale(.72,.72);g.translate(-512,-512)}
 const px=356,py=626,dir=-Math.PI/4,E=700;
 if(part!=='fg'){
  g.fillStyle='#0d1512';g.fillRect(-E,-E,1024+2*E,1024+2*E);
  const floor=(a,b)=>{for(let i=-5;i<12;i++)for(let j=-5;j<12;j++){g.fillStyle=(i+j)&1?a:b;g.fillRect(i*171,j*171,171,171)}};
  floor('#14201b','#111b17');
  // the light: wide beam, warm
  g.save();g.beginPath();g.moveTo(px,py);g.arc(px,py,1500,dir-.44,dir+.44);g.closePath();g.clip();floor('#f0b65a','#e3a549');
  let q=g.createRadialGradient(px,py,60,px,py,980);q.addColorStop(0,'rgba(255,246,214,.85)');q.addColorStop(.45,'rgba(255,205,110,.25)');q.addColorStop(1,'rgba(120,48,14,.45)');g.fillStyle=q;g.fillRect(-E,-E,3000,3000);g.restore();
  // round light at the feet
  q=g.createRadialGradient(px,py,40,px,py,400);q.addColorStop(0,'rgba(255,205,120,.5)');q.addColorStop(1,'rgba(255,205,120,0)');g.fillStyle=q;g.fillRect(-E,-E,3000,3000);
  // the corner: a wall block upper left that hides whoever stands behind it
  const wx=410,wy=250;g.fillStyle='rgba(0,0,0,.45)';g.fillRect(-E,-E,wx+E+26,wy+E+34);
  g.fillStyle='#2c4138';g.fillRect(-E,-E,wx+E,wy+E);g.fillStyle='#54796a';g.fillRect(-E,-E,wx+E,wy+E-52);g.fillStyle='#658e7d';g.fillRect(-E,-E,wx+E-26,wy+E-78);
 }
 // a zombie waits in the dark, just outside the light: the game's own figure, dimmed, eyes lit
 if(part!=='bg'){const o=document.createElement('canvas');o.width=o.height=700;const h=o.getContext('2d'),za=-Math.PI*.83,Z=11.6;h.translate(350,350);h.scale(Z,Z);h.rotate(za);h.lineJoin=h.lineCap='round';C=h;try{MONS.w({e:{npc:'w',id:'z7',_zv:0|4<<2|1<<5|2<<7|4096,a:0},k:'w',nt:NT.w,r:R,tm:1,mv:0,ph:0,hit:0,out:'rgba(8,12,10,.85)',st:0,p2:0,sleep:false,aw:2,alert:true,dlv:false,an:{},bob:0,dd:0,lw:2.4,hw:0})}finally{C=old}
  h.setTransform(1,0,0,1,0,0);h.globalCompositeOperation='source-atop';h.fillStyle='rgba(7,18,14,.34)';h.fillRect(0,0,700,700);
  const ex=880,ey=850;g.drawImage(o,ex-350,ey-350);
  for(const s of [-1,1]){const t=.32,hx=.19*R,hy=s*.21*R,lx=(.44*R+hx*Math.cos(t)-hy*Math.sin(t))*Z,ly=(-.08*R+hx*Math.sin(t)+hy*Math.cos(t))*Z,x=ex+Math.cos(za)*lx-Math.sin(za)*ly,y=ey+Math.sin(za)*lx+Math.cos(za)*ly;let q=g.createRadialGradient(x,y,4,x,y,74);q.addColorStop(0,'rgba(255,60,40,.8)');q.addColorStop(1,'rgba(255,60,40,0)');g.fillStyle=q;g.fillRect(x-80,y-80,160,160);g.fillStyle='#ff4a36';g.beginPath();g.arc(x,y,21,0,2*Math.PI);g.fill();g.fillStyle='#ffe2c0';g.beginPath();g.arc(x-3,y-4,9,0,2*Math.PI);g.fill()}}
 if(part!=='bg'){C=g;try{
   g.save();g.translate(px,py);g.scale(12.2,12.2);drawBody(0,0,dir,'rifle','#ff6a4d',1,null);g.restore();
 }finally{C=old}}
 return cv.toDataURL('image/png')}
