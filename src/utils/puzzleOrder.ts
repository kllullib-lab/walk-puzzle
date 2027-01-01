function hashSeed(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function mulberry32(seed:number){return()=>{seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
export function puzzleOrder(puzzleId:string,gridSize:number):number[]{
  const rnd=mulberry32(hashSeed(puzzleId));
  const total=gridSize*gridSize, c=(gridSize-1)/2, maxD=Math.hypot(c,c)||1;
  const scored=Array.from({length:total},(_,i)=>{
    const x=i%gridSize,y=Math.floor(i/gridSize);
    const d=Math.hypot(x-c,y-c)/maxD; // 0 center, 1 corner
    // edge bias: outer tiles tend earlier, but noise mixes inner point tiles into early 10%
    const score=(1-d)*0.55+rnd()*0.75;
    return{i,score};
  });
  return scored.sort((a,b)=>a.score-b.score).map(s=>s.i);
}
export function getUnlockedTileIndices(puzzleId:string,gridSize:number,unlockedCount:number):number[]{
  return puzzleOrder(puzzleId,gridSize).slice(0,Math.max(0,Math.min(gridSize*gridSize,unlockedCount)));
}
