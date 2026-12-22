/* Tageslicht: Fensterlicht an der Wand (WebGL) und der Sonnenbogen über Wien.
   Rechnet mit dem echten Sonnenstand (window.sunAt, siehe layout.html). */
(function () {
  "use strict";
  var hero = document.querySelector(".hero");
  if (!hero) return;
  var en = document.documentElement.lang === "en";
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var DAY = 864e5, MIN = 6e4;

  /* ---------- Zeit in Wien ---------- */
  var fmt = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function minuteOf(ms) { var p = fmt.format(ms).split(":"); return +p[0] * 60 + +p[1]; }
  var now = Date.now();
  var midnight = Math.floor(now / MIN) * MIN - minuteOf(now) * MIN;
  var time = midnight + minuteOf(window.lightTime || now) * MIN;

  /* ---------- Sonnenbogen ---------- */
  var box = document.querySelector(".sun"), range = box.querySelector("input"),
      path = box.querySelector(".sun-path"), dot = box.querySelector(".sun-dot"), out = box.querySelector("output");
  var W = 360, H = 92, HOR = 56;
  function yOf(alt) { var s = Math.pow(Math.abs(alt) / 65, 0.7); return alt >= 0 ? HOR - s * 44 : HOR + s * 28; }
  var d = "";
  for (var m = 0; m <= 1440; m += 15) d += (m ? "L" : "M") + (m / 1440 * W).toFixed(1) + " " + yOf(sunAt(midnight + m * MIN).alt).toFixed(1);
  path.setAttribute("d", d);
  box.hidden = false;

  var target = {}, cur = null;
  function apply(fromUser) {
    var s = sunAt(time), day = s.alt > -1, clock = fmt.format(time);
    target.az = Math.max(-1, Math.min(1, s.ha / 95));
    target.alt = Math.max(0, Math.min(1, s.alt / 45));
    target.day = day ? 1 : 0;
    var min = Math.round((time - midnight) / MIN);
    range.value = min;
    dot.setAttribute("transform", "translate(" + (min / 1440 * W).toFixed(1) + " " + yOf(s.alt).toFixed(1) + ")");
    box.classList.toggle("below", !day);
    var word = !day ? (en ? "street lamp" : "Straßenlaterne") : s.alt < 7 ? (en ? "low sun" : "tiefe Sonne") : (en ? "daylight" : "Tageslicht");
    out.textContent = (en ? "Vienna, " : "Wien, ") + clock + (en ? "" : " Uhr");
    range.setAttribute("aria-valuetext", clock + ", " + word);
    hero.style.setProperty("--sx", (target.day ? target.az * 26 : 18).toFixed(1) + "px");
    if (document.documentElement.getAttribute("data-light") !== (day ? "day" : "night")) setLight(day ? "day" : "night");
    if (fromUser) { try { sessionStorage.setItem("licht", String(time)); } catch (e) {} }
    stir();
  }
  range.addEventListener("input", function () { time = midnight + +range.value * MIN; box.classList.add("used"); apply(true); });

  /* ---------- Fensterlicht ---------- */
  var cv = hero.querySelector(".hero-light");
  var gl = cv.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  var U = {}, raf = 0, last = 0, visible = true, t0 = performance.now(), px = 0, tx = 0, wind = 0, until = 0;
  if (gl) {
    var FS = "precision mediump float;uniform vec2 r;uniform float t,az,al,dy,on,px;" +
      "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}" +
      "float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
      "float bx(vec2 p,vec2 a,vec2 b,float s){return smoothstep(a.x-s,a.x+s,p.x)*smoothstep(b.x+s,b.x-s,p.x)*smoothstep(a.y-s,a.y+s,p.y)*smoothstep(b.y+s,b.y-s,p.y);}" +
      "void main(){vec2 p=vec2(gl_FragCoord.x,r.y-gl_FragCoord.y)/r.y;float A=r.x/r.y;" +
      "float sh=mix(.55,az*1.05,dy);float cx=A*mix(.60,.58-az*.2,dy)+px*.03;" +
      "float dist=clamp(p.y*.6+abs(p.x-cx)*.35,0.,1.);" +
      "vec2 q=vec2(p.x-cx+(p.y-.5)*sh,p.y+(p.x-cx)*mix(-.16,-az*.14,dy));" +
      "float w=max(.42,min(.62,A*.36)),s=mix(.008,.05,dist)*mix(1.25,1.,dy),top=mix(.02,.16-al*.2,dy),bot=mix(1.02,1.1-al*.12,dy),b=.022,mid=top+(bot-top)*.3;" +
      "float L=0.;" +
      "L+=bx(q,vec2(-w,top),vec2(-b,mid-b),s);L+=bx(q,vec2(b,top),vec2(w,mid-b),s);" +
      "L+=bx(q,vec2(-w,mid+b),vec2(-b,bot),s);L+=bx(q,vec2(b,mid+b),vec2(w,bot),s);" +
      "vec2 o=q*vec2(3.4,3.)+vec2(sin(t*.35)*.10+sin(t*.9+q.y*4.)*.03,cos(t*.27)*.06);" +
      "float f=n(o*1.3+3.)*.6+n(o*2.9+9.)*.4;float leaf=smoothstep(.5,.66,f)*smoothstep(-.35,.55,q.x*.7-q.y*.35+.35);" +
      "L*=1.-leaf*mix(.55,.72,dy);L=clamp(L,0.,1.)*on;" +
      // Farbe des Lichts, wird mit der Wand multipliziert
      "vec3 sc=mix(vec3(.16,.30,.50),mix(vec3(.66,.72,.86),vec3(.71,.78,.87),smoothstep(0.,.35,al)),dy);" +
      "vec3 lc=mix(vec3(1.,.82,.52),mix(vec3(1.,.84,.60),vec3(1.,.99,.95),smoothstep(0.,.3,al)),dy)*mix(1.,.94,dist*(1.-dy));" +
      "gl_FragColor=vec4(mix(sc,lc,L)+(h(gl_FragCoord.xy)-.5)*.012,1.);}";
    var mk = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    var pr = gl.createProgram();
    gl.attachShader(pr, mk(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"));
    gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "p");
      var loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ["r", "t", "az", "al", "dy", "on", "px"].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
      hero.classList.add("lit");
    } else gl = null;
  }

  function size() {
    if (!gl) return;
    // weiches Licht braucht keine volle Auflösung
    var k = Math.min(1, 900 / Math.max(hero.offsetWidth, hero.offsetHeight));
    cv.width = Math.round(hero.offsetWidth * k); cv.height = Math.round(hero.offsetHeight * k);
    gl.viewport(0, 0, cv.width, cv.height);
  }
  function draw(ts) {
    raf = 0;
    if (!gl) return;
    if (!still && ts - last < 30) { wake(); return; }
    var dt = last ? (ts - last) / 1000 : 0;
    last = ts;
    if (!cur) cur = { az: target.az, alt: target.alt, day: target.day };
    var e = still ? 1 : 0.14;
    cur.az += (target.az - cur.az) * e; cur.alt += (target.alt - cur.alt) * e; cur.day += (target.day - cur.day) * e; px += (tx - px) * 0.06;
    var t = (ts - t0) / 1000;
    // Die Blätter bewegen sich kurz und kommen dann zur Ruhe (Akku, WCAG 2.2.2)
    wind += Math.min(0.1, dt) * Math.max(0, Math.min(1, (until - ts) / 2500));
    gl.uniform2f(U.r, cv.width, cv.height); gl.uniform1f(U.t, wind);
    gl.uniform1f(U.az, cur.az); gl.uniform1f(U.al, cur.alt); gl.uniform1f(U.dy, cur.day); gl.uniform1f(U.px, px);
    gl.uniform1f(U.on, still ? 1 : 1 - Math.pow(1 - Math.min(1, t / 1.3), 3));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still && ts < until) wake();
  }
  function stir() { until = performance.now() + 4800; wake(); }
  function wake() { if (gl && !raf && visible && !document.hidden) raf = requestAnimationFrame(draw); }

  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) stir(); }).observe(hero);
  document.addEventListener("visibilitychange", wake);
  new ResizeObserver(function () { size(); wake(); }).observe(hero);
  if (!still && matchMedia("(hover:hover)").matches) hero.addEventListener("pointermove", function (e) { tx = e.clientX / innerWidth - 0.5; stir(); }, { passive: true });
  size(); apply(false);
})();
