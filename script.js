/* NEXORA AI – By Mario.S | Prototype web (HTML/CSS/JS) */
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const LS={get:(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

/* ---------- Langues ---------- */
const LANGS={auto:'Auto',mg:'Malagasy','fr':'Français',en:'English',es:'Español',de:'Deutsch',it:'Italiano',pt:'Português',ar:'العربية',zh:'中文',ja:'日本語',ru:'Русский',hi:'हिन्दी',sw:'Kiswahili'};
const BCP={mg:'mg-MG',fr:'fr-FR',en:'en-US',es:'es-ES',de:'de-DE',it:'it-IT',pt:'pt-PT',ar:'ar-SA',zh:'zh-CN',ja:'ja-JP',ru:'ru-RU',hi:'hi-IN',sw:'sw-KE'};
const MARK={mg:/\b(ny|ve|azafady|misaotra|manao|inona|aho|ianao|hianao|tsara|nahoana|fa|dia|izay|amin'ny|salama|veloma|mba)\b/gi,
 fr:/\b(le|la|les|est|je|tu|quoi|bonjour|merci|des|une|que|pour|dans|avec)\b/gi,
 en:/\b(the|is|are|what|you|hello|thanks|and|with|for|this|that)\b/gi,
 es:/\b(el|los|una|qué|hola|gracias|para|con|es)\b/gi,de:/\b(der|die|das|ist|und|nicht|hallo|danke|ich)\b/gi};
function detect(t){
 if(/[\u0600-\u06FF]/.test(t))return'ar';if(/[\u4E00-\u9FFF]/.test(t))return'zh';if(/[\u3040-\u30FF]/.test(t))return'ja';
 if(/[\u0400-\u04FF]/.test(t))return'ru';if(/[\u0900-\u097F]/.test(t))return'hi';
 let best='fr',n=0;for(const[k,r]of Object.entries(MARK)){const c=(t.match(r)||[]).length;if(c>n){n=c;best=k}}return best}

/* ---------- Réglages ---------- */
const S=Object.assign({lang:'auto',gender:'f',echo:false,vol:1,rate:1,silence:30,mute:false,api:'',name:'Mario'},LS.get('nx_set',{}));
const save=()=>LS.set('nx_set',S);
let curLang='fr',mode='chat',speaking=false,listening=false,lastAct=Date.now(),busy=false;
let convs=LS.get('nx_convs',[]),conv=null;
const newConv=()=>{conv={id:Date.now(),title:'Nouvelle conversation',msgs:[]};convs.unshift(conv);persist()};
const persist=()=>LS.set('nx_convs',convs.slice(0,50));

/* ---------- Robot ---------- */
let emoT;
function emo(e,ms=2500){$('#robot').dataset.emo=e;clearTimeout(emoT);if(e!=='neutral'&&e!=='speak'&&e!=='think')emoT=setTimeout(()=>$('#robot').dataset.emo='neutral',ms)}
const status=t=>$('#status').textContent=S.mute?t+' · MUTE':t;

/* ---------- Voix (Speech Synthesis) ---------- */
const TTS='speechSynthesis'in window;
function pickVoice(lang){
 const vs=speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith(BCP[lang].slice(0,2)));
 const f=/female|femme|woman|amelie|marie|samantha|zira|google.*(fr|en|us)/i,m=/male|homme|man|thomas|daniel|david|mark|paul/i;
 return vs.find(v=>(S.gender==='f'?f:m).test(v.name))||vs[0]||null}
function speak(text,lang=curLang,opts={}){
 if(!TTS||S.mute||!text)return;
 speechSynthesis.cancel();const clean=text.replace(/[*#_`]/g,'');
 const u=new SpeechSynthesisUtterance(clean),v=pickVoice(lang);
 u.lang=BCP[lang];if(v)u.voice=v;else if(lang==='mg')toast("Aucune voix malagasy installée sur cet appareil : la voix lira avec un accent approximatif. Installez une voix malagasy dans les réglages Android (synthèse vocale).");
 u.volume=S.vol;u.rate=S.rate;u.pitch=S.gender==='f'?1.15:.8;
 u.onstart=()=>{speaking=true;emo('speak');status('Parle…')};
 u.onend=u.onerror=()=>{speaking=false;emo('neutral');status('Prêt');lastAct=Date.now();
  if(S.echo&&!opts.echo){const w=clean.split(/\s+/).slice(-5).join(' '),e=new SpeechSynthesisUtterance(w);e.lang=u.lang;e.voice=u.voice;e.volume=S.vol*.35;e.rate=S.rate*.9;setTimeout(()=>speechSynthesis.speak(e),250)}};
 speechSynthesis.speak(u)}
const stopVoice=()=>{TTS&&speechSynthesis.cancel();speaking=false;emo('neutral');status('Prêt')};
TTS&&(speechSynthesis.onvoiceschanged=()=>{});

/* ---------- Chat UI ---------- */
function add(role,text,extra){
 const d=document.createElement('div');d.className='msg '+(role==='me'?'me':role==='err'?'err':'');d.textContent=text;
 if(extra){const s=document.createElement('small');s.innerHTML=extra;d.append(s)}
 $('#chat').append(d);$('#chat').scrollTop=1e9;return d}
const toast=t=>add('err',t);
function remember(role,content){conv.msgs.push({role,content});if(conv.title==='Nouvelle conversation'&&role==='user')conv.title=content.slice(0,40);persist()}

/* ---------- Appel IA (via backend sécurisé) ---------- */
async function api(path,body){
 if(!S.api)throw new Error('NEED_API');
 const r=await fetch(S.api.replace(/\/$/,'')+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
const needApi=()=>toast("Fonction nécessitant une configuration : renseignez l'URL de votre backend IA dans Paramètres. Aucune clé API ne doit être placée dans ce code.");
async function send(text){
 text=text.trim();if(!text||busy)return;
 curLang=S.lang==='auto'?detect(text):S.lang;lastAct=Date.now();stopVoice();
 add('me',text);remember('user',text);emo('think');status('Réflexion…');busy=true;
 const load=add('bot','⏳ …');
 try{
  const j=await api('/chat',{messages:conv.msgs.slice(-20),mode,lang:curLang,user:S.name,level:$('#lvl')?.value,subject:$('#sub')?.value});
  load.remove();add('bot',j.reply,j.sources?.map(s=>`<a href="${encodeURI(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(' · '));
  remember('assistant',j.reply);emo('smile');speak(j.reply,curLang)
 }catch(e){load.remove();emo('neutral');e.message==='NEED_API'?needApi():toast('Erreur de connexion : '+e.message+'. Vérifiez Internet et le backend.')}
 busy=false;status('Prêt')}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- Micro (Web Speech API + Web Audio) ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec,actx,an,stream;
async function toggleMic(){
 if(!SR)return toast("La reconnaissance vocale n'est pas disponible dans ce navigateur (utilisez Chrome/Android WebView).");
 if(listening)return rec.stop();
 stopVoice();rec=new SR();rec.lang=BCP[S.lang==='auto'?curLang:S.lang];rec.interimResults=true;
 rec.onstart=()=>{listening=true;$('#mic').classList.add('on');status('Écoute…');meter()};
 rec.onresult=e=>{const t=[...e.results].map(r=>r[0].transcript).join('');$('#input').value=t;if(e.results[e.results.length-1].isFinal){$('#input').value='';send(t)}};
 rec.onerror=e=>toast('Micro : '+(e.error==='not-allowed'?'autorisation refusée. Activez le microphone dans les réglages.':e.error));
 rec.onend=()=>{listening=false;$('#mic').classList.remove('on');status('Prêt');stream?.getTracks().forEach(t=>t.stop())};
 rec.start()}
async function meter(){ // niveau sonore réel du micro
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true});actx=new AudioContext();an=actx.createAnalyser();an.fftSize=64;actx.createMediaStreamSource(stream).connect(an)}catch{}}
const cv=$('#wave'),cx=cv.getContext('2d');
(function draw(t){cx.clearRect(0,0,300,40);const n=24,d=new Uint8Array(32);
 if(listening&&an)an.getByteFrequencyData(d);
 for(let i=0;i<n;i++){let h=listening&&an?d[i]/255*36:speaking?6+Math.abs(Math.sin(t/140+i))*24:2;
  cx.fillStyle=i%2?'#00e5ff':'#1a5cff';cx.fillRect(i*12.5+2,20-h/2,6,Math.max(2,h))}
 requestAnimationFrame(draw)})(0);

/* ---------- Mode silence intelligent ---------- */
const NUDGE={fr:['Hé ! Tu es toujours là ?','{n}, on continue ?','Tu veux apprendre quelque chose d\'intéressant ?','J\'ai une petite blague pour toi !'],
 en:['Hey! Are you still there?','{n}, shall we continue?','Want to learn something interesting?','I have a little joke for you!'],
 mg:['Hey! Mbola eo ve ianao?','{n}, hanohy ve isika?','Te hianatra zavatra mahaliana ve ianao?','Manana vazivazy kely ho anao aho!']};
setInterval(()=>{
 if(!S.silence||S.mute||speaking||listening||busy||$('#app').hidden||!$('#panel').hidden||$('#input').value)return;
 if(Date.now()-lastAct<S.silence*1000)return;
 const L=NUDGE[curLang]?curLang:'fr',t=NUDGE[L][Math.random()*4|0].replace('{n}',S.name);
 lastAct=Date.now();add('bot',t);emo('surprise');speak(t,L)},1000);
['pointerdown','keydown'].forEach(e=>addEventListener(e,()=>lastAct=Date.now()));

/* ---------- Humour hors-ligne (réel, sans API) ---------- */
const JOKES={fr:['Pourquoi les robots ne paniquent jamais ? Ils ont des nerfs d\'acier !','Quel est le comble pour un électricien ? De ne pas être au courant.','Pourquoi le livre de maths est triste ? Il a trop de problèmes.'],
 en:['Why did the robot go on vacation? It needed to recharge!','I told my computer I needed a break. It said: no problem, I\'ll go to sleep.'],
 mg:['Inona no ataon\'ny robot rehefa reraka? Mandray herinaratra vaovao!']};
function joke(){const L=JOKES[S.lang==='auto'?curLang:S.lang]?(S.lang==='auto'?curLang:S.lang):'fr',j=JOKES[L][Math.random()*JOKES[L].length|0];
 add('bot',j);emo('laugh',3000);speak(j,L)}

/* ---------- Modes ---------- */
const bar=$('#modebar');
function setMode(m){
 $$('nav button').forEach(b=>b.classList.toggle('act',b.dataset.mode===m));
 if(['hist','settings','library'].includes(m))return panel(m);
 mode=m;bar.hidden=false;bar.innerHTML='';
 const btn=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=f;bar.append(b)};
 if(m==='news'){['Madagascar','International','Politique','Économie','Sport','Technologie','Éducation','Culture'].forEach(c=>btn(c,()=>news(c)))}
 else if(m==='edu'){
  bar.innerHTML=`<select id="lvl"><option>EPP</option><option>CEG</option><option>Lycée</option><option>Université</option></select><select id="sub"><option>Histoire-Géographie</option><option>Mathématiques</option><option>Physique-Chimie</option><option>SVT</option><option>Français</option><option>Anglais</option><option>Malagasy</option><option>Informatique</option></select>`;
  [['Expliquer la leçon','Explique-moi progressivement la leçon sur : '],['Résumé','Fais un résumé du cours sur : '],['Corriger','Corrige cet exercice : '],['Exposé','Prépare un exposé sur : '],['QCM','Génère un QCM de 5 questions sur : '],['Sujet d\'examen','Crée un sujet d\'examen sur : '],['Exercices','Donne-moi des exercices pratiques sur : ']].forEach(([t,p])=>btn(t,()=>{$('#input').value=p;$('#input').focus()}))}
 else if(m==='history'){btn('Madagascar 1947',()=>send('Que s\'est-il passé à Madagascar en 1947 ? Donne contexte, dates, personnages, causes, déroulement, conséquences et résumé pédagogique.'));btn('Royaume Merina',()=>send('Raconte l\'histoire du Royaume Merina avec dates et personnages.'))}
 else if(m==='humor'){btn('Blague (hors-ligne)',joke);btn('Blague IA',()=>send('Raconte-moi une blague drôle ou une histoire drôle courte.'))}
 else bar.hidden=true;
 if(m==='humor')emo('smile')}
async function news(cat){
 add('me','Actualités : '+cat);const l=add('bot','⏳ Recherche…');emo('think');
 try{const j=await api('/news',{category:cat,lang:S.lang==='auto'?curLang:S.lang});l.remove();
  if(!j.items?.length)return add('bot','Aucune actualité vérifiable trouvée pour cette catégorie.');
  j.items.forEach(i=>{const d=add('bot',i.title+'\n'+(i.summary||''),`${esc(i.date||'')} · <a href="${encodeURI(i.url||'#')}" target="_blank" rel="noopener">${esc(i.source||'source')}</a>${i.video?` · <a href="${encodeURI(i.video)}" target="_blank" rel="noopener">vidéo</a>`:''}`);
   if(i.image){const im=new Image();im.src=i.image;im.alt='';d.append(im)}});
  speak(j.items.slice(0,3).map(i=>i.title+'. '+(i.summary||'')).join(' '),S.lang==='auto'?curLang:S.lang)
 }catch(e){l.remove();e.message==='NEED_API'?needApi():toast('Erreur : '+e.message)}}

/* ---------- Panneaux ---------- */
function panel(k){
 const p=$('#panelBody');$('#panel').hidden=false;
 if(k==='settings'){
  const opt=(o,v)=>Object.entries(o).map(([a,b])=>`<option value="${a}"${String(v)===a?' selected':''}>${b}</option>`).join('');
  p.innerHTML=`<h3>Paramètres</h3>
  <div class="row">Langue<select id="s_lang">${opt(LANGS,S.lang)}</select></div>
  <div class="row">Voix<select id="s_g">${opt({f:'Féminine',m:'Masculine'},S.gender)}</select></div>
  <div class="row">Volume<input id="s_v" type="range" min="0" max="1" step=".05" value="${S.vol}"></div>
  <div class="row">Vitesse<input id="s_r" type="range" min=".5" max="1.6" step=".05" value="${S.rate}"></div>
  <div class="row">Écho<input id="s_e" type="checkbox"${S.echo?' checked':''}></div>
  <div class="row">MUTE<input id="s_m" type="checkbox"${S.mute?' checked':''}></div>
  <div class="row">Relance après silence<select id="s_s">${opt({15:'15 secondes',30:'30 secondes',60:'1 minute',180:'3 minutes',0:'Désactivé'},S.silence)}</select></div>
  <div class="row">Prénom<input id="s_n" value="${esc(S.name)}"></div>
  <div class="row">URL backend IA<input id="s_a" placeholder="https://…" value="${esc(S.api)}"></div>
  <p class="warn">Sans backend, le chat IA et les actualités affichent « configuration requise ». La reconnaissance vocale n'écoute que lorsque vous touchez le micro.</p>`;
  const bind=(id,key,fn=v=>v,ev='onchange')=>$(id)[ev]=e=>{S[key]=fn(e.target.type==='checkbox'?e.target.checked:e.target.value);save();status('Prêt')};
  bind('#s_lang','lang');bind('#s_g','gender');bind('#s_v','vol',Number,'oninput');bind('#s_r','rate',Number,'oninput');bind('#s_e','echo');bind('#s_m','mute');bind('#s_s','silence',Number);bind('#s_n','name');bind('#s_a','api')}
 if(k==='hist'){
  p.innerHTML='<h3>Historique</h3>';
  if(!convs.length)p.innerHTML+='<p>Aucune conversation.</p>';
  convs.forEach(c=>{const r=document.createElement('div');r.className='row';r.innerHTML=`<span>${esc(c.title)}</span>`;
   const o=document.createElement('button');o.textContent='Ouvrir';o.onclick=()=>{conv=c;$('#chat').innerHTML='';c.msgs.forEach(m=>add(m.role==='user'?'me':'bot',m.content));closeP()};
   const d=document.createElement('button');d.textContent='Supprimer';d.onclick=()=>{convs=convs.filter(x=>x!==c);if(conv===c)newConv();persist();panel('hist')};r.append(o,d);p.append(r)});
  const n=document.createElement('button');n.textContent='Nouvelle conversation';n.onclick=()=>{newConv();$('#chat').innerHTML='';closeP()};
  const a=document.createElement('button');a.textContent='Tout supprimer';a.onclick=()=>{convs=[];newConv();$('#chat').innerHTML='';closeP()};p.append(n,a)}
 if(k==='library'){
  p.innerHTML=`<h3>Bibliothèque</h3><p>Ouvrez un PDF stocké sur votre appareil (cours, livres, documents) :</p><input type="file" id="pdf" accept="application/pdf"><div id="pv"></div>
  <h3>Sources légales en ligne</h3><div class="row"><a href="https://mg.wikisource.org" target="_blank" rel="noopener">Wikisource (livres du domaine public)</a></div>
  <div class="row"><a href="https://mg.wiktionary.org" target="_blank" rel="noopener">Wiktionnaire malagasy</a></div>
  <div class="row"><a href="https://gallica.bnf.fr" target="_blank" rel="noopener">Gallica (documents historiques)</a></div>
  <div class="row"><a href="https://fr.wikibooks.org" target="_blank" rel="noopener">Wikibooks (supports pédagogiques)</a></div>`;
  $('#pdf').onchange=e=>{const f=e.target.files[0];if(f)$('#pv').innerHTML=`<embed src="${URL.createObjectURL(f)}" type="application/pdf" style="width:100%;height:55vh;margin-top:.6rem">`}}}
const closeP=()=>{$('#panel').hidden=true;$$('nav button').forEach(b=>b.classList.toggle('act',b.dataset.mode===mode))};

/* ---------- Démarrage ---------- */
function openApp(){if($('#app').hidden){$('#intro').hidden=true;$('#app').hidden=false;lastAct=Date.now();emo('smile');add('bot','Bonjour ! Je suis NEXORA, votre assistant intelligent. Que pouvons-nous faire aujourd\'hui ?')}}
const GREET='Bonjour ! Je suis NEXORA, votre assistant intelligent. Je suis prêt à vous accompagner. Que pouvons-nous faire aujourd\'hui ?';
let introDone=false;
function runIntro(){ if(introDone)return;introDone=true;
 if(!TTS||S.mute){setTimeout(openApp,6500);return}
 const u=new SpeechSynthesisUtterance(GREET);u.lang='fr-FR';u.voice=pickVoice('fr');u.volume=S.vol;u.rate=S.rate;u.pitch=S.gender==='f'?1.15:.8;
 u.onend=u.onerror=()=>setTimeout(openApp,500);speechSynthesis.speak(u);setTimeout(()=>{if(!speechSynthesis.speaking)$('#introHint').hidden=false},1500);setTimeout(openApp,25000)}
$('#skip').onclick=()=>{stopVoice();openApp()};
$('#intro').addEventListener('pointerdown',()=>{if(!$('#introHint').hidden){$('#introHint').hidden=true;introDone=false;runIntro()}},{once:false});
setTimeout(runIntro,3500);
newConv();
$('#form').onsubmit=e=>{e.preventDefault();const v=$('#input').value;$('#input').value='';send(v)};
$('#mic').onclick=toggleMic;$('#stop').onclick=stopVoice;$('#close').onclick=closeP;
$('#status').onclick=()=>{S.mute=!S.mute;save();if(S.mute)stopVoice();status('Prêt')};
$$('nav button').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
