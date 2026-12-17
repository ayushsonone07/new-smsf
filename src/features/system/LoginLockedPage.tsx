import { useEffect, useMemo } from 'react'

export interface LoginLockedPageProps {
  seconds: number
  onRetry: () => void
  onUseOtp: () => void
  onUseMagicLink: () => void
  onResetPassword: () => void
}

function buildLoginLockedHtml(initialSeconds: number): string {
  const safeSeconds = Math.max(10, Math.round(initialSeconds || 60))
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Login locked – funny countdown page | MBG</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;800&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root{
  --sky1:#bfe0fa; --sky2:#eef6fd; --cloud:#ffffffcc; --card:#ffffffe6; --text:#14213d; --muted:#586a88; --line:#c6dcf7;
  --blue:#2f6bff; --blue2:#1d4fe0; --soft:#eaf1ff; --err:#d93b3b; --errbg:#fff0ef; --ok:#18a06a; --track:#d3e4fa; --bub:#fff;
  color-scheme:light; box-sizing:border-box;
  padding-top:env(safe-area-inset-top,0px); padding-bottom:env(safe-area-inset-bottom,0px);
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --sky1:#080f26; --sky2:#162449; --cloud:#ffffff14; --card:#141f3ee6; --text:#eaf0ff; --muted:#9db0d3; --line:#2b3d68;
  --soft:#1d2c52; --err:#ff8a84; --errbg:#3a1f26; --ok:#43d39a; --track:#27375f; --bub:#1d2c52; color-scheme:dark}}
:root[data-theme="dark"]{
  --sky1:#080f26; --sky2:#162449; --cloud:#ffffff14; --card:#141f3ee6; --text:#eaf0ff; --muted:#9db0d3; --line:#2b3d68;
  --soft:#1d2c52; --err:#ff8a84; --errbg:#3a1f26; --ok:#43d39a; --track:#27375f; --bub:#1d2c52; color-scheme:dark}
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{color:var(--text);font:16px/1.55 "Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:linear-gradient(180deg,var(--sky1),var(--sky2));background-color:var(--sky1);overflow-x:hidden}
svg.i{width:1em;height:1em;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
.stage{position:relative;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;overflow:hidden}
.cloud{position:absolute;background:var(--cloud);border-radius:99px;filter:blur(2px);animation:drift linear infinite;z-index:0}
.cloud:before,.cloud:after{content:"";position:absolute;background:inherit;border-radius:50%}
.cloud:before{width:55%;height:160%;left:12%;top:-70%}.cloud:after{width:40%;height:130%;right:14%;top:-50%}
.c1{width:220px;height:50px;top:12%;animation-duration:60s}.c2{width:300px;height:64px;top:38%;animation-duration:85s;animation-delay:-30s}.c3{width:180px;height:42px;top:72%;animation-duration:70s;animation-delay:-50s}
.floaters{position:absolute;inset:0;pointer-events:none;z-index:1;overflow:hidden}
.fl{position:absolute;bottom:-50px;animation:rise linear forwards;opacity:.85}
.top{position:relative;z-index:5;flex:none;display:flex;justify-content:space-between;align-items:center;padding:10px 22px}
.top img{width:42px;height:auto}
.theme{border:1px solid var(--line);background:var(--card);color:var(--text);width:36px;height:36px;border-radius:50%;cursor:pointer;display:grid;place-items:center;font-size:18px}
.theme:focus-visible,.btn:focus-visible,.mwrap:focus-visible{outline:3px solid var(--blue);outline-offset:3px}
.main{position:relative;z-index:3;flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:center;max-width:1100px;width:100%;margin:0 auto;padding:4px 24px 10px}
.left{display:flex;flex-direction:column;align-items:center}
.bubble{position:relative;background:var(--bub);border:2px solid var(--line);border-radius:20px;padding:12px 18px;min-height:68px;width:min(100%,400px);display:grid;place-items:center;text-align:center;font:600 17px/1.3 "Bricolage Grotesque",system-ui,sans-serif;box-shadow:0 14px 30px -18px rgba(29,79,224,.5);animation:wob 5s ease-in-out infinite}
.bubble:after{content:"";position:absolute;bottom:-11px;left:50%;width:20px;height:20px;background:var(--bub);border-right:2px solid var(--line);border-bottom:2px solid var(--line);transform:translateX(-50%) rotate(45deg)}
.caret:after{content:"|";margin-left:2px;animation:bl .7s steps(1) infinite}
.mwrap{background:none;border:0;padding:0;cursor:pointer;margin-top:16px;-webkit-tap-highlight-color:transparent}
.mascot{width:min(240px,28vh,54vw);height:auto;display:block;animation:float 3.2s ease-in-out infinite}
.mwrap.poke .mascot{animation:squish .5s ease}
.hint{color:var(--muted);font-size:12.5px;margin:2px 0 0}
.card{background:var(--card);backdrop-filter:blur(12px);border:1px solid #ffffff88;border-radius:24px;padding:20px 22px;box-shadow:0 30px 70px -34px rgba(29,79,224,.55);position:relative}
h1{font:800 clamp(22px,3vw,30px)/1.1 "Bricolage Grotesque",system-ui,sans-serif;margin:0 0 4px;letter-spacing:-.015em;text-align:center}
.sub{text-align:center;color:var(--muted);font-size:14px;margin:0 0 8px}
.ringbox{position:relative;width:156px;height:156px;margin:6px auto}
.ringbox svg{width:100%;height:100%;transform:rotate(-90deg)}
.track{stroke:var(--track);fill:none;stroke-width:11}
.prog{stroke:url(#g);fill:none;stroke-width:11;stroke-linecap:round;transition:stroke-dashoffset .9s linear}
.time{position:absolute;inset:0;display:grid;place-content:center;text-align:center}
.time b{font:800 38px/1 "Bricolage Grotesque",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.time small{color:var(--muted);font-size:12px;margin-top:4px}
.s-hyper .time b{animation:beat .9s ease-in-out infinite;color:var(--blue)}
.pat{margin:4px 0 10px}
.pat div.l{display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted);margin-bottom:4px;font-weight:500}
.bar{height:10px;background:var(--track);border-radius:99px;overflow:hidden}
.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#4a82ff,#9b6bff);border-radius:99px;transition:width .9s linear;background-size:200% 100%;animation:shine 2s linear infinite}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
.st{background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:6px;text-align:center}
.st b{display:block;font:800 17px/1.1 "Bricolage Grotesque",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.st small{color:var(--muted);font-size:11.5px}
.err{display:flex;gap:8px;background:var(--errbg);color:var(--err);border:1px solid #f4c7c4;border-radius:12px;padding:9px 12px;font-size:13px;margin-bottom:10px}
.err .i{font-size:18px;margin-top:1px}
.s-done .err{background:#e5f8ef;color:var(--ok);border-color:#bfe9d6}
.btn{width:100%;display:flex;gap:8px;align-items:center;justify-content:center;border-radius:12px;padding:11px;font:600 15px "Plus Jakarta Sans",system-ui,sans-serif;cursor:pointer;border:1.5px solid var(--line);background:var(--soft);color:var(--blue2);text-decoration:none;transition:transform .15s}
:root[data-theme="dark"] .btn:not(.main){color:#bcd0ff}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .btn:not(.main){color:#bcd0ff}}
.btn.main{background:linear-gradient(180deg,#4a82ff,var(--blue2));color:#fff;border:0;box-shadow:0 12px 24px -12px rgba(29,79,224,.8);margin-bottom:8px}
.btn.main[disabled]{background:var(--track);color:var(--muted);box-shadow:none;cursor:not-allowed}
.btn:not([disabled]):hover{transform:translateY(-1px)}
.s-done .btn.main:not([disabled]){animation:pulse 1.5s infinite}
.or{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:12px;margin:2px 0 8px}
.or:before,.or:after{content:"";flex:1;height:1px;background:var(--line)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
.btn.alt{padding:9px 10px;font-size:14px}
.m,.m *{transition:opacity .3s}
.brows,.lids,.drop,.zzz,.spark,.hat,.mo,.mb,.mw{display:none}
.s-worried .brows,.s-worried .drop,.s-worried .mw{display:block}
.s-sleepy .lids,.s-sleepy .zzz,.s-sleepy .mo{display:block}
.s-hyper .spark,.s-hyper .mb{display:block}
.s-done .spark,.s-done .hat,.s-done .mb{display:block}
.s-sleepy .mascot{animation-duration:5s}.s-hyper .mascot{animation:hype .5s ease-in-out infinite}.s-done .mascot{animation:hop .7s ease-in-out infinite}
.eye{animation:blink 4.5s infinite;transform-box:fill-box;transform-origin:center}
.pupil{animation:look 5s ease-in-out infinite}
.drop{animation:drop 2s ease-in infinite}
.zzz{animation:zzz 3.4s ease-in-out infinite;opacity:0}.zzz.b{animation-delay:1.1s}
.spark{animation:tw .8s ease-in-out infinite alternate}
.hat{animation:hatin .5s cubic-bezier(.3,1.6,.5,1)}
.ticker{position:relative;z-index:4;background:var(--card);border-top:1px solid var(--line);overflow:hidden;white-space:nowrap;padding:9px 0;font-size:14px;color:var(--muted)}
.ticker .tr{display:inline-block;padding-left:100%;animation:marq 70s linear infinite}
.ticker b{color:var(--blue);margin:0 10px 0 28px}
.conf{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:50}
.conf i{position:absolute;top:-16px;width:9px;height:15px;border-radius:2px;animation:fall 3s ease-in forwards}
@keyframes drift{from{transform:translateX(-340px)}to{transform:translateX(110vw)}}
@keyframes rise{to{transform:translateY(-115vh) rotate(25deg)}}
@keyframes float{50%{transform:translateY(-12px)}}
@keyframes hop{50%{transform:translateY(-26px) scale(1.04)}}
@keyframes hype{50%{transform:translateY(-8px) rotate(3deg)}0%,100%{transform:rotate(-3deg)}}
@keyframes squish{30%{transform:scale(1.15,.8)}60%{transform:scale(.9,1.12)}}
@keyframes blink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
@keyframes look{0%,100%{transform:translateX(0)}30%{transform:translateX(4px)}65%{transform:translateX(-4px)}}
@keyframes drop{0%{transform:translateY(-4px);opacity:0}20%{opacity:1}100%{transform:translateY(24px);opacity:0}}
@keyframes zzz{0%{opacity:0;transform:translate(0,8px)}40%{opacity:1}100%{opacity:0;transform:translate(10px,-18px)}}
@keyframes tw{from{opacity:.3;transform:scale(.7)}to{opacity:1;transform:scale(1.1)}}
@keyframes hatin{from{transform:translateY(-40px) scale(.3);opacity:0}}
@keyframes wob{50%{transform:rotate(-.8deg)}}
@keyframes bl{50%{opacity:0}}
@keyframes beat{50%{transform:scale(1.12)}}
@keyframes shine{to{background-position:-200% 0}}
@keyframes pulse{0%,100%{box-shadow:0 0 0 0 rgba(47,107,255,.5)}50%{box-shadow:0 0 0 12px rgba(47,107,255,0)}}
@keyframes marq{to{transform:translateX(-100%)}}
@keyframes fall{to{transform:translateY(110vh) rotate(600deg)}}
@media (max-width:860px){.main{grid-template-columns:1fr;gap:18px;padding:0 16px 14px}.card{padding:22px 18px}.mascot{width:min(230px,58vw)}.ringbox{width:180px;height:180px}.time b{font-size:40px}}
@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}.cloud,.fl{display:none}}
</style>
</head>
<body>
<div class="stage s-worried" id="stage">
  <div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div>
  <div class="floaters" id="fl" aria-hidden="true"></div>

  <div class="top">
    <img src="/mbg-card-logo.svg" alt="MBG">
    <button class="theme" id="theme" type="button" aria-label="Switch light or dark mode"><svg class="i" viewBox="0 0 24 24"><path id="ip" d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/></svg></button>
  </div>

  <div class="main">
    <div class="left">
      <div class="bubble" id="bubble" aria-live="polite"><span id="say" class="caret"></span></div>
      <button class="mwrap" id="mw" type="button" aria-label="Poke the mascot">
        <svg class="mascot m" viewBox="0 0 200 200" role="img" aria-label="Blue mascot">
          <defs><radialGradient id="b" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#8cbcff"/><stop offset=".6" stop-color="#2f6bff"/><stop offset="1" stop-color="#1b3fc4"/></radialGradient></defs>
          <ellipse cx="100" cy="184" rx="48" ry="8" fill="#1d4fe0" opacity=".2"/>
          <circle cx="100" cy="106" r="74" fill="url(#b)"/>
          <ellipse cx="72" cy="62" rx="22" ry="12" fill="#fff" opacity=".28" transform="rotate(-30 72 62)"/>
          <g class="eye"><ellipse cx="74" cy="100" rx="14" ry="17" fill="#fff"/><circle class="pupil" cx="76" cy="103" r="7.5" fill="#14213d"/></g>
          <g class="eye"><ellipse cx="126" cy="100" rx="14" ry="17" fill="#fff"/><circle class="pupil" cx="128" cy="103" r="7.5" fill="#14213d"/></g>
          <g class="lids" fill="#2a5df0"><path d="M60 98a14 17 0 0128 0z"/><path d="M112 98a14 17 0 0128 0z"/></g>
          <g class="brows" stroke="#0f2a7a" stroke-width="5" stroke-linecap="round"><path d="M58 76l28 7"/><path d="M142 76l-28 7"/></g>
          <path class="mw" d="M82 138q9-7 18 0t18 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
          <ellipse class="mo" cx="100" cy="140" rx="7" ry="8" fill="#0f2a7a"/>
          <path class="mb" d="M78 128q22 30 44 0z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="56" cy="124" r="8" fill="#ff8fb0" opacity=".5"/><circle cx="144" cy="124" r="8" fill="#ff8fb0" opacity=".5"/>
          <path class="drop" d="M158 62q7 11 0 16q-7-5 0-16z" fill="#bfe3ff"/>
          <text class="zzz" x="150" y="52" font-size="22" font-weight="800" fill="#fff">z</text>
          <text class="zzz b" x="166" y="34" font-size="16" font-weight="800" fill="#fff">z</text>
          <g class="spark" fill="#ffd34d"><path d="M34 54l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/><path d="M168 96l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></g>
          <g class="hat"><path d="M100 14L72 56h56z" fill="#ff6b8b"/><path d="M82 42l36 0M88 30l24 0" stroke="#fff" stroke-width="4"/><circle cx="100" cy="14" r="6" fill="#ffd34d"/></g>
        </svg>
      </button>
      <p class="hint">Psst… try poking me 👆</p>
    </div>

    <section class="card" id="card">
      <h1 id="title">Easy there, speedy fingers!</h1>
      <p class="sub" id="sub">Too many wrong passwords. Time for a short break.</p>
      <div class="ringbox" role="timer" aria-label="Time left before you can try again">
        <svg viewBox="0 0 140 140"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a82ff"/><stop offset="1" stop-color="#9b6bff"/></linearGradient></defs>
          <circle class="track" cx="70" cy="70" r="60"/><circle class="prog" id="prog" cx="70" cy="70" r="60"/></svg>
        <div class="time"><b id="clock">01:00</b><small id="unit">until you can retry</small></div>
      </div>
      <div class="pat"><div class="l"><span id="plabel">Patience battery charging…</span><span id="pct">0%</span></div><div class="bar"><i id="bar"></i></div></div>
      <div class="stats">
        <div class="st"><b id="sT">0</b><small>jokes told</small></div>
        <div class="st"><b id="sP">0</b><small>mascot pokes</small></div>
        <div class="st"><b id="sC">0</b><small>cups of tea ☕</small></div>
      </div>
      <div class="err"><svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.2v.1"/></svg><span id="errtxt">Too many wrong passwords. Try again soon or reset your password.</span></div>
      <button class="btn main" id="go" type="button" disabled>Wait</button>
      <div class="or">or use another sign-in method</div>
      <div class="two">
        <button class="btn alt" id="btnOtp" type="button">OTP</button>
        <button class="btn alt" id="btnMagic" type="button">Magic link</button>
      </div>
      <button class="btn alt" id="btnReset" type="button">Reset my password instead</button>
    </section>
  </div>
  <div class="ticker" aria-hidden="true"><div class="tr" id="tr"></div></div>
</div>
<div class="conf" id="conf" aria-hidden="true"></div>

<script>
(function(){
  var $=function(i){return document.getElementById(i)},root=document.documentElement,mq=matchMedia("(prefers-color-scheme: dark)"),reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  var general=["Shhh… the password guard is on a tea break ☕","Typing faster won't help. We checked. 😄","Your keyboard needs a little rest too.","Good time to stretch. Roll those shoulders! 🙆","Plot twist: it was probably Caps Lock. 🔒","Forgot it? Reset is right below. No judgement.","Even the clock is bored. Tick… tock… ⏳","Deep breath. Sip some water. 💧","Fun fact: staring at the timer makes it slower. 🐢","Is it 'Password1'? Don't tell me. I'm not allowed to know. 🙈","Somewhere, a sticky note with your password is smiling.","Your password is playing hide and seek. It's winning. 🙈","I could tell you a joke, but the timer is funnier.","Have you tried turning your memory off and on again?","Roses are red, violets are blue, wrong password again, but we still love you 💙"];
  var pools={worried:["Uh oh… too many wrong passwords! 😬","Don't panic. It happens to the best of us.","Your fingers got a little too excited, huh?"],sleepy:["Waiting is hard… I'm getting sleepy 😴","Wake me when the timer ends. Zzz…","Counting sheep… 1, 2, 3… oops, lost count. 🐑"],hyper:["Almost there! I can smell the sign-in page! 🚀","Get ready… and type slowly this time! ⌨️","The finish line is in sight! 🏁"]};
  var pokes=["Hehe, that tickles! 😆","Boop! 👆","Ouch! I have feelings, you know.","Stop poking, start waiting! 😤","Fine, we can be friends. 🤝","Do that again and I'll tell the password guard. 😠"];
  var news=["BREAKING: Password spotted hiding behind Caps Lock","Local keyboard demands a paid vacation","Experts agree: 'password123' is not a personality","Study finds 100% of locked-out users say 'but I typed it right'","Tea sales rise sharply during login timeouts","Mascot refuses to share your password, even for biscuits","Sticky note on monitor declared a national security risk","Timer reports feeling 'very watched' today"];
  var C=2*Math.PI*60,total=${safeSeconds},end=0,tm=null,jt=null,tyt=null,last=-1,stage="",jokesTold=0,pokeN=0,KEY="mbg-lock-end";
  function post(action){try{window.parent.postMessage({type:"mbg-lock-action",action:action},"*")}catch(e){}}
  $("tr").innerHTML=news.concat(news).map(function(n){return"<b>📰</b>"+n}).join("");
  function fmt(s){var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60,p=function(n){return String(n).padStart(2,"0")};return h?h+":"+p(m)+":"+p(x):p(m)+":"+p(x)}
  function human(s){if(s>=3600)return Math.ceil(s/3600)+" hour(s)";if(s>=60)return Math.ceil(s/60)+" minute(s)";return s+" second(s)"}
  function say(t,count){clearInterval(tyt);var el=$("say"),i=0;el.className="caret";el.textContent="";if(count!==false){jokesTold++;$("sT").textContent=jokesTold}
    if(reduce){el.textContent=t;el.className="";return}
    tyt=setInterval(function(){el.textContent=t.slice(0,++i);if(i>=t.length){clearInterval(tyt);el.className=""}},32)}
  function pick(){var p=(pools[stage]||[]).concat(general),n;do{n=Math.floor(Math.random()*p.length)}while(n===last&&p.length>1);last=n;return p[n]}
  function setStage(s){if(s===stage)return;stage=s;$("stage").className="stage s-"+s;if(s!=="done")say(pick())}
  function confetti(){if(reduce)return;var c=$("conf"),cols=["#2f6bff","#f4a62a","#18a06a","#ff6b8b","#9b6bff"];c.innerHTML="";
    for(var i=0;i<70;i++){var e=document.createElement("i");e.style.left=Math.random()*100+"%";e.style.background=cols[i%5];e.style.animationDelay=Math.random()*.9+"s";c.appendChild(e)}
    setTimeout(function(){c.innerHTML=""},4500)}
  function finish(){clearInterval(tm);clearInterval(jt);setStage("done");$("prog").style.strokeDashoffset=0;$("bar").style.width="100%";$("pct").textContent="100%";$("plabel").textContent="Patience battery full! 🔋";
    $("clock").textContent="00:00";$("unit").textContent="you're back in!";$("title").textContent="Welcome back, champ! 🎉";$("sub").textContent="Take a breath, then type slowly. You've got this.";
    $("errtxt").textContent="Time's up. You can sign in again now.";$("go").disabled=false;$("go").textContent="Try signing in again";say("Ta-da! You're free! Type slow, think calm. 🎉");confetti();try{sessionStorage.removeItem(KEY)}catch(e){}}
  function tick(){var left=Math.max(0,Math.ceil((end-Date.now())/1000)),f=left/total,done=1-f;
    $("clock").textContent=fmt(left);$("prog").style.strokeDashoffset=C*(1-f);$("bar").style.width=(done*100)+"%";$("pct").textContent=Math.round(done*100)+"%";
    $("plabel").textContent=done<.34?"Patience battery charging…":done<.67?"Patience battery at half… keep calm":"Nearly full! Hang in there 🔋";
    $("errtxt").textContent="Too many wrong passwords. Try again in "+human(left)+" or reset your password.";$("go").textContent="Wait "+fmt(left);
    $("sC").textContent=Math.floor(done*total/20);
    if(left<=0){finish();return}
    setStage(f>.66?"worried":f>.33?"sleepy":"hyper")}
  function run(){$("prog").style.strokeDasharray=C;tick();tm=setInterval(tick,1000);jt=setInterval(function(){if(stage!=="done")say(pick())},7000)}
  function start(sec){clearInterval(tm);clearInterval(jt);total=sec;end=Date.now()+sec*1000;stage="";last=-1;
    try{sessionStorage.setItem(KEY,JSON.stringify({end:end,total:sec}))}catch(e){}
    $("title").textContent="Easy there, speedy fingers!";$("sub").textContent="Too many wrong passwords. Time for a short break.";$("unit").textContent="until you can retry";$("go").disabled=true;run()}
  $("go").onclick=function(){post("retry")};
  $("btnOtp").onclick=function(){post("otp")};
  $("btnMagic").onclick=function(){post("magic")};
  $("btnReset").onclick=function(){post("reset")};
  $("mw").onclick=function(){var m=$("mw");m.classList.remove("poke");void m.offsetWidth;m.classList.add("poke");pokeN++;$("sP").textContent=pokeN;say(pokes[Math.floor(Math.random()*pokes.length)],false)};
  var em=["⏳","☕","🐢","💤","🔑","🙈","🍪","🧘","🔒","💙"];
  if(!reduce)setInterval(function(){var f=$("fl");if(document.hidden||f.children.length>12)return;var e=document.createElement("span");e.className="fl";e.textContent=em[Math.floor(Math.random()*em.length)];
    e.style.left=Math.random()*96+"%";e.style.fontSize=(18+Math.random()*22)+"px";e.style.animationDuration=(9+Math.random()*7)+"s";f.appendChild(e);e.addEventListener("animationend",function(){e.remove()})},1300);
  var saved=null;try{saved=JSON.parse(sessionStorage.getItem(KEY))}catch(e){}
  if(saved&&saved.end>Date.now()){end=saved.end;total=saved.total;run()}else{start(total)}
  var sv=null;try{sv=localStorage.getItem("mbg-theme")}catch(e){}
  if(sv==="light"||sv==="dark")root.setAttribute("data-theme",sv);
  function cur(){return root.getAttribute("data-theme")||(mq.matches?"dark":"light")}
  var MOON="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z",SUN="M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4";
  function paint(){$("ip").setAttribute("d",cur()==="dark"?SUN:MOON)}
  paint();$("theme").onclick=function(){var n=cur()==="dark"?"light":"dark";root.setAttribute("data-theme",n);try{localStorage.setItem("mbg-theme",n)}catch(e){}paint()};
})();
</script>
</body>
</html>`
}

export function LoginLockedPage({
  seconds,
  onRetry,
  onUseOtp,
  onUseMagicLink,
  onResetPassword,
}: LoginLockedPageProps) {
  const srcDoc = useMemo(() => buildLoginLockedHtml(seconds), [seconds])

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type !== 'mbg-lock-action') return
      switch (event.data.action) {
        case 'retry':
          onRetry()
          break
        case 'otp':
          onUseOtp()
          break
        case 'magic':
          onUseMagicLink()
          break
        case 'reset':
          onResetPassword()
          break
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [onRetry, onUseOtp, onUseMagicLink, onResetPassword])

  return (
    <iframe
      title="Login locked"
      srcDoc={srcDoc}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        border: 'none',
        zIndex: 9999,
      }}
    />
  )
}
