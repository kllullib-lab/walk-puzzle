export function collageLayout(seedStr:string,count:number){
  let h=2166136261;for(let i=0;i<seedStr.length;i++){h^=seedStr.charCodeAt(i);h=Math.imul(h,16777619)}
  let seed=h>>>0;const rnd=()=>{seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
  const n=Math.min(count,16),template=Math.floor(rnd()*6);
  if(template===1&&n>1){ const hero=Math.floor(rnd()*n); return Array.from({length:n},(_,i)=> i===hero?{x:540,y:540,size:640,rot:(rnd()*6-3)*Math.PI/180}:{x:140+rnd()*800,y:140+rnd()*800,size:260+rnd()*140,rot:(rnd()*28-14)*Math.PI/180}); }
  if(template===2){ const rows=2+Math.floor(rnd()*2); return Array.from({length:n},(_,i)=>{const r=i%rows,c=Math.floor(i/rows);return{x:200+c*320+(r%2)*80,y:270+r*(540/rows),size:300,rot:(rnd()*10-5)*Math.PI/180}}); }
  const cols=Math.ceil(Math.sqrt(n)),cell=1080/cols;
  return Array.from({length:n},(_,i)=>({x:(i%cols)*cell+cell/2+(rnd()-0.5)*cell*(template===0?0.45:0.2),y:Math.floor(i/cols)*cell+cell/2+(rnd()-0.5)*cell*(template===0?0.45:0.2),size:cell*(0.85+rnd()*0.4),rot:(rnd()*28-14)*Math.PI/180}));
}
