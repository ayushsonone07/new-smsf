import { useEffect, useMemo } from 'react'

export interface ServiceDownPageProps {
  onRecovered: () => void
  healthUrl?: string
}

function buildServiceDownHtml(healthUrl: string): string {
  const safeHealthUrl = JSON.stringify(healthUrl)
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>We'll be right back – service down page | MBG</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;800&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root{
  --sky1:#c9e2f7; --sky2:#f2f7fc; --cloud:#ffffffcc; --card:#ffffffe8; --text:#14213d; --muted:#586a88; --line:#c9dcf3;
  --blue:#2f6bff; --blue2:#1d4fe0; --soft:#eaf1ff; --warn:#e8870a; --warnbg:#fff4e0; --ok:#18a06a; --okbg:#e5f8ef; --track:#d3e4fa; --bub:#fff;
  color-scheme:light; box-sizing:border-box;
  padding-top:env(safe-area-inset-top,0px); padding-bottom:env(safe-area-inset-bottom,0px);
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --sky1:#080f26; --sky2:#16244a; --cloud:#ffffff14; --card:#141f3eea; --text:#eaf0ff; --muted:#9db0d3; --line:#2b3d68;
  --soft:#1d2c52; --warn:#ffb347; --warnbg:#3a2c14; --ok:#43d39a; --okbg:#10342b; --track:#27375f; --bub:#1d2c52; color-scheme:dark}}
:root[data-theme="dark"]{
  --sky1:#080f26; --sky2:#16244a; --cloud:#ffffff14; --card:#141f3eea; --text:#eaf0ff; --muted:#9db0d3; --line:#2b3d68;
  --soft:#1d2c52; --warn:#ffb347; --warnbg:#3a2c14; --ok:#43d39a; --okbg:#10342b; --track:#27375f; --bub:#1d2c52; color-scheme:dark}
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{color:var(--text);font:16px/1.55 "Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:linear-gradient(180deg,var(--sky1),var(--sky2));background-color:var(--sky1);overflow-x:hidden}
svg.i{width:1em;height:1em;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
.stage{position:relative;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;overflow:hidden}
.tape{position:relative;z-index:6;height:10px;flex:none;background:repeating-linear-gradient(-45deg,#ffc933 0 18px,#14213d 18px 36px);background-size:51px 100%;animation:tape 1.6s linear infinite}
.cloud{position:absolute;background:var(--cloud);border-radius:99px;filter:blur(2px);animation:drift linear infinite;z-index:0}
.cloud:before,.cloud:after{content:"";position:absolute;background:inherit;border-radius:50%}
.cloud:before{width:55%;height:160%;left:12%;top:-70%}.cloud:after{width:40%;height:130%;right:14%;top:-50%}
.c1{width:230px;height:52px;top:16%;animation-duration:65s}.c2{width:300px;height:64px;top:48%;animation-duration:90s;animation-delay:-35s}
.floaters{position:absolute;inset:0;pointer-events:none;z-index:1;overflow:hidden}
.fl{position:absolute;bottom:-50px;animation:rise linear forwards;opacity:.85}
.top{position:relative;z-index:5;flex:none;display:flex;justify-content:space-between;align-items:center;padding:8px 22px}
.top img{width:40px;height:auto}
.badge{display:inline-flex;align-items:center;gap:8px;background:var(--warnbg);color:var(--warn);border:1px solid var(--warn);border-radius:99px;padding:4px 14px;font-weight:600;font-size:13px}
.badge i{width:9px;height:9px;border-radius:50%;background:currentColor;animation:ping 1.4s ease-in-out infinite}
.s-up .badge{background:var(--okbg);color:var(--ok);border-color:var(--ok)}
.theme{border:1px solid var(--line);background:var(--card);color:var(--text);width:36px;height:36px;border-radius:50%;cursor:pointer;display:grid;place-items:center;font-size:18px}
.theme:focus-visible,.btn:focus-visible,.mwrap:focus-visible{outline:3px solid var(--blue);outline-offset:3px}
.main{position:relative;z-index:3;flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:center;max-width:1100px;width:100%;margin:0 auto;padding:4px 24px 8px}
.left{display:flex;flex-direction:column;align-items:center}
.bubble{position:relative;background:var(--bub);border:2px solid var(--line);border-radius:20px;padding:12px 18px;min-height:68px;width:min(100%,400px);display:grid;place-items:center;text-align:center;font:600 17px/1.3 "Bricolage Grotesque",system-ui,sans-serif;box-shadow:0 14px 30px -18px rgba(29,79,224,.5);animation:wob 5s ease-in-out infinite}
.bubble:after{content:"";position:absolute;bottom:-11px;left:50%;width:20px;height:20px;background:var(--bub);border-right:2px solid var(--line);border-bottom:2px solid var(--line);transform:translateX(-50%) rotate(45deg)}
.caret:after{content:"|";margin-left:2px;animation:bl .7s steps(1) infinite}
.mwrap{background:none;border:0;padding:0;cursor:pointer;margin-top:16px;-webkit-tap-highlight-color:transparent}
.mascot{width:min(240px,28vh,54vw);height:auto;display:block;animation:float 3.2s ease-in-out infinite}
.mwrap.poke .mascot{animation:squish .5s ease}
.hint{color:var(--muted);font-size:12.5px;margin:2px 0 0}
.card{background:var(--card);backdrop-filter:blur(12px);border:1px solid #ffffff88;border-radius:24px;padding:18px 22px;box-shadow:0 30px 70px -34px rgba(29,79,224,.55)}
h1{font:800 clamp(22px,3vw,30px)/1.12 "Bricolage Grotesque",system-ui,sans-serif;margin:0 0 4px;letter-spacing:-.015em;text-align:center}
.sub{text-align:center;color:var(--muted);font-size:14px;margin:0 0 10px}
.steps{list-style:none;margin:0 0 10px;padding:0;position:relative}
.steps:before{content:"";position:absolute;left:13px;top:14px;bottom:14px;width:2px;background:var(--line)}
.steps li{display:flex;gap:10px;align-items:center;padding:4px 0;position:relative;font-size:14px;font-weight:500;color:var(--muted)}
.steps .d{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--soft);border:2px solid var(--line);font-size:13px;z-index:1}
.steps li.done{color:var(--text)}.steps li.done .d{background:var(--ok);border-color:var(--ok);color:#fff}
.steps li.now{color:var(--text);font-weight:600}.steps li.now .d{background:var(--warn);border-color:var(--warn);color:#2b1c00}
.steps li.now .d svg{animation:rot 2.4s linear infinite}
.steps small{display:block;font-weight:400;color:var(--muted);font-size:12px;line-height:1.25}
.retry{display:flex;gap:14px;align-items:center;background:var(--soft);border:1px solid var(--line);border-radius:16px;padding:9px 14px;margin-bottom:10px}
.rb{position:relative;width:58px;height:58px;flex:none}
.rb svg{width:100%;height:100%;transform:rotate(-90deg)}
.track{stroke:var(--track);fill:none;stroke-width:9}
.prog{stroke:var(--blue);fill:none;stroke-width:9;stroke-linecap:round;transition:stroke-dashoffset .9s linear}
.rb b{position:absolute;inset:0;display:grid;place-items:center;font:800 18px "Bricolage Grotesque",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.retry p{margin:0;font-size:12.5px;color:var(--muted)}.retry strong{display:block;color:var(--text);font-size:14.5px}
.s-check .rb b{font-size:0}.s-check .rb b:after{content:"";width:20px;height:20px;border:3px solid var(--blue);border-top-color:transparent;border-radius:50%;animation:rot .8s linear infinite}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
.st{background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:6px;text-align:center}
.st b{display:block;font:800 17px/1.1 "Bricolage Grotesque",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.st small{color:var(--muted);font-size:11.5px}
.btn{width:100%;display:flex;gap:8px;align-items:center;justify-content:center;border-radius:12px;padding:11px;font:600 15px "Plus Jakarta Sans",system-ui,sans-serif;cursor:pointer;border:1.5px solid var(--line);background:var(--soft);color:var(--blue2);text-decoration:none;transition:transform .15s}
:root[data-theme="dark"] .btn:not(.main){color:#bcd0ff}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .btn:not(.main){color:#bcd0ff}}
.btn.main{background:linear-gradient(180deg,#4a82ff,var(--blue2));color:#fff;border:0;box-shadow:0 12px 24px -12px rgba(29,79,224,.8);margin-bottom:8px}
.btn[disabled]{opacity:.6;cursor:wait}
.btn:not([disabled]):hover{transform:translateY(-1px)}
.s-up .btn.main{background:linear-gradient(180deg,#2fc58a,#14935f);animation:pulse 1.5s infinite}
.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.btn.alt{padding:9px 10px;font-size:14px}
.brows,.drop,.mw,.mo,.mb,.spark,.hard,.wr,.party{display:none}
.s-down .brows,.s-down .drop,.s-down .mw,.s-down .hard,.s-down .wr,.s-down .spark{display:block}
.s-check .mo,.s-check .hard,.s-check .wr{display:block}
.s-up .mb,.s-up .party,.s-up .spark{display:block}
.s-up .mascot{animation:hop .7s ease-in-out infinite}
.eye{animation:blink 4.5s infinite;transform-box:fill-box;transform-origin:center}
.pupil{animation:look 4s ease-in-out infinite}
.s-check .pupil{animation:scan 1s linear infinite}
.drop{animation:drop 2s ease-in infinite}
.wr{transform-origin:181px 142px;animation:swing 1.1s ease-in-out infinite}
.spark{animation:tw .45s steps(2) infinite alternate}
.party{animation:hatin .5s cubic-bezier(.3,1.6,.5,1)}
.ticker{position:relative;z-index:4;background:var(--card);border-top:1px solid var(--line);overflow:hidden;white-space:nowrap;padding:9px 0;font-size:14px;color:var(--muted)}
.ticker .tr{display:inline-block;padding-left:100%;animation:marq 80s linear infinite}
.ticker b{margin:0 10px 0 28px}
.conf{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:300}
.conf i{position:absolute;top:-16px;width:9px;height:15px;border-radius:2px;animation:fall 3s ease-in forwards}
@keyframes tape{to{background-position:51px 0}}
@keyframes drift{from{transform:translateX(-340px)}to{transform:translateX(110vw)}}
@keyframes rise{to{transform:translateY(-115vh)}}
@keyframes rot{to{transform:rotate(360deg)}}
@keyframes float{50%{transform:translateY(-10px)}}
@keyframes hop{50%{transform:translateY(-26px) scale(1.04)}}
@keyframes squish{30%{transform:scale(1.15,.8)}60%{transform:scale(.9,1.12)}}
@keyframes swing{0%,100%{transform:rotate(-28deg)}50%{transform:rotate(22deg)}}
@keyframes blink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
@keyframes look{0%,100%{transform:translateX(0)}30%{transform:translateX(4px)}65%{transform:translateX(-4px)}}
@keyframes scan{0%,100%{transform:translateX(-5px)}50%{transform:translateX(5px)}}
@keyframes drop{0%{transform:translateY(-4px);opacity:0}20%{opacity:1}100%{transform:translateY(24px);opacity:0}}
@keyframes tw{from{opacity:.2;transform:scale(.6)}to{opacity:1;transform:scale(1.15)}}
@keyframes hatin{from{transform:translateY(-40px) scale(.3);opacity:0}}
@keyframes wob{50%{transform:rotate(-.8deg)}}
@keyframes bl{50%{opacity:0}}
@keyframes ping{50%{transform:scale(1.6);opacity:.4}}
@keyframes pulse{0%,100%{box-shadow:0 0 0 0 rgba(24,160,106,.5)}50%{box-shadow:0 0 0 12px rgba(24,160,106,0)}}
@keyframes marq{to{transform:translateX(-100%)}}
@keyframes fall{to{transform:translateY(110vh) rotate(600deg)}}
@media (max-width:860px){.main{grid-template-columns:1fr;gap:18px;padding:0 16px 14px}.card{padding:22px 18px}.mascot{width:min(230px,58vw)}}
@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}.cloud,.fl{display:none}}
.arcade{display:none;flex-direction:column;height:100vh;height:100dvh;position:relative;background:linear-gradient(180deg,var(--sky1),var(--sky2));background-color:var(--sky1)}
a.tab{text-decoration:none;display:inline-flex;align-items:center}
.arcade .tape{position:absolute;top:0;left:0;right:0}
.ah{position:absolute;z-index:5;top:26px;left:10px;right:10px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;background:var(--card);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--line);border-radius:18px;box-shadow:0 12px 30px -18px rgba(20,23,74,.6)}
.ah h2{font:800 20px/1.2 "Bricolage Grotesque",system-ui,sans-serif;margin:0}
.hl{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px}
.score{display:flex;gap:16px;font-size:14px;color:var(--muted)}
.score b{color:var(--text);font:800 18px "Bricolage Grotesque",system-ui,sans-serif;font-variant-numeric:tabular-nums;margin-left:4px}
.tabs{display:flex;flex-wrap:wrap;gap:8px}
.tab{border:1.5px solid var(--line);background:var(--card);color:var(--text);border-radius:99px;padding:8px 16px;font:600 14px "Plus Jakarta Sans",system-ui,sans-serif;cursor:pointer}
.tab.on{background:var(--blue);border-color:var(--blue);color:#fff}
.tab:focus-visible,.gbtn:focus-visible{outline:3px solid var(--blue);outline-offset:3px}
.garea{position:absolute;inset:0}
.gbox{position:absolute;inset:0}
.gbox canvas{width:100%;height:100%;display:block;border:0;touch-action:none;background:var(--soft)}
.gov{position:absolute;inset:0;border-radius:0;background:rgba(12,18,48,.55);display:grid;place-content:center;justify-items:center;text-align:center;color:#fff;padding:20px;gap:6px}
.gov h3{font:800 clamp(22px,4vw,32px)/1.15 "Bricolage Grotesque",system-ui,sans-serif;margin:0}
.gov p{margin:0;color:#dbe4ff}
.gbtn{width:auto;padding:12px 34px;margin-top:10px}
.gset{position:absolute;z-index:6;top:90px;right:12px;width:min(330px,calc(100% - 24px));background:var(--card);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid var(--line);border-radius:18px;padding:16px 18px;box-shadow:0 20px 50px -20px rgba(20,23,74,.6)}
.gset[hidden]{display:none}
.gset h3{font:800 17px "Bricolage Grotesque",system-ui,sans-serif;margin:0 0 8px}
.gset ul{margin:0;padding-left:18px;font-size:14px}
.gset li{margin:5px 0}
.gamebtn{grid-column:1/-1;background:linear-gradient(180deg,#ffd45a,#f4a62a);border:0;color:#2b1c00!important;font-size:16px;padding:13px}
</style>
</head>
<body>
<div class="stage s-down" id="stage">
  <div class="tape" aria-hidden="true"></div>
  <div class="cloud c1"></div><div class="cloud c2"></div>
  <div class="floaters" id="fl" aria-hidden="true"></div>

  <div class="top">
    <img src="/mbg-card-logo.svg" alt="MBG">
    <span class="badge" id="badge"><i></i><span id="btxt">Service temporarily down</span></span>
    <button class="theme" id="theme" type="button" aria-label="Switch light or dark mode"><svg class="i" viewBox="0 0 24 24"><path id="ip" d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/></svg></button>
  </div>

  <div class="main">
    <div class="left">
      <div class="bubble" aria-live="polite"><span id="say" class="caret"></span></div>
      <button class="mwrap" id="mw" type="button" aria-label="Poke the mascot">
        <svg class="mascot" viewBox="0 0 200 200" role="img" aria-label="Blue mascot in a hard hat holding a wrench">
          <defs><radialGradient id="b" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#8cbcff"/><stop offset=".6" stop-color="#2f6bff"/><stop offset="1" stop-color="#1b3fc4"/></radialGradient></defs>
          <ellipse cx="100" cy="184" rx="48" ry="8" fill="#1d4fe0" opacity=".2"/>
          <circle cx="100" cy="106" r="74" fill="url(#b)"/>
          <ellipse cx="62" cy="78" rx="16" ry="9" fill="#fff" opacity=".25" transform="rotate(-30 62 78)"/>
          <g class="eye"><ellipse cx="74" cy="102" rx="14" ry="17" fill="#fff"/><circle class="pupil" cx="76" cy="105" r="7.5" fill="#14213d"/></g>
          <g class="eye"><ellipse cx="126" cy="102" rx="14" ry="17" fill="#fff"/><circle class="pupil" cx="128" cy="105" r="7.5" fill="#14213d"/></g>
          <g class="brows" stroke="#0f2a7a" stroke-width="5" stroke-linecap="round"><path d="M58 80l28 7"/><path d="M142 80l-28 7"/></g>
          <path class="mw" d="M82 140q9-7 18 0t18 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
          <ellipse class="mo" cx="100" cy="142" rx="7" ry="8" fill="#0f2a7a"/>
          <path class="mb" d="M78 130q22 30 44 0z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="56" cy="126" r="8" fill="#ff8fb0" opacity=".5"/><circle cx="144" cy="126" r="8" fill="#ff8fb0" opacity=".5"/>
          <path class="drop" d="M40 70q7 11 0 16q-7-5 0-16z" fill="#bfe3ff"/>
          <g class="hard"><path d="M52 58a48 38 0 0196 0z" fill="#ffc933"/><rect x="92" y="22" width="16" height="36" rx="4" fill="#f4a62a"/><path d="M42 58h116v8q0 5-5 5H47q-5 0-5-5z" fill="#f4a62a"/></g>
          <g class="party"><path d="M100 10L72 58h56z" fill="#ff6b8b"/><path d="M82 44h36M89 30h22" stroke="#fff" stroke-width="4"/><circle cx="100" cy="10" r="6" fill="#ffd34d"/></g>
          <g class="wr"><rect x="176" y="92" width="10" height="56" rx="5" fill="#9aa7c4"/><path d="M168 90a14 14 0 1128 0v8h-8v-8h-12v8h-8z" fill="#b9c4dd"/></g>
          <g class="spark" fill="#ffd34d"><path d="M30 130l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/><path d="M170 70l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></g>
        </svg>
      </button>
      <p class="hint">Psst… try poking me 👆</p>
    </div>

    <section class="card">
      <h1 id="title">Oops! Our servers are on a coffee break ☕</h1>
      <p class="sub" id="sub">We're fixing it right now. It's not you, it's us.</p>
      <ul class="steps" id="steps"></ul>
      <div class="retry">
        <div class="rb"><svg viewBox="0 0 140 140"><circle class="track" cx="70" cy="70" r="60"/><circle class="prog" id="prog" cx="70" cy="70" r="60"/></svg><b id="cd">30</b></div>
        <div><strong id="rt">Checking again in 30 seconds</strong><p id="rs">We'll let you in automatically when it's back.</p></div>
      </div>
      <div class="stats">
        <div class="st"><b id="sA">0</b><small>auto-checks</small></div>
        <div class="st"><b id="sP">0</b><small>mascot pokes</small></div>
        <div class="st"><b id="sW">00:00</b><small>you waited</small></div>
      </div>
      <button class="btn main" id="retry" type="button">Retry now</button>
      <div class="two"><a class="btn alt" href="mailto:support@mbgcard.com">Contact support</a><button class="btn alt" id="gcheck" type="button">Check now</button><button class="btn alt gamebtn" id="gopen" type="button">🎮 Play games</button></div>
    </section>
  </div>

  <div class="ticker" aria-hidden="true"><div class="tr" id="tr"></div></div>
  <div class="tape" aria-hidden="true"></div>
</div>
<div class="conf" id="conf" aria-hidden="true"></div>
<main class="arcade" id="arcade" aria-label="Mini games"><div class="tape" aria-hidden="true"></div>
  <div class="ah">
    <div class="hl"><img id="glogo" alt="MBG" style="width:38px;height:auto"><h2>🎮 While you wait, play!</h2><div class="score"><span>Score<b id="gs">0</b></span><span>Best<b id="gb">0</b></span></div></div>
    <div class="tabs"><button class="tab on" data-g="race" aria-selected="true">🏎️ Racing</button><button class="tab" data-g="run" aria-selected="false">🏃 Mascot runner</button><button class="tab" id="gset" type="button" aria-label="Settings and how to play" aria-expanded="false">⚙️</button><button class="tab" id="gfs" type="button" aria-label="Toggle full screen">⛶</button><button class="tab" id="gclose" type="button">← Back to status page</button></div>
  </div>
  <div class="garea" id="garea">
    <div class="gbox" id="gbox">
      <canvas id="cv" width="320" height="440" role="img" aria-label="Game area"></canvas>
      <div class="gov" id="gov"><h3 id="gtit"></h3><p id="gmsg"></p><button class="btn main gbtn" id="gbtn" type="button">Start</button></div>
    </div>
  </div>
  <div class="gset" id="gpanel" hidden><h3>⚙️ Settings · How to play</h3><div id="ghow"></div></div>
</main>

<script>
(function(){
  var HEALTH_URL=${safeHealthUrl};
  var RETRY_SECONDS=30;
  var STEP=2;
  var $=function(i){return document.getElementById(i)},root=document.documentElement,mq=matchMedia("(prefers-color-scheme: dark)"),reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  function isUp(){return fetch(HEALTH_URL,{cache:"no-store"}).then(function(r){return r.ok}).catch(function(){return false})}
  var stepsData=[["Problem spotted","Our alarms went off"],["Investigating","The team is looking at it"],["Fixing it now","Wrenches are swinging"],["Testing & back online","Almost ready"]];
  var general=["Our server is just resting its eyes. 😴","We asked it nicely to come back. It said 'five more minutes'.","Have you tried turning it off and on again? We have. Twice. 🔌","The hamsters powering our servers are on a union break. 🐹","Somewhere, a developer is staring at logs and whispering 'why'.","Good news: the coffee machine is working perfectly. ☕","We've sent a strongly worded email to the server. 📧","It works on my machine! — a developer, probably","Please keep your hands inside the browser at all times. 🎢","Fixing bugs is like whack-a-mole, but the moles have PhDs.","Don't worry, your last click is not the reason. We promise. 🤞","Plot twist: it was a missing semicolon. It's always a semicolon.","The internet is just a series of tubes, and one is clogged. 🚰","Loading patience… please wait. 🔋","Roses are red, servers are blue, give us a minute, we're fixing it for you 💙"];
  var checking=["Knock knock… anyone home? 🚪","Pinging the servers. Please be awake… 🙏","Peeking through the keyhole… 👀"];
  var pokes=["Hehe, that tickles! 😆","Careful, I'm holding a wrench! 🔧","Boop! 👆","Hey! I'm working here!","Okay okay, five-second break. ☕","Do that again and I'll tell the server. 😠"];
  var news=["BREAKING: Server claims it 'just needs some space'","Local developer seen hugging a rubber duck","Coffee consumption in the dev team up 400%","Wrench reports feeling 'very appreciated' today","Study: 9 out of 10 outages happen right after 'a tiny change'","Mascot refuses to leave without fixing it, asks for biscuits","Sources confirm: the cloud is, in fact, someone else's computer"];
  var jokes=0,pokeN=0,checks=0,last=-1,tyt=null,cd=RETRY_SECONDS,tm=null,state="down",t0=Date.now(),C=2*Math.PI*60;
  $("tr").innerHTML=news.concat(news).map(function(n){return"<b>🚧</b>"+n}).join("");
  function renderSteps(){var s=Math.min(STEP,3);$("steps").innerHTML=stepsData.map(function(d,i){var c=state==="up"||i<s?"done":i===s?"now":"";
    var ic=c==="done"?'<svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':c==="now"?'<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>':(i+1);
    return'<li class="'+c+'"><span class="d">'+ic+'</span><span>'+d[0]+'<small>'+d[1]+'</small></span></li>'}).join("")}
  function say(t,count){clearInterval(tyt);var el=$("say"),i=0;el.className="caret";el.textContent="";if(count!==false){jokes++}
    if(reduce){el.textContent=t;el.className="";return}
    tyt=setInterval(function(){el.textContent=t.slice(0,++i);if(i>=t.length){clearInterval(tyt);el.className=""}},32)}
  function pick(p){var n;do{n=Math.floor(Math.random()*p.length)}while(n===last&&p.length>1);last=n;return p[n]}
  function setState(s){state=s;if(window.__gameState)window.__gameState(s);$("stage").className="stage s-"+s;renderSteps()}
  function confetti(){if(reduce)return;var c=$("conf"),cols=["#2f6bff","#f4a62a","#18a06a","#ff6b8b","#9b6bff"];c.innerHTML="";
    for(var i=0;i<70;i++){var e=document.createElement("i");e.style.left=Math.random()*100+"%";e.style.background=cols[i%5];e.style.animationDelay=Math.random()*.9+"s";c.appendChild(e)}
    setTimeout(function(){c.innerHTML=""},4500)}
  function paintCd(){$("cd").textContent=cd;$("prog").style.strokeDashoffset=C*(1-cd/RETRY_SECONDS);$("rt").textContent="Checking again in "+cd+" second"+(cd===1?"":"s")}
  function startCountdown(){clearInterval(tm);cd=RETRY_SECONDS;$("prog").style.strokeDasharray=C;setState("down");$("retry").disabled=false;$("rs").textContent="We'll let you in automatically when it's back.";paintCd();
    tm=setInterval(function(){cd--;if(cd<=0){clearInterval(tm);check()}else paintCd()},1000)}
  function check(){clearInterval(tm);setState("check");$("retry").disabled=true;$("rt").textContent="Checking the servers…";$("rs").textContent="Hold tight, knocking on the door.";say(pick(checking));checks++;$("sA").textContent=checks;
    isUp().then(function(ok){if(ok)back();else{say("Still asleep. We'll knock again soon. 😅");startCountdown()}})}
  function back(){clearInterval(tm);setState("up");$("badge").firstChild.nextSibling.textContent="Back online";$("title").textContent="We're back! 🎉";$("sub").textContent="Thanks for waiting. Everything is working again.";
    $("rt").textContent="All systems go!";$("rs").textContent="You can continue now.";$("cd").textContent="✓";$("prog").style.strokeDashoffset=0;$("retry").disabled=false;$("retry").textContent="Continue to MBG";say("Ta-da! Fixed! Give the wrench a high-five. 🎉");confetti()}
  $("retry").onclick=function(){if(state==="up"){try{window.parent.postMessage({type:"mbg-service-up"},"*")}catch(e){}return}check()};
  $("gcheck").onclick=function(){check()};
  $("mw").onclick=function(){var m=$("mw");m.classList.remove("poke");void m.offsetWidth;m.classList.add("poke");pokeN++;$("sP").textContent=pokeN;say(pick(pokes),false)};
  setInterval(function(){var s=Math.floor((Date.now()-t0)/1000),p=function(n){return String(n).padStart(2,"0")};$("sW").textContent=p(Math.floor(s/60))+":"+p(s%60)},1000);
  setInterval(function(){if(state==="down")say(pick(general))},7500);
  var em=["⚙️","🔧","🛠️","🔩","☕","🐌","💾","🚧"];
  if(!reduce)setInterval(function(){var f=$("fl");if(document.hidden||f.children.length>12)return;var e=document.createElement("span");e.className="fl";e.textContent=em[Math.floor(Math.random()*em.length)];
    e.style.left=Math.random()*96+"%";e.style.fontSize=(18+Math.random()*22)+"px";e.style.animationDuration=(9+Math.random()*7)+"s";f.appendChild(e);e.addEventListener("animationend",function(){e.remove()})},1300);
  say(pick(general));startCountdown();
  var sv=null;try{sv=localStorage.getItem("mbg-theme")}catch(e){}
  if(sv==="light"||sv==="dark")root.setAttribute("data-theme",sv);
  function cur(){return root.getAttribute("data-theme")||(mq.matches?"dark":"light")}
  var MOON="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z",SUN="M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4";
  function paint(){$("ip").setAttribute("d",cur()==="dark"?SUN:MOON)}
  paint();$("theme").onclick=function(){var n=cur()==="dark"?"light":"dark";root.setAttribute("data-theme",n);try{localStorage.setItem("mbg-theme",n)}catch(e){}paint()};
})();
</script>
<script>
(function(){
var $=function(i){return document.getElementById(i)},cv=$("cv"),cx=cv.getContext("2d"),box=$("gbox"),ov=$("gov"),ot=$("gtit"),om=$("gmsg"),ob=$("gbtn");
var game="race",running=false,svcUp=false,paused=false,score=0,best={race:0,run:0},raf=0,last=0,acc=0,R,U,LW=280/3,rL=20,rW=280;
try{best.race=+localStorage.getItem("mbg-best-race")||0;best.run=+localStorage.getItem("mbg-best-run")||0}catch(e){}
var EM='system-ui,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
function css(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim()}
function rr(x,y,w,h,r,f){cx.fillStyle=f;cx.beginPath();if(cx.roundRect)cx.roundRect(x,y,w,h,r);else cx.rect(x,y,w,h);cx.fill()}
function txt(t,x,y,s){cx.font=s+"px "+EM;cx.textAlign="center";cx.textBaseline="middle";cx.fillText(t,x,y)}
function lx(l){return rL+LW*l+LW/2}
function raceInit(){R={lane:1,x:lx(1),obs:[],t:0,spd:4.2,off:0,sc:0,bonus:0};score=0}
function raceStep(){R.t++;R.spd=4.2+Math.min(R.t/800,5);R.x+=(lx(R.lane)-R.x)*.3;R.off=(R.off+R.spd)%48;R.sc=(R.sc+R.spd)%130;
  var gap=Math.max(26,Math.round(70-R.spd*4));
  if(R.t%gap===0){var r=Math.random();R.obs.push({l:Math.floor(Math.random()*3),y:-40,k:r<.2?"c":r<.6?"cone":"bug"})}
  var py=cv.height-80;
  for(var i=R.obs.length-1;i>=0;i--){var o=R.obs[i];o.y+=R.spd;
    if(Math.abs(o.y-py)<34&&Math.abs(lx(o.l)-R.x)<34){
      if(o.k==="c"){R.bonus+=10;R.obs.splice(i,1);continue}
      return crash(["Crash! The cone says sorry. 🚧","Bug splat! 🐛 The bug is fine. You're not.","Beep beep… that was NOT a speed bump. 😅"])}
    if(o.y>cv.height+40)R.obs.splice(i,1)}
  score=Math.floor(R.t/6)+R.bonus}
function car(x,y){rr(x-24,y-24,6,16,3,"#14213d");rr(x+18,y-24,6,16,3,"#14213d");rr(x-24,y+10,6,16,3,"#14213d");rr(x+18,y+10,6,16,3,"#14213d");
  rr(x-20,y-32,40,64,10,"#2f6bff");rr(x-3,y-32,6,64,0,"#ffffff55");rr(x-13,y-14,26,18,5,"#bfe3ff");rr(x-14,y-30,8,5,2,"#ffd34d");rr(x+6,y-30,8,5,2,"#ffd34d")}
function raceDraw(){var w=cv.width,h=cv.height;cx.fillStyle="#3aa65f";cx.fillRect(0,0,w,h);
  for(var c=0;c<8;c++){var d=50+c*85;if(rL-d<14)break;for(var y=-40+((R.sc+c*43)%130);y<h+40;y+=130){txt("🌳",rL-d,y,38);txt("🌳",rL+rW+d,y,38)}}
  cx.fillStyle="#2a2f48";cx.fillRect(rL,0,rW,h);cx.fillStyle="#fff";cx.fillRect(rL-4,0,4,h);cx.fillRect(rL+rW,0,4,h);cx.fillStyle="#ffffffaa";
  for(var l=1;l<3;l++)for(var y=-48+R.off;y<h;y+=48)cx.fillRect(rL+LW*l-2,y,4,26);
  R.obs.forEach(function(o){txt(o.k==="c"?"☕":o.k==="cone"?"🚧":"🐛",lx(o.l),o.y,34)});car(R.x,h-80)}
function runInit(){U={y:0,vy:0,obs:[],t:0,spd:5.5,next:60,off:0};score=0}
function jump(){if(game==="run"&&running&&U.y===0&&U.vy===0)U.vy=-12.5}
function runStep(){U.t++;U.spd=5.5+Math.min(U.t/700,6);U.off=(U.off+U.spd)%40;
  if(U.y<0||U.vy<0){U.vy+=.65;U.y+=U.vy;if(U.y>=0){U.y=0;U.vy=0}}
  if(--U.next<=0){var r=Math.random(),k=r<.4?"bug":r<.75?"sign":"cone",d=k==="bug"?{w:28,h:26}:k==="sign"?{w:46,h:44}:{w:30,h:36};
    U.obs.push({x:cv.width+20,k:k,w:d.w,h:d.h});U.next=45+Math.floor(Math.random()*45)}
  var gy=290,py=gy-20+U.y;
  for(var i=U.obs.length-1;i>=0;i--){var o=U.obs[i];o.x-=U.spd;
    if(o.x<86&&o.x+o.w>54&&py+16>gy-o.h&&py-16<gy)return crash(["Ouch! A 404 hit you in the face.","Bug bonk! 🐛 Try jumping earlier.","You tripped over a missing semicolon."]);
    if(o.x<-60)U.obs.splice(i,1)}
  score=Math.floor(U.t/5)}
function runDraw(){var w=cv.width,h=cv.height,gy=290;cx.fillStyle=css("--soft");cx.fillRect(0,0,w,h);cx.fillStyle="#ffffff55";for(var c=0;c<3;c++){var cxp=((c*250-U.t*(.4+c*.2))%(w+140)+w+140)%(w+140)-70;cx.beginPath();cx.ellipse(cxp,70+c*50,46,16,0,0,7);cx.fill()}cx.fillStyle=css("--line");cx.fillRect(0,gy,w,3);
  for(var x=-U.off;x<w;x+=40)cx.fillRect(x,gy+10,16,3);
  U.obs.forEach(function(o){if(o.k==="bug")txt("🐛",o.x+o.w/2,gy-o.h/2,30);else if(o.k==="cone")txt("🚧",o.x+o.w/2,gy-o.h/2,36);
    else{rr(o.x,gy-o.h,o.w,o.h,6,"#e8570a");cx.fillStyle="#fff";cx.font="800 16px "+EM;cx.textAlign="center";cx.textBaseline="middle";cx.fillText("404",o.x+o.w/2,gy-o.h/2)}});
  var px=70,py=gy-20+U.y,g=cx.createRadialGradient(px-6,py-8,2,px,py,22);g.addColorStop(0,"#8cbcff");g.addColorStop(.6,"#2f6bff");g.addColorStop(1,"#1b3fc4");
  cx.fillStyle=g;cx.beginPath();cx.arc(px,py,20,0,7);cx.fill();
  cx.fillStyle="#fff";cx.beginPath();cx.arc(px-6,py-3,5,0,7);cx.arc(px+7,py-3,5,0,7);cx.fill();
  cx.fillStyle="#14213d";cx.beginPath();cx.arc(px-4,py-2,2.5,0,7);cx.arc(px+9,py-2,2.5,0,7);cx.fill();
  cx.strokeStyle="#fff";cx.lineWidth=2.5;cx.beginPath();cx.arc(px+1,py+5,5,.1,Math.PI-.1);cx.stroke()}
function draw(){game==="race"?raceDraw():runDraw()}
function upd(){$("gs").textContent=score;$("gb").textContent=Math.max(best[game],score)}
function showOv(t,m,b){ot.textContent=t;om.textContent=m;ob.textContent=b||"";ob.style.display=b?"":"none";ov.style.display="grid"}
function init(){renderHow();fit();game==="race"?raceInit():runInit();draw();upd()}
function ready(){paused=false;init();showOv(game==="race"?"🏎️ Mascot Racing":"🏃 Mascot Runner",game==="race"?"Dodge 🚧 and 🐛. Grab ☕ for bonus points.":"Jump over bugs and 404 signs.","Start")}
function crash(msgs){running=false;cancelAnimationFrame(raf);paused=false;if(score>best[game]){best[game]=score;try{localStorage.setItem("mbg-best-"+game,score)}catch(e){}}
  draw();upd();showOv("Game over","Score "+score+" · "+msgs[Math.floor(Math.random()*msgs.length)],"Play again")}
function go(){running=true;last=0;acc=0;raf=requestAnimationFrame(loop)}
function begin(){if(svcUp)return;init();ov.style.display="none";go()}
function loop(ts){if(!running)return;if(!last)last=ts;acc+=Math.min(ts-last,100);last=ts;
  while(acc>=16.67&&running){(game==="race"?raceStep:runStep)();acc-=16.67}
  draw();upd();if(running)raf=requestAnimationFrame(loop)}
function svcMsg(){running=false;cancelAnimationFrame(raf);paused=false;draw();showOv("The service is back! 🎉","Great game. You can head back to MBG now.","Continue")}
ob.onclick=function(){if(svcUp){try{window.parent.postMessage({type:"mbg-service-up"},"*")}catch(e){}return}if(paused){paused=false;ov.style.display="none";go()}else begin()};
document.querySelectorAll(".tab").forEach(function(b){if(!b.dataset.g)return;b.onclick=function(){if(game===b.dataset.g)return;running=false;cancelAnimationFrame(raf);game=b.dataset.g;
  document.querySelectorAll(".tab").forEach(function(t){if(t.dataset.g){t.classList.toggle("on",t===b);t.setAttribute("aria-selected",t===b)}});
  box.className="gbox";
  if(svcUp){init();svcMsg()}else ready()}});
addEventListener("keydown",function(e){if(!running)return;var k=e.key;
  if(game==="race"){if(k==="ArrowLeft"||k==="a"||k==="A"){R.lane=Math.max(0,R.lane-1);e.preventDefault()}else if(k==="ArrowRight"||k==="d"||k==="D"){R.lane=Math.min(2,R.lane+1);e.preventDefault()}}
  else if(k===" "||k==="ArrowUp"||k==="w"||k==="W"){jump();e.preventDefault()}});
cv.addEventListener("pointerdown",function(e){if(!running)return;e.preventDefault();
  if(game==="race"){var r=cv.getBoundingClientRect();R.lane=e.clientX-r.left<r.width/2?Math.max(0,R.lane-1):Math.min(2,R.lane+1)}else jump()});
document.addEventListener("visibilitychange",function(){if(document.hidden&&running){running=false;cancelAnimationFrame(raf);paused=true;showOv("Paused","Welcome back! Ready to continue?","Resume")}});
$("theme").addEventListener("click",function(){setTimeout(draw,60)});
window.__gameState=function(s){if(s==="up"){svcUp=true;svcMsg()}else if(svcUp){svcUp=false;ready()}};
var arc=$("arcade");
function fit(){var a=$("garea"),w=a.clientWidth,h=a.clientHeight;if(!(w>0&&h>0))return;
  var H=game==="race"?560:360,W=Math.max(300,Math.min(2400,Math.round(H*w/h)));cv.width=W;cv.height=H;
  rW=Math.min(W*.92,360);rL=(W-rW)/2;LW=rW/3;if(game==="race"&&R)R.x=lx(R.lane)}
function openArc(){$("stage").style.display="none";arc.style.display="flex";scrollTo(0,0);if(svcUp){init();svcMsg()}else ready()}
function closeArc(){running=false;cancelAnimationFrame(raf);paused=false;arc.style.display="none";$("stage").style.display="";if(gp)setPanel(false);if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen()}
function route(){location.hash==="#games"?openArc():closeArc()}
$("gopen").onclick=function(){openArc()};
$("gclose").onclick=function(){closeArc()};
$("glogo").src=document.querySelector(".top img").src;addEventListener("hashchange",route);
if(!document.documentElement.requestFullscreen)$("gfs").style.display="none";
$("gfs").onclick=function(){try{if(document.fullscreenElement)document.exitFullscreen();else arc.requestFullscreen()}catch(e){}};
document.addEventListener("fullscreenchange",function(){setTimeout(function(){fit();draw()},80)});
addEventListener("resize",function(){if(arc.style.display==="flex"){fit();draw()}});
addEventListener("keydown",function(e){if(e.key==="Escape"&&arc.style.display==="flex"){if(!gp.hidden)setPanel(false);else closeArc()}});
var gp=$("gpanel"),gset=$("gset"),hd=document.querySelector(".ah");
function renderHow(){$("ghow").innerHTML=game==="race"
  ?'<ul><li><b>Goal:</b> dodge 🚧 cones and 🐛 bugs. Grab ☕ for +10 bonus points.</li><li><b>Keyboard:</b> ← → or A / D to change lane.</li><li><b>Phone:</b> tap the left or right side of the screen.</li><li>The road gets faster the longer you drive.</li></ul>'
  :'<ul><li><b>Goal:</b> jump over 🐛 bugs, 🚧 cones and orange 404 signs.</li><li><b>Keyboard:</b> Space, ↑ or W to jump.</li><li><b>Phone:</b> tap anywhere on the screen.</li><li>It gets faster the longer you run.</li></ul>'}
function setPanel(o){gp.hidden=!o;gset.setAttribute("aria-expanded",o)}
gset.onclick=function(e){e.stopPropagation();if(gp.hidden){gp.style.top=(hd.offsetTop+hd.offsetHeight+8)+"px";if(running){running=false;cancelAnimationFrame(raf);paused=true;showOv("Paused","Press Resume to continue","Resume")}setPanel(true)}else setPanel(false)};
document.addEventListener("click",function(e){if(!gp.hidden&&!gp.contains(e.target))setPanel(false)});
ready();route();
})();
</script>
</body>
</html>`
}

export function ServiceDownPage({
  onRecovered,
  healthUrl = '/api/health',
}: ServiceDownPageProps) {
  const srcDoc = useMemo(() => buildServiceDownHtml(healthUrl), [healthUrl])

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type === 'mbg-service-up') {
        onRecovered()
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [onRecovered])

  return (
    <iframe
      title="Service temporarily down"
      srcDoc={srcDoc}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        border: 'none',
        zIndex: 9998,
      }}
    />
  )
}
