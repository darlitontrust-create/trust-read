'use strict';
{
const $=i=>document.getElementById(i),R=document.documentElement;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=n=>`<svg class="i"><use href="#i-${n}"/></svg>`;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const MOODS=[['😍','Amei','p'],['😂','Ri','y'],['😢','Triste','b'],['😱','Chocado','r'],['😰','Tenso','b'],['😡','Raiva','r'],['🤢','Nojo','g'],['🤔','Refleti','g'],['💡','Ideia','y']];
const COLS=[['y','Amarelo'],['p','Rosa'],['b','Azul'],['g','Verde'],['r','Coral']];
const FONTS={Literata:'Literata,Georgia,serif',Crimson:'"Crimson Text",Georgia,serif',Atkinson:'"Atkinson Hyperlegible",Verdana,sans-serif'};

/* ---------- preferências deste aparelho ---------- */
let pref={theme:'auto',fs:20,font:'Literata',lh:1.55,mg:1,loc:'pag',fx:'fold',bd:'cla',ord:'rec'};
try{Object.assign(pref,JSON.parse(localStorage.getItem('tr-pref')||'{}'))}catch{}
const savePref=()=>{try{localStorage.setItem('tr-pref',JSON.stringify(pref))}catch{}};
const mq=matchMedia('(prefers-color-scheme:dark)');
const isDark=()=>pref.theme==='auto'?(R.dataset.theme?R.dataset.theme==='dark':mq.matches):pref.theme==='dark';
function theme(){const d=isDark();R.classList.toggle('d',d);document.querySelectorAll('.th').forEach(b=>{b.innerHTML=ic(d?'sun':'moon');b.title=d?'Tema claro':'Tema escuro'})}
mq.addEventListener('change',theme);
const themeObs=new MutationObserver(theme);themeObs.observe(R,{attributes:true,attributeFilter:['data-theme']});
document.querySelectorAll('.th').forEach(b=>b.onclick=()=>{pref.theme=isDark()?'light':'dark';savePref();theme()});
theme();

/* ---------- dados: aparelho (IndexedDB) + conta (db privado) ---------- */
const KINDS=['books','notes','prog','log','user'],M={user:new Map,books:new Map,notes:new Map,prog:new Map,log:new Map},dirty=new Set;
let idb=null,remote=null,syncState='local',seen={};
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const mem=new Map;
const kv=(mode='readonly')=>idb.transaction('kv',mode).objectStore('kv');
async function put(k,v){mem.set(k,v);try{if(idb)await req(kv('readwrite').put(v,k))}catch{}}
async function rm(k){mem.delete(k);try{if(idb)await req(kv('readwrite').delete(k))}catch{}}
async function get(k){if(mem.has(k))return mem.get(k);try{return idb?await req(kv().get(k)):undefined}catch{}}
async function openLocal(who=''){
  try{const o=indexedDB.open('trustread'+who,1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');
    idb=await Promise.race([req(o),new Promise((_,n)=>setTimeout(n,4000))]);
    const ks=await req(kv().getAllKeys());
    for(const k of ks){const [a,id]=String(k).split('/');if(M[a]){const w=await req(kv().get(k));if(w.x!==1)M[a].set(id,w.v);if(w.d)dirty.add(k)}}
  }catch{idb=null}
}
const chains={};
function push(kind,id){ // grava na conta, uma escrita por vez em cada documento
  const k=kind+'/'+id;if(!remote)return;
  chains[k]=(chains[k]||Promise.resolve()).then(async()=>{
    if(!dirty.has(k))return;const v=M[kind].get(id),ref=remote.col(kind).doc(id);
    for(let t=0;t<2;t++)try{
      if(v){if(kind==='books')await pushText(id,v);await ref.set(JSON.parse(JSON.stringify(v)))}
      else{await ref.delete();if(kind==='books')for(let i=0;i<40;i++){const r=remote.col('text').doc(id+'_'+i);if(!(await r.get()).exists)break;await r.delete()}}
      if(M[kind].get(id)===v){dirty.delete(k);v?put(k,{v,d:0}):rm(k)}
      setSync('ok');return
    }catch(e){if(e?.code!=='unavailable'){setSync(e?.code==='quota_exceeded'?'full':'err');return}await new Promise(r=>setTimeout(r,800+Math.random()*900))}
    setSync('err')});
}
const sent=new Set;
async function pushText(id,b){if(sent.has(id)||b.up)return;const t=await get('text/'+id);if(!t)return;
  for(let i=0;i<t.length;i++)await remote.col('text').doc(id+'_'+i).set({b:id,j:t[i]});sent.add(id)}
let gone=false;
function save(kind,id,v){if(gone)return;const k=kind+'/'+id;v?M[kind].set(id,v):M[kind].delete(id);dirty.add(k);put(k,v?{v,d:1}:{v:null,d:1,x:1});push(kind,id)}
async function loadText(b){
  let t=await get('text/'+b.id);
  if(!t&&remote){t=[];for(let i=0;i<b.n;i++){const s=await remote.col('text').doc(b.id+'_'+i).get();if(!s.exists)return null;t.push(s.data().j)}put('text/'+b.id,t)}
  return t?t.flatMap(j=>JSON.parse(j)):null;
}
function chunk(bl){const out=[];let c=[],n=2;for(const b of bl){const s=JSON.stringify(b);if(n+s.length>70000&&c.length){out.push('['+c.join(',')+']');c=[];n=2}c.push(s);n+=s.length+1}out.push('['+c.join(',')+']');return out}
function setSync(s){syncState=s;$('sync').textContent={local:'Sua estante está salva neste aparelho.',ok:'Estante, notas e ponto de leitura sincronizados na sua conta.',err:'Não consegui sincronizar agora. Tudo continua salvo neste aparelho.',full:'O espaço da sua conta para este app acabou. Exclua um livro para voltar a sincronizar.'}[s]}
async function openRemote(){
  try{
    if(fb)remote=fb.remote;
    else{if(!window.claude?.use)return settle();
      const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);const id=await user?.id();
      if(!db||!id)return settle();
      remote={col:k=>db.collection(`data/users/${id}/lists/${k}`)}}
    for(const kind of KINDS)remote.col(kind).onSnapshot(s=>{
      const ids=new Set;let ch=false;
      for(const d of s.docs){ids.add(d.id);const k=kind+'/'+d.id;if(dirty.has(k))continue;const v=d.data();
        if(kind==='prog'&&(M.prog.get(d.id)?.at||0)>v.at)continue;
        if(JSON.stringify(M[kind].get(d.id))!==JSON.stringify(v)){M[kind].set(d.id,v);put(k,{v,d:0});ch=true}}
      if(!s.metadata.fromCache){
        for(const x of [...M[kind].keys()])if(!ids.has(x)&&!dirty.has(kind+'/'+x)&&!s.metadata.hasPendingWrites){M[kind].delete(x);rm(kind+'/'+x);ch=true}
        if(!seen[kind]){seen[kind]=1;for(const k of dirty)if(k.startsWith(kind+'/'))push(kind,k.split('/')[1]);if(KINDS.every(x=>seen[x])){if(syncState==='local')setSync('ok');settle()}}
      }
      if(ch)changed(kind);
      if(kind==='prog'&&ch&&book){const r=M.prog.get(book.id);if(r&&r.pos!==pos&&!moved){pos=clamp(r.pos,0,book.len-1);layout()}else if(r)hud()}
    },()=>{setSync('err');settle()});
  }catch{settle()}
}
let settled=false;
function settle(){if(settled)return;settled=true;lib()}
let fb=null;
function changed(kind){if(!book){lib();if(scr==='p')evo()}else if(kind==='notes'){const f=notesOf(book.id).map(n=>n.id+n.at).join();if(f!==noteSig){repaint()}}}

/* ---------- estante ---------- */
const notesOf=id=>[...M.notes.values()].filter(n=>n.b===id).sort((a,b)=>a.s-b.s||a.at-b.at);
/* o progresso salvo é a posição no texto (pos); página e percentual são só formas de mostrar */
const toPct=(o,len)=>clamp(Math.floor(o/len*100),0,99);
const pct=b=>{const p=M.prog.get(b.id);return p?p.end?100:toPct(p.pos,b.len):0};
const HUES=['#26423f','#4a2c52','#7a2e2a','#24446b','#5a4a1f'];
function cover(b){return /^data:image\/(png|jpeg|webp);base64,/.test(b.cover||'')?`<img alt="Capa de ${esc(b.title)}" src="${esc(b.cover)}">`:`<div class="gen" style="background:${HUES[(b.title||'').length%5]}"><span>${esc(b.title||'Sem título')}</span><small>${esc(b.author)}</small></div>`}
const stars=n=>n?`<span class="str" role="img" aria-label="${n} de 5 estrelas">${'★'.repeat(n)}<s>${'★'.repeat(5-n)}</s></span>`:'<span class="str"></span>';
const stat=b=>{const p=M.prog.get(b.id);return p?.end||p?.fin?'lido':p?'lendo':'quero'},STAT=[['','Todos'],['lendo','Lendo'],['quero','Quero ler'],['lido','Lidos']];
let fSt='',fGe='';
const last=b=>M.prog.get(b.id)?.at||b.at||0;
function lib(){
  me();
  const bs=[...M.books.values()].sort((a,b)=>last(b)-last(a)),h=bs[0];
  $('hero').hidden=!h;$('empty').hidden=!!h;$('shelf').style.visibility=h?'':'hidden';
  if(!h){if(settled){$('et').textContent='Sua estante está vazia';$('ep').textContent='Escolha um PDF com texto. O Trust Read remonta os parágrafos para a letra se ajustar à sua tela, e guarda suas notas e o ponto onde você parou.';$('imp2').hidden=false}$('books').innerHTML='';return}
  $('hcv').innerHTML=cover(h);$('ht').textContent=h.title;$('hb').textContent=h.author||'';const p=pct(h);$('hp').style.width=p+'%';
  const ns=notesOf(h.id);$('hs').textContent=`${p}% lido`+(ns.length?`, ${ns.length} ${ns.length>1?'notas':'nota'}`:'');
  $('hgo').textContent=p===100?'Abrir livro':M.prog.get(h.id)?'Continuar lendo':'Começar a ler';
  $('hgo').onclick=$('hcv').onclick=()=>openBook(h.id);$('hre').hidden=p!==100;$('hre').onclick=async()=>{const o=M.prog.get(h.id)?.pos||0;await openBook(h.id,0);undoTo(o,'Voltou ao início')};$('hed').onclick=()=>edit(h.id);
  $('moodrow').textContent=ns.filter(n=>n.m).slice(-12).map(n=>n.m).join('');
  const gs=[...new Set(bs.map(b=>b.gen).filter(Boolean))].sort((x,y)=>x.localeCompare(y));if(!gs.includes(fGe))fGe='';
  $('gens').innerHTML=[...new Set([...gs,'Suspense','Romance','Ficção científica','Fantasia','Terror','Biografia','História','Negócios','Tecnologia','Autoajuda','Poesia'])].map(g=>`<option value="${esc(g)}">`).join('');
  $('fst').innerHTML=STAT.map(([k,t])=>`<button data-s="${k}" aria-pressed="${fSt===k}">${t} ${k?bs.filter(b=>stat(b)===k).length:bs.length}</button>`).join('');
  $('fge').hidden=!gs.length;$('fge').innerHTML='<option value="">Todos os gêneros</option>'+gs.map(g=>`<option${g===fGe?' selected':''}>${esc(g)}</option>`).join('');$('ford').value=pref.ord;
  const cmp={est:(x,y)=>(y.est||0)-(x.est||0),tit:(x,y)=>x.title.localeCompare(y.title),aut:(x,y)=>(x.author||'').localeCompare(y.author||'')}[pref.ord];
  const vs=bs.filter(b=>(!fSt||stat(b)===fSt)&&(!fGe||b.gen===fGe));if(cmp)vs.sort(cmp);
  $('books').innerHTML=vs.map(b=>`<div class="bk"><button class="cv" data-o="${esc(b.id)}" aria-label="Abrir ${esc(b.title)}">${cover(b)}</button><h3>${esc(b.title)}</h3>${b.gen?`<span class="ge">${esc(b.gen)}</span>`:''}${stars(b.est)}<div class="bar"><i style="width:${pct(b)}%"></i></div><div class="m"><span>${pct(b)}%</span><button class="ic" data-e="${esc(b.id)}" aria-label="Editar e classificar ${esc(b.title)}">${ic('pen')}</button></div></div>`).join('')||'<p style="grid-column:1/-1;color:var(--mut)">Nenhum livro com esse filtro.</p>';
}
$('books').onclick=e=>{const o=e.target.closest('[data-o]'),d=e.target.closest('[data-e]');if(o)openBook(o.dataset.o);else if(d)edit(d.dataset.e);};
$('fst').onclick=e=>{const b=e.target.closest('button');if(b){fSt=b.dataset.s;lib()}};$('fge').onchange=e=>{fGe=e.target.value;lib()};$('ford').onchange=e=>{pref.ord=e.target.value;savePref();lib()};
$('imp1').onclick=$('imp2').onclick=()=>$('fpdf').click();
$('fpdf').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)importPdf(f)};
addEventListener('dragover',e=>{if(!book){e.preventDefault();document.body.classList.add('drop')}});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drop')});
addEventListener('drop',e=>{document.body.classList.remove('drop');if(book)return;e.preventDefault();const f=e.dataTransfer.files[0];if(f)importPdf(f)});

/* ---------- importar / editar ---------- */
let ed=null;
function edShow(){ // ed={id,isNew,cover,blocks,first,busy}
  $('ecv').innerHTML=cover({title:$('et1').value,author:$('et2').value,cover:ed.cover});$('ec1').hidden=!ed.first;$('eok').disabled=!!ed.busy;$('edel').hidden=ed.isNew;$('edel').textContent='Excluir livro';$('rate').innerHTML=[1,2,3,4,5].map(n=>`<button type="button" data-n="${n}" class="${n<=(ed.est||0)?'on':''}" aria-pressed="${n===ed.est}" aria-label="${n} ${n>1?'estrelas':'estrela'}">★</button>`).join('')}
$('rate').onclick=e=>{const b=e.target.closest('button');if(!b)return;const n=+b.dataset.n;ed.est=ed.est===n?0:n;edShow();$('rate').children[n-1].focus()};
function edit(id){const b=M.books.get(id);ed={id,cover:b.cover,est:b.est||0};$('ege').value=b.gen||'';$('edh').textContent='Editar e classificar';$('et1').value=b.title;$('et2').value=b.author||'';$('ist').textContent='';edShow();$('ed').showModal()}
$('et1').oninput=$('et2').oninput=()=>ed&&edShow();
$('ecb').onclick=()=>$('fimg').click();$('ec0').onclick=()=>{ed.cover='';edShow()};$('ec1').onclick=()=>{ed.cover=ed.first;edShow()};
$('fimg').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!ed)return;
  try{const u=URL.createObjectURL(f),im=new Image;im.src=u;await im.decode();ed.cover=shrink(im,im.naturalWidth,im.naturalHeight);URL.revokeObjectURL(u);edShow()}catch{$('ist').textContent='Não consegui abrir essa imagem. Tente um arquivo PNG ou JPG.'}};
function shrink(src,w,h){const k=Math.min(1,720/w,1080/h),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(src,0,0,c.width,c.height);let q=.88,d;do{d=c.toDataURL('image/jpeg',q);q-=.12}while(d.length>180000&&q>.2);return d}
$('ex').onclick=()=>$('ed').close();$('ed').onclose=()=>{ed=null};
$('edel').onclick=()=>{if($('edel').textContent!=='Confirmar exclusão'){$('edel').textContent='Confirmar exclusão';$('ist').textContent='Isso apaga o livro, as notas e o ponto de leitura. Não dá para desfazer.';return}
  const id=ed.id;for(const n of notesOf(id))save('notes',n.id,null);if(M.prog.has(id))save('prog',id,null);save('books',id,null);rm('text/'+id);$('ed').close();if(book){saveProg.drop();closeBook()}else{lib();if(scr==='p')evo()}toast('Livro excluído')};
$('ed').querySelector('form').onsubmit=async e=>{e.preventDefault();if(!ed||ed.busy)return;const b={...(M.books.get(ed.id)||{}),id:ed.id,title:$('et1').value.trim()||'Sem título',author:$('et2').value.trim(),cover:ed.cover||'',gen:$('ege').value.trim(),est:ed.est||0};
  if(ed.isNew){const t=chunk(ed.blocks);b.n=t.length;b.len=ed.blocks.reduce((a,x)=>a+x.t.length+1,0);b.at=Date.now();await put('text/'+b.id,t)}
  save('books',b.id,b);const nw=ed.isNew;$('ed').close();if(book)book=b;else{if(nw){fSt=fGe='';go2('e')}lib();if(scr==='p')evo()}};
const PDFV='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let pdfjs=null;
function loadPdfjs(){return pdfjs??=new Promise((ok,no)=>{const s=document.createElement('script');s.src=PDFV+'pdf.min.js';s.onload=()=>{pdfjsLib.GlobalWorkerOptions.workerSrc=PDFV+'pdf.worker.min.js';ok(pdfjsLib)};s.onerror=()=>{pdfjs=null;no(Error('lib'))};document.head.append(s)})}
async function importPdf(f){
  const me=ed={id:uid(),isNew:true,cover:'',busy:true};$('edh').textContent='Importar PDF';$('et1').value=f.name.replace(/\.pdf$/i,'').replace(/[_-]+/g,' ').trim();$('et2').value='';$('ege').value='';edShow();$('ist').textContent='Abrindo o PDF…';$('ed').showModal();
  try{
    const lib=await loadPdfjs(),pdf=await lib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;
    const info=(await pdf.getMetadata().catch(()=>({}))).info||{};if(ed!==me)return;
    if(info.Title?.trim()&&!/^(untitled|microsoft word)/i.test(info.Title))$('et1').value=info.Title.trim();if(info.Author)$('et2').value=info.Author.trim();
    const pg=await pdf.getPage(1),v0=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(3,720/v0.width)}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
    try{await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;me.first=me.cover=shrink(c,c.width,c.height)}catch{}
    if(ed!==me)return;edShow();
    const lines=[];let chars=0;
    for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),v=p.getViewport({scale:1}),t=await p.getTextContent();if(ed!==me){pdf.destroy();return}const l=toLines(t.items,v,i);l.forEach(x=>chars+=x.t.length);lines.push(...l);p.cleanup();if(i%5===0||i===pdf.numPages)$('ist').textContent=`Lendo página ${i} de ${pdf.numPages}…`}
    const n=pdf.numPages;pdf.destroy();
    if(chars<40*n){$('ist').textContent='Este PDF é só imagem (escaneado), sem texto. Para a letra se ajustar à tela, ele precisa ter texto digitado ou passar por reconhecimento de texto antes.';return}
    me.blocks=toBlocks(lines,n);me.busy=false;edShow();$('ist').textContent=`Pronto: ${n} ${n>1?'páginas lidas':'página lida'}. Confira o título e a capa e salve.`;
  }catch(e){if(ed!==me)return;$('ist').textContent=e?.name==='PasswordException'?'Este PDF tem senha. Remova a senha e importe de novo.':e?.message==='lib'?'Não consegui carregar o leitor de PDF. Confira sua internet e tente de novo.':'Não consegui ler este arquivo. Confira se ele é um PDF válido.'}
}
function toLines(items,v,pg){const L=[];let c=null;const [vx,vy]=v.viewBox;
  for(const it of items){if(!it.str)continue;const h=Math.hypot(it.transform[2],it.transform[3])||it.height||10,x=it.transform[4]-vx,y=it.transform[5]-vy;
    if(!it.str.trim()){if(c&&!c.t.endsWith(' '))c.t+=' ';continue}
    if(!c||Math.abs(y-c.y)>h*.55||x<c.x1-h*3){c={x0:x,x1:x,y,t:'',hs:[],pg,H:v.viewBox[3]-vy};L.push(c)}
    if(c.t&&!c.t.endsWith(' ')&&x-c.x1>h*.16)c.t+=' ';
    c.t+=it.str;c.x1=x+it.width;c.hs.push([it.str.length,h])}
  for(const l of L){l.t=l.t.replace(/\s+/g,' ').trim();l.h=l.hs.sort((a,b)=>b[0]-a[0])[0][1]}
  return L.filter(l=>l.t)}
const med=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1]||0};
function toBlocks(L,np){
  const edge=l=>l.y>l.H*.915||l.y<l.H*.085,key=l=>l.t.replace(/\d+/g,'#'),cnt={};for(const l of L)if(edge(l))cnt[key(l)]=(cnt[key(l)]||0)+1;
  L=L.filter(l=>!(edge(l)&&(/^[\divxlc.\s–-]{1,9}$/i.test(l.t)||cnt[key(l)]>=Math.max(3,np*.2)||(np<8&&/\d$/.test(l.t)&&l.t.length<30))));
  const H=med(L.flatMap(l=>Array(Math.ceil(l.t.length/20)).fill(l.h))),by={};for(const l of L)(by[l.pg]??=[]).push(l);
  const gap=med(L.slice(1).map((l,i)=>l.pg===L[i].pg?L[i].y-l.y:0).filter(g=>g>H*.8&&g<H*3))||H*1.4;
  for(const k in by){const a=by[k].filter(l=>Math.abs(l.h-H)<H*.15),q=a.length>4?a:by[k],s=q.map(l=>l.x0).sort((x,y)=>x-y);by[k].L=s[Math.floor(s.length*.12)];by[k].R=Math.max(...q.map(l=>l.x1))}
  const B=[];let p=null,cur=null;
  for(const l of L){const g=by[l.pg],big=l.h>H*1.18&&l.t.length<140,same=p&&p.pg===l.pg;
    if(/^[*•·⁂~\s]{1,9}$/.test(l.t)&&/[*⁂~]/.test(l.t)){B.push({k:'s',t:''});cur=null;p=l;continue}
    const k=big?'h':'p',ind=l.x0-g.L>H*.7&&l.x0-g.L<H*6,pg0=p&&by[p.pg],short=p&&p.x1<pg0.R-(pg0.R-pg0.L)*.12&&/[.!?…:”"»]$/.test(p.t);
    const nw=!cur||cur.k!==k||(k==='p'&&(ind||short||(same&&p.y-l.y>gap*1.55)))||(k==='h'&&same&&p.y-l.y>l.h*2.2);
    if(nw){cur={k,t:l.t};if(k==='p'&&(!B.length||B.at(-1).k!=='p'))cur.c=1;B.push(cur)}
    else if((/[a-zà-ú][-\u00ad‐]$/.test(cur.t)&&/^[a-zà-ú]/.test(l.t)||/[A-ZÀ-Ú]{2}[-\u00ad‐]$/.test(cur.t)&&/^[A-ZÀ-Ú]{2}/.test(l.t)))cur.t=(/^(l[oa]s?|se|me|te|lhes?|nos)\b/.test(l.t)&&!cur.t.endsWith('\u00ad')?cur.t:cur.t.slice(0,-1))+l.t;
    else cur.t+=' '+l.t;
    p=l}
  for(const b of B)if(b.c&&b.t.length<80)delete b.c;
  return B}

/* ---------- leitor ---------- */
let book=null,BL=[],S=[],pos=0,view=0,views=1,cols=1,nc=1,cw=0,noteSig='',anchorLock=0,openTok=0;
let moved=false;
const GAP=56,flow=$('flow');
async function openBook(id,at){
  const b=M.books.get(id),tk=++openTok;if(!b)return;const t=await loadText(b).catch(()=>null);if(tk!==openTok)return;
  if(!t){toast('Não achei o texto deste livro. Confira sua internet e tente de novo.');return}
  book=b;BL=t;S=[];let o=0;for(const x of BL){S.push(o);o+=x.t.length+1}
  pos=at??M.prog.get(id)?.pos??0;try{sessionStorage.setItem('tr-open',id)}catch{}
  $('rt').textContent=b.title;moved=false;act=Date.now();$('rd').hidden=false;$('rd').classList.remove('zen');$('lib').inert=true;hideSel();repaint();
  document.fonts?.ready.then(()=>book===b&&layout())}
function closeBook(){tick();saveProg.now();$('fold')?.remove();book=null;openTok++;$('rd').hidden=true;$('lib').inert=false;flow.innerHTML='';try{sessionStorage.removeItem('tr-open')}catch{}lib();if(scr==='p')evo()}
$('bk').onclick=closeBook;
function para(i){const b=BL[i],s=S[i],T=b.t;if(b.k==='s')return'<div class="s" data-i="'+i+'">***</div>';
  const N=notesOf(book.id).filter(n=>n.s<s+T.length+1&&n.e>=s),cut=new Set([0,T.length]);
  for(const [a,z] of [...(b.i||[]),...(b.u||[])]){cut.add(a);cut.add(z)}
  for(const n of N){cut.add(clamp(n.s-s,0,T.length));cut.add(clamp(n.e-s,0,T.length))}if(b.c&&/^[\p{L}]/u.test(T))cut.add(1);
  const c=[...cut].sort((x,y)=>x-y);let h='';const badge=n=>n.m||n.t?`<i class="em" data-n="${esc(n.id)}" data-m="${esc(n.m||'📝')}" role="button" aria-label="Abrir nota"></i>`:'';
  for(const n of N)if(n.s===n.e&&n.s===s)h+=badge(n);
  for(let j=0;j<c.length-1;j++){const a=c[j],z=c[j+1];let x=esc(T.slice(a,z));
    if((b.u||[]).some(r=>r[0]<=a&&r[1]>=z))x=`<span class="sc">${x}</span>`;if((b.i||[]).some(r=>r[0]<=a&&r[1]>=z))x=`<em>${x}</em>`;
    if(j===0&&b.c&&z===1)x=`<b>${x}</b>`;
    const m=N.filter(n=>n.s-s<=a&&n.e-s>=z&&n.e>n.s).at(-1);if(m)x=`<mark class="${esc(m.c||'y')}" data-n="${esc(m.id)}">${x}</mark>`;
    h+=x;for(const n of N)if(n.e-s===z&&!(n.s===n.e&&n.s===s))h+=badge(n)}
  return b.k==='h'?`<h2 data-i="${i}">${h}</h2>`:`<p data-i="${i}"${b.c?' class="c"':''}>${h}</p>`}
function repaint(){noteSig=notesOf(book.id).map(n=>n.id+n.at).join();flow.innerHTML=BL.map((_,i)=>para(i)).join('');layout()}
let sheet={x:0,y:0,w:0,h:0};
function layout(){
  if(!book)return;$('fold')?.remove();const st=$('stage'),W=st.clientWidth,wide=W>760,cla=pref.bd!=='lis',side=wide?(W>=1080?112:98):[18,26,38][pref.mg];
  const rd=$('rd').classList;rd.toggle('cla',cla);rd.toggle('pil',cla&&wide);const wt=wide?34:16;Object.assign($('win').style,{top:wt+'px',bottom:wt+'px'});
  nc=W>=1080?2:1;const max=[36,31,26][pref.mg]*pref.fs*(nc===2?.95:1);
  cw=Math.floor(Math.min((W-2*side-(nc-1)*GAP)/nc,max));const w=cw*nc+GAP*(nc-1),s=$('win').style;s.width=w+'px';s.left=Math.round((W-w)/2)+'px';
  const px=wide?42:0,py=wide?8:0;sheet=wide?{x:Math.round((W-w)/2)-px,y:py,w:w+2*px,h:st.clientHeight-2*py-6}:{x:0,y:0,w:W,h:st.clientHeight};
  $('pp').className='pp'+(nc===2?' two':'');Object.assign($('pp').style,{left:sheet.x+'px',top:sheet.y+'px',width:sheet.w+'px',height:sheet.h+'px'});
  const lhp=Math.round(pref.fs*pref.lh),h=Math.floor((st.clientHeight-2*wt)/lhp)*lhp;
  Object.assign(flow.style,{height:h+'px',columnWidth:cw+'px',columnGap:GAP+'px',fontFamily:FONTS[pref.font]||FONTS.Literata,fontSize:pref.fs+'px',lineHeight:lhp+'px',transition:'none'});
  const e=flow.lastElementChild,r=e?.getClientRects();cols=r?.length?Math.round((r[r.length-1].left-flow.getBoundingClientRect().left)/(cw+GAP))+1:1;views=Math.ceil(cols/nc);
  show(Math.floor(colOf(pos)/nc),false);flow.offsetWidth;flow.style.transition=''}
function show(v,user=true){view=clamp(v,0,views-1);flow.style.transform=`translateX(${-view*nc*(cw+GAP)}px)`;if(user){moved=true;const o=pos;pos=offAt(view*nc);tick(step?Math.max(0,pos-o):0);saveProg()}hud()}
function idxAt(o){let a=0,z=S.length-1;while(a<z){const m=(a+z+1)>>1;S[m]<=o?a=m:z=m-1}return a}
function pointAt(o){const i=idxAt(o),el=flow.children[i];let r=o-S[i];const w=document.createTreeWalker(el,4);let n,l=null;while(n=w.nextNode()){l=n;if(r<n.length)return[n,r];r-=n.length}return l?[l,l.length]:[el,0]}
function colOf(o){const [n,k]=pointAt(o),base=flow.getBoundingClientRect().left;let q;if(n.nodeType===3&&n.length){const r=document.createRange(),a=Math.min(k,n.length-1);r.setStart(n,a);r.setEnd(n,a+1);const c=r.getClientRects();q=c[c.length-1]}q??=(n.nodeType===3?n.parentElement:n).getBoundingClientRect();return Math.max(0,Math.floor((q.left-base+GAP/2)/(cw+GAP)))}
function offAt(c){if(c<=0)return 0;let a=0,z=book.len-1;while(a<z){const m=(a+z)>>1;colOf(m)>=c?z=m:a=m+1}return a}
const atEnd=()=>view>=views-1;
const perc=o=>toPct(o,book.len);
function bookPage(o){let r='';for(let i=0;i<BL.length&&S[i]<=o;i++)for(const [a,l] of BL[i].pg||[])if(S[i]+a<=o)r=l;return r}
const hasPg=()=>BL.some(b=>b.pg);
const label=o=>pref.loc==='pct'?perc(o)+'%':pref.loc==='liv'&&hasPg()?'p. '+bookPage(o)+' do livro':'Página '+(Math.floor(colOf(o)/1)+1);
function hud(){
  const p=view*nc+1;$('loc').textContent=pref.loc==='pct'?(atEnd()?100:perc(pos))+'%':pref.loc==='liv'&&hasPg()?`p. ${bookPage(pos)} do livro`:nc===2&&p<cols?`Páginas ${p}–${p+1} de ${cols}`:`Página ${p} de ${cols}`;
  const lb=$('loc');lb.style.minWidth=Math.max(parseFloat(lb.style.minWidth)||0,Math.ceil(lb.getBoundingClientRect().width))+'px';
  $('sl').max=views-1;$('sl').value=view;$('sl').style.setProperty('--f',(views>1?view/(views-1)*100:0)+'%');$('sl').setAttribute('aria-valuetext',$('loc').textContent);$('sl').disabled=views<2;
  const min=Math.ceil((book.len-pos)/1250);$('left').textContent=atEnd()?'Fim':`cerca de ${min>90?Math.round(min/60)+' h':min+' min'} restantes`;
  $('pv').disabled=view===0;$('nx').disabled=atEnd();
  const m=M.prog.get(book.id)?.mark,on=m!=null&&inView(m);$('rib').hidden=!on;$('mk').setAttribute('aria-pressed',on);$('btxt').textContent=on?'Marcado':'Parei aqui';$('mk').setAttribute('aria-label',on?'Remover marca de onde parei':'Marcar que parei aqui')}
const inView=o=>Math.floor(colOf(o)/nc)===view;
/* tempo de leitura: conta entre ações, até 3 min parado por página */
let act=0,step=false,dev='d';try{dev=localStorage.getItem('tr-dev')||uid();localStorage.setItem('tr-dev',dev)}catch{dev=uid()}
const day=(d=new Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
let pend=null;
function tick(ch=0){const n=Date.now(),ms=act&&!document.hidden?Math.min(n-act,180000):0;act=n;if(!book||ms<300&&!ch)return;const k=day()+'_'+dev,l=pend&&pend.k===k?pend.v:structuredClone(M.log.get(k)||{d:day(),ms:0,ch:0,b:{}});if(pend&&pend.k!==k)save('log',pend.k,pend.v);
  l.ms+=ms;l.ch+=ch;const b=l.b[book.id]??={ms:0,ch:0};b.ms+=ms;b.ch+=ch;pend={k,v:l}}
const saveProg=(()=>{let t=0;const now=()=>{clearTimeout(t);if(pend){save('log',pend.k,pend.v);pend=null}if(!t||!book)return;t=0;const o=M.prog.get(book.id)||{},end=atEnd()&&views>1?1:0,n=Date.now();save('prog',book.id,{...o,pos,end,at:n,st:o.st||n,...(end&&!o.fin?{fin:n}:{})});if(end&&!o.fin&&!book.est){const id=book.id;toast('Você terminou o livro','Classificar',()=>edit(id))}};const f=()=>{clearTimeout(t);t=setTimeout(now,900)};f.now=now;f.drop=()=>{clearTimeout(t);t=0;pend=null};return f})();
addEventListener('pagehide',()=>saveProg.now());document.addEventListener('visibilitychange',()=>{if(document.hidden){const h=act;if(h&&book){const n=Date.now();act=n;const ms=Math.min(n-h,180000);const D=day()+'_'+dev,l=pend?.k===D?pend.v:structuredClone(M.log.get(D)||{d:day(),ms:0,ch:0,b:{}});l.ms+=ms;(l.b[book.id]??={ms:0,ch:0}).ms+=ms;pend={k:D,v:l}}saveProg.now()}act=Date.now()});
const go=o=>{pos=clamp(o,0,book.len-1);show(Math.floor(colOf(pos)/nc),false);saveProg()};
$('mk').onclick=()=>{const o=M.prog.get(book.id)||{},was=o.mark!=null&&inView(o.mark);save('prog',book.id,{...o,pos,mark:was?null:pos,at:Date.now()});hud();toast(was?'Marca removida':'Marcado: você parou aqui')};
$('loc').onclick=()=>{const l=['pag','pct',...(hasPg()?['liv']:[])];pref.loc=l[(Math.max(0,l.indexOf(pref.loc))+1)%l.length];savePref();hud()};
let from=null;
function undoTo(o,m){toast(m,'Voltar para '+label(o).replace('Página','página'),()=>book&&go(o))}
$('sl').oninput=e=>{$('fold')?.remove();from??=pos;show(+e.target.value)};
$('sl').onchange=()=>{const o=from;from=null;if(o!=null&&Math.abs(o-pos)>book.len*.03)undoTo(o,'Você mudou de posição')};
/* folhear: a folha gira sobre a lombada, com o texto antigo na frente e o novo no verso */
const calm=matchMedia('(prefers-reduced-motion:reduce)');
function snap(v){ // cópia leve: só os parágrafos visíveis naquela página
  const c0=v*nc,f=flow.cloneNode(false),i0=idxAt(offAt(c0)),z=c0+nc>=cols?BL.length-1:idxAt(Math.max(0,offAt(c0+nc)-1)),fr=flow.getBoundingClientRect(),r=flow.children[i0].getClientRects()[0],bc=Math.round((r.left-fr.left)/(cw+GAP)),y=r.top-fr.top;
  f.removeAttribute('id');f.className='fl';if(y>1){const s=document.createElement('div');s.style.height=y+'px';f.append(s)}
  for(let i=i0;i<=z;i++){const k=flow.children[i].cloneNode(true);if(i===i0)k.style.marginTop='0';f.append(k)}
  f.style.transform=`translateX(${-(c0-bc)*(cw+GAP)}px)`;f.style.transition='none';
  const w=$('win').cloneNode(false);w.removeAttribute('id');w.className='wn';w.append(f);const g=document.createDocumentFragment(),p=$('pp').cloneNode(false);p.removeAttribute('id');g.append(p,w);return g}
function turn(d){const t=view+d;if(t<0||t>=views)return;$('fold')?.remove();step=d>0;
  if(pref.fx!=='fold'||calm.matches){flow.style.transition=pref.fx==='slide'&&!calm.matches?'':'none';show(t);step=false;return}
  const old=snap(view),nu=snap(t),W=st.clientWidth,two=nc===2,F=document.createElement('div');F.id='fold';F.setAttribute('aria-hidden','true');const G=document.createElement('div');G.className='bd';G.style.cssText=`left:${sheet.x}px;top:${sheet.y}px;width:${sheet.w}px;height:${sheet.h}px;perspective:${two?2600:1900}px`;F.append(G);
  const box=(cls,node,right)=>{const e=document.createElement('div');e.className=cls;if(node){const n=document.createElement('div');n.className='in0';n.style.width=W+'px';n.style.left=-sheet.x-(right?sheet.w/2:0)+'px';n.style.top=-sheet.y+'px';n.style.bottom='auto';n.style.height=st.clientHeight+'px';n.append(node.cloneNode(true));e.append(n)}return e};
  const under=box('hf',d<0||two?old:null,two&&d<0),leaf=document.createElement('div');leaf.className='lf';
  const fr=two?(d>0?[old,true,nu,false]:[old,false,nu,true]):(d>0?[old,false,null]:[nu,false,null]);
  const A=box('fx',fr[0],fr[1]),B=box('fx bk0',fr[2],fr[3]);
  for(const [e,l] of [[A,two&&d<0?0:1],[B,two&&d<0?1:0]]){const g=document.createElement('div');g.className='ed';g.style.cssText=`${l?'left':'right'}:0;background:linear-gradient(${l?90:270}deg,#0003,#0000)`;e.append(g)}
  leaf.append(A,B);const sh=document.createElement('div');sh.className='sh';
  if(two){under.style.cssText=`left:${d>0?0:'50%'};width:50%`;leaf.style.cssText=`left:${d>0?'50%':0};width:50%;transform-origin:${d>0?'left':'right'} center`;G.append(under,sh,leaf)}
  else{leaf.style.cssText='left:0;right:0;transform-origin:left center';under.style.cssText='left:0;right:0';d<0?G.append(under,sh,leaf):G.append(sh,leaf)}
  flow.style.transition='none';st.append(F);show(t);step=false;
  const a=two?(d>0?[0,-180]:[0,180]):(d>0?[0,-112]:[-112,0]),o={duration:two?720:560,easing:'cubic-bezier(.42,.05,.35,1)',fill:'forwards'};
  sh.animate(two?[{opacity:0},{opacity:.16},{opacity:0}]:d>0?[{opacity:.22},{opacity:0}]:[{opacity:0},{opacity:.22}],o);
  const an=leaf.animate(a.map(x=>({transform:`rotateY(${x}deg)`})),o);an.onfinish=()=>F.remove()}
const next=()=>turn(1),prev=()=>turn(-1);
$('pv').onclick=prev;$('nx').onclick=next;
addEventListener('keydown',e=>{if(!book||document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'){if(e.repeat)return;e.preventDefault();if(!$('sel').hidden){getSelection().removeAllRanges();hideSel()}else closeBook();return}
  if(e.target.matches('input,textarea'))return;const k=e.key;
  if(k==='ArrowRight'||k==='PageDown'||(k===' '&&!e.shiftKey&&!e.target.matches('button'))){e.preventDefault();next()}else if(k==='ArrowLeft'||k==='PageUp'){e.preventDefault();prev()}else if(k==='Home')show(0);else if(k==='End')show(views-1);else if(k==='+'||k==='=')zoom(pref.fs+1);else if(k==='-')zoom(pref.fs-1)});
const stageObs=new ResizeObserver(()=>layout());stageObs.observe($('stage'));
document.fonts?.addEventListener?.('loadingdone',()=>layout());
function zoom(v){v=clamp(Math.round(v),14,40);if(v===pref.fs)return;pref.fs=v;savePref();layout();opts()}
/* gestos: deslizar vira a página, pinça muda a letra, toque nas bordas vira */
let tc=null,swiped=0;const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY),st=$('stage');
st.addEventListener('touchstart',e=>{const t=e.touches;tc=t.length===2?{z:dist(t),fs:pref.fs}:t.length===1?{x:t[0].clientX,y:t[0].clientY,at:Date.now()}:null},{passive:true});
st.addEventListener('touchmove',e=>{if(tc?.z&&e.touches.length===2){e.preventDefault();swiped=Date.now();zoom(tc.fs*dist(e.touches)/tc.z)}},{passive:false});
st.addEventListener('touchend',e=>{if(tc?.x!=null&&e.changedTouches[0]&&getSelection().isCollapsed&&!e.target.closest('#sel')){const dx=e.changedTouches[0].clientX-tc.x,dy=e.changedTouches[0].clientY-tc.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3&&Date.now()-tc.at<900){swiped=Date.now();dx<0?next():prev()}}if(!e.touches.length)tc=null});
let wl=0;st.addEventListener('wheel',e=>{e.preventDefault();const d=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;if(Math.abs(d)<4||Date.now()-wl<(e.ctrlKey?60:320))return;wl=Date.now();if(e.ctrlKey)zoom(pref.fs+(d<0?1:-1));else d>0?next():prev()},{passive:false});
st.addEventListener('click',e=>{if(Date.now()-swiped<450||e.target.closest('button,#sel'))return;if(!getSelection().isCollapsed)return;if(!$('sel').hidden){hideSel();return}
  const n=e.target.closest('[data-n]');if(n){noteEdit(M.notes.get(n.dataset.n));return}
  const r=st.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;if(x<.25)prev();else if(x>.75)next();else $('rd').classList.toggle('zen')});

/* ---------- seleção e notas ---------- */
let sel=null,sT=0;
function offOf(n,k){const el=(n.nodeType===3?n.parentElement:n).closest?.('[data-i]');if(!el||!flow.contains(el))return null;const i=+el.dataset.i;if(BL[i].k==='s')return S[i];const r=document.createRange();r.setStart(el,0);r.setEnd(n,k);return S[i]+Math.min(r.toString().length,BL[i].t.length)}
function hideSel(){sel=null;$('sel').hidden=true}
document.addEventListener('selectionchange',()=>{clearTimeout(sT);if(!book)return;sT=setTimeout(()=>{const g=getSelection();if(g.isCollapsed||!g.rangeCount){if(sel&&!document.querySelector('dialog[open]'))hideSel();return}
  const r=g.getRangeAt(0);if(!flow.contains(r.commonAncestorContainer))return;let a=offOf(r.startContainer,r.startOffset),z=offOf(r.endContainer,r.endOffset);if(a==null)return;if(z==null||z<=a)return;
  while(a<z&&/\s/.test(textOf(a,a+1)||' '))a++;while(z>a&&/\s/.test(textOf(z-1,z)||' '))z--;if(z<=a)return;sel={s:a,e:z};$('sel').hidden=false},220)});
function textOf(a,z){let o='';for(let i=idxAt(a);i<BL.length&&S[i]<z;i++)o+=(o?'\n':'')+BL[i].t.slice(Math.max(0,a-S[i]),z-S[i]);return o}
$('sm').innerHTML=MOODS.map((m,i)=>`<button data-m="${i}" title="${m[1]}" aria-label="${m[1]}">${m[0]}</button>`).join('');
$('sc').innerHTML=COLS.map(c=>`<button data-c="${c[0]}" aria-label="Grifar em ${c[1].toLowerCase()}"><span class="dot" style="background:${{y:'#ffe27a',p:'#ffb0ca',b:'#a9d0ff',g:'#a9e0a3',r:'#ff9c80'}[c[0]]}"></span></button>`).join('')+'<button data-x="n" style="flex:1.6">Nota</button><button data-x="c" style="flex:1.8">Copiar</button>';
$('sel').addEventListener('pointerdown',e=>e.preventDefault());
$('sel').onclick=async e=>{const b=e.target.closest('button');if(!b||!sel)return;const q=sel,n={id:uid(),b:book.id,s:q.s,e:q.e,c:'y',m:'',t:'',at:Date.now()};
  if(b.dataset.x==='c'){try{await navigator.clipboard.writeText(textOf(q.s,q.e));toast('Trecho copiado')}catch{toast('Não consegui copiar')}}
  else if(b.dataset.x==='n'){getSelection().removeAllRanges();hideSel();noteEdit(n,true);return}
  else{if(b.dataset.m){n.m=MOODS[b.dataset.m][0];n.c=MOODS[b.dataset.m][2]}else n.c=b.dataset.c;save('notes',n.id,n);paint(n);toast(n.m?`${n.m} Sentimento marcado`:'Trecho grifado','Escrever nota',()=>noteEdit(n))}
  getSelection().removeAllRanges();hideSel()};
function paint(n){if(!book)return;for(let i=idxAt(n.s);i<BL.length&&S[i]<=n.e;i++)flow.children[i].outerHTML=para(i);noteSig=notesOf(book.id).map(x=>x.id+x.at).join();layout()}
let nn=null;
function noteEdit(n,isNew=false){if(!n)return;nn={...n,isNew};$('neh').textContent=n.s===n.e?'Nota nesta página':'Sua nota';$('nq').hidden=n.s===n.e;$('nq').textContent=textOf(n.s,n.e);$('nt').value=n.t||'';$('ndel').hidden=isNew;noteBtns();if(!$('ne').open)$('ne').showModal()}
function noteBtns(){$('nm').innerHTML=MOODS.map((m,i)=>`<button type="button" data-m="${i}" aria-pressed="${nn.m===m[0]}"><span>${m[0]}</span>${m[1]}</button>`).join('');$('nc').hidden=nn.s===nn.e;$('nc').innerHTML=COLS.map(c=>`<button type="button" class="ic" data-c="${c[0]}" aria-label="${c[1]}" aria-pressed="${nn.c===c[0]}"><span class="dot" style="background:var(--${c[0]})"></span></button>`).join('')}
const draft=()=>{try{nn?sessionStorage.setItem('tr-draft',JSON.stringify({...nn,t:$('nt').value})):sessionStorage.removeItem('tr-draft')}catch{}};
$('nt').oninput=draft;
$('nm').onclick=e=>{const b=e.target.closest('button');if(!b)return;const m=MOODS[b.dataset.m];nn.m=nn.m===m[0]?'':m[0];if(nn.m)nn.c=m[2];noteBtns();draft()};
$('nc').onclick=e=>{const b=e.target.closest('button');if(b){nn.c=b.dataset.c;noteBtns();draft()}};
$('nx0').onclick=()=>$('ne').close();$('ne').onclose=()=>{nn=null;draft();if($('pan').open)panel()};
$('ne').querySelector('form').onsubmit=e=>{e.preventDefault();const {isNew,...n}=nn;n.t=$('nt').value.trim();if(n.s===n.e&&!n.m&&!n.t){toast('Escolha um sentimento ou escreva algo');return}n.at=isNew?Date.now():n.at;n.ed=Date.now();save('notes',n.id,n);$('ne').close();paint(n)};
$('ndel').onclick=()=>{const {isNew,...n}=nn;$('ne').close();save('notes',n.id,null);paint(n);if($('pan').open)panel();toast('Nota excluída','Desfazer',()=>{save('notes',n.id,n);paint(n);if($('pan').open)panel()})};
$('bn').onclick=()=>noteEdit({id:uid(),b:book.id,s:pos,e:pos,c:'y',m:'',t:'',at:Date.now()},true);

/* ---------- painel ---------- */
let tab='n',filt='',q='';
$('bl').onclick=()=>{filt='';$('pan').showModal();panel()};$('px').onclick=()=>$('pan').close();
document.querySelector('.tabs').onclick=e=>{const t=e.target.closest('[data-t]');if(t){tab=t.dataset.t;panel()}};
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d&&(d.id==='pan'||d.id==='aa'))d.close()});
const jump=o=>{$('pan').close();go(o)};
function panel(){
  document.querySelectorAll('[data-t]').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===tab));const P=$('pb');
  if(tab==='n'){
    const ns=notesOf(book.id),mo=ns.filter(n=>n.m),mark=M.prog.get(book.id)?.mark,use=MOODS.filter(m=>mo.some(n=>n.m===m[0]));if(!use.some(m=>m[0]===filt))filt='';let lx=-99,ly=0;
    P.innerHTML=(mark!=null?`<button class="go" data-go="${mark}" style="margin-bottom:14px"><b>Ir para onde parei</b><small>${esc(label(mark))}</small></button>`:'')
    +(mo.length?`<h3>Mapa de sentimentos</h3><div class="map"><u style="width:calc(${perc(pos)}% + 10px)"></u>${mo.map(n=>{const x=n.s/book.len*100;ly=x-lx<7?(ly+1)%3:0;lx=x;return`<button data-go="${+n.s}" style="left:${x}%;bottom:${20+ly*21}px" aria-label="Ir para ${esc(n.m)}">${esc(n.m)}</button>`}).join('')}</div><div class="chips">${use.map(m=>`<button data-f="${m[0]}" aria-pressed="${filt===m[0]}">${m[0]} ${m[1]} ${mo.filter(n=>n.m===m[0]).length}</button>`).join('')}</div>`:'')
    +(ns.length?ns.filter(n=>!filt||n.m===filt).map(n=>{const t=textOf(n.s,n.e);return`<div class="nt"><span class="e">${esc(n.m||(n.t?'📝':''))}</span><div><button style="text-align:left;padding:0;min-height:0;border-radius:0;width:100%" data-go="${+n.s}">${t?`<blockquote><q class="${esc(n.c)}">${esc(t.length>260?t.slice(0,260)+'…':t)}</q></blockquote>`:''}<small>${esc(label(n.s))}, ${new Date(n.at).toLocaleDateString('pt-BR')}</small></button>${n.t?`<p>${esc(n.t)}</p>`:''}</div><button class="ic" data-ed="${esc(n.id)}" aria-label="Editar nota">${ic('pen')}</button></div>`}).join('')+`<button class="sec" id="cpn" style="width:100%;margin-top:12px">Copiar todas as notas</button>`
      :`<p style="color:var(--mut)">Nenhuma nota ainda. Selecione um trecho para grifar, reagir com um sentimento ou escrever. O botão de balão, no alto, cria uma nota para a página inteira.</p>`)
  }else if(tab==='i'){
    const it=[{o:0,t:'Início'}];BL.forEach((b,i)=>{if(b.k==='h'&&S[i]>0)it.push({o:S[i],t:b.t});else if(b.k==='s'&&BL[i+1])it.push({o:S[i+1],t:BL[i+1].t.slice(0,60)+'…'})});
    const pg=BL.flatMap((b,i)=>(b.pg||[]).map(([a,l])=>[S[i]+a,l]));
    P.innerHTML='<h3>Seções</h3>'+it.map(x=>`<button class="go" data-go="${x.o}">${esc(x.t)}<small>${esc(label(x.o))}</small></button>`).join('')+(pg.length?`<h3 style="margin-top:20px">Páginas do livro impresso</h3><div class="chips">${pg.map(x=>`<button data-go="${x[0]}">${esc(x[1])}</button>`).join('')}</div>`:'')
  }else{P.innerHTML=`<label for="qs" style="margin-top:0">Buscar no livro</label><input type="search" id="qs" autocomplete="off"><div id="qr"></div>`;$('qs').value=q;$('qs').oninput=e=>{q=e.target.value;find()};find();$('qs').focus()}
}
const fold=s=>[...s].map(c=>c.normalize('NFD')[0].toLowerCase()[0]).join('');
function find(){const k=fold(q.trim()),r=[];if(k.length<2){$('qr').innerHTML='';return}
  for(let i=0;i<BL.length&&r.length<80;i++){const f=fold(BL[i].t);let p=-1;while((p=f.indexOf(k,p+1))>=0&&r.length<80)r.push([i,p])}
  $('qr').innerHTML=`<p style="color:var(--mut);font-size:14px;margin:10px 0">${r.length?(r.length>79?'80 primeiros resultados':r.length+(r.length>1?' resultados':' resultado')):'Nada encontrado. Tente outra palavra.'}</p>`+r.map(([i,p])=>{const T=BL[i].t,a=Math.max(0,p-36);return`<button class="go" data-go="${S[i]+p}">${a?'…':''}${esc(T.slice(a,p))}<mark>${esc(T.slice(p,p+k.length))}</mark>${esc(T.slice(p+k.length,p+k.length+50))}<small>${esc(label(S[i]+p))}</small></button>`}).join('')}
$('pb').onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.go)jump(+b.dataset.go);else if(b.dataset.f){filt=filt===b.dataset.f?'':b.dataset.f;panel()}else if(b.dataset.ed)noteEdit(M.notes.get(b.dataset.ed));
  else if(b.id==='cpn'){const t=`${book.title}${book.author?' – '+book.author:''}\n\n`+notesOf(book.id).map(n=>`${n.m?n.m+' ':''}${n.e>n.s?'“'+textOf(n.s,n.e)+'” ':''}(${label(n.s)})${n.t?'\n'+n.t:''}`).join('\n\n');try{await navigator.clipboard.writeText(t);b.textContent='Notas copiadas'}catch{b.textContent='Não consegui copiar'}}};

/* ---------- letra e exibição ---------- */
const OPT=[['font','Fonte',[['Literata','Literata'],['Crimson','Crimson'],['Atkinson','Atkinson']]],['lh','Espaço entre linhas',[[1.35,'Curto'],[1.55,'Médio'],[1.8,'Amplo']]],['mg','Margens',[[0,'Finas'],[1,'Médias'],[2,'Largas']]],['loc','Mostrar posição em',[['pag','Páginas'],['pct','Percentual'],['liv','No livro']]],['bd','Página',[['cla','Clássica'],['lis','Lisa']]],['fx','Ao virar a página',[['fold','Folhear'],['slide','Deslizar'],['off','Sem efeito']]],['theme','Tema',[['light','Claro'],['dark','Escuro'],['auto','Automático']]]];
function opts(){$('fv').textContent=pref.fs+' px';$('fm').disabled=pref.fs<=14;$('fp').disabled=pref.fs>=40;$('opts').innerHTML=OPT.map(([k,t,v])=>`<label>${t}</label><div class="seg" role="group" aria-label="${t}">${v.filter(x=>x[0]!=='liv'||hasPg()).map((x,i)=>`<button data-k="${k}" data-v="${i}" aria-pressed="${pref[k]===x[0]}"${k==='font'?` style='font-family:${FONTS[x[0]]}'`:''}>${x[1]}</button>`).join('')}</div>`).join('')}
$('ba').onclick=()=>{opts();$('aa').showModal()};$('ax').onclick=()=>$('aa').close();$('fm').onclick=()=>zoom(pref.fs-1);$('fp').onclick=()=>zoom(pref.fs+1);
$('opts').onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;pref[k]=OPT.find(o=>o[0]===k)[2][b.dataset.v][0];savePref();theme();opts();layout()};

/* ---------- aviso ---------- */
let tt=0;function toast(m,a,f){const t=$('toast');t.textContent=m;if(a){const b=document.createElement('button');b.textContent=a;b.onclick=()=>{t.hidden=true;f()};t.append(b)}else t.append(Object.assign(document.createElement('span'),{style:'width:4px'}));t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,a?6000:2400)}

/* ---------- menu ---------- */
let scr='e',per='7';
function go2(v){scr=v;for(const k of ['e','p','i','u'])$('v-'+k).hidden=k!==v;document.querySelectorAll('#menu button').forEach(b=>b.dataset.v===v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));if(v==='p')evo();if(v==='u')usr();scrollTo(0,0)}
$('menu').onclick=e=>{const b=e.target.closest('button');if(b)go2(b.dataset.v)};go2('e');
$('imp2').onclick=()=>go2('i');

/* ---------- evolução ---------- */
const dur=ms=>{const m=Math.round(ms/60000);return m<1?(ms>0?'< 1 min':'0 min'):m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60:'')};
const dt=t=>new Date(t).toLocaleDateString('pt-BR');
function evo(){
  const L=[...M.log.values()],by={},bk={};for(const l of L){by[l.d]=(by[l.d]||0)+l.ms;for(const k in l.b||{})bk[k]=(bk[k]||0)+l.b[k].ms}
  const tot=L.reduce((x,l)=>x+l.ms,0),bs=[...M.books.values()].sort((x,y)=>last(y)-last(x)),fin=bs.filter(b=>stat(b)==='lido').length,D=new Date;D.setHours(12,0,0,0);
  let sq=0;const c=new Date(D);if(!by[day(c)])c.setDate(c.getDate()-1);while(by[day(c)]){sq++;c.setDate(c.getDate()-1)}
  $('evs').textContent=tot?'Seu tempo é contado enquanto um livro está aberto e você vira as páginas.':'A contagem começa agora: abra um livro e leia algumas páginas para ver seu histórico aqui.';
  $('fig').innerHTML=[[dur(tot),'lendo, no total'],[sq,sq===1?'dia seguido':'dias seguidos'],[fin,fin===1?'livro lido':'livros lidos'],[M.notes.size,M.notes.size===1?'nota':'notas']].map(x=>`<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
  $('per').innerHTML=[['7','7 dias'],['30','30 dias'],['12','12 meses']].map(([k,t])=>`<button data-p="${k}" aria-pressed="${per===k}">${t}</button>`).join('');
  const X=[];if(per==='12')for(let i=11;i>=0;i--){const d=new Date(D.getFullYear(),D.getMonth()-i,1),k=day(d).slice(0,7);X.push([d.toLocaleDateString('pt-BR',{month:'short'}).replace('.',''),Object.keys(by).filter(x=>x.startsWith(k)).reduce((s,x)=>s+by[x],0),i===0])}
  else for(let i=+per-1;i>=0;i--){const d=new Date(D);d.setDate(d.getDate()-i);X.push([per==='7'?(i?d.toLocaleDateString('pt-BR',{weekday:'short'}).replace('.',''):'hoje'):(i%5===0?String(d.getDate()):''),by[day(d)]||0,i===0])}
  const mx=Math.max(1,...X.map(x=>x[1])),top=X.findIndex(x=>x[1]===mx);
  $('brs').innerHTML=X.map((x,i)=>`<div class="${x[2]?'hoje':''}" title="${esc(dur(x[1]))}">${x[1]&&(per!=='30'||i===top)?`<b>${dur(x[1])}</b>`:''}<i style="height:${x[1]/mx*140}px"></i><span>${x[0]}</span></div>`).join('');
  $('lvs').innerHTML=bs.map(b=>{const p=M.prog.get(b.id);return`<div class="lv"><button class="cv" data-o="${esc(b.id)}" aria-label="Abrir ${esc(b.title)}">${cover(b)}</button><div><h3 style="font-size:17px">${esc(b.title)}</h3>${b.est?stars(b.est):''}<div class="bar"><i style="width:${pct(b)}%"></i></div><small>${pct(b)}% lido${bk[b.id]?', '+dur(bk[b.id])+' de leitura':''}${p?.st?', começou em '+dt(p.st):''}${p?.fin?', terminou em '+dt(p.fin):''}</small></div></div>`}).join('')||'<p style="color:var(--mut)">Importe um livro para começar.</p>';
  const cn=MOODS.map(m=>[...m,[...M.notes.values()].filter(n=>n.m===m[0]).length]).filter(m=>m[3]).sort((x,y)=>y[3]-x[3]);$('sew').hidden=!cn.length;
  $('ses').innerHTML=cn.map(m=>`<div class="se"><span>${m[0]} ${m[1]}</span><i style="width:${m[3]/cn[0][3]*100}%;background:var(--${m[2]})"></i><b>${m[3]}</b></div>`).join('')}
$('per').onclick=e=>{const b=e.target.closest('button');if(b){per=b.dataset.p;evo()}};
$('lvs').onclick=e=>{const o=e.target.closest('[data-o]');if(o)openBook(o.dataset.o)};

/* ---------- cópia de segurança ---------- */
$('bkb').onclick=()=>{$('bkm').textContent='';$('bkd').showModal()};$('bkx').onclick=()=>$('bkd').close();$('bki').onclick=()=>$('fbk').click();
$('bke').onclick=async()=>{const m=$('bkm');m.textContent='Preparando…';
  try{const o={app:'trust-read',v:1,text:{}};for(const k of KINDS)o[k]=Object.fromEntries(M[k]);
    for(const b of M.books.values()){await loadText(b);const t=await get('text/'+b.id);if(!t)throw Error('texto');o.text[b.id]=t}
    const f=`trust-read-copia-${day()}.json`,data=new Blob([JSON.stringify(o)],{type:'application/json'});
    if(window.claude?.use){const d=await claude.use('downloads');if(!d){m.textContent='Não dá para salvar arquivos por aqui. Abra o Trust Read no navegador e tente de novo.';return}await d.save({filename:f,data})}
    else{const l=document.createElement('a');l.href=URL.createObjectURL(data);l.download=f;l.click();setTimeout(()=>URL.revokeObjectURL(l.href),9000)}
    m.textContent='Cópia pronta.'}catch{m.textContent='A cópia não foi salva. Tente de novo.'}};
$('fbk').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const m=$('bkm');
  try{const o=JSON.parse(await f.text());if(o.app!=='trust-read')throw 0;const ok=x=>/^[\w-]{1,80}$/.test(x);let n=0;
    for(const [id,b] of Object.entries(o.books)){const t=o.text?.[id];if(!ok(id)||!Array.isArray(t)||!t.every(x=>Array.isArray(JSON.parse(x))))continue;delete b.up;b.id=id;b.n=t.length;await put('text/'+id,t);sent.delete(id);save('books',id,b);n++}
    for(const k of ['notes','prog','log','user'])for(const [id,v] of Object.entries(o[k]||{}))if(ok(id)&&v&&typeof v==='object'&&(k!=='prog'||!(M.prog.get(id)?.at>v.at)))save(k,id,v);
    m.textContent=n===1?'1 livro restaurado, com notas e histórico.':n+' livros restaurados, com notas e histórico.';lib();if(scr==='p')evo()}catch{m.textContent='Este arquivo não é uma cópia do Trust Read.'}};

/* ---------- usuário ---------- */
const my=()=>M.user.get('me')||{},gu=()=>fb?.u,okImg=u=>/^data:image\/(png|jpeg|webp);base64,/.test(u||'')||/^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(u||'');
const myName=()=>my().name||gu()?.displayName||'';
const myPhoto=(p=my())=>p.ph==='no'?'':p.ph==='up'?p.img:gu()?.photoURL||'';
function avatar(el,url,name){el.textContent='';const ini=()=>{if(name.trim())el.textContent=name.trim()[0].toUpperCase();else el.innerHTML=ic('user')};if(!okImg(url))return ini();const i=new Image;i.alt='';i.referrerPolicy='no-referrer';i.onerror=ini;i.src=url;el.append(i)}
function me(){avatar($('mav'),myPhoto(),myName());const h=new Date().getHours(),n=myName().split(' ')[0];$('oi').textContent=(h<5||h>=18?'Boa noite':h<12?'Bom dia':'Boa tarde')+(n?', '+n:'')}
let ud=null;
function usr(){ud={ph:my().ph||'',img:my().img||''};$('unm').value=myName();avatar($('uav'),myPhoto(ud),myName());const u=gu();$('upg').hidden=!u?.photoURL;$('uac').hidden=$('udw').hidden=!u;$('uin').hidden=!canInst();
  if(u){const w=t=>t?new Date(t).toLocaleString('pt-BR',{dateStyle:'long',timeStyle:'short'}):'';$('udl').innerHTML=[['E-mail',u.email],['Nome no Google',u.displayName],['Entrada com','Google'],['Conta criada em',w(u.metadata?.creationTime)],['Último login',w(u.metadata?.lastSignInTime)]].filter(x=>x[1]).map(x=>`<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('')}}
const upv=()=>avatar($('uav'),myPhoto(ud),$('unm').value);
$('uph').onclick=()=>$('fus').click();$('up0').onclick=()=>{ud.ph='no';upv()};$('upg').onclick=()=>{ud.ph='';upv()};$('unm').oninput=()=>{if(!okImg(myPhoto(ud)))upv()};
$('fus').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const o=URL.createObjectURL(f),im=new Image;im.src=o;await im.decode();const n=Math.min(im.naturalWidth,im.naturalHeight),c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(im,(im.naturalWidth-n)/2,(im.naturalHeight-n)/2,n,n,0,0,256,256);URL.revokeObjectURL(o);ud={ph:'up',img:c.toDataURL('image/jpeg',.86)};upv()}catch{toast('Não consegui abrir essa imagem')}};
$('upf').onsubmit=e=>{e.preventDefault();save('user','me',{name:$('unm').value.trim(),ph:ud.ph,img:ud.ph==='up'?ud.img:'',at:Date.now()});me();toast('Perfil salvo')};
$('udb').onclick=async()=>{const b=$('udb'),m=$('udm');if(b.textContent!=='Apagar tudo'){b.textContent='Apagar tudo';m.textContent='Tem certeza? O Google vai pedir que você confirme seu login, e tudo será apagado em seguida.';return}
  b.disabled=true;m.textContent='Confirme na janela do Google…';try{try{sessionStorage.removeItem('tr-open')}catch{}await fb.wipe();location.reload()}catch(e){b.disabled=false;b.textContent='Apagar conta';m.textContent=gone?'Parte dos dados foi apagada, mas houve um erro. Recarregue a página e tente de novo.':'Nada foi apagado: o login não foi confirmado.'}};

/* ---------- instalar ---------- */
const own=()=>matchMedia('(display-mode:standalone)').matches||navigator.standalone===true;
function canInst(){return !window.claude?.use&&!own()}
const UA=navigator.userAgent,ios=/iPhone|iPad|iPod/.test(UA)||(/Mac/.test(UA)&&navigator.maxTouchPoints>1);
function steps(){$('insl').hidden=false;$('insb').hidden=true;$('insl').innerHTML=(ios?['Abra este site no Safari.','Toque em Compartilhar.','Escolha Adicionar à Tela de Início.']:/Android/.test(UA)?['Abra o menu do navegador (três pontos).','Toque em Instalar aplicativo ou Adicionar à tela inicial.','Se já instalou, abra pelo ícone na sua tela.']:['Use o Chrome ou o Edge.','Clique no ícone de instalar, no fim da barra de endereço, ou procure Instalar no menu do navegador.','Se já instalou, abra pelo ícone do Trust Read.']).map(x=>`<li>${x}</li>`).join('')}
async function install(){const p=window.TR_INSTALL;if(!p){steps();if(!$('ins').open)$('ins').showModal();return}
  window.TR_INSTALL=null;p.prompt();const r=await p.userChoice.catch(()=>({}));if(r.outcome==='accepted'){if($('ins').open)$('ins').close();toast('Instalando o Trust Read…')}}
function offer(){let no;try{no=localStorage.getItem('tr-noinst')||sessionStorage.getItem('tr-later')||sessionStorage.getItem('tr-open')}catch{}if(!canInst()||no)return;
  setTimeout(()=>{if(book||document.querySelector('dialog[open]')||own())return;$('insl').hidden=true;$('insb').hidden=false;if(ios)steps();$('ins').showModal()},900)}
$('insb').onclick=$('uib').onclick=$('lin').onclick=install;
$('insn').onclick=()=>$('ins').close();$('insx').onclick=()=>{try{localStorage.setItem('tr-noinst','1')}catch{}$('ins').close();toast('Você pode instalar depois em Usuário')};
$('ins').onclose=()=>{try{sessionStorage.setItem('tr-later','1')}catch{}};
addEventListener('appinstalled',()=>{if($('ins').open)$('ins').close();$('lin').hidden=$('uin').hidden=true;toast('Trust Read instalado')});

/* ---------- entrada ---------- */
const CFG=window.TR_FIREBASE,useFb=!!(CFG?.apiKey&&!/^COLE/.test(CFG.apiKey));
const G='<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.9 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-7.9-6.2a24 24 0 0 0 0 21.6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z"/></svg>'.replace(/(\.\d)00\b/g,'$1');
const flag=(v)=>{try{if(v===undefined)return localStorage.getItem('tr-in');v?localStorage.setItem('tr-in','1'):localStorage.removeItem('tr-in')}catch{}};
let dbn='';
async function enter(who){dbn='trustread'+(who||'');$('login').hidden=true;$('lib').hidden=false;setSync('local');await openLocal(who);lib();openRemote();setTimeout(settle,10000);offer();
  let o,d;try{o=sessionStorage.getItem('tr-open');d=JSON.parse(sessionStorage.getItem('tr-draft'))}catch{}
  if(o&&M.books.has(o)){await openBook(o);if(d&&d.b===o)noteEdit(d,d.isNew),draft()}}
function door(){$('lin').hidden=!canInst();$('login').hidden=false;$('lib').hidden=true;const b=$('lgo');b.disabled=false;b.className=useFb?'g':'pri';b.innerHTML=useFb?G+'Continuar com Google':'Entrar na minha estante';
  $('lmsg').textContent=useFb?'':window.claude?.use?'Nesta versão você entra com sua conta Claude. O login com Google aparece na versão com Firebase.':'Sem Firebase configurado: tudo fica salvo só neste aparelho.'}
async function bootFb(){
  const V='https://www.gstatic.com/firebasejs/10.12.2/firebase-',[P,A,F]=await Promise.all(['app','auth','firestore'].map(m=>import(V+m+'.js')));
  const app=P.initializeApp(CFG),auth=A.getAuth(app),db=F.getFirestore(app);auth.languageCode='pt-BR';let inn=false;
  fb={auth,out:()=>A.signOut(auth),login:()=>A.signInWithPopup(auth,new A.GoogleAuthProvider)};
  A.onAuthStateChanged(auth,u=>{if(!u){if(inn)location.reload();else door();return}if(inn)return;inn=true;fb.u=u;fb.wipe=async()=>{await A.reauthenticateWithPopup(u,new A.GoogleAuthProvider);gone=true;for(const k of [...KINDS,'text']){const q=await F.getDocs(F.collection(db,'users',u.uid,k));for(const d of q.docs)await F.deleteDoc(d.ref)}idb?.close();await new Promise(r=>{const d=indexedDB.deleteDatabase(dbn);d.onsuccess=d.onerror=d.onblocked=r});await A.deleteUser(u)};
    const S=s=>({id:s.id,exists:s.exists(),data:()=>s.data(),metadata:s.metadata});
    fb.remote={col:k=>{const c=F.collection(db,'users',u.uid,k);return{doc:i=>{const r=F.doc(c,i);return{get:async()=>S(await F.getDoc(r)),set:v=>F.setDoc(r,v),delete:()=>F.deleteDoc(r)}},onSnapshot:(f,e)=>F.onSnapshot(c,{includeMetadataChanges:true},s=>f({docs:s.docs.map(S),metadata:s.metadata}),e)}}};
    enter('-'+u.uid)})}
$('lgo').onclick=async()=>{if(!useFb){flag(1);enter();return}const b=$('lgo');b.disabled=true;$('lmsg').textContent='Abrindo a janela do Google…';
  try{await fb.login()}catch(e){b.disabled=false;$('lmsg').textContent={'auth/popup-closed-by-user':'A janela foi fechada antes de terminar. Tente de novo.','auth/popup-blocked':'O navegador bloqueou a janela do Google. Libere pop-ups para este site e tente de novo.','auth/unauthorized-domain':'Este endereço ainda não está nos domínios autorizados do Firebase.','auth/network-request-failed':'Sem conexão com o Google. Confira sua internet.'}[e?.code]||'Não consegui entrar. Tente de novo.'}};
$('out').onclick=async()=>{saveProg.now();if(useFb){await fb.out();return}flag(0);door()};
(()=>{if(useFb)bootFb().catch(()=>{door();$('lgo').disabled=true;$('lmsg').textContent='Não consegui falar com o Firebase. Confira sua internet e recarregue a página.'});else if(flag())enter();else door()})();
}
