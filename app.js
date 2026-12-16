{
const R=[
  {id:"manager",ar:"المدير",en:"Manager",c:"#f1e6d6",big:1,pitch:0.85,rate:1.0,job:"يدير النقاش، يلخص، يوزع الشغل ويطلع بقرار"},
  {id:"editor",ar:"الإديتور",en:"Editor",c:"#ffd3c2",pitch:1.25,rate:1.08,job:"المونتاج: الإيقاع، القص، اللقطات، الصوت، الهوك البصري، مدة الفيديو"},
  {id:"writer",ar:"الرايتر",en:"Writer",c:"#cfe3ff",pitch:1.05,rate:1.0,job:"يكتب السكربت والهوك والكابشن ويقترح جمل جاهزة"},
  {id:"thinker",ar:"المفكر",en:"Thinker",c:"#d8f0d2",pitch:0.65,rate:0.95,job:"الأفكار والزوايا الجديدة، يسأل ليش، ويتحدى الفكرة العادية"}
];
const $=s=>document.querySelector(s);
const byId=Object.fromEntries(R.map(r=>[r.id,r]));
$("#grid").innerHTML=R.map(r=>`<div class="t${r.big?" big":""}" id="t-${r.id}"><div class="wave"><i></i><i></i><i></i></div><div class="av" style="background:${r.c}">${r.ar.replace("ال","")[0]}</div><div class="nm">${r.ar} <span>· ${r.en}</span></div></div>`).join("")+
  `<div class="t" id="me"><div class="av" style="background:#e8673c;color:#fff">ع</div><div class="nm">أنت</div></div>`;

const store={get(k){try{return localStorage.getItem(k)||""}catch(_){return""}},set(k,v){try{localStorage.setItem(k,v)}catch(_){}}};
const hist=[{who:"manager",text:"هلا والله، الفريق كله موجود. شنو موضوعنا اليوم؟"}];
let key=store.get("gk"),busy=false,speaking=false,heard="",timer=0,live=false,muted=false;
const st=$("#st"),note=$("#note"),log=$("#log"),mic=$("#mic");
const SS=window.speechSynthesis||null;
const SRC=window.SpeechRecognition||window.webkitSpeechRecognition;

function lit(id){document.querySelectorAll(".t").forEach(t=>t.classList.toggle("on",t.id==="t-"+id||(id==="me"&&t.id==="me")))}
function cap(id,text){$("#capW").textContent=id==="me"?"أنت":byId[id]?.ar||"";$("#capT").textContent=text}
function addLog(id,text){log.hidden=false;const d=document.createElement("div");const e=document.createElement("em");e.textContent=(id==="me"?"أنت":byId[id].ar)+":";e.style.color=id==="me"?"#e8673c":byId[id].c;d.append(e,document.createTextNode(text));log.append(d);log.scrollTop=log.scrollHeight}

// ---- voices
function arVoices(){try{return SS.getVoices().filter(v=>/^ar/i.test(v.lang))}catch(_){return[]}}
function sayOne(role,text){
  return new Promise(res=>{
    if(!SS) return setTimeout(res,1200+text.length*55);
    const r=byId[role],u=new SpeechSynthesisUtterance(text),vs=arVoices(),i=R.indexOf(r);
    if(vs.length)u.voice=vs[i%vs.length];u.lang=u.voice?.lang||"ar-SA";u.pitch=r.pitch;u.rate=r.rate;
    let done=false;const fin=()=>{if(!done){done=true;res()}};u.onend=fin;u.onerror=fin;
    setTimeout(fin,5000+text.length*130);SS.speak(u);
  });
}
async function play(turns){
  speaking=true;clearTimeout(timer);heard="";pauseEar();
  for(const t of turns){if(!speaking)break;lit(t.role);cap(t.role,t.text);addLog(t.role,t.text);await sayOne(t.role,t.text)}
  speaking=false;lit("");
  if(live&&!muted){resumeEar();st.textContent="دورك، تكلم على راحتك…"}else st.textContent="دورك";
}

// ---- brain (Gemini free tier)
async function think(){
  const team=R.map(r=>`- ${r.id} (${r.ar}): ${r.job}`).join("\n");
  const convo=hist.slice(-24).map(h=>`${h.who==="me"?"عبدالرحمن (صاحب الشركة)":byId[h.who].ar}: ${h.text}`).join("\n");
  const prompt=`أنت تكتب حوار اجتماع فريق محتوى لصانع محتوى كويتي اسمه عبدالرحمن (يقدم برامج سيارات وقصص وإعلانات على إنستغرام وتيك توك ويوتيوب).
الفريق:
${team}

قواعد:
- باللهجة الكويتية، كلام محكي طبيعي مثل مكالمة، بدون إيموجي وبدون قوائم.
- كل رد جملتين بالكثير.
- يتكلم 2 إلى 3 أعضاء حسب الموضوع، ويردون على بعض.
- أفكار وجمل محددة جاهزة، مو كلام عام.
- إذا نادى عبدالرحمن عضو بالاسم، هذا العضو يرد أول.
- آخر واحد غالباً المدير يلخص أو يسأل عبدالرحمن سؤال واحد قصير.
- كلام عبدالرحمن من التعرف على الصوت، فيه أخطاء بسيطة، افهم المقصود.

المحادثة:
${convo}

رجّع JSON: {"turns":[{"role":"manager|editor|writer|thinker","text":"..."}]}`;
  const body=JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",temperature:0.9}});
  const H={"Content-Type":"application/json","x-goog-api-key":key};
  let r,errs=[];
  try{
    st.textContent="يدور على النموذج…";const m=await pickModel();
    st.textContent="يسأل Gemini ("+m+")…";r=await tf(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,{method:"POST",headers:H,body});
    if(!r.ok){errs.push(r.status+"|"+await errMsg(r));if(r.status===404)MODEL=null;r=null}
  }catch(e){errs.push(String(e.message||e))}
  if(!r){for(const m of ["gemini-2.5-flash","gemini-2.0-flash-001"]){
    try{st.textContent="يجرب Vertex ("+m+")…";r=await tf(`https://aiplatform.googleapis.com/v1/publishers/google/models/${m}:generateContent?key=${encodeURIComponent(key)}`,{method:"POST",headers:{"Content-Type":"application/json"},body});
      if(r.ok)break;errs.push(r.status+"|"+await errMsg(r));r=null}catch(e){errs.push(String(e.message||e));r=null}
  }}
  if(!r){const last=errs.find(x=>/^4(29|00|01|03)/.test(x))||errs[0]||"?|";throw new Error(last)}
  const j=await r.json();let txt=j?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"{}";
  txt=txt.replace(/^```(json)?/i,"").replace(/```\s*$/,"").trim();
  const v=JSON.parse(txt);return (v.turns||[]).filter(t=>byId[t.role]&&t.text).slice(0,4);
}
function tf(u,o={},ms=25000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);return fetch(u,{...o,signal:c.signal}).catch(e=>{throw new Error(e.name==="AbortError"?"timeout|ما رد خلال "+ms/1000+" ثانية":"net|"+(e.message||e))}).finally(()=>clearTimeout(t))}
async function errMsg(r){try{return (await r.json())?.error?.message||""}catch(_){return""}}
let MODEL=null;
async function pickModel(){
  if(MODEL)return MODEL;
  const r=await tf(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200`,{headers:{"x-goog-api-key":key}},12000).catch(()=>null);
  if(!r)return MODEL="gemini-flash-latest";
  if(!r.ok)return MODEL="gemini-flash-latest";
  const j=await r.json();
  const ok=(j.models||[]).filter(x=>(x.supportedGenerationMethods||[]).includes("generateContent")).map(x=>x.name.replace("models/",""));
  const pref=["gemini-flash-latest","gemini-2.5-flash","gemini-2.0-flash"];
  MODEL=pref.find(x=>ok.includes(x))||ok.find(n=>/flash/.test(n)&&!/(tts|image|live|audio|lite|exp)/.test(n))||ok.find(n=>/flash/.test(n))||ok[0]||"gemini-flash-latest";
  return MODEL;
}
async function ask(text){
  text=text.trim();if(!text||busy)return;
  if(!key){openKey();return}
  busy=true;clearTimeout(timer);heard="";
  hist.push({who:"me",text});addLog("me",text);cap("me",text);lit("me");st.textContent="الفريق يفكر…";note.textContent="";
  try{const turns=await think();if(turns.length){turns.forEach(t=>hist.push({who:t.role,text:t.text}));await play(turns)}else st.textContent="دورك"}
  catch(e){const [c,msg]=String(e.message).split("|");note.textContent=c==="429"?"خلص الحد المجاني لهالدقيقة، انتظر شوي وعيد.":"خطأ "+c+(msg?": "+msg.slice(0,160):"");st.textContent="دورك";lit("")}
  busy=false;
}

// ---- ears (browser speech recognition, hands-free)
let ear=null,earOn=false;
function makeEar(){
  ear=new SRC();ear.lang="ar-KW";ear.continuous=true;ear.interimResults=true;
  ear.onresult=e=>{
    if(speaking||busy||muted)return;
    let part="";for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)heard=(heard+" "+r[0].transcript).trim();else part+=r[0].transcript}
    cap("me",(heard+" "+part).trim()||"…");lit("me");
    clearTimeout(timer);if(heard&&!part)timer=setTimeout(()=>{const t=heard;heard="";ask(t)},1400);
    else if(heard||part)timer=setTimeout(()=>{const t=(heard+" "+part).trim();heard="";ask(t)},2200);
  };
  ear.onerror=e=>{if(e.error==="not-allowed"||e.error==="service-not-allowed"){live=false;earOn=false;mic.classList.remove("rec");note.textContent="المايك مرفوض. اسمح للموقع بالمايك من إعدادات المتصفح."}};
  ear.onend=()=>{if(earOn){try{ear.start()}catch(_){}}};
}
function startEar(){if(!SRC)return false;if(!ear)makeEar();earOn=true;try{ear.start()}catch(_){}return true}
function pauseEar(){if(ear&&earOn){earOn=false;try{ear.stop()}catch(_){}}}
function resumeEar(){if(ear&&live&&!muted){earOn=true;try{ear.start()}catch(_){}}}

mic.addEventListener("click",()=>{
  if(!SRC){note.textContent="هالمتصفح ما يدعم المايك. استخدم سفاري أو كروم.";return}
  if(live&&!muted){muted=true;pauseEar();mic.classList.remove("rec");st.textContent="المايك مسكّر";return}
  live=true;muted=false;mic.classList.add("rec");startEar();st.textContent="تكلم…";
});
$("#f").addEventListener("submit",e=>{e.preventDefault();const v=$("#q").value;$("#q").value="";ask(v)});
$("#end").addEventListener("click",()=>{speaking=false;try{SS?.cancel()}catch(_){}live=false;pauseEar();mic.classList.remove("rec");clearTimeout(timer);lit("");cap("manager","انتهى الاجتماع. اضغط المايك لما تبي ترجع.");st.textContent="انتهت المكالمة"});

// ---- key setup
function openKey(){$("#keybox").hidden=false;$("#k").value=key;$("#k").focus()}
$("#kf").addEventListener("submit",e=>{e.preventDefault();key=$("#k").value.trim();store.set("gk",key);MODEL=null;$("#keybox").hidden=true;$("#start").hidden=false});
$("#gear").addEventListener("click",openKey);

$("#go").addEventListener("click",()=>{
  if(!key){openKey();return}
  $("#start").hidden=true;
  try{SS&&SS.speak(new SpeechSynthesisUtterance(" "))}catch(_){}
  if(SRC){live=true;mic.classList.add("rec");startEar()}
  else note.textContent="هالمتصفح ما يدعم المايك، اكتب تحت.";
  play([{role:"manager",text:hist[0].text}]);
});
if(!key){$("#start").hidden=true;openKey()}
if(SS)SS.onvoiceschanged=()=>{};
(async()=>{try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});const v=document.createElement("video");v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=s;$("#me").prepend(v)}catch(_){}})();
}
