export function collageLayout(seedStr:string,count:number){
  let h=2166136261;for(let i=0;i<seedStr.length;i++){h^=seedStr.charCodeAt(i);h=Math.imul(h,16777619)}
  let seed=h>>>0;const rnd=()=>{seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
  const n=Math.min(count,16),cols=Math.ceil(Math.sqrt(n)),cell=1080/cols;
  return Array.from({length:n},(_,i)=>({x:(i%cols)*cell+cell/2+(rnd()-0.5)*cell*0.18,y:Math.floor(i/cols)*cell+cell/2+(rnd()-0.5)*cell*0.18,size:cell*0.92,rot:(rnd()*24-12)*Math.PI/180}));
}
