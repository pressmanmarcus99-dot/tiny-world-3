/* hud.js - DOM HUD, menus, minimap and world map */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C;
  var H = BR.HUD = { els: {}, cache: {}, dmgNums: [], hurtDirs: [], hitT: 0, toastT: 0, mapOpen: false, mmTick: 0 };

  var CSS = [
    '#ui{position:fixed;inset:0;pointer-events:none;font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#fff;user-select:none;-webkit-user-select:none;overflow:hidden}',
    '#ui *{box-sizing:border-box}',
    '.num{font-family:Impact,Haettenschweiler,"Arial Narrow Bold",sans-serif;letter-spacing:.5px}',
    '.pill{background:rgba(10,14,24,.55);border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:4px 10px;backdrop-filter:blur(2px)}',
    '#counts{position:absolute;left:14px;top:12px;display:flex;gap:8px}',
    '#counts .pill{font-size:20px;display:flex;align-items:center;gap:7px}#counts small{font-size:11px;opacity:.7;letter-spacing:1px}',
    '#killfeed{position:absolute;left:14px;top:58px;display:flex;flex-direction:column;gap:3px;font-size:13px}',
    '#killfeed div{background:rgba(10,14,24,.55);padding:3px 9px;border-left:3px solid #ff5a4a;border-radius:3px;max-width:340px;animation:fadein .2s}',
    '#killfeed div.me{border-left-color:#ffd34a;background:rgba(60,45,0,.65)}',
    '@keyframes fadein{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}',
    '#mm{position:absolute;right:14px;top:12px;width:186px;height:186px;border-radius:50%;border:3px solid rgba(255,255,255,.75);box-shadow:0 0 14px rgba(0,0,0,.5);overflow:hidden;background:#123}',
    '#mmc{width:100%;height:100%;display:block}',
    '#mmN{position:absolute;right:98px;top:14px;font-size:11px;font-weight:700;text-shadow:0 0 3px #000}',
    '#storm{position:absolute;right:14px;top:206px;width:186px;text-align:center}',
    '#storm .pill{display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:4px}',
    '#storm b{font-size:22px}',
    '#mtime{position:absolute;right:14px;top:262px;width:186px;text-align:center;font-size:13px;opacity:.85}',
    '#vitals{position:absolute;left:20px;bottom:18px;width:330px}',
    '.bar{position:relative;height:22px;background:rgba(10,14,24,.6);border:1px solid rgba(255,255,255,.2);margin-top:5px;transform:skewX(-12deg);overflow:hidden}',
    '.bar i{position:absolute;left:0;top:0;bottom:0;width:100%;transition:width .12s}',
    '.bar span{position:absolute;right:8px;top:0;line-height:20px;font-size:17px;transform:skewX(12deg);text-shadow:0 1px 2px #000}',
    '#sh i{background:linear-gradient(#59b7ff,#2a6fe0)}#hp i{background:linear-gradient(#7de06a,#2fa63a)}#hp.low i{background:linear-gradient(#ff8a7a,#e03a2a)}',
    '#ammo{position:absolute;right:24px;bottom:96px;text-align:right}',
    '#ammo .mag{font-size:54px;line-height:48px;text-shadow:0 2px 6px #000}#ammo .res{font-size:24px;opacity:.75;margin-left:6px}',
    '#ammo .wn{font-size:15px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-shadow:0 1px 3px #000}',
    '#slots{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);display:flex;gap:6px;align-items:flex-end}',
    '.slot{width:62px;height:62px;background:rgba(10,14,24,.6);border:2px solid rgba(255,255,255,.22);border-radius:5px;position:relative;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;text-align:center;line-height:1.1}',
    '.slot.sel{border-color:#fff;background:rgba(40,60,90,.75);transform:translateY(-6px);box-shadow:0 0 12px rgba(255,255,255,.35)}',
    '.slot .k{position:absolute;left:4px;top:1px;font-size:11px;opacity:.8}.slot .r{position:absolute;left:0;right:0;bottom:0;height:5px}.slot .a{position:absolute;right:4px;bottom:7px;font-size:11px;opacity:.9}',
    '#cons{display:none}',
    '#mats{position:absolute;right:24px;bottom:176px;display:flex;flex-direction:column;gap:4px;align-items:flex-end}#mats .m{display:flex;gap:6px;align-items:center;background:rgba(10,14,24,.6);border:1px solid rgba(255,255,255,.2);border-radius:4px;padding:2px 8px;font-size:15px}#mats .m i{width:12px;height:12px;border-radius:2px;display:block}#mats .m.sel{border-color:#9fe3ff;background:rgba(30,70,100,.75)}',
    '#bpanel{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);display:none;gap:8px}#bpanel .bp{width:96px;height:62px;background:rgba(10,14,24,.7);border:2px solid rgba(255,255,255,.25);border-radius:5px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;font-size:14px}#bpanel .bp.sel{border-color:#9fe3ff;background:rgba(30,70,100,.8);transform:translateY(-6px)}#bpanel .bp small{opacity:.7;font-size:11px;font-weight:600}',
    '.slot{width:56px;height:56px}.slot .q{position:absolute;right:4px;top:2px;font-size:12px;font-weight:800}.slot .ic{position:absolute;left:50%;top:48%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;opacity:.95}.slot.use{border-color:#7dffb0;box-shadow:0 0 12px #7dffb0}',
    '#menuInv{background:rgba(5,10,22,.82)}#invBox{width:min(760px,96vw);padding:18px 22px;background:rgba(14,20,34,.94);border:1px solid rgba(255,255,255,.22);border-radius:10px;font-family:"Segoe UI",sans-serif}',
    '#invBox h2{margin:0 0 4px;font-size:26px;letter-spacing:2px}#invBox .hint{opacity:.65;font-size:13px;margin-bottom:12px}',
    '#invGrid{display:grid;grid-template-columns:repeat(9,1fr);gap:7px}',
    '.islot{aspect-ratio:1;min-width:0;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.2);border-radius:6px;position:relative;cursor:grab;user-select:none;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-size:11px;font-weight:700;line-height:1.15}',
    '.islot.over{background:rgba(120,180,255,.35)}.islot.cur{box-shadow:0 0 0 2px #fff inset}.islot.drag{opacity:.35}.islot .k{position:absolute;left:4px;top:2px;opacity:.7;font-size:11px}.islot .q{position:absolute;right:4px;bottom:2px;font-size:13px}',
    '.islot .ic{width:28px;height:28px;border-radius:50%;margin-bottom:3px}.islot .rb{position:absolute;left:0;right:0;bottom:0;height:5px}',
    '#invInfo{margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:16px;font-size:14px}',
    '#invAmmo div{display:flex;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,.1);padding:4px 0}#invAmmo b{font-variant-numeric:tabular-nums}',
    '#invDetail{min-height:80px;opacity:.9}#invBtns{margin-top:12px;display:flex;gap:10px;justify-content:flex-end}#invBtns .btn{margin:0;padding:8px 18px;font-size:15px}',
    '#invGhost{position:fixed;pointer-events:none;z-index:99;padding:6px 10px;background:rgba(30,40,60,.95);border:1px solid #fff;border-radius:6px;font-size:13px;display:none}',
    '.con{min-width:74px;padding:3px 8px;background:rgba(10,14,24,.6);border:1px solid rgba(255,255,255,.2);border-radius:4px;font-size:12px;display:flex;gap:6px;align-items:center;justify-content:center}',
    '.con.act{border-color:#fff;background:rgba(40,90,60,.7)}.con.off{opacity:.4}.con b{font-size:15px}',
    '#xh{position:absolute;left:50%;top:50%;width:0;height:0}',
    '#xh i{position:absolute;background:#fff;box-shadow:0 0 2px #000,0 0 2px #000}',
    '#hm{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;opacity:0;transition:opacity .15s}',
    '#hm i{position:absolute;left:50%;top:50%;width:11px;height:2px;background:#fff;box-shadow:0 0 2px #000}',
    '#prompt{position:absolute;left:50%;top:62%;transform:translateX(-50%);padding:8px 16px;font-size:18px;font-weight:700;background:rgba(10,14,24,.7);border:1px solid rgba(255,255,255,.3);border-radius:6px;display:none;white-space:nowrap}',
    '#prompt b{display:inline-block;background:#fff;color:#111;border-radius:4px;padding:0 7px;margin-right:8px}',
    '#pwr{position:absolute;right:16px;bottom:150px;min-width:230px;display:none;background:rgba(8,14,30,.78);border:1px solid #57e6ff;border-radius:8px;padding:8px 12px;font-size:13px;text-align:right;text-shadow:0 1px 2px #000}#pwr b{color:#57e6ff;letter-spacing:1px}#pwr i{display:block;height:6px;background:#57e6ff;border-radius:3px;margin-top:4px}',
    '#team{position:absolute;left:14px;top:150px;width:230px;display:none;font-size:13px;text-shadow:0 1px 2px #000}',
    '#team .tr{margin-bottom:7px;padding:5px 8px;background:rgba(10,16,28,.62);border-left:4px solid #fff;border-radius:4px}',
    '#team .tn{font-weight:800;display:flex;justify-content:space-between}#team .tb{height:6px;margin-top:3px;background:rgba(0,0,0,.6)}#team .tb i{display:block;height:100%}',
    '#team .ts{font-size:12px;color:#ffd27a;margin-top:2px}',
    '.np{position:absolute;transform:translate(-50%,-100%);display:none;pointer-events:none;font-size:13px;font-weight:800;text-shadow:0 1px 3px #000;text-align:center}.np .nb{width:54px;height:5px;margin:2px auto 0;background:rgba(0,0,0,.6)}.np .nb i{display:block;height:100%;background:#7ee06a}',
    '#rbBar{position:absolute;left:50%;top:68%;transform:translateX(-50%);width:300px;display:none;text-align:center;font-size:15px;font-weight:800;text-shadow:0 1px 3px #000}',
    '#rbBar div{height:10px;background:rgba(0,0,0,.6);border:1px solid #7dfcff;margin-top:3px}#rbBar i{display:block;height:100%;width:0;background:#7dfcff}',
    '#rbHint{position:absolute;left:50%;top:9%;transform:translateX(-50%);display:none;padding:6px 14px;border-radius:10px;background:rgba(10,30,44,.72);color:#bff6ff;font-size:14px;font-weight:700;white-space:nowrap;text-shadow:0 1px 2px #000}',
    '.mpteam{display:inline-block;vertical-align:top;margin:0 8px 8px 0;padding:6px 10px;min-width:130px;border-radius:8px;background:rgba(255,255,255,.07);border-left:4px solid #888;cursor:pointer;text-align:left}.mpteam:hover{background:rgba(255,255,255,.15)}.mpteam.mine{background:rgba(255,160,60,.18)}.mpteam b{font-size:12px;letter-spacing:1px;opacity:.8}',
    '.mpmode{display:inline-block;margin:0 6px 10px 0;padding:6px 14px;border-radius:8px;background:rgba(255,255,255,.08);cursor:pointer;font-weight:800}.mpmode.on{background:#ff7a2f;color:#111}.mpmode.dis{cursor:default;opacity:.7}',
    '#useBar{position:absolute;left:50%;top:68%;transform:translateX(-50%);width:260px;display:none;text-align:center;font-size:14px}',
    '#useBar div{height:9px;background:rgba(0,0,0,.6);border:1px solid #fff;margin-top:3px}#useBar i{display:block;height:100%;width:0;background:#fff}',
    '#scope{position:absolute;inset:0;display:none;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 27vmin,#000 27.3vmin)}',
    '#scope:before,#scope:after{content:"";position:absolute;background:#000}#scope:before{left:50%;top:0;bottom:0;width:2px;margin-left:-1px}#scope:after{top:50%;left:0;right:0;height:2px;margin-top:-1px}',
    '#big{position:absolute;left:0;right:0;top:20%;text-align:center;font-size:34px;text-shadow:0 2px 10px #000;display:none}#big small{display:block;font-size:17px;opacity:.85;margin-top:6px;font-family:"Segoe UI",sans-serif;font-weight:600}',
    '#toast{position:absolute;left:50%;bottom:24%;transform:translateX(-50%);font-size:26px;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .25s;text-align:center}',
    '#stormVig{position:absolute;inset:0;background:radial-gradient(circle,rgba(120,40,200,0) 35%,rgba(120,40,200,.55) 100%);opacity:0;transition:opacity .3s}',
    '#dmgFlash{position:absolute;inset:0;background:radial-gradient(circle,rgba(255,0,0,0) 40%,rgba(255,0,0,.55) 100%);opacity:0}',
    '.hurt{position:absolute;left:50%;top:50%;width:0;height:0;opacity:0}.hurt i{position:absolute;left:-60px;top:-170px;width:120px;height:26px;border-top:6px solid rgba(255,40,40,.9);border-radius:50%/100% 100% 0 0}',
    '.dn{position:absolute;font-size:22px;font-weight:900;text-shadow:0 0 3px #000,0 0 6px #000;pointer-events:none;transform:translate(-50%,-50%)}',
    '#spec{position:absolute;left:50%;bottom:40px;transform:translateX(-50%);display:none;text-align:center;font-size:18px;padding:8px 18px}',
    '#sn{min-width:min(860px,94vw)}#sn .tabs{display:flex;gap:8px;margin:10px 0}#sn .tabs button{background:#243456;color:#fff;border:1px solid #4a5f8f;border-radius:6px;padding:7px 16px;cursor:pointer;font-weight:800;letter-spacing:1px}#sn .tabs button.on{background:#ffd34a;color:#1a1200}',
    '#sn .top{display:flex;gap:18px;align-items:center;flex-wrap:wrap}#sn .fb{color:#7dfcff;font-weight:900;font-size:20px}#sn .bar{height:10px;background:#0b1226;border-radius:5px;overflow:hidden;min-width:220px}#sn .bar i{display:block;height:100%;background:linear-gradient(90deg,#ffd34a,#ff9a3a)}',
    '#sn .tiers{display:flex;gap:6px;overflow-x:auto;padding:8px 2px;max-width:100%}#sn .tier{min-width:96px;background:#17223f;border:1px solid #33466f;border-radius:8px;padding:6px;text-align:center;font-size:12px}#sn .tier b{display:block;color:#ffd34a;font-size:13px}#sn .tier .rw{margin:4px 0;padding:5px;border-radius:5px;background:#0e1730;min-height:40px;cursor:default}#sn .tier .rw.can{background:#2c6e3f;cursor:pointer;outline:1px solid #7dffa0}#sn .tier .rw.got{opacity:.45}#sn .tier .rw.lock{opacity:.7}#sn .prem{border-top:1px solid #7a3cff}',
    '#sn .q{display:flex;justify-content:space-between;align-items:center;background:#17223f;border-radius:8px;padding:8px 12px;margin:6px 0;gap:12px}#sn .q .pb{height:6px;background:#0b1226;border-radius:3px;margin-top:4px}#sn .q .pb i{display:block;height:100%;background:#7dfcff;border-radius:3px}#sn button.sm{background:#ffd34a;color:#1a1200;border:none;border-radius:5px;padding:6px 12px;font-weight:900;cursor:pointer}#sn button.sm:disabled{opacity:.35;cursor:default}',
    '#sn .skins{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}#sn .sk{background:#17223f;border:2px solid #33466f;border-radius:8px;padding:10px;text-align:center}#sn .sk.eq{border-color:#ffd34a}#sn .sk .sw{height:54px;border-radius:6px;margin-bottom:6px}#sn .legendary{color:#ffb347}#sn .epic{color:#c79bff}#sn .uncommon{color:#8be28b}#sn .common{color:#cfd8e8}',
    '.menu{position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;background:rgba(5,10,22,.72);backdrop-filter:blur(3px)}',
    '.menu.show{display:flex}',
    '.panel{background:linear-gradient(160deg,rgba(25,38,66,.96),rgba(12,18,36,.96));border:1px solid rgba(255,255,255,.18);border-radius:12px;padding:26px 34px;max-width:min(920px,94vw);max-height:94vh;overflow:auto;box-shadow:0 12px 50px rgba(0,0,0,.6)}',
    '.title{font-size:58px;line-height:56px;font-style:italic;text-transform:uppercase;background:linear-gradient(#fff,#ffd34a);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;margin:0}',
    '.sub{opacity:.75;margin:6px 0 18px;letter-spacing:2px;font-size:13px}',
    '.btn{display:inline-block;background:linear-gradient(#ffe36a,#f0a820);color:#1a1200;font-weight:900;font-size:22px;letter-spacing:1px;padding:12px 40px;border:none;border-radius:6px;cursor:pointer;text-transform:uppercase;font-style:italic;box-shadow:0 4px 0 #a86b00;margin:4px 6px 4px 0}',
    '.btn:hover{filter:brightness(1.1)}.btn:active{transform:translateY(2px);box-shadow:0 2px 0 #a86b00}.btn.alt{background:linear-gradient(#cfd8e8,#8e9bb4);box-shadow:0 4px 0 #4e5a72;font-size:17px;padding:10px 24px}',
    '.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:16px}@media(max-width:760px){.grid{grid-template-columns:1fr}}',
    '.panel h3{margin:0 0 8px;font-size:14px;letter-spacing:2px;text-transform:uppercase;color:#ffd34a}',
    '.row{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:7px 0;font-size:14px}.row select,.row input[type=range]{width:150px}',
    '.keys{font-size:13px;line-height:1.75;columns:2;column-gap:22px}.keys b{display:inline-block;min-width:24px;text-align:center;background:rgba(255,255,255,.14);border-radius:3px;padding:0 5px;margin-right:6px}',
    '#loadBar{width:340px;height:10px;background:rgba(255,255,255,.15);border-radius:5px;overflow:hidden;margin:14px 0}#loadBar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffd34a,#ff8a3a);transition:width .2s}',
    '#endBig{font-size:76px;line-height:70px}.stat{display:flex;gap:30px;margin:14px 0 18px;font-size:15px}.stat b{display:block;font-size:34px}',
    '#mapWrap{position:relative}#mapC{display:block;border:3px solid #fff;border-radius:6px;background:#123}'
  ].join('\n');

  function el(tag, id, cls, html) {
    var e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e;
  }
  function $(id) { return H.els[id] || (H.els[id] = document.getElementById(id)); }

  H.init = function (app) {
    H.app = app;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var ui = el('div', 'ui'); document.body.appendChild(ui);
    ui.innerHTML = [
      '<div id="stormVig"></div><div id="dmgFlash"></div><div id="scope"></div>',
      '<div id="counts" class="num"><div class="pill"><small>ALIVE</small><span id="cAlive">30</span></div><div class="pill"><small>ELIMS</small><span id="cKills">0</span></div></div>',
      '<div id="killfeed"></div>',
      '<div id="mm"><canvas id="mmc" width="186" height="186"></canvas></div><div id="mmN">N</div>',
      '<div id="storm"><div class="pill"><span id="stLabel">Storm</span><b class="num" id="stTime">0:00</b></div></div>',
      '<div id="mtime">00:00</div>',
      '<div id="vitals"><div class="bar" id="sh"><i></i><span class="num" id="shN">0</span></div><div class="bar" id="hp"><i></i><span class="num" id="hpN">100</span></div></div>',
      '<div id="ammo"><div class="wn" id="wName"></div><div><span class="mag num" id="aMag"></span><span class="res num" id="aRes"></span></div></div>',
      '<div id="cons"></div><div id="mats"><div class="m" id="mat0"><i style="background:#b98a56"></i><b>0</b></div><div class="m" id="mat1"><i style="background:#b5503c"></i><b>0</b></div><div class="m" id="mat2"><i style="background:#9aa6b4"></i><b>0</b></div></div><div id="bpanel"></div><div id="sbar" style="display:none;position:absolute;left:50%;top:56%;transform:translateX(-50%);width:220px;text-align:center;font-size:13px;font-weight:700;text-shadow:0 1px 3px #000"><span id="sbarTxt"></span><div style="height:8px;margin-top:3px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.7)"><i id="sbarFill" style="display:block;height:100%;width:0"></i></div></div><div id="editHint" style="display:none;position:absolute;left:50%;top:14%;transform:translateX(-50%);padding:8px 14px;border-radius:10px;background:rgba(10,20,40,.72);color:#cfeaff;font-size:14px;white-space:nowrap;text-shadow:0 1px 2px #000"></div><div id="buffs" style="position:absolute;left:50%;bottom:92px;transform:translateX(-50%);font-weight:800;letter-spacing:1px;color:#ffe58a;text-shadow:0 1px 3px #000"></div><div id="slots"></div>',
      '<div id="xh"><i style="left:-1px;top:-14px;width:2px;height:8px"></i><i style="left:-1px;top:6px;width:2px;height:8px"></i><i style="left:-14px;top:-1px;width:8px;height:2px"></i><i style="left:6px;top:-1px;width:8px;height:2px"></i></div>',
      '<div id="hm"><i style="transform:translate(-14px,-14px) rotate(45deg)"></i><i style="transform:translate(3px,-14px) rotate(-45deg)"></i><i style="transform:translate(-14px,12px) rotate(-45deg)"></i><i style="transform:translate(3px,12px) rotate(45deg)"></i></div>',
      '<div id="pwr"></div><div id="team"></div><div id="np0" class="np"></div><div id="np1" class="np"></div><div id="np2" class="np"></div><div id="rbBar"><span id="rbTxt"></span><div><i id="rbFill"></i></div></div><div id="rbHint"></div><div id="prompt"></div><div id="useBar"><span id="useTxt"></span><div><i id="useFill"></i></div></div>',
      '<div id="big" class="num"></div><div id="toast" class="num"></div><div id="spec" class="pill"></div>',
      '<div id="menuLoading" class="menu show"><div class="panel" style="text-align:center"><h1 class="title">Battle Royale</h1><div class="sub" id="loadTxt">LOADING</div><div id="loadBar"><i id="loadFill"></i></div><div id="loadErr" style="color:#ff8a7a;max-width:520px;font-size:13px"></div></div></div>',
      '<div id="menuLobby" class="menu"><div class="panel"><h1 class="title">Battle Royale</h1><div class="sub">30 PLAYERS &middot; SOLO &middot; LAST ONE STANDING WINS</div>',
      '<button class="btn" id="btnPlay">Play</button><button class="btn alt" id="btnMP" style="display:none">Multiplayer</button><button class="btn alt" id="btnSeason">Season &middot; Battle Pass</button><button class="btn alt" id="btnFull">Fullscreen</button><button class="btn alt" id="btnTVLobby" style="display:none">Back to the TV</button>',
      '<div class="grid"><div><h3>Settings</h3>',
      '<div class="row">Graphics<select id="sGfx"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High (AA on reload)</option></select></div>',
      '<div class="row">Mouse sensitivity<input type="range" id="sSens" min="0.2" max="3" step="0.05"></div>',
      '<div class="row">Field of view<input type="range" id="sFov" min="65" max="100" step="1"></div>',
      '<div class="row">Volume<input type="range" id="sVol" min="0" max="1" step="0.05"></div>',
      '<div class="row">Mouse mode<select id="sMode"><option value="auto">Auto (lock if allowed)</option><option value="cursor">Cursor steering</option></select></div>',
      '<div class="row">Invert Y<input type="checkbox" id="sInv"></div></div>',
      '<div><h3>Controls</h3><div class="keys"><div><b>WASD</b>Move</div><div><b>Mouse</b>Look</div><div><b>Space</b>Jump / glide</div><div><b>Shift</b>Sprint</div><div><b>Ctrl/C</b>Crouch</div><div><b>Sprint+Crouch</b>Slide</div><div><b>LMB</b>Fire</div><div><b>RMB</b>Aim / scope</div><div><b>R</b>Reload</div><div><b>E</b>Pick up / open</div><div><b>1-5</b>Weapons</div><div><b>Q</b>Pickaxe</div><div><b>6-9</b>Heal items</div><div><b>Wheel</b>Switch weapon</div><div><b>+ / -</b>Camera zoom</div><div><b>V</b>Swap shoulder</div><div><b>M</b>Map</div><div><b>Esc</b>Pause</div><div><b>Arrows</b>Look (keys)</div></div></div></div>',
      '<div class="sub" style="margin-top:14px;text-transform:none;letter-spacing:0">Tip: Ctrl+W closes the browser tab &mdash; use <b>C</b> to crouch while moving.</div></div></div>',
      '<div id="menuMP" class="menu"><div class="panel" style="min-width:min(520px,92vw)"><h1 class="title" style="font-size:44px">Multiplayer</h1><div class="sub" id="mpSub">LAN / SAME-NETWORK MATCH &middot; BOTS FILL THE REST</div>',
      '<div id="mpJoin"><div class="row">Your name<input type="text" id="mpName" maxlength="14" style="width:160px"></div><button class="btn" id="mpConnect">Join</button><button class="btn alt" id="mpBack1">Back</button></div>',
      '<div id="mpRoom" style="display:none"><h3>Players in the room</h3><div id="mpList" style="margin:8px 0 14px;line-height:1.7"></div><div id="mpNote" class="sub" style="text-transform:none;letter-spacing:0"></div><button class="btn" id="mpStart">Start match</button><button class="btn alt" id="mpBack2">Leave</button></div>',
      '<div id="mpErr" style="color:#ff8a7a;margin-top:10px;font-size:14px"></div></div></div>',
      '<div id="menuSeason" class="menu"><div class="panel" id="sn"></div></div>',
      '<div id="menuPause" class="menu"><div class="panel" style="text-align:center"><h1 class="title" style="font-size:44px">Paused</h1><div class="sub">THE MATCH IS PAUSED</div><button class="btn" id="btnResume">Resume</button><button class="btn alt" id="btnQuit">Leave match</button><button class="btn alt" id="btnTV" style="display:none">Back to the TV</button></div></div>',
      '<div id="menuEnd" class="menu"><div class="panel" style="text-align:center;min-width:min(520px,90vw)"><h1 class="title" id="endBig"></h1><div class="sub" id="endSub"></div><div class="stat" style="justify-content:center"><div><b class="num" id="endKills">0</b>Eliminations</div><div><b class="num" id="endTime">0:00</b>Survived</div><div><b class="num" id="endPlace">#1</b>Placement</div></div><div id="endXp" style="margin:8px 0;font-size:14px;text-align:left"></div><button class="btn" id="btnAgain">Play again</button><button class="btn alt" id="btnSpec">Spectate</button><button class="btn alt" id="btnLobby">Lobby</button></div></div>',
      '<div id="menuInv" class="menu"><div id="invBox"><h2>INVENTORY</h2><div class="hint">Drag items to rearrange &middot; click an item to select it &middot; double-click to equip/use &middot; right-click or press <b>G</b> to drop &middot; <b>Tab</b>/<b>I</b>/<b>Esc</b> to close</div><div id="invGrid"></div><div id="invInfo"><div><div id="invAmmo"></div></div><div id="invDetail"></div></div><div id="invBtns"><button class="btn alt" id="invDrop">Drop selected</button><button class="btn" id="invClose">Close</button></div></div><div id="invGhost"></div></div>',
      '<div id="menuMap" class="menu"><div id="mapWrap"><canvas id="mapC"></canvas></div></div>'
    ].join('');
    // slots
    var slots = $('slots');
    for (var i = 0; i < 9; i++) slots.appendChild(el('div', 'slot' + i, 'slot', '<span class="k">' + (i + 1) + '</span><i class="ic"></i><span class="n"></span><span class="a"></span><span class="q"></span><span class="r"></span>'));
    var pk = el('div', 'slotP', 'slot', '<span class="k">Q</span><span class="n">PICK</span>'); slots.insertBefore(pk, slots.firstChild); pk.style.width = '48px'; pk.style.height = '48px';
    for (i = 0; i < 4; i++) { var hd = el('div', null, 'hurt', '<i></i>'); ui.appendChild(hd); H.hurtDirs.push({ el: hd, t: 0, ang: 0 }); }
    for (i = 0; i < 12; i++) { var dn = el('div', null, 'dn num'); dn.style.display = 'none'; ui.appendChild(dn); H.dmgNums.push({ el: dn, t: 0, x: 0, y: 0, z: 0 }); }
    H.mm = $('mmc').getContext('2d');
    // wire settings
    var S = app.settings;
    $('sGfx').value = S.gfx; $('sSens').value = S.sens; $('sFov').value = S.fov; $('sVol').value = S.volume; $('sMode').value = S.mode; $('sInv').checked = S.invertY;
    ['sGfx', 'sSens', 'sFov', 'sVol', 'sMode', 'sInv'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        S.gfx = $('sGfx').value; S.sens = +$('sSens').value; S.fov = +$('sFov').value; S.volume = +$('sVol').value; S.mode = $('sMode').value; S.invertY = $('sInv').checked;
        app.applySettings(id);
      });
    });
    $('btnPlay').onclick = function () { app.startMatch(); };
    H.initSeason();
    $('btnSeason').onclick = function () { H.renderSeason('pass'); H.menu('menuSeason'); };
    var nm0 = ''; try { nm0 = localStorage.getItem('br_name') || ''; } catch (e) { }
    $('mpName').value = nm0 || 'Player' + Math.floor(Math.random() * 900 + 100);
    $('mpList').addEventListener('click', function (e) {
      var t = e.target; while (t && t !== this && !(t.dataset && (t.dataset.mode || t.dataset.team))) t = t.parentNode;
      if (!t || !t.dataset) return; var n = app.net;
      if (t.dataset.mode && n.isHost()) n.send({ t: 'mode', size: +t.dataset.mode });
      else if (t.dataset.team !== undefined) n.send({ t: 'team', n: +t.dataset.team });
    });
    $('mpName').addEventListener('keydown', function (e) { e.stopPropagation(); });
    $('btnMP').onclick = function () { H.menu('menuMP'); H.renderMp(app.net); };
    $('mpConnect').onclick = function () { var n = $('mpName').value.trim() || 'Player'; try { localStorage.setItem('br_name', n); } catch (e) { } $('mpErr').textContent = ''; app.mpConnect(n); };
    $('mpStart').onclick = function () { app.net.send({ t: 'start' }); };
    $('mpBack1').onclick = function () { H.menu('menuLobby'); };
    $('mpBack2').onclick = function () { app.mpLeave(); };
    if (app.net) app.net.probe(function (ok) { $('btnMP').style.display = ok ? '' : 'none'; });
    if (BR.Progress.consoleMode) { $('btnTVLobby').style.display = ''; $('btnTVLobby').onclick = function () { try { window.parent.postMessage({ type: 'br-exit' }, '*'); } catch (e) { } }; }
    $('btnFull').onclick = function () { app.toggleFullscreen(); };
    $('btnResume').onclick = function () { app.resume(); };
    $('btnQuit').onclick = function () { app.toLobby(); };
    if (BR.Progress.consoleMode) { $('btnTV').style.display = ''; $('btnTV').onclick = function () { try { window.parent.postMessage({ type: 'br-exit' }, '*'); } catch (e) { } }; }
    $('btnAgain').onclick = function () { if (app.net && app.net.active) app.mpRejoin(); else app.startMatch(); };
    $('btnLobby').onclick = function () { app.toLobby(); };
    $('btnSpec').onclick = function () { app.spectateNow(); };
    $('menuMap').addEventListener('mousedown', function () { H.toggleMap(false); });
    H.initInv();
  };

  H.setLoading = function (p, txt) { $('loadFill').style.width = Math.round(p * 100) + '%'; if (txt) $('loadTxt').textContent = txt.toUpperCase(); };

  /* ---------------- season: battle pass / quests / locker / shop */
  var seasonTab = 'pass';
  function rwText(r) { if (!r) return '-'; var o = []; if (r.fb && !BR.Progress.consoleMode) o.push(r.fb + ' FB'); if (r.xp) o.push(r.xp + ' XP'); if (r.skin) o.push(BR.Progress.SKINS[r.skin].name); return o.join(' + '); }
  H.renderSeason = function (tab) {
    var P = BR.Progress, st = P.load(), S = P.SEASON, el = $('sn'), h = '', i;
    seasonTab = tab || seasonTab; P.rollQuests();
    h += '<h1 class="title" style="font-size:40px">' + S.name + '</h1>';
    h += '<div class="top"><div class="fb">&#9670; ' + st.fb + ' Fake-Bucks</div><div>Tier <b>' + P.level() + '</b> / ' + S.tiers + '<div class="bar"><i style="width:' + Math.round(P.levelFrac() * 100) + '%"></i></div></div>' + (st.premium ? '<div class="epic"><b>PREMIUM PASS ACTIVE</b></div>' : '<button class="sm" data-act="buypass">Unlock premium pass &middot; ' + S.passCost + ' FB</button>') + '<button class="sm" data-act="back" style="margin-left:auto">Back</button></div>';
    h += '<div class="tabs">' + [['pass', 'Battle Pass'], ['quests', 'Quests'], ['locker', 'Locker'], ['shop', 'Shop']].map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (seasonTab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (seasonTab === 'pass') {
      h += '<div class="sub" style="text-transform:none;letter-spacing:0;margin-bottom:6px">Earn XP from eliminations, survival, chests, building, harvesting and placement. ' + (BR.Progress.consoleMode ? 'On a console, Fake-Bucks are not won by playing: buy them in the shop. ' : 'Win matches for Fake-Bucks. ') + 'Click a glowing reward to claim it. <button class="sm" data-act="claimall">Claim all</button></div><div class="tiers">';
      for (i = 1; i <= S.tiers; i++) {
        var r = P.TRACK[i - 1];
        function cell(tr) { var rr = r[tr], cls = !rr ? 'lock' : st.claimed[tr + i] ? 'got' : P.claimable(i, tr) ? 'can' : 'lock'; return '<div class="rw ' + cls + '"' + (cls === 'can' ? ' data-claim="' + tr + ':' + i + '"' : '') + '>' + (rr && rr.skin ? '<b class="' + P.SKINS[rr.skin].rarity + '">' + P.SKINS[rr.skin].name + '</b>' : rwText(rr)) + (st.claimed[tr + i] ? ' &#10003;' : '') + '</div>'; }
        h += '<div class="tier"><b>' + i + '</b>' + cell('free') + '<div class="prem">' + cell('prem') + '</div></div>';
      }
      h += '</div><div class="sub" style="text-transform:none;letter-spacing:0">Top row: free track &middot; bottom row: premium track (needs the pass).</div>';
    } else if (seasonTab === 'quests') {
      var kinds = ['daily', 'weekly'];
      kinds.forEach(function (k) {
        h += '<h3>' + (k === 'daily' ? 'Daily quests' : 'Weekly quests') + '</h3>';
        st.quests.forEach(function (q, qi) {
          if (q.kind !== k) return;
          h += '<div class="q"><div style="flex:1"><b>' + q.text + '</b><div class="pb"><i style="width:' + Math.round(q.prog / q.goal * 100) + '%"></i></div><small>' + q.prog + ' / ' + q.goal + ' &middot; ' + q.xp + ' XP &middot; ' + q.fb + ' FB</small></div><button class="sm" data-quest="' + qi + '"' + (q.claimed || q.prog < q.goal ? ' disabled' : '') + '>' + (q.claimed ? 'Claimed' : 'Claim') + '</button></div>';
        });
      });
    } else if (seasonTab === 'locker') {
      h += '<div class="skins">';
      Object.keys(P.SKINS).forEach(function (id) {
        var k = P.SKINS[id]; if (!st.owned[id]) return;
        h += '<div class="sk ' + (st.skin === id ? 'eq' : '') + '"><div class="sw" style="background:linear-gradient(135deg,#' + ((k.body || 0x5a7ad0) + 0x1000000).toString(16).slice(1) + ',#' + ((k.accent || 0x2a3a6a) + 0x1000000).toString(16).slice(1) + ')"></div><b class="' + k.rarity + '">' + k.name + '</b><div><button class="sm" data-equip="' + id + '"' + (st.skin === id ? ' disabled' : '') + '>' + (st.skin === id ? 'Equipped' : 'Equip') + '</button></div></div>';
      });
      h += '</div>';
    } else {
      h += '<div class="skins">';
      Object.keys(P.SKIN_PRICE).forEach(function (id) {
        var k = P.SKINS[id], own = st.owned[id];
        h += '<div class="sk"><div class="sw" style="background:linear-gradient(135deg,#' + (k.body + 0x1000000).toString(16).slice(1) + ',#' + (k.accent + 0x1000000).toString(16).slice(1) + ')"></div><b class="' + k.rarity + '">' + k.name + '</b><div><button class="sm" data-buy="' + id + '"' + (own || st.fb < P.SKIN_PRICE[id] ? ' disabled' : '') + '>' + (own ? 'Owned' : P.SKIN_PRICE[id] + ' FB') + '</button></div></div>';
      });
      h += '</div><div class="sub" style="text-transform:none;letter-spacing:0;margin-top:8px">' + (BR.Progress.consoleMode ? 'On a console, Fake-Bucks are bought with game cash in the shop (not earned by winning).' : 'Fake-Bucks are free: win matches, finish quests and climb the pass. Nothing here costs real money.') + '</div>';
    }
    el.innerHTML = h;
  };
  H.initSeason = function () {
    $('sn').addEventListener('click', function (e) {
      var t = e.target, P = BR.Progress, d;
      while (t && t !== this && !(t.dataset && Object.keys(t.dataset).length)) t = t.parentNode;
      if (!t || !t.dataset) return; d = t.dataset;
      if (d.tab) return H.renderSeason(d.tab);
      if (d.act === 'back') return H.menu('menuLobby');
      if (d.act === 'buypass') { P.buyPass(); P.save(); return H.renderSeason(); }
      if (d.act === 'claimall') { P.claimAll(); return H.renderSeason(); }
      if (d.claim) { var c = d.claim.split(':'); P.claim(+c[1], c[0]); return H.renderSeason(); }
      if (d.quest !== undefined) { P.claimQuest(+d.quest); return H.renderSeason(); }
      if (d.equip) { P.equip(d.equip); return H.renderSeason(); }
      if (d.buy) { P.buySkin(d.buy); return H.renderSeason(); }
    });
  };
  H.loadError = function (msg) { $('loadErr').textContent = msg; };
  H.menu = function (name) {
    ['menuLoading', 'menuLobby', 'menuPause', 'menuEnd', 'menuMap', 'menuInv', 'menuMP', 'menuSeason'].forEach(function (m) { $(m).classList.remove('show'); });
    if (name) $(name).classList.add('show');
  };
  H.renderMp = function (n) {
    var inRoom = n && n.active && n.connected;
    $('mpJoin').style.display = inRoom ? 'none' : ''; $('mpRoom').style.display = inRoom ? '' : 'none';
    if (!inRoom) return;
    var host = n.isHost(), size = n.size || 1, T = BR.Team, html = '<div>', s, t;
    for (s = 1; s <= 4; s++) html += '<span class="mpmode' + (s === size ? ' on' : '') + (host ? '' : ' dis') + '" data-mode="' + s + '">' + T.NAMES[s] + '</span>';
    html += '</div>';
    if (size === 1) n.players.forEach(function (pl) { html += '<div>' + (pl.id === n.host ? '&#9733; ' : '&#9679; ') + pl.name.replace(/[<>&]/g, '') + (pl.id === n.id ? ' <small>(you)</small>' : '') + '</div>'; });
    else {
      var me = null; n.players.forEach(function (pl) { if (pl.id === n.id) me = pl; });
      for (t = 0; t < (n.teams || 2); t++) {
        var mem = n.players.filter(function (pl) { return pl.team === t; });
        html += '<div class="mpteam' + (me && me.team === t ? ' mine' : '') + '" data-team="' + t + '" style="border-left-color:' + T.css(T.COLORS[t % T.COLORS.length]) + '"><b>TEAM ' + (t + 1) + ' &middot; ' + mem.length + '/' + size + '</b>';
        mem.forEach(function (pl) { html += '<div>' + (pl.id === n.host ? '&#9733; ' : '') + pl.name.replace(/[<>&]/g, '') + (pl.id === n.id ? ' <small>(you)</small>' : '') + '</div>'; });
        for (var e = mem.length; e < size; e++) html += '<div style="opacity:.45">open slot (bot)</div>';
        html += '</div>';
      }
    }
    $('mpList').innerHTML = html;
    $('mpStart').style.display = host ? '' : 'none';
    $('mpNote').textContent = host ? (size === 1 ? 'You are the host. Start when everyone has joined - empty spots are filled with bots (30 fighters total).' : 'You are the host. Pick a mode above; click a team to join it. Open slots are filled with bots, and eliminated players can be rebooted at a Reboot Van with their card.')
      : (size === 1 ? 'Waiting for the host to start the match...' : 'Click a team to join it. The host picks the mode and starts the match.');
  };
  H.mpError = function (msg) { $('mpErr').textContent = msg || ''; };
  H.menuOpen = function () { return ['menuLoading', 'menuLobby', 'menuPause', 'menuEnd', 'menuMP'].some(function (m) { return $(m).classList.contains('show'); }); };
  H.showHud = function (on) {
    ['counts', 'killfeed', 'mm', 'mmN', 'storm', 'mtime', 'vitals', 'ammo', 'cons', 'slots', 'buffs', 'mats', 'bpanel', 'xh'].forEach(function (id) { $(id).style.display = on ? '' : 'none'; });
    if (!on) { ['team', 'pwr', 'np0', 'np1', 'np2', 'rbBar', 'rbHint'].forEach(function (id) { $(id).style.display = 'none'; }); $('team')._on = false; }
    if (!on) { $('prompt').style.display = 'none'; $('big').style.display = 'none'; $('scope').style.display = 'none'; $('useBar').style.display = 'none'; }
  };

  H.toast = function (txt, color) {
    var t = $('toast'); t.textContent = txt; t.style.color = color || '#fff'; t.style.opacity = 1; H.toastT = 2.4;
  };
  /* health bar of the built piece you are aiming at (only shown while it is damaged or still building up) */
  H.setStructBar = function (p) {
    var b = $('sbar'); if (!p) { if (b._on) { b.style.display = 'none'; b._on = false; } return; }
    var fr = Math.max(0, Math.min(1, p.hp / p.maxHp)), M = BR.Build.MATS[p.mat];
    if (!b._on) { b.style.display = 'block'; b._on = true; }
    var txt = M.name + ' ' + BR.Build.KINDNAME[p.kind] + ' &middot; ' + Math.ceil(p.hp) + ' / ' + p.maxHp + (p.growing ? ' &middot; building...' : '');
    if (b._t !== txt) { b._t = txt; $('sbarTxt').innerHTML = txt; }
    var f = $('sbarFill'); f.style.width = Math.round(fr * 100) + '%'; f.style.background = p.growing ? '#7fd0ff' : (fr > 0.55 ? '#7ee06a' : (fr > 0.25 ? '#ffc43a' : '#ff5a4a'));
  };
  H.setEdit = function (html) { var e = $('editHint'); if (!html) { e.style.display = 'none'; e._k = ''; return; } e.style.display = 'block'; if (e._k !== html) { e.innerHTML = html; e._k = html; } };
  H.big = function (txt, sub) {
    var b = $('big'); if (!txt) { b.style.display = 'none'; return; }
    b.style.display = 'block'; if (b._k !== txt + sub) { b.innerHTML = txt + (sub ? '<small>' + sub + '</small>' : ''); b._k = txt + sub; }
  };
  H.hitmarker = function (kill) {
    var h = $('hm'); h.style.opacity = 1; H.hitT = kill ? 0.35 : 0.14;
    var ins = h.getElementsByTagName('i'); for (var i = 0; i < ins.length; i++) ins[i].style.background = kill ? '#ff4040' : '#fff';
  };
  H.hurt = function (ang, amount) {
    var f = $('dmgFlash'); f.style.opacity = Math.min(0.9, 0.25 + amount / 60); H.flashT = 0.35;
    if (ang === null) return;
    var d = H.hurtDirs.shift(); H.hurtDirs.push(d);
    d.t = 1.2; d.ang = ang;
  };
  H.damageNumber = function (x, y, z, amount, head, struct) {
    var d = H.dmgNums.shift(); H.dmgNums.push(d);
    d.x = x + (Math.random() - 0.5) * 0.4; d.y = y; d.z = z + (Math.random() - 0.5) * 0.4; d.t = 0.9;
    d.el.textContent = Math.round(amount); d.el.style.color = head ? '#ffd34a' : (struct ? '#ffb86b' : '#ffffff'); d.el.style.fontSize = head ? '30px' : '22px'; d.el.style.display = 'block';
  };

  function setText(id, v) { if (H.cache[id] !== v) { H.cache[id] = v; $(id).textContent = v; } }
  function setStyle(id, prop, v) { var k = id + prop; if (H.cache[k] !== v) { H.cache[k] = v; $(id).style[prop] = v; } }

  H.updateKillfeed = function (game, now) {
    var items = game.killfeed.filter(function (k) { return game.time - k.t < 6.5; }).slice(-5);
    var sig = items.map(function (k) { return k.t; }).join(',');
    if (sig === H.kfSig) return; H.kfSig = sig;
    var kf = $('killfeed'); kf.innerHTML = '';
    items.forEach(function (k) {
      var d = el('div', null, (k.killerId === 0 || k.victimId === 0) ? 'me' : '', k.text); kf.appendChild(d);
    });
  };

  H.update = function (dt, game, p, cam, interact, app) {
    // counters
    setText('cAlive', game.aliveCount()); setText('cKills', p.kills);
    // vitals
    setStyle('sh', 'display', ''); $('sh').firstChild.style.width = U.clamp(p.shield, 0, 100) + '%';
    $('hp').firstChild.style.width = U.clamp(p.health, 0, 100) + '%';
    setText('shN', Math.ceil(p.shield)); setText('hpN', Math.ceil(p.health));
    var low = p.health < 30; if (H.cache.low !== low) { H.cache.low = low; $('hp').classList.toggle('low', low); }
    // weapon / ammo
    var inv = p.inv, cur = inv.current(), W = cur ? C.WEAPONS[cur.wtype] : null;
    if (cur) {
      setText('wName', C.RARITY[cur.rarity].name + ' ' + W.name); setStyle('wName', 'color', C.RARITY[cur.rarity].color);
      setText('aMag', cur.mag); setText('aRes', '/ ' + inv.ammo[W.ammo]);
    } else {
      var hi = inv.cur >= 0 ? inv.slots[inv.cur] : null;
      if (hi && hi.kind === 'cons') { var HK = C.CONSUMABLES[hi.ckind]; setText('wName', HK.name + ' x' + inv.cons[hi.ckind]); setStyle('wName', 'color', HK.color || '#fff'); setText('aMag', ''); setText('aRes', HK.power ? 'see panel' : 'LMB to use'); }
      else { setText('wName', 'Pickaxe'); setStyle('wName', 'color', '#fff'); setText('aMag', ''); setText('aRes', ''); }
    }
    for (var i = 0; i < 9; i++) {
      var it = inv.slots[i], s = $('slot' + i), isW = it && it.kind === 'weapon';
      var cq = it && !isW ? inv.cons[it.ckind] : 0;
      var sel = inv.cur === i, usingIt = !!(it && !isW && p.using && p.using.kind === it.ckind);
      var sig = it ? (isW ? it.wtype + it.rarity : it.ckind) : '', key = sig + (sel ? 's' : '') + (usingIt ? 'u' : '') + cq;
      if (H.cache['sl' + i] !== key) {
        H.cache['sl' + i] = key; s.classList.toggle('sel', sel); s.classList.toggle('use', usingIt);
        var ic = s.querySelector('.ic'), K = it && !isW ? C.CONSUMABLES[it.ckind] : null;
        s.querySelector('.n').textContent = it ? (isW ? C.WEAPONS[it.wtype].name.split(' ')[0].toUpperCase() : K.name.split(' ')[0].toUpperCase()) : '';
        s.querySelector('.q').textContent = cq ? cq : '';
        ic.style.background = K ? K.color : 'transparent'; ic.style.display = K ? '' : 'none';
        s.querySelector('.r').style.background = isW ? C.RARITY[it.rarity].color : 'transparent';
        s.style.borderColor = isW ? C.RARITY[it.rarity].color : (K ? K.color : '');
        if (sel) s.style.borderColor = '#fff';
      }
      var ae = s.querySelector('.a'); var at = isW ? it.mag : ''; if (ae.textContent !== String(at)) ae.textContent = at;
    }
    $('slotP').classList.toggle('sel', inv.cur === -1);
    if (H.invOpen && (H.invTick = (H.invTick || 0) + 1) % 6 === 0) H.renderInv(false);
    // materials + build panel
    var bm = p.buildMode, mk = (bm ? 'b' : 'n') + p.mats.wood + ',' + p.mats.brick + ',' + p.mats.metal + ',' + p.buildMat + ',' + p.buildPiece;
    if (H.cache.mats !== mk) {
      H.cache.mats = mk;
      ['wood', 'brick', 'metal'].forEach(function (k, ix) { var e = $('mat' + ix); e.querySelector('b').textContent = p.mats[k]; e.classList.toggle('sel', bm && p.buildMat === ix); });
      $('mats').style.display = (p.mats.wood + p.mats.brick + p.mats.metal > 0 || bm) ? '' : 'none';
      var bp = $('bpanel'); bp.style.display = bm ? 'flex' : 'none'; $('slots').style.visibility = bm ? 'hidden' : '';
      if (bm) bp.innerHTML = BR.Build.PIECES.map(function (nm, ix) { return '<div class="bp' + (p.buildPiece === ix ? ' sel' : '') + '">' + nm.toUpperCase() + '<small>[' + (ix + 1) + '] &middot; ' + BR.Build.COST + ' ' + BR.Build.MATS[p.buildMat].name + '</small></div>'; }).join('');
    }
    // active buff badges
    var bf = (p.dashT > 0 ? 'DASH ' + Math.ceil(p.dashT) + 's  ' : '') + (p.moonT > 0 ? 'MOON ' + Math.ceil(p.moonT) + 's' : '');
    setText('buffs', bf);
    // crosshair
    var xh = $('xh');
    var showX = p.state === 'ground' && !p.using && !cam.scoped;
    xh.style.display = showX && p.alive ? '' : 'none';
    if (W && showX) {
      var spr = BR.Combat.spreadDeg(p, W), px = 7 + spr * 5.2;
      var ins = xh.children;
      ins[0].style.top = (-px - 8) + 'px'; ins[1].style.top = px + 'px'; ins[2].style.left = (-px - 8) + 'px'; ins[3].style.left = px + 'px';
    } else if (showX) { var ins2 = xh.children; ins2[0].style.top = '-14px'; ins2[1].style.top = '6px'; ins2[2].style.left = '-14px'; ins2[3].style.left = '6px'; }
    $('scope').style.display = cam.scoped && p.alive ? 'block' : 'none';
    if (H.hitT > 0) { H.hitT -= dt; if (H.hitT <= 0) $('hm').style.opacity = 0; }
    if (H.toastT > 0) { H.toastT -= dt; if (H.toastT <= 0) $('toast').style.opacity = 0; }
    if (H.flashT > 0) { H.flashT -= dt; $('dmgFlash').style.opacity = Math.max(0, H.flashT / 0.35 * 0.7); }
    // interaction + using bar
    var pr = $('prompt');
    if (interact && p.alive && p.state === 'ground') { pr.style.display = 'block'; if (pr._t !== interact.text) { pr._t = interact.text; pr.innerHTML = '<b>E</b>' + interact.text; } if (interact.color) pr.style.borderColor = interact.color; }
    else pr.style.display = 'none';
    var ub = $('useBar');
    if (p.using) { ub.style.display = 'block'; setText('useTxt', C.CONSUMABLES[p.using.kind].name); $('useFill').style.width = (p.using.t / p.using.dur * 100) + '%'; }
    else if (p.reloadT > 0) { ub.style.display = 'block'; setText('useTxt', 'Reloading'); $('useFill').style.width = (100 - p.reloadT / p.reloadTotal * 100) + '%'; }
    else ub.style.display = 'none';
    // storm
    var st = game.storm;
    if (st.active) {
      setText('stLabel', st.label() + (st.phase ? '  ·  ' + Math.max(1, st.phase) : ''));
      setText('stTime', U.fmtTime(Math.max(0, st.timer)));
    } else { setText('stLabel', game.state === 'staging' ? 'Bus departs' : 'Storm'); setText('stTime', game.state === 'staging' ? U.fmtTime(game.stagingT) : '--'); }
    setText('mtime', U.fmtTime(game.matchTime()));
    var out = st.active && st.edgeDist(p.x, p.z) > 0 && p.alive;
    setStyle('stormVig', 'opacity', out ? 1 : 0);
    // hurt directions
    var yawView = cam.yaw;
    H.hurtDirs.forEach(function (d) {
      if (d.t > 0) { d.t -= dt; d.el.style.opacity = Math.min(1, d.t * 1.5); d.el.style.transform = 'rotate(' + (d.ang - yawView) * -1 + 'rad)'; } else d.el.style.opacity = 0;
    });
    // damage numbers
    H.dmgNums.forEach(function (d) {
      if (d.t <= 0) return; d.t -= dt;
      var s = BR.Render.project(d.x, d.y + (0.9 - d.t) * 1.2, d.z);
      if (!s || d.t <= 0) { d.el.style.display = 'none'; d.t = 0; return; }
      d.el.style.left = s.x + 'px'; d.el.style.top = s.y + 'px'; d.el.style.opacity = Math.min(1, d.t * 2.5);
    });
    H.updateTeam(game, game.player, cam); H.updatePower(game.player);
    H.updateKillfeed(game);
    // minimap (every other frame)
    if ((H.mmTick++ & 1) === 0) H.drawMinimap(game, p);
    if (H.mapOpen && (H.mapTick = (H.mapTick || 0) + 1) % 8 === 0) H.drawMap(game, p);
  };

  function stormRing(ctx, cx, cy, r, W) {
    ctx.save(); ctx.fillStyle = 'rgba(130,50,210,0.45)'; ctx.beginPath(); ctx.rect(0, 0, W, W); ctx.arc(cx, cy, Math.max(0.1, r), 0, 6.2832, true); ctx.fill('evenodd'); ctx.restore();
    ctx.strokeStyle = 'rgba(210,150,255,0.95)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.1, r), 0, 6.2832); ctx.stroke();
  }

  /* ---- team panel, teammate nameplates, reboot progress ---- */
  var _teamSig = '';
  function mateStatus(game, me, f) {
    var i, c, cs = game.cards || [];
    for (i = 0; i < cs.length; i++) if (cs[i].victim === f.id) return 'DOWN &middot; card on the ground ' + Math.round(U.dist2(me.x, me.z, cs[i].x, cs[i].z)) + ' m away &middot; ' + Math.max(0, Math.ceil(cs[i].left)) + 's';
    var mates = game.teams[me.team] || [];
    for (i = 0; i < mates.length; i++) for (var k = 0; k < mates[i].cards.length; k++) if (mates[i].cards[k].victim === f.id) {
      c = mates[i].cards[k]; return 'DOWN &middot; ' + (mates[i] === me ? 'YOU carry the card' : 'card carried by ' + mates[i].name.replace(/[<>&]/g, '')) + ' &middot; ' + Math.max(0, Math.ceil(c.expires - game.time)) + 's';
    }
    return f.out || !f.waiting ? 'OUT' : 'DOWN';
  }
  H.updatePower = function (p) {
    var el = $('pwr'), h = '', I = p && p.inv;
    if (!p || !p.alive) { el.style.display = 'none'; return; }
    function cd(c) { return c > 0 ? ' <span style="opacity:.6">' + c.toFixed(1) + 's</span>' : ''; }
    if (p.worthy && !p.hammer && p.state !== 'staging') h += '<div><b>WORTHY</b> &middot; press <b>E</b> to call the Tempest Maul</div>';
    if (p.hammerT > 0) h += '<div><b>TEMPEST MAUL</b> incoming...</div>';
    else if (p.power === 'maul') h += '<div><b>TEMPEST MAUL</b></div><div>LMB lightning' + cd(p.pcd.l) + ' &middot; RMB smash' + cd(p.pcd.r) + ' &middot; F surge' + cd(p.pcd.f) + '</div><div style="opacity:.7">1-5 / Q puts it away &middot; E calls it back</div>';
    else if (p.hammer) h += '<div style="opacity:.8"><b>MAUL</b> ready &middot; press E to wield it</div>';
    if (p.power === 'webs') h += '<div><b>WEB GLOVES</b> &middot; ' + I.cons.webs + ' charges</div><div>' + (p.swing ? 'Swinging - hold LMB' : p.slide ? 'Web-gliding' : 'Ground LMB: zip up &middot; Air LMB: swing &middot; hold RMB: web-glide') + '</div>';
    if (p.power === 'gauntlet') h += '<div><b>DESPOT GAUNTLET</b> &middot; ' + I.cons.gauntlet + ' charges</div><div>LMB bolt &middot; RMB ward' + cd(p.pcd.r) + ' (2) &middot; F quake' + cd(p.pcd.f) + ' (4)</div>' + (p.ward > 0 ? '<div style="color:#66ff99">WARD ' + p.ward.toFixed(1) + 's</div>' : '');
    if (p.rig) h += '<div><b>AEGIS RIG</b> &middot; armour ' + p.rig.hp + '</div><div>Fuel<i style="width:' + Math.round(p.rig.fuel / 100 * 100) + '%"></i></div><div style="opacity:.8">SPACE in the air: jetpack &middot; F repulsor' + cd(p.pcd.f) + '</div>';
    el.innerHTML = h; el.style.display = h ? 'block' : 'none';
  };
  H.updateTeam = function (game, me, cam) {
    var box = $('team'), i;
    if (!me || game.teamSize < 2 || !game.teams[me.team] || game.state === 'lobby') { if (box._on) { box.style.display = 'none'; box._on = false; for (i = 0; i < 3; i++) $('np' + i).style.display = 'none'; $('rbBar').style.display = 'none'; $('rbHint').style.display = 'none'; } return; }
    if (!box._on) { box.style.display = 'block'; box._on = true; }
    var mates = game.teams[me.team].filter(function (f) { return f !== me; }), sig = '', html = '';
    mates.forEach(function (f) {
      var st = f.alive ? '' : mateStatus(game, me, f);
      sig += f.id + ':' + (f.alive ? Math.ceil(f.health) + '/' + Math.ceil(f.shield) : st) + ';';
      html += '<div class="tr" style="border-left-color:' + BR.Team.css(f.color) + '"><div class="tn"><span>' + f.name.replace(/[<>&]/g, '') + '</span><span>' + (f.alive ? Math.ceil(f.health + f.shield) : '') + '</span></div>' +
        (f.alive ? '<div class="tb"><i style="width:' + Math.max(0, Math.min(100, f.health)) + '%;background:#7ee06a"></i></div>' + (f.shield > 0 ? '<div class="tb"><i style="width:' + Math.min(100, f.shield) + '%;background:#5ec2ff"></i></div>' : '') : '<div class="ts">' + st + '</div>') + '</div>';
    });
    if (sig !== _teamSig) { _teamSig = sig; box.innerHTML = html; }
    // floating nameplates over living teammates (visible through walls, like the team panel)
    var shown = 0;
    mates.forEach(function (f) {
      if (!f.alive || f.state === 'bus' || shown >= 3) return;
      var s = BR.Render.project(f.x, f.y + f.h + 0.6, f.z), npe = $('np' + shown);
      if (!s || U.dist2(me.x, me.z, f.x, f.z) > 220) return;
      shown++;
      npe.style.display = 'block'; npe.style.left = s.x + 'px'; npe.style.top = s.y + 'px';
      var k = f.name + Math.round(f.health); if (npe._k !== k) { npe._k = k; npe.innerHTML = '<span style="color:' + BR.Team.css(f.color) + '">' + f.name.replace(/[<>&]/g, '') + '</span><div class="nb"><i style="width:' + Math.max(0, Math.min(100, f.health)) + '%"></i></div>'; }
    });
    for (i = shown; i < 3; i++) $('np' + i).style.display = 'none';
    // reboot progress + a pointer to the nearest van while carrying a card
    var rb = $('rbBar'), hint = $('rbHint');
    if (me.alive && me.cards.length) {
      var vans = game.world.vans || [], best = null, bd = 1e9;
      vans.forEach(function (v) { var d = U.dist2(me.x, me.z, v.x, v.z); if (d < bd) { bd = d; best = v; } });
      if (me.rebootT > 0.05) {
        rb.style.display = 'block'; hint.style.display = 'none';
        $('rbTxt').textContent = 'REBOOTING ' + me.cards[0].name.toUpperCase() + '...'; $('rbFill').style.width = Math.min(100, me.rebootT / BR.Team.REBOOT_TIME * 100) + '%';
      } else {
        rb.style.display = 'none';
        if (best) {
          var ang = Math.atan2(best.x - me.x, best.z - me.z) - cam.yaw, near = bd < BR.Team.VAN_RANGE;
          var ready = best.readyAt - game.time, msg = near ? (ready > 0 ? 'Reboot Van recharging ' + Math.ceil(ready) + 's' : 'Stay here to reboot ' + me.cards[0].name) : 'Carrying ' + me.cards[0].name + '\'s reboot card &middot; nearest Reboot Van ' + Math.round(bd) + ' m';
          var hh = '<span style="display:inline-block;transform:rotate(' + (-ang) + 'rad)">&#10148;</span> ' + msg.replace(/[<]/g, '');
          hint.style.display = 'block'; if (hint._k !== hh) { hint._k = hh; hint.innerHTML = hh; }
        }
      }
    } else { rb.style.display = 'none'; hint.style.display = 'none'; }
  };
  /* vans, teammates and your team's reboot cards on the minimap / map */
  function teamMarks(ctx, mx, mz, game, me, r, inside) {
    var vans = game.world.vans || [], i;
    for (i = 0; i < vans.length; i++) {
      var v = vans[i], x = mx(v.x), z = mz(v.z); if (inside && !inside(x, z)) continue;
      ctx.fillStyle = v.readyAt > game.time ? '#6a7f88' : '#7dfcff'; ctx.strokeStyle = '#08222b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, z, r, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#08222b'; ctx.font = 'bold ' + Math.round(r * 1.3) + 'px Segoe UI, Arial'; ctx.textAlign = 'center'; ctx.fillText('R', x, z + r * 0.45);
    }
    if (game.teamSize < 2 || !me) return;
    (game.teams[me.team] || []).forEach(function (f) {
      if (f === me || !f.alive || f.state === 'staging') return;
      var x = mx(f.x), z = mz(f.z); if (inside && !inside(x, z)) return;
      ctx.fillStyle = BR.Team.css(f.color); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, z, r * 0.85, 0, 6.2832); ctx.fill(); ctx.stroke();
    });
    (game.cards || []).forEach(function (c) {
      if (c.team !== me.team) return; var x = mx(c.x), z = mz(c.z); if (inside && !inside(x, z)) return;
      ctx.fillStyle = BR.Team.css(BR.Team.COLORS[c.team % BR.Team.COLORS.length]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, z - r); ctx.lineTo(x + r * 0.8, z); ctx.lineTo(x, z + r); ctx.lineTo(x - r * 0.8, z); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  }
  H.drawMinimap = function (game, p) {
    var ctx = H.mm, W = 186, map = BR.Render.mapCanvas; if (!map) return;
    var span = 460, half = C.HALF, kpx = 1024 / C.WORLD, srcW = span * kpx;
    var sx = (p.x + half) * kpx - srcW / 2, sz = (p.z + half) * kpx - srcW / 2;
    ctx.fillStyle = '#1b4a75'; ctx.fillRect(0, 0, W, W);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(map, sx, sz, srcW, srcW, 0, 0, W, W);
    var sc = W / span;
    function mx(x) { return W / 2 + (x - p.x) * sc; } function mz(z) { return W / 2 + (z - p.z) * sc; }
    var st = game.storm;
    if (st.active) {
      stormRing(ctx, mx(st.cx), mz(st.cz), st.r * sc, W);
      if (st.mode !== 'done') { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mx(st.nx), mz(st.nz), st.nr * sc, 0, 6.2832); ctx.stroke(); }
    }
    teamMarks(ctx, mx, mz, game, game.player || p, 5, function (x, z) { return x > 4 && z > 4 && x < W - 4 && z < W - 4; });
    H.drawArrow(ctx, W / 2, W / 2, p.yaw, 9);
  };
  H.drawArrow = function (ctx, x, y, yaw, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI - yaw);
    ctx.fillStyle = '#ff7a2f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.8); ctx.lineTo(0, s * 0.35); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  };

  /* ---------------- inventory screen ---------------- */
  H.invOpen = false; H.invSel = -2;
  function slotInfo(it, inv) {
    if (!it) return null;
    if (it.kind === 'weapon') { var W = C.WEAPONS[it.wtype], R = C.RARITY[it.rarity]; return { name: R.name + ' ' + W.name, color: R.color, short: W.name.split(' ')[0].toUpperCase(), q: it.mag, weapon: true, desc: 'Damage ' + Math.round(BR.Inventory.damage(it)) + ' &middot; Mag ' + it.mag + '/' + BR.Inventory.magSize(it) + ' &middot; Ammo: ' + C.AMMO[W.ammo].name, rb: R.color }; }
    var K = C.CONSUMABLES[it.ckind];
    return { name: K.name, color: K.color, short: K.name.split(' ')[0].toUpperCase(), q: inv.cons[it.ckind], desc: K.desc || (K.hp ? 'Restores ' + K.hp + ' health (up to ' + K.maxHp + ')' : 'Restores ' + K.sh + ' shield (up to ' + K.maxSh + ')') + ' &middot; ' + K.time + 's to use', weapon: false };
  }
  H.renderInv = function (full) {
    var p = H.app.game.player; if (!p) return;
    var inv = p.inv, grid = $('invGrid'), i;
    if (full || grid.children.length !== 9) {
      grid.innerHTML = '';
      for (i = 0; i < 9; i++) { (function (idx) {
        var d = el('div', 'islot' + idx, 'islot', '<span class="k">' + (idx + 1) + '</span><i class="ic"></i><span class="n"></span><span class="q"></span><span class="rb"></span>');
        d.draggable = false;
        d.addEventListener('mousedown', function (e) {
          if (e.button === 2) { H.invSel = idx; H.dropSlot(idx); e.preventDefault(); return; }
          if (e.button !== 0) return;
          H.invSel = idx; H.drag = { from: idx, x: e.clientX, y: e.clientY, moved: false }; H.renderInv(false);
        });
        d.addEventListener('dblclick', function () { H.useSlot(idx); });
        d.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        grid.appendChild(d);
      })(i); }
    }
    for (i = 0; i < 9; i++) {
      var d2 = $('islot' + i), it = inv.slots[i], inf = slotInfo(it, inv);
      d2.querySelector('.n').textContent = inf ? inf.short : '';
      d2.querySelector('.q').textContent = inf ? inf.q : '';
      var ic = d2.querySelector('.ic'); ic.style.background = inf ? inf.color : 'transparent'; ic.style.display = inf && !inf.weapon ? '' : 'none';
      d2.querySelector('.rb').style.background = inf && inf.rb ? inf.rb : 'transparent';
      d2.style.borderColor = H.invSel === i ? '#fff' : (inf ? inf.color : '');
      d2.classList.toggle('cur', inv.cur === i); d2.classList.toggle('drag', !!(H.drag && H.drag.moved && H.drag.from === i));
    }
    var rows = '';
    C.AMMO_ORDER = C.AMMO_ORDER || Object.keys(C.AMMO);
    C.AMMO_ORDER.forEach(function (a) { rows += '<div><span style="color:' + C.AMMO[a].color + '">&#9679; ' + C.AMMO[a].name + '</span><b>' + inv.ammo[a] + ' / ' + C.AMMO[a].cap + '</b></div>'; });
    rows += '<div><span>&#10084; Health</span><b>' + Math.ceil(p.health) + '</b></div><div><span style="color:#59b7ff">&#9632; Shield</span><b>' + Math.ceil(p.shield) + '</b></div>';
    var ak = rows; if (H.cache.invAmmo !== ak) { H.cache.invAmmo = ak; $('invAmmo').innerHTML = ak; }
    var sel = H.invSel >= 0 ? slotInfo(inv.slots[H.invSel], inv) : null;
    var dt = sel ? '<b style="color:' + sel.color + ';font-size:17px">' + sel.name + '</b><br>' + sel.desc : '<span style="opacity:.6">Select a slot to see details. Pickaxe is always available with Q.</span>';
    if (H.cache.invDet !== dt) { H.cache.invDet = dt; $('invDetail').innerHTML = dt; }
  };
  H.useSlot = function (idx) { var p = H.app.game.player; if (!p || !p.alive) return; p.input.select = idx; };
  H.dropSlot = function (idx) {
    var p = H.app.game.player; if (!p || !p.alive || idx < 0 || !p.inv.slots[idx]) return;
    H.app.cmd({ c: 'drop', i: idx });
    H.renderInv(false);
  };
  H.toggleInv = function (on) {
    var g = H.app.game; if (!g.player) return;
    H.invOpen = on === undefined ? !H.invOpen : on;
    var m = $('menuInv');
    if (H.invOpen) { H.drag = null; H.invSel = -2; H.cache.invAmmo = H.cache.invDet = null; H.renderInv(true); m.classList.add('show'); if (H.app.onInv) H.app.onInv(true); }
    else { m.classList.remove('show'); H.drag = null; $('invGhost').style.display = 'none'; if (H.app.onInv) H.app.onInv(false); }
  };
  H.initInv = function () {
    $('invClose').addEventListener('click', function () { H.toggleInv(false); });
    $('invDrop').addEventListener('click', function () { if (H.invSel >= 0) { H.dropSlot(H.invSel); } });
    window.addEventListener('mousemove', function (e) {
      var d = H.drag; if (!d) return;
      if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) { d.moved = true; }
      var gh = $('invGhost');
      if (d.moved) { var inf = slotInfo(H.app.game.player.inv.slots[d.from], H.app.game.player.inv); gh.textContent = inf ? inf.name : ''; gh.style.display = inf ? 'block' : 'none'; gh.style.left = (e.clientX + 12) + 'px'; gh.style.top = (e.clientY + 12) + 'px'; }
      var els = document.querySelectorAll('.islot'); for (var i = 0; i < els.length; i++) els[i].classList.remove('over');
      var t = document.elementFromPoint(e.clientX, e.clientY); var sl = t && t.closest ? t.closest('.islot') : null; if (sl && d.moved) sl.classList.add('over');
    });
    window.addEventListener('mouseup', function (e) {
      var d = H.drag; if (!d) return; H.drag = null; $('invGhost').style.display = 'none';
      var els = document.querySelectorAll('.islot'); for (var i = 0; i < els.length; i++) els[i].classList.remove('over');
      if (d.moved && H.invOpen) {
        var t = document.elementFromPoint(e.clientX, e.clientY), sl = t && t.closest ? t.closest('.islot') : null;
        var p = H.app.game.player;
        if (sl && p) { var to = parseInt(sl.id.replace('islot', ''), 10); H.app.cmd({ c: 'swap', a: d.from, b: to }); H.invSel = to; }
        else if (!t || !t.closest('#invBox')) { H.invSel = d.from; H.dropSlot(d.from); }       // dragged outside the panel = drop
      }
      if (H.invOpen) H.renderInv(false);
    });
  };

  H.toggleMap = function (on) {
    H.mapOpen = on === undefined ? !H.mapOpen : on;
    var m = $('menuMap');
    if (H.mapOpen) { var S = Math.min(window.innerHeight * 0.88, window.innerWidth * 0.94, 860); var c = $('mapC'); c.width = c.height = Math.round(S); c.style.width = c.style.height = S + 'px'; m.classList.add('show'); H.drawMap(H.app.game, H.app.game.player); if (H.app.onMap) H.app.onMap(true); }
    else { m.classList.remove('show'); if (H.app.onMap) H.app.onMap(false); }
  };
  H.drawMap = function (game, p) {
    var c = $('mapC'), ctx = c.getContext('2d'), S = c.width, map = BR.Render.mapCanvas; if (!map) return;
    var k = S / C.WORLD, half = C.HALF;
    function mx(x) { return (x + half) * k; }
    ctx.drawImage(map, 0, 0, S, S);
    var st = game.storm;
    if (st.active) { stormRing(ctx, mx(st.cx), mx(st.cz), st.r * k, S); if (st.mode !== 'done') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(mx(st.nx), mx(st.nz), st.nr * k, 0, 6.2832); ctx.stroke(); } }
    ctx.font = 'bold ' + Math.round(S / 50) + 'px Segoe UI, Arial'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    C.POIS.forEach(function (poi) {
      ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.fillStyle = '#fff';
      ctx.strokeText(poi.name, mx(poi.x), mx(poi.z)); ctx.fillText(poi.name, mx(poi.x), mx(poi.z));
    });
    var bus = game.bus;
    if (bus && (game.state === 'bus' || game.state === 'staging')) {
      ctx.strokeStyle = '#ffe36a'; ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(mx(bus.sx), mx(bus.sz)); ctx.lineTo(mx(bus.sx + bus.dx * bus.len), mx(bus.sz + bus.dz * bus.len)); ctx.stroke(); ctx.setLineDash([]);
      if (game.state === 'bus') { ctx.fillStyle = '#ffe36a'; ctx.beginPath(); ctx.arc(mx(bus.x), mx(bus.z), 7, 0, 6.2832); ctx.fill(); }
    }
    teamMarks(ctx, mx, mx, game, game.player || p, Math.max(6, S / 90));
    if (p.alive && p.state !== 'staging') H.drawArrow(ctx, mx(p.x), mx(p.z), p.yaw, 12);
  };

  H.showEnd = function (res, game, canSpectate) {
    var win = res.win;
    $('endBig').textContent = win ? 'Victory Royale' : 'Eliminated';
    $('endBig').style.background = win ? '' : 'linear-gradient(#fff,#ff6a5a)'; $('endBig').style.webkitBackgroundClip = 'text'; $('endBig').style.backgroundClip = 'text';
    $('endSub').textContent = win ? 'YOU ARE THE LAST ONE STANDING!' : (res.killer ? ('ELIMINATED BY ' + res.killer.toUpperCase()) : (res.cause === 'storm' ? 'CLAIMED BY THE STORM' : 'YOU DIED')) + (res.winnerName ? ' · WINNER: ' + res.winnerName.toUpperCase() : '');
    $('endKills').textContent = res.kills; $('endTime').textContent = U.fmtTime(res.time); $('endPlace').textContent = '#' + res.place;
    $('btnSpec').style.display = canSpectate ? '' : 'none';
    var rw = BR.App.lastReward, ex = $('endXp');
    if (ex) ex.innerHTML = rw ? ('<div class="fb" style="color:#7dfcff;font-weight:900">+' + rw.xp + ' XP' + (rw.fb ? ' &nbsp; +' + rw.fb + ' Fake-Bucks' : '') + (rw.tiersGained ? ' &nbsp; <span style="color:#ffd34a">+' + rw.tiersGained + ' tier' + (rw.tiersGained > 1 ? 's' : '') + '!</span>' : '') + '</div>' + rw.lines.map(function (l) { return '<div style="opacity:.8">' + l.label + ' <b style="float:right">+' + l.xp + '</b></div>'; }).join('')) : '';
    H.menu('menuEnd');
  };
  H.setSpectate = function (txt) { var s = $('spec'); if (!txt) { s.style.display = 'none'; return; } s.style.display = 'block'; s.innerHTML = txt; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
