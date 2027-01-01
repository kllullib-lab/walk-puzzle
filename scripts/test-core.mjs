import test from 'node:test';import assert from 'node:assert';
// inline copies of pure logic for node test
function shuffledOrder(total,seed){let h=2166136261;for(const c of seed){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}const rnd=()=>{h=Math.imul(h^h>>>15,2246822519);h^=h>>>13;return(h>>>0)/4294967296};const a=Array.from({length:total},(_,i)=>i);for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
test('unlock',()=>{assert.equal(Math.min(100,Math.floor(4200/300)),14)});
test('shuffle fixed',()=>{assert.deepEqual(shuffledOrder(100,'abc'),shuffledOrder(100,'abc'));assert.equal(new Set(shuffledOrder(100,'abc')).size,100)});
test('streak',()=>{const days={'2027-01-01':150,'2026-12-31':200,'2026-12-30':50};let n=0;const d=new Date('2027-01-01T12:00:00+09:00');const fmt=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(x);while((days[fmt(d)]||0)>=100){n++;d.setDate(d.getDate()-1)}assert.equal(n,2)});
function hashSeed(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function mulberry32(seed){return()=>{seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function puzzleOrder(puzzleId,gridSize){const rnd=mulberry32(hashSeed(puzzleId));const total=gridSize*gridSize,c=(gridSize-1)/2,maxD=Math.hypot(c,c)||1;return Array.from({length:total},(_,i)=>{const x=i%gridSize,y=Math.floor(i/gridSize);const d=Math.hypot(x-c,y-c)/maxD;return{i,score:(1-d)*0.55+rnd()*0.75}}).sort((a,b)=>a.score-b.score).map(s=>s.i)}
test('puzzleOrder deterministic',()=>{assert.deepEqual(puzzleOrder('room1',10),puzzleOrder('room1',10))});
test('puzzleOrder complete',()=>{const o=puzzleOrder('room1',10);assert.equal(o.length,100);assert.equal(new Set(o).size,100)});
test('puzzleOrder seed differs',()=>{assert.notDeepEqual(puzzleOrder('room1',10),puzzleOrder('room2',10))});
test('bonus clamp',()=>{assert.equal(Math.min(100,99+2),100)});
test('opener mapping',()=>{const contribs=[{nickname:'a',distance_m:1500},{nickname:'b',distance_m:2000}];let cum=0,opener=null;for(const c of contribs){cum+=c.distance_m;if(Math.floor(cum/1000)>2){opener=c;break}}assert.equal(opener.nickname,'b')});
function collageLayout(seedStr,count){let h=2166136261;for(let i=0;i<seedStr.length;i++){h^=seedStr.charCodeAt(i);h=Math.imul(h,16777619)}let seed=h>>>0;const rnd=()=>{seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};const n=Math.min(count,16),cols=Math.ceil(Math.sqrt(n)),cell=1080/cols;return Array.from({length:n},(_,i)=>({x:(i%cols)*cell+cell/2+(rnd()-0.5)*cell*0.18,y:Math.floor(i/cols)*cell+cell/2+(rnd()-0.5)*cell*0.18,size:cell*0.92,rot:(rnd()*24-12)*Math.PI/180}))}
test('collage deterministic',()=>{assert.deepEqual(collageLayout('r1',4),collageLayout('r1',4));assert.equal(collageLayout('r1',20).length,16)});
