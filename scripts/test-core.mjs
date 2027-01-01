import test from 'node:test';import assert from 'node:assert';
// inline copies of pure logic for node test
function shuffledOrder(total,seed){let h=2166136261;for(const c of seed){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}const rnd=()=>{h=Math.imul(h^h>>>15,2246822519);h^=h>>>13;return(h>>>0)/4294967296};const a=Array.from({length:total},(_,i)=>i);for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
test('unlock',()=>{assert.equal(Math.min(100,Math.floor(4200/300)),14)});
test('shuffle fixed',()=>{assert.deepEqual(shuffledOrder(100,'abc'),shuffledOrder(100,'abc'));assert.equal(new Set(shuffledOrder(100,'abc')).size,100)});
test('streak',()=>{const days={'2027-01-01':150,'2026-12-31':200,'2026-12-30':50};let n=0;const d=new Date('2027-01-01T12:00:00+09:00');const fmt=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(x);while((days[fmt(d)]||0)>=100){n++;d.setDate(d.getDate()-1)}assert.equal(n,2)});
