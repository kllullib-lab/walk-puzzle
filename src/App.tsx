import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Share2, Play, Square, Users, User } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { unlockedCount, kstDate, streak, haversineM } from './lib';
import { puzzleOrder } from './utils/puzzleOrder';
import { collageLayout } from './utils/collage';

const supaUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supaKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const supabase = supaUrl && supaKey ? createClient(supaUrl, supaKey) : null;

// IndexedDB tiny wrapper (photo blob only, no location)
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    const open = indexedDB.open('walk-puzzle', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onsuccess = () => { const r = fn(open.result.transaction('kv', mode).objectStore('kv')); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); };
    open.onerror = () => rej(open.error);
  });
}
const idbGet = (k: string) => idb('readonly', s => s.get(k));
const idbSet = (k: string, v: unknown) => idb('readwrite', s => s.put(v, k));

// Canvas re-encode: strips EXIF/GPS, max size
async function processPhoto(file: File, max = 1080): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', 0.85));
}

type Mode = 'solo' | 'room';

export default function App() {
  const [mode, setMode] = useState<Mode>('solo');
  const [black,setBlack]=useState(false);
  useEffect(()=>{document.body.classList.toggle('black',black);},[black]);
  const [entered,setEntered]=useState(()=>new URLSearchParams(location.search).has('room')||!!localStorage.getItem('wp-last-room'));
  const [roomSheet,setRoomSheet]=useState(false); const [createView,setCreateView]=useState(false); const [roomTiles,setRoomTiles]=useState(100);
  const [demoOpen,setDemoOpen]=useState<number[]>([2,7,11,14]);
  const [tiles, setTiles] = useState<25 | 100>(100);
  const [photo, setPhoto] = useState<string | null>(null);
  const [distanceM, setDistanceM] = useState(() => Number(localStorage.getItem('wp-distance') || 0));
  const [days, setDays] = useState<Record<string, number>>(() => JSON.parse(localStorage.getItem('wp-days') || '{}'));
  const [walking, setWalking] = useState(false);
  const [sessionM, setSessionM] = useState(0);
  const [toast, setToast] = useState('');
  const [popped, setPopped] = useState<number | null>(null);
  const [room, setRoom] = useState<{ id: string; code: string; name: string; total: number; cover?: string; perTile?: number } | null>(null);
  const [roomDistanceM, setRoomDistanceM] = useState(0);
  const [contribs, setContribs] = useState<{nickname:string;distance_m:number;created_at:string}[]>([]);
  const [guessCount, setGuessCount] = useState(0);
  const [guesses, setGuesses] = useState<{nickname:string;guess:string}[]>([]);
  const [replay, setReplay] = useState<number|null>(null);
  const demoComplete = new URLSearchParams(location.search).has('demoComplete');
  const startReplay=()=>{ setReplay(0); const t=setInterval(()=>setReplay(r=>{ if(r===null||r>=total){clearInterval(t);return null;} return r+1; }), Math.max(20,3000/total)); };
  useEffect(()=>{ if(demoComplete) startReplay(); },[]);
  const [nickname, setNickname] = useState(localStorage.getItem('wp-nick') || '');
  const watchRef = useRef<number | null>(null);
  const lastRef = useRef<{ lat: number; lon: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const anonId = useMemo(() => { let id = localStorage.getItem('wp-anon'); if (!id) { id = crypto.randomUUID(); localStorage.setItem('wp-anon', id); } return id; }, []);

  const perTileM = mode === 'room' ? (room?.perTile ?? 1000) : tiles === 25 ? 1000 : 300;
  const total = mode === 'room' ? (room?.total ?? 100) : tiles;
  const totalM = mode === 'room' ? roomDistanceM : distanceM;
  const bonus = mode==='solo' ? (Object.values(days).some(v=>v>=100)?1:0) + (streak(days)>=3?1:0) : 0;
  const opened = Math.min(total, unlockedCount(totalM, perTileM, total) + bonus);
  const cols = Math.sqrt(total);
  const order = useMemo(() => puzzleOrder(mode === 'room' ? (room?.id ?? 'room') : 'solo-' + tiles, cols), [mode, room?.id, tiles, cols]);
  const openSet = useMemo(() => new Set(order.slice(0, opened)), [order, opened]);
  const openerOf = (tile:number)=>{ const idx=order.indexOf(tile); if(idx<0) return null; let cum=0; for(const c of contribs){ cum+=c.distance_m; if(Math.floor(cum/perTileM)>idx) return c; } return null; };
  const mvp = (()=>{ const m=new Map<string,number>(); contribs.forEach(c=>m.set(c.nickname,(m.get(c.nickname)||0)+c.distance_m)); return [...m.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]; })();
  const nextM = opened >= total ? 0 : perTileM - (totalM % perTileM);
  const streakDays = streak(days);
  const todayM = days[kstDate()] || 0;

  useEffect(()=>{ if(!toast) return; const t=setTimeout(()=>setToast(''),4000); return ()=>clearTimeout(t); },[toast]);
  useEffect(() => { idbGet('photo').then(b => { if (b instanceof Blob) setPhoto(URL.createObjectURL(b)); }).catch(() => {}); }, []);
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/KAKAOTALK|Twitter|Daangn|Instagram/i.test(ua)) setToast('인앱 브라우저에서는 GPS가 제한될 수 있어요. 기본 브라우저를 추천해요.');
    const code = new URLSearchParams(location.search).get('room');
    if (code) { setMode('room'); void joinRoom(code); } else { const last=localStorage.getItem('wp-last-room'); if(last){ setMode('room'); void joinRoom(last); } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(()=>{ if(entered) return; const iv=setInterval(()=>{ setDemoOpen(prev=>{ const closed=Array.from({length:25},(_,i)=>i).filter(i=>!prev.includes(i)); if(!closed.length) return [2,7,11,14]; return [...prev,closed[Math.floor(Math.random()*closed.length)]]; }); },2000); return ()=>clearInterval(iv); },[entered]);
  useEffect(() => { if (opened > 0) { setPopped(order[opened - 1]); const t = setTimeout(() => setPopped(null), 500); return () => clearTimeout(t); } }, [opened, order]);

  useEffect(()=>{ if(mode!=='room'||!room) return; const iv=setInterval(()=>{ if(!walking) void loadRoomDistance(room.id); },15000); const onVis=()=>{ if(!document.hidden&&!walking) void loadRoomDistance(room.id); }; document.addEventListener('visibilitychange',onVis); return ()=>{clearInterval(iv);document.removeEventListener('visibilitychange',onVis);}; },[mode,room?.id,walking]);
  const addDistance = (m: number) => {
    setSessionM(s => s + m);
    if (mode === 'solo') {
      setDistanceM(d => { const v = d + m; localStorage.setItem('wp-distance', String(v)); return v; });
    } else {
      setRoomDistanceM(d => d + m);
    }
    setDays(prev => { const next = { ...prev, [kstDate()]: (prev[kstDate()] || 0) + m }; localStorage.setItem('wp-days', JSON.stringify(next)); return next; });
  };

  const startWalk = () => {
    if (!navigator.geolocation) { setToast('이 브라우저는 위치를 지원하지 않아요.'); return; }
    lastRef.current = null; setSessionM(0); setWalking(true);
    watchRef.current = navigator.geolocation.watchPosition(
      pos => {
        const cur = { lat: pos.coords.latitude, lon: pos.coords.longitude }; // memory only, discarded
        if (lastRef.current && pos.coords.accuracy < 50) {
          const m = haversineM(lastRef.current, cur);
          if (m >= 3 && m < 100) addDistance(m);
        }
        lastRef.current = cur;
      },
      () => setToast('위치 권한을 허용해 주세요.'),
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
  };
  const stopWalk = async () => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null; lastRef.current = null; setWalking(false); if(mode==='solo'&&sessionM>=100&&!localStorage.getItem('wp-first-bonus')){localStorage.setItem('wp-first-bonus','1');setToast('첫 산책 보너스! +1칸 열렸어요');}
    if (mode === 'room' && room && supabase && sessionM >= 10) {
      await supabase.from('contributions').insert({ room_id: room.id, anon_id: anonId, nickname: nickname || '익명', distance_m: Math.round(sessionM) });
      void loadRoomDistance(room.id);
    }
  };

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    const blob = await processPhoto(f, mode === 'room' ? 512 : 1080);
    if (mode === 'solo') { await idbSet('photo', blob); setPhoto(URL.createObjectURL(blob)); }
    else if (supabase && room) {
      const path = `${room.code}/cover.jpg`;
      await supabase.storage.from('partner-puzzle-covers').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
      const { data } = supabase.storage.from('partner-puzzle-covers').getPublicUrl(path);
      await supabase.from('rooms').update({ cover_url: data.publicUrl }).eq('id', room.id);
      setRoom({ ...room, cover: data.publicUrl + '?v=' + Date.now() });
    } else setPhoto(URL.createObjectURL(blob));
  };

  const loadRoomDistance = async (roomId: string) => {
    if (!supabase) return;
    const { data } = await supabase.from('contributions').select('nickname,distance_m,created_at').eq('room_id', roomId).order('created_at');
    setContribs(data||[]); setRoomDistanceM((data || []).reduce((s, r) => s + r.distance_m, 0));
    const g = await supabase.from('guesses').select('nickname,guess').eq('room_id', roomId);
    setGuesses(g.data||[]); setGuessCount((g.data||[]).length);
    const rp=await supabase.from('room_photos').select('id,nickname,image_url,created_at,user_id').eq('room_id',roomId); setRoomPhotos(rp.data||[]);
  };
  const createRoom = async () => {
    if (!supabase) { setToast('함께 열기는 서버 설정 후 사용할 수 있어요.'); return; }
    const name = roomName.trim(); if (!name) { setToast('방 이름을 입력해 주세요.'); return; } const perTile = presetKm*1000;
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const { data, error } = await supabase.from('rooms').insert({ code, name, total_tiles: 100, per_tile_m: perTile }).select().single();
    if (error || !data) { setToast('방 생성에 실패했어요.'); return; }
    localStorage.setItem('wp-room-owner-'+data.id,'1'); setCreateView(false); setRoom({ id: data.id, code, name, total: roomTiles, perTile }); setRoomDistanceM(0);
    history.replaceState(null, '', '?room=' + code); localStorage.setItem('wp-last-room',code); const mine=JSON.parse(localStorage.getItem('wp-my-rooms')||'[]'); if(!mine.find((r:any)=>r.code===code)) localStorage.setItem('wp-my-rooms',JSON.stringify([...mine,{code,name}])); if(pendingPhoto){ setTimeout(()=>void submitCollagePhoto(pendingPhoto),300); setPendingPhoto(null);} else setPhotoPopup(true);
  };
  const joinRoom = async (codeRaw?: string) => {
    if (!supabase) { setToast('함께 열기는 서버 설정 후 사용할 수 있어요.'); return; }
    const code = (codeRaw || joinCode || '').trim().toUpperCase(); if (!code) { setToast('초대 코드를 입력해 주세요.'); return; }
    const { data } = await supabase.from('rooms').select('*').eq('code', code).single();
    if (!data) { localStorage.removeItem('wp-last-room'); setToast('방을 찾지 못했어요.'); return; }
    setRoom({ id: data.id, code: data.code, name: data.name, total: data.total_tiles, cover: data.cover_url || undefined, perTile: data.per_tile_m });
    localStorage.setItem('wp-last-room',data.code); const mine2=JSON.parse(localStorage.getItem('wp-my-rooms')||'[]'); if(!mine2.find((r:any)=>r.code===data.code)) localStorage.setItem('wp-my-rooms',JSON.stringify([...mine2,{code:data.code,name:data.name}])); void loadRoomDistance(data.id); if(pendingPhoto){ setTimeout(()=>void submitCollagePhoto(pendingPhoto),300); setPendingPhoto(null);} else if(!data.cover_url) setPhotoPopup(true);
  };

  const submitCollagePhoto = async (f: File|undefined) => {
    if(!f||!supabase||!room) return;
    const blob = await processPhoto(f,512);
    const path = `${room.code}/${anonId}.jpg`;
    const up=await supabase.storage.from('room-collage-sources').upload(path,blob,{upsert:true,contentType:'image/jpeg'}); if(up.error){setToast('사진 제출에 실패했어요.');return;}
    const {data}=supabase.storage.from('room-collage-sources').getPublicUrl(path);
    const ins=await supabase.from('room_photos').upsert({room_id:room.id,user_id:anonId,nickname:nickname||'익명',image_url:data.publicUrl},{onConflict:'room_id,user_id'}); if(ins.error){setToast('사진 제출에 실패했어요.');return;} setPhotoPopup(false);
    void loadRoomDistance(room.id); setToast('사진 제출 완료! 미리보기는 비밀이에요');
  };
  const makeCollage = async () => {
    if(!supabase||!room||roomPhotos.length<2) return;
    const c=document.createElement('canvas');c.width=1080;c.height=1080;const ctx=c.getContext('2d')!;
    ctx.fillStyle='#E8F2DF';ctx.fillRect(0,0,1080,1080);
    const layout=collageLayout(room.id,roomPhotos.length);
    for(let i=0;i<layout.length;i++){
      const img=new Image();img.crossOrigin='anonymous';
      await new Promise<void>(res=>{img.onload=()=>res();img.onerror=()=>res();img.src=roomPhotos[i].image_url;});
      const L=layout[i];ctx.save();ctx.translate(L.x,L.y);ctx.rotate(L.rot);
      ctx.fillStyle='#fff';ctx.shadowColor='rgba(0,0,0,.18)';ctx.shadowBlur=18;
      ctx.fillRect(-L.size/2,-L.size/2,L.size,L.size*1.08);
      ctx.shadowBlur=0;
      const sc=Math.max((L.size*0.92)/img.width,(L.size*0.92)/img.height);
      ctx.save();ctx.beginPath();ctx.rect(-L.size*0.46,-L.size*0.46,L.size*0.92,L.size*0.92);ctx.clip();
      ctx.drawImage(img,-img.width*sc/2,-img.height*sc/2,img.width*sc,img.height*sc);ctx.restore();ctx.restore();
    }
    const blob=await new Promise<Blob|null>(res=>c.toBlob(res,'image/jpeg',0.88)); if(!blob) return;
    const path=`${room.code}/cover.jpg`;
    const up2=await supabase.storage.from('partner-puzzle-covers').upload(path,blob,{upsert:true,contentType:'image/jpeg'}); if(up2.error){setToast('콜라주 저장에 실패했어요.');return;}
    const {data}=supabase.storage.from('partner-puzzle-covers').getPublicUrl(path);
    const upd=await supabase.from('rooms').update({cover_url:data.publicUrl}).eq('id',room.id).select(); if(upd.error||!upd.data?.length){setToast('콜라주 저장에 실패했어요. 권한 설정을 확인해 주세요.');return;}
    setRoom({...room,cover:data.publicUrl+'?v='+Date.now()}); setToast('비밀 콜라주 완성! 이제 걸어서 열어보세요');
  };
  const saveCard = async () => {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const src = mode === 'room' ? room?.cover : photo;
    if (src) {
      const img = new Image(); img.crossOrigin = 'anonymous';
      await new Promise<void>(res => { img.onload = () => res(); img.onerror = () => res(); img.src = src; });
      const size = 960, x = 60, y = 60, cell = size / cols;
      const scale = Math.max(size / img.width, size / img.height);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
      ctx.drawImage(img, x + (size - img.width * scale) / 2, y + (size - img.height * scale) / 2, img.width * scale, img.height * scale);
      for (let i = 0; i < total; i++) if (!openSet.has(i)) { ctx.fillStyle = '#7DB36A'; ctx.fillRect(x + (i % cols) * cell, y + Math.floor(i / cols) * cell, cell, cell); }
      ctx.restore();
    }
    ctx.fillStyle = '#111827'; ctx.font = 'bold 54px sans-serif';
    ctx.fillText(`${opened} / ${total}칸 열림`, 60, 1130);
    ctx.font = '40px sans-serif'; ctx.fillStyle = '#6b7280';
    ctx.fillText(opened>=total&&mvp?`완주 달성! <button onClick={startReplay} className="underline">다시 보기</button> MVP: ${mvp}`:`연속 ${streakDays}일 · 오늘 ${(todayM / 1000).toFixed(2)}km`, 60, 1200);
    const a = document.createElement('a'); a.download = 'walk-puzzle.png'; a.href = c.toDataURL('image/png'); a.click();
  };

  const [roomPhotos,setRoomPhotos]=useState<{nickname:string;image_url:string;created_at?:string;user_id?:string;id?:string}[]>([]);
  const participants = (()=>{ const m=new Map<string,{nickname:string;m:number;photoAt?:string}>(); contribs.forEach(c=>{const e=m.get(c.nickname)||{nickname:c.nickname,m:0};e.m+=c.distance_m;m.set(c.nickname,e);}); roomPhotos.forEach(ph=>{ if(!m.has(ph.nickname)) m.set(ph.nickname,{nickname:ph.nickname,m:0,photoAt:ph.created_at}); else m.get(ph.nickname)!.photoAt=ph.created_at; }); return [...m.values()].map(e=>({...e,tiles:Math.floor(e.m/perTileM)})).sort((a,b)=>b.m-a.m||String(a.photoAt||'').localeCompare(String(b.photoAt||''))); })();
  const [sheet,setSheet]=useState(false);
  const [roomName,setRoomName]=useState('');
  const [presetKm,setPresetKm]=useState(1);
  const [joinCode,setJoinCode]=useState('');
  const [guessText,setGuessText]=useState('');
  const [pendingPhoto,setPendingPhoto]=useState<File|null>(null);
  const [photoPopup,setPhotoPopup]=useState(false);
  const [localCover,setLocalCover]=useState<string|null>(null);
  useEffect(()=>{ if(mode!=='room'||!room||room.cover) return; const firstWalk=contribs.length?contribs.map(c=>c.created_at).sort()[0]:null; const src=(firstWalk?roomPhotos.filter(ph=>!ph.created_at||ph.created_at<=firstWalk):roomPhotos).slice().sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id||'').localeCompare(String(b.id||''))); if(src.length<2) return; let cancelled=false; (async()=>{ const c=document.createElement('canvas');c.width=1080;c.height=1080;const ctx=c.getContext('2d')!;ctx.fillStyle='#E8F2DF';ctx.fillRect(0,0,1080,1080);const layout=collageLayout(room.id,src.length); for(let i=0;i<layout.length;i++){ const img=new Image();img.crossOrigin='anonymous'; await new Promise<void>(res=>{img.onload=()=>res();img.onerror=()=>res();img.src=src[i].image_url;}); const L=layout[i];ctx.save();ctx.translate(L.x,L.y);ctx.rotate(L.rot);ctx.fillStyle='#fff';ctx.fillRect(-L.size/2,-L.size/2,L.size,L.size*1.08);const sc=Math.max((L.size*0.92)/img.width,(L.size*0.92)/img.height);ctx.save();ctx.beginPath();ctx.rect(-L.size*0.46,-L.size*0.46,L.size*0.92,L.size*0.92);ctx.clip();ctx.drawImage(img,-img.width*sc/2,-img.height*sc/2,img.width*sc,img.height*sc);ctx.restore();ctx.restore(); } if(!cancelled) setLocalCover(c.toDataURL('image/jpeg',0.88)); })(); return ()=>{cancelled=true;}; },[mode,room?.id,room?.cover,roomPhotos.length,contribs.length]);
  const cover = mode === 'room' ? (room?.cover || localCover) : photo;


  if (!entered) return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-between px-6 py-8 max-w-md mx-auto" style={{background:'#E8F2DF'}}>
      <div className="text-xs font-black tracking-[0.25em] text-gray-500">🐾 WALK &amp; REVEAL</div>
      <div className="w-full">
        <div className="relative aspect-square w-full max-w-[340px] mx-auto rounded-3xl border border-black/5 shadow-xl overflow-hidden bg-[#7DB36A] border-8 border-[#143A25]">
          <div className="absolute inset-0 grid grid-cols-5">
            {Array.from({length:25},(_,i)=>(
              <button key={i} onClick={()=>{navigator.vibrate?.(15);setDemoOpen(p=>p.includes(i)?p:[...p,i]);}} className="relative border border-white/50">
                {!demoOpen.includes(i)&&<span className="absolute inset-0 bg-[#7DB36A] grid place-items-center text-[#E8F2DF] text-sm">🐾</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="relative -mt-4 mx-auto w-fit bg-white rounded-full shadow px-4 py-1.5 text-xs font-bold">{demoOpen.length} / 25칸 열림 · 민지님이 +1칸 오픈!</div>
        <h1 className="mt-7 text-[32px] leading-tight font-black tracking-tight text-center">걸을수록 열리는<br/>비밀 사진</h1>
        <p className="mt-2 text-center text-gray-500 text-sm">친구들과 각자 한 장씩 몰래 섞고, 같이 걸으며 맞춰보세요.</p>
      </div>
      <div className="w-full space-y-2.5">
        <button onClick={()=>{setMode('solo');setEntered(true);}} className="w-full py-4 rounded-3xl bg-[#FFD23F] text-[#143A25] border-2 border-[#143A25] shadow-[0_5px_0_#143A25] active:translate-y-1 font-black text-lg h-[58px]">혼자 열어보기</button>
        <button onClick={()=>{setMode('room');setEntered(true);setCreateView(true);}} className="w-full py-4 rounded-3xl border-2 border-[#143A25] font-black text-lg bg-white min-h-[48px]">함께 방 만들기</button>
        <button onClick={()=>{setMode('room');setEntered(true);setTimeout(()=>joinRoom(),50);}} className="w-full text-sm text-gray-500 underline">초대 코드로 입장하기</button>
        <p className="text-center text-[11px] text-gray-400">설치 없음 · 이동경로 저장 0 · 사진 위치정보 자동 삭제</p>
      </div>
    </div>
  );

  if(createView) return (<div className="mx-auto max-w-[480px] min-h-dvh px-5 py-5 flex flex-col gap-5 bg-[#E8F2DF]">
    <header className="flex items-center gap-3"><button onClick={()=>setCreateView(false)} className="text-2xl">‹</button><h1 className="text-lg font-semibold tracking-tight">새 방 만들기</h1></header>
    <label className="text-sm font-bold">방 이름<input value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="예지랑 1월 비밀 산책" className="mt-2 w-full border-2 border-[#143A25] rounded-2xl px-4 py-3.5 bg-white font-normal"/></label>
    <label className="text-sm font-bold">내 닉네임<input value={nickname} onChange={e=>{setNickname(e.target.value);localStorage.setItem('wp-nick',e.target.value);}} className="mt-2 w-full border-2 border-[#143A25] rounded-2xl px-4 py-3.5 bg-white font-normal"/></label>
    <div><p className="text-sm font-bold mb-2">칸 수</p><div className="flex gap-2">{[25,100].map(n=><button key={n} onClick={()=>setRoomTiles(n)} className={`flex-1 py-3.5 rounded-2xl border-2 font-bold ${roomTiles===n?'bg-[#FFD23F] border-[#143A25]':'bg-white border-[#A9C49B]'}`}>{n}칸</button>)}</div></div>
    <div><p className="text-sm font-bold mb-2">칸당 거리</p><div className="flex gap-2">{[0.5,1,2,5].map(n=><button key={n} onClick={()=>setPresetKm(n)} className={`flex-1 py-3.5 rounded-2xl border-2 font-bold ${presetKm===n?'bg-[#FFD23F] border-[#143A25]':'bg-white border-[#A9C49B]'}`}>{n}km</button>)}</div></div>
    <p className="text-xs text-neutral-500">총 {roomTiles*presetKm}km 걸으면 전체 공개</p>
    <button disabled={!roomName.trim()||!nickname.trim()} onClick={createRoom} className="mt-auto w-full h-[58px] rounded-[18px] bg-[#FFD23F] border-2 border-[#143A25] shadow-[0_5px_0_#143A25] font-black disabled:opacity-40">방 만들고 시작하기</button>
  </div>);
  return (
    <div className="mx-auto max-w-[480px] min-h-dvh px-3 py-3 flex flex-col gap-2.5">
      <header className="h-14 px-1 flex items-center justify-between">
        <button disabled={walking} onClick={()=>setRoomSheet(true)} className="text-lg font-semibold tracking-tight text-neutral-900 whitespace-nowrap truncate max-w-[70%]">{mode==='room'&&room?room.name:'혼자 열기'} ⌄</button>
        <button onClick={()=>{ if(mode==='room'&&room){ navigator.clipboard?.writeText(`${location.origin}/?room=${room.code}`); setToast('초대 링크 복사됐어요'); } else setBlack(b=>!b); }} className="p-2 text-neutral-900" aria-label="공유"><Share2 size={18}/></button>
      </header>

      {mode === 'solo' ? (
        <div className="flex gap-2 text-sm font-bold">
          {([25, 100] as const).map(n => (
            <button key={n} onClick={() => setTiles(n)} className={`px-3 py-1.5 rounded-full border ${tiles === n ? 'bg-gray-900 text-white' : 'text-gray-500'}`}>{n}칸 · {n === 25 ? '1km' : '0.3km'}당 1칸</button>
          ))}
        </div>
      ) : room ? null : (
        <div className="flex flex-wrap gap-2 text-sm font-bold items-center">
          <input value={nickname} onChange={e => { setNickname(e.target.value); localStorage.setItem('wp-nick', e.target.value); }} placeholder="닉네임" className="border rounded-full px-3 py-1.5 w-28" />
          <input value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="방 이름" className="border-2 border-[#143A25] rounded-2xl px-3 py-2 bg-white w-32" /><select value={presetKm} onChange={e=>setPresetKm(Number(e.target.value))} className="border-2 border-[#143A25] rounded-2xl px-2 py-2 bg-white"><option value={1}>1km/칸</option><option value={2}>2km/칸</option><option value={5}>5km/칸</option></select><label className="px-3 py-2 rounded-2xl border-2 border-[#143A25] bg-white cursor-pointer">사진 넣기{pendingPhoto&&<span> ✓</span>}{pendingPhoto&&<span className="text-xs text-[#3F5C49]"> (수정)</span>}<input type="file" accept="image/*" className="hidden" onChange={e=>setPendingPhoto(e.target.files?.[0]||null)}/></label><button onClick={createRoom} className="px-4 h-[48px] rounded-[18px] bg-[#FFD23F] border-2 border-[#143A25] shadow-[0_5px_0_#143A25] active:translate-y-1">방 만들기</button>
          <input value={joinCode} onChange={e=>setJoinCode(e.target.value)} placeholder="초대 코드" className="border-2 border-[#143A25] rounded-2xl px-3 py-2 bg-white w-28 uppercase" /><button onClick={() => joinRoom()} className="px-4 min-h-[48px] rounded-[18px] bg-white border-2 border-[#143A25]">코드로 참여</button>
                  </div>
      )}

      {mode==='room'&&room&&<button onClick={()=>setSheet(true)} className="mt-2.5 flex items-center justify-between text-xs text-neutral-500 w-full"><span className="flex -space-x-1.5">{(participants.length?participants:[{nickname:nickname||'나'}]).slice(0,3).map((p:any)=><span key={p.nickname} className="w-6 h-6 rounded-full bg-[#7DB36A] text-white grid place-items-center text-[11px] font-bold border-2 border-[#FFF9E6]">{p.nickname.slice(0,1)}</span>)}</span><span className="flex items-center gap-2"><span>{participants.length>1?`${participants[0].nickname} 외 ${participants.length-1}명`:`${participants[0]?.nickname||nickname||'나'}님 참여 중`}</span></span><span className="tabular-nums">{mode==='room'?`함께 ${(totalM/1000).toFixed(1)}km`:`누적 ${(totalM/1000).toFixed(1)}km`}</span></button>}
      <div className="flex flex-col w-full">
      <div className="relative aspect-square w-full rounded-3xl overflow-hidden bg-gray-100">
        {cover ? <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none" draggable={false} onContextMenu={e=>e.preventDefault()} style={{WebkitTouchCallout:'none'}} />
          : null}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${cols},1fr)` }}>
          {Array.from({ length: total }, (_, i) => (
            <div key={i} className="relative border border-white/40" onClick={()=>{ if(openSet.has(i)&&mode==='room'){ const o=openerOf(i); if(o) setToast(`${o.nickname}님이 ${(o.distance_m/1000).toFixed(2)}km 걸어서 열었어요!`); } }}>
              {!(replay!==null ? order.slice(0,replay).includes(i) : openSet.has(i)) && <div className="absolute inset-0 bg-[#7DB36A] grid place-items-center text-gray-300 text-xs select-none">🐾</div>}
              {popped === i && <div className="absolute inset-0 bg-white tile-pop" />}
            </div>
          ))}
        </div>
      </div>
            </div>

      <div>
        <div className="h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full bg-[#2E8B57] transition-all" style={{ width: `${(opened / total) * 100}%` }} /></div>
        <p className="mt-2 text-[11px] font-normal text-neutral-500 tabular-nums">{opened} / {total}칸 열림 · 다음 칸까지 {Math.ceil(nextM)}m · 연속 {streakDays}일</p>
      </div>

      <button onClick={walking ? stopWalk : startWalk} className={`w-full py-5 rounded-3xl text-lg font-black text-white flex items-center justify-center gap-2 ${walking ? 'bg-gray-900' : 'bg-amber-400 text-gray-900'}`}>
        {walking ? <><Square size={20} />멈춤 · {(sessionM / 1000).toFixed(2)}km</> : <><Play size={20} />산책 시작</>}
      </button>

      <div className="flex justify-center gap-3">
        {(mode==='solo'||(room&&localStorage.getItem('wp-room-owner-'+room.id)))&&<button onClick={() => fileRef.current?.click()} className="p-3 rounded-full border" aria-label="사진 바꾸기"><ImagePlus size={20} /></button>}
        <button onClick={saveCard} className="p-3 rounded-full border" aria-label="공유 카드 저장"><Share2 size={20} /></button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => void onPhoto(e.target.files?.[0])} />
      </div>

      {mode==='room'&&room&&<div className="flex flex-wrap items-center gap-2 text-sm"><label className="px-3 py-1.5 rounded-full border font-bold cursor-pointer">내 사진 제출<input type="file" accept="image/*" className="hidden" onChange={e=>void submitCollagePhoto(e.target.files?.[0])}/></label><span className="text-gray-500">사진 {roomPhotos.length}명 제출 완료{roomPhotos.length?` (${roomPhotos.map(p=>p.nickname).join(', ')})`:''}</span>{roomPhotos.length>=2&&localStorage.getItem('wp-room-owner-'+room.id)&&<button onClick={()=>void makeCollage()} className="px-3 py-1.5 rounded-full bg-gray-900 text-white font-bold">비밀 콜라주 생성하고 시작</button>}</div>}
      {mode==='room'&&room&&opened<total&&<><button className="text-sm text-gray-500 underline" onClick={async()=>{const g=guessText.trim(); if(g&&supabase){const {error}=await supabase.from('guesses').upsert({room_id:room.id,anon_id:anonId,nickname:nickname||'익명',guess:g},{onConflict:'room_id,anon_id'}); if(error){setToast('추리 저장에 실패했어요.');return;} setGuessText(''); void loadRoomDistance(room.id);}}}>추리 남기기 · {guessCount}명 참여</button><input value={guessText} onChange={e=>setGuessText(e.target.value)} placeholder="무슨 사진일까요?" className="border-2 border-[#143A25] rounded-2xl px-3 py-2 bg-white" /></>}
      {opened>=total&&total>0&&<div className="text-center font-black text-lg">🎉 완성! 전체 사진이 공개됐어요{mvp&&<div className="text-sm font-bold text-gray-500">MVP: {mvp}</div>}{guesses.length>0&&<div className="text-sm font-medium text-gray-600">{guesses.map(g=>`${g.nickname}: ${g.guess}`).join(' · ')}</div>}<button className="block mx-auto mt-1 text-sm underline" onClick={()=>{let n=0;setReplay(0);const iv=setInterval(()=>{n+=Math.ceil(total/30);if(n>=total){setReplay(null);clearInterval(iv);}else setReplay(n);},100);}}>리플레이 다시 보기</button></div>}
      {roomSheet&&<div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={()=>setRoomSheet(false)}><div className="bg-white w-full rounded-t-3xl p-6 space-y-3" onClick={e=>e.stopPropagation()}><div className="w-10 h-1 rounded-full bg-neutral-300 mx-auto mb-2"/><p className="text-xs text-neutral-400">진행 중인 방</p><button onClick={()=>{setRoomSheet(false);setMode('solo');}} className="w-full flex justify-between py-3 font-semibold"><span>혼자 열기</span><span>{mode==='solo'?'✓':''}</span></button>{JSON.parse(localStorage.getItem('wp-my-rooms')||'[]').map((r:any)=><button key={r.code} onClick={()=>{setRoomSheet(false);setMode('room');void joinRoom(r.code);}} className="w-full flex justify-between py-3 font-semibold"><span>{r.name}</span><span>{room?.code===r.code?'✓ 현재 방':r.code}</span></button>)}<p className="text-xs text-neutral-400 pt-2">완성한 퍼즐</p><p className="text-xs text-neutral-400">완주한 퍼즐이 여기에 모여요</p><button onClick={()=>{setRoomSheet(false);setMode('room');setCreateView(true);}} className="w-full py-4 rounded-2xl bg-[#1A1A1A] text-white font-bold">+ 새 방 만들기</button><button onClick={()=>{setRoomSheet(false);setMode('room');setRoom(null);}} className="w-full text-xs text-neutral-400">초대 코드로 입장</button><button onClick={()=>{setRoomSheet(false);setEntered(false);}} className="w-full text-sm text-gray-500 underline">처음 화면 보기</button></div></div>}
      {photoPopup&&room&&<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center px-5"><div className="bg-[#E8F2DF] w-full max-w-sm rounded-3xl border-t-2 border-[#143A25] p-6 space-y-3"><h2 className="font-black text-xl">내 사진 제출하기</h2><input value={nickname} onChange={e=>{setNickname(e.target.value);localStorage.setItem('wp-nick',e.target.value);}} placeholder="닉네임" className="w-full border-2 border-[#143A25] rounded-2xl px-3 py-3 bg-white" /><label className="block w-full py-4 text-center rounded-[18px] bg-[#FFD23F] border-2 border-[#143A25] shadow-[0_5px_0_#143A25] font-black cursor-pointer">내 사진 제출하기<input type="file" accept="image/*" className="hidden" onChange={e=>void submitCollagePhoto(e.target.files?.[0])}/></label><button onClick={()=>setPhotoPopup(false)} className="w-full py-3 rounded-[18px] bg-white border-2 border-[#143A25] font-bold">나중에 할게요</button></div></div>}
      {sheet&&<div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={()=>setSheet(false)}><div className="bg-white w-full rounded-t-3xl p-5 max-h-[70vh] overflow-y-auto space-y-2" onClick={e=>e.stopPropagation()}><h2 className="font-black">참여자 {participants.length}명</h2>{participants.map(p=><div key={p.nickname} className="flex justify-between text-sm"><span className="font-bold">{p.nickname}</span><span className="text-gray-500">{(p.m/1000).toFixed(2)}km · {p.tiles}칸</span></div>)}</div></div>}
      {toast && <div className="fixed bottom-5 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-sm px-4 py-2.5 rounded-full shadow" onClick={() => setToast('')}>{toast}</div>}
    </div>
  );
}
