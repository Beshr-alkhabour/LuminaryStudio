/* Warmes Licht durch ein Fenster an der Hero-Wand (WebGL, wird mit dem Hintergrund multipliziert).
   Die Blätter bewegen sich kurz und kommen dann zur Ruhe (Akku, WCAG 2.2.2). */
(function () {
  "use strict";
  var hero = document.querySelector(".hero"), cv = hero && hero.querySelector(".hero-light");
  var gl = cv && cv.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var FS = "precision mediump float;uniform vec2 r;uniform float t,on,px;" +
    "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}" +
    "float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
    "float bx(vec2 p,vec2 a,vec2 b,float s){return smoothstep(a.x-s,a.x+s,p.x)*smoothstep(b.x+s,b.x-s,p.x)*smoothstep(a.y-s,a.y+s,p.y)*smoothstep(b.y+s,b.y-s,p.y);}" +
    "void main(){vec2 p=vec2(gl_FragCoord.x,r.y-gl_FragCoord.y)/r.y;float A=r.x/r.y,cx=A*.6+px*.03;" +
    "float dist=clamp(p.y*.6+abs(p.x-cx)*.35,0.,1.);" +
    "vec2 q=vec2(p.x-cx+(p.y-.5)*.55,p.y-(p.x-cx)*.16);" +
    // vier Scheiben, nach unten hin weicher
    "float w=max(.42,min(.62,A*.36)),s=mix(.01,.0625,dist),b=.022,mid=.32;" +
    "float L=bx(q,vec2(-w,.02),vec2(-b,mid-b),s)+bx(q,vec2(b,.02),vec2(w,mid-b),s)+bx(q,vec2(-w,mid+b),vec2(-b,1.02),s)+bx(q,vec2(b,mid+b),vec2(w,1.02),s);" +
    "vec2 o=q*vec2(3.4,3.)+vec2(sin(t*.35)*.10+sin(t*.9+q.y*4.)*.03,cos(t*.27)*.06);" +
    "float f=n(o*1.3+3.)*.6+n(o*2.9+9.)*.4,leaf=smoothstep(.5,.66,f)*smoothstep(-.35,.55,q.x*.7-q.y*.35+.35);" +
    "L=clamp(L*(1.-leaf*.55),0.,1.)*on;" +
    "gl_FragColor=vec4(mix(vec3(.16,.30,.50),vec3(1.,.82,.52)*mix(1.,.94,dist),L)+(h(gl_FragCoord.xy)-.5)*.012,1.);}";
  function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var pr = gl.createProgram();
  gl.attachShader(pr, shader(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"));
  gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(pr, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var U = {}; ["r", "t", "on", "px"].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
  hero.classList.add("lit");

  var raf = 0, last = 0, visible = true, t0 = performance.now(), px = 0, tx = 0, wind = 0, until = 0;
  function size() {
    // weiches Licht braucht keine volle Auflösung
    var k = Math.min(1, 900 / Math.max(hero.offsetWidth, hero.offsetHeight));
    cv.width = Math.round(hero.offsetWidth * k); cv.height = Math.round(hero.offsetHeight * k);
    gl.viewport(0, 0, cv.width, cv.height);
  }
  function draw(ts) {
    raf = 0;
    if (!still && ts - last < 30) { wake(); return; }
    var dt = last ? (ts - last) / 1000 : 0;
    last = ts;
    wind += Math.min(0.1, dt) * Math.max(0, Math.min(1, (until - ts) / 2500));
    px += (tx - px) * 0.06;
    gl.uniform2f(U.r, cv.width, cv.height); gl.uniform1f(U.t, wind); gl.uniform1f(U.px, px);
    gl.uniform1f(U.on, still ? 1 : 1 - Math.pow(1 - Math.min(1, (ts - t0) / 1300), 3));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still && ts < until) wake();
  }
  function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw); }
  function stir() { until = performance.now() + 4800; wake(); }

  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) stir(); }).observe(hero);
  document.addEventListener("visibilitychange", wake);
  new ResizeObserver(function () { size(); wake(); }).observe(hero);
  if (!still && matchMedia("(hover:hover)").matches) hero.addEventListener("pointermove", function (e) { tx = e.clientX / innerWidth - 0.5; stir(); }, { passive: true });
  size(); stir();
})();
