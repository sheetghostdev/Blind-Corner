// Made by tools/names.mjs from the game. Do not edit here: change the game, then run the tool.
// The word lists are encoded so that nobody has to read them: each letter XOR 7, then base64.
const WL=['YXJkbCt3b3JkbCt0b25zK2RyaXMraW5gYCthZmBgaHMrZW5zZG8rcG9odWIrdGtycytwZmlsK3NwZnMrZnR0b2hrYitmdXRib2hrYitjbmRsb2JmYytkaGRsdHJkbCt0cmRsan4rZW5gY25kbCtlbmBkaGRsK2p+Y25kbCtqfmRoZGwramhzb2J1YXJsK3Vic2Z1Yyt1ZndudHMrb25za2J1K3dodWkrd2JpbnQrcWZgbmlmK3dydHR+K3diY2h3b25rK3dmYmNoK2poa2J0cyttbn19K2Nua2NoK2VraHBtaGUramZ0c3J1ZWZzK2BmaWBlZmlgK21mZGxoYWErZWJra2JpYw==','ZnR0K2Z1dGIrZGhkbCtjbmRsK2RyaitkcmpqYnUrc25zK3Nuc3N+K3Nuc3NuYnQrZWhoZStlaGhlfitlaGhlbmJ0K2ZpZmsrZmlydCt0Yn8rdGJ/fit1ZndiK3Vmd2JjK3Vmd2J1K3Vmd25pYCthZmArYWZgaHMrdHduZCtkaGhpK2xubGIrd2Zsbit3ZmxudCtkb25pbCtgaGhsK3N1ZmlpfitzdWZpaW5idCtpZn1uK2xsbCt3YmNoK2x+dCthcmwrYXJsbmlgK2FkbCthZGxuaWArYXJ2K2FyZCt0b3MrZXNkbytlbmZzZG8rY25sb2JmYytqbmthK3BoYCtlYmZpYnUrcGJzZWZkbCtpbmAraW5gZitvaGpoK2tidGVoK21idWxoYWErb2h1aX4rc2Z1Yyt0a2ZgK3d1bmRsK2Voa2toZGx0K3dydHRuYnQrdG9+cw==','dGRyaXNvaHV3YitqZnN0cnRvbnNmK2pudG9ucyt0b25zZmxiK3RpbmBgYnUraW5gYGZ1YytpbmBgayt0cGZpbCtwZmlsYmsrdGZrc3Bmc2J1K2pia3NwZnNidSt0cGJic3Bmc2J1K3Rma3NwaHVzK2Ryc3Bmc2J1K3Buc3Bmc2J1K2ZpaWZrK3Rvbm5zK3didG9uc3NmK35mamZ0b25zZitkcnRvbnMrc3Vmd3dudHMra2J0ZWh0K25pcWZgbmlmcyticWZgbmlmcyt1YnNmdWNmaXMrdWJzZnVjZnNuaGkrc29idWZ3bnRzK3diaW50c2hpYit3cnR0fmRmcyt3cnR0fmFoaHMrd3J0dH5wbmtraHArdGtyc3RsK3dodWluZCtzcGZzZG8rdWZ3dyt3aGh1aStwb25zc2tidSt0b25zc25qK3RwZmlsfitrbmBvc3Bmc2J1K3BvbnNwZnNidQ==','bG5rayd+aHJ1dGJrYStsbmtrJ35ocnUndGJrYStsbmtrJ3J1dGJrYStsbmtrJ3J1J3Ria2EraWJkbCd+aHJ1dGJrYStvZmlgJ35ocnV0YmthK2BoJ2NuYg=='].map(s=>atob(s).split('').map(c=>String.fromCharCode(c.charCodeAt(0)^7)).join('').split(','));
const LOOK={'0':'o','3':'e','4':'a','5':'s','7':'t','8':'b','@':'a','$':'s','\u0430':'a','\u0435':'e','\u043e':'o','\u0440':'p','\u0441':'c','\u0443':'y','\u0445':'x','\u0456':'i','\u043a':'k','\u03bf':'o','\u03b1':'a','\u0131':'i'};
const WRX=(()=>{
 // stretched letters ("coool") and a star for a middle letter still match; doubled letters in the list must be at least doubled in the text
 const rx=w=>w.replace(/(.)\1*/g,(m,c,i)=>i&&i+m.length<w.length?'(?:'+c+(m.length>1?'{'+m.length+',}':'+')+'|\\*{1,'+m.length+'})':c+(m.length>1?'{'+m.length+',}':'+'));
 const a=WL[0].map(rx).join('|'),b=WL[1].map(rx).join('|');
 return{any:new RegExp(a),word:new RegExp('^(?:'+b+')[sz]?$'),all:new RegExp('^(?:(?:'+a+')[a-z]{0,4}|(?:'+b+')[sz]?)$'),two:new RegExp('^(?:'+WL[0].filter(w=>w.slice(3)!=='is').map(rx).join('|')+')$'),ok:new RegExp(WL[2].join('|'),'g'),ph:new RegExp('\\b(?:'+WL[3].join('|').replace(/ /g,' +')+')\\b')}})();
const plain=t=>String(t).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
// the ways one written word can be read: digits as letters (1 and ! as i or l), or digits as mere separators
function readings(c){const k=plain(c).replace(/[!?.,]+$/,''),m=k.replace(/./gu,x=>LOOK[x]||x),o=[k.replace(/[\u0430-\u045f\u0131]/g,x=>LOOK[x]||x)];if(/[a-z]/.test(m)){o.push(m.replace(/[1!|]/g,'i'));if(/[1!|]/.test(m))o.push(m.replace(/[1!|]/g,'l'))}return o}
function badChunk(c,join=1){for(const r of readings(c)){const ps=r.split(/[^a-z*]+/).filter(Boolean);
  for(const p of ps){const q=p.replace(WRX.ok,'-');if(WRX.any.test(q)||WRX.word.test(q))return true}
  if(join&&ps.length>1&&/[^a-z*'\u2019]/.test(r)&&WRX.all.test(ps.join('')))return true}return false}
// chat: only the bad words become ***
function softText(t){t=String(t);if(WRX.ph.test(plain(t)))return'***';const w=t.split(/(\s+)/),out=w.slice(),ix=[];w.forEach((x,i)=>{if(x&&!/^\s/.test(x))ix.push(i)});
 for(const i of ix)if(badChunk(w[i]))out[i]='***';
 const one=i=>/^[^\s]$/u.test(w[i]);
 for(let a=0;a<ix.length;a++){if(one(ix[a])){let b=a;while(b+1<ix.length&&one(ix[b+1]))b++;if(b-a>1&&badChunk(ix.slice(a,b+1).map(i=>w[i]).join('')))for(let j=a;j<=b;j++)out[ix[j]]=j===a?'***':'';a=b;continue}
  const n=ix[a+1];if(n!=null&&out[ix[a]]!=='***'&&readings(w[ix[a]]+w[n]).some(r=>WRX.two.test(r))){out[ix[a]]='***';out[n]=''}}
 return out.join('').replace(/\s+/g,' ').trim()}
const badText=t=>softText(t)!==String(t).replace(/\s+/g,' ').trim();
// names: invisible, direction-changing and piled-up marks go, 12 characters at most, and a bad name becomes "Player"
const NMC=new Map();
const tidy=(t,n)=>{let o='';for(const c of String(t==null?'':t).slice(0,200).replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu,'').replace(/(\p{M})\p{M}+/gu,'$1')){if(o.length+c.length>n)break;o+=c}return o};
function badName(n){return badText(n)||badText(n.replace(/([a-z])([A-Z])/g,'$1 $2'))||badChunk(n.replace(/\s+/g,'.'))}
function cleanName(n){n=typeof n==='string'?n.slice(0,60):'';let v=NMC.get(n);if(v===undefined){v=tidy(n,12).trim();if(!v||badName(v))v='Player';if(NMC.size>200)NMC.clear();NMC.set(n,v)}return v}
export { cleanName, badChunk };
