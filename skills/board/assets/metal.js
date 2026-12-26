/* 液态金属就是这些线。平时细而暗；光到哪里，金属往哪里聚，顺着线往前走。
 * const m = METAL(canvas, margin, 显卡断开或恢复时叫谁); m.lines([points, …]); m.draw([{ front, … }, …], { lamp, time }) */
(() => {
  'use strict';
  const HALF = 7; /* 带子的半宽 */
  const VERT = `#version 300 es
in vec4 a; in vec2 t; uniform vec2 uRes; uniform float uEdge; out vec2 q; out vec2 T; out vec2 P;
void main(){ q=a.zw; T=t; P=a.xy; vec2 p=(a.xy+uEdge)/uRes*2.-1.; gl_Position=vec4(p.x,-p.y,0.,1.); }`;
  const FRAG = `#version 300 es
precision highp float; in vec2 q; in vec2 T; in vec2 P;
uniform vec2 uLamp; uniform float uFront,uThin,uDim,uLit,uSurge,uSurgeAt,uBead,uTip,uSeed,uT,uPx; out vec4 o;
float h(float x){ return fract(sin(x*91.17)*43758.5453); }
float n(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
/* 光的颜色：正中是白，往外依次是一点紫、一点桃、一点青 */
vec4 glow(float d){ vec4 c=vec4(1.); c=mix(c,vec4(.957,.945,1.,1.),smoothstep(0.,.16,d)); c=mix(c,vec4(.725,.769,1.,.92),smoothstep(.16,.34,d)); c=mix(c,vec4(1.,.788,.69,.62),smoothstep(.34,.52,d)); c=mix(c,vec4(.663,.902,.831,.30),smoothstep(.52,.72,d)); return mix(c,vec4(1.,1.,1.,0.),smoothstep(.72,1.,d)); }
void main(){ float s=q.x, v=q.y; if(s<0.||s>uFront+3.) discard;
  vec4 g=glow(distance(P,uLamp)/290.); float surge=uSurge*exp(-pow((s-uSurgeAt)/34.,2.)); float A=max(max(g.a,uLit*.88),surge); vec3 col=mix(g.rgb,vec3(.965,.97,1.),max(uLit*(1.-g.a*.7),surge));
  float flow=n(s*.030-uT*.95+uSeed); float r=mix(.52,1.75,A*A*(3.-2.*A))*uThin; r*=1.+(flow-.42)*.62*A; r+=surge*1.1;
  r=mix(r,max(r,2.7),uTip*smoothstep(uFront-13.,uFront-2.7,s));
  float d; if(uBead>.5){ r=max(r*1.05,.85); d=length(vec2(mod(s+4.,8.)-4.,v))-r; } else { float c=uFront-r*uTip; d=s>c?length(vec2(s-c,v))-r:abs(v)-r; }
  float a=smoothstep(uPx*.8,-uPx*.8,d); if(a<=0.) discard;
  /* 圆的截面：上面照见一扇窗，下面是暗的，最底下回一点光 */
  vec2 t=normalize(T); vec2 m=vec2(-t.y,t.x)*clamp(v/r,-1.,1.); float e=dot(m,vec2(-.42,-.91))+(flow-.5)*.35;
  float metal=.26+.98*exp(-pow((e-.22)/.40,2.))+.24*smoothstep(-.62,-.95,e); float shade=mix(1.,metal,smoothstep(.75,1.45,r));
  float b=max(.19,A)*shade*mix(1.,.72+.56*flow,A*.8); o=vec4(col*min(b,1.)*a,a*mix(b,1.,smoothstep(.35,.8,A)))*uDim; o.a=max(o.a,max(o.r,max(o.g,o.b))); }`;
  const NAMES = ['uRes', 'uEdge', 'uLamp', 'uFront', 'uThin', 'uDim', 'uLit', 'uSurge', 'uSurgeAt', 'uBead', 'uTip', 'uSeed', 'uT', 'uPx'];

  const build = (gl) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q);
      if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q));
      gl.attachShader(p, q);
    }
    gl.linkProgram(p); gl.useProgram(p); return p;
  };

  /* 一条线 → 一条带子；带子的每一处都记得自己离源头多远 */
  const ribbon = (points) => {
    const out = []; let s = 0;
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      if (i) s += Math.hypot(p[0] - a[0], p[1] - a[1]);
      for (const v of [-HALF, HALF]) out.push(p[0] - t[1] * v, p[1] + t[0] * v, s, v, t[0], t[1]);
    });
    return { out, length: s, count: points.length * 2 };
  };

  window.METAL = (canvas, margin, changed = () => {}) => {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    let U = {};
    const start = () => {
      const prog = build(gl); U = Object.fromEntries(NAMES.map((k) => [k, gl.getUniformLocation(prog, k)]));
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      for (const [name, size, at] of [['a', 4, 0], ['t', 2, 16]]) { const i = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 24, at); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };
    start();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); changed(false); });
    canvas.addEventListener('webglcontextrestored', () => { start(); changed(true); });
    let parts = [], size = [1, 1], scale = 1;
    return {
      lines(list) {
        scale = Math.min(devicePixelRatio || 1, 2); size = [canvas.clientWidth, canvas.clientHeight];
        const [w, h] = size.map((v) => Math.round(v * scale)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h);
        let first = 0; const made = list.map(ribbon); parts = made.map(({ length, count }) => { const p = { length, count, first }; first += count; return p; });
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(made.flatMap((m) => m.out)), gl.DYNAMIC_DRAW); return parts.map((p) => p.length);
      },
      draw(states, { lamp, time }) {
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.uRes, size[0], size[1]); gl.uniform1f(U.uEdge, margin); gl.uniform2f(U.uLamp, lamp[0], lamp[1]); gl.uniform1f(U.uT, time); gl.uniform1f(U.uPx, 1 / scale);
        states.forEach((s, i) => {
          const p = parts[i], front = s.front ?? p.length; if (front < .5) return;
          for (const [k, v] of [['uFront', front], ['uThin', s.thin ?? 1], ['uDim', s.dim ?? 1], ['uLit', s.lit ?? 0], ['uSurge', s.surge ?? 0], ['uSurgeAt', s.surgeAt ?? 0], ['uBead', s.bead ? 1 : 0], ['uTip', s.tip ? 1 : 0], ['uSeed', i * 7.3]]) gl.uniform1f(U[k], v);
          gl.drawArrays(gl.TRIANGLE_STRIP, p.first, p.count);
        });
      },
    };
  };
})();
