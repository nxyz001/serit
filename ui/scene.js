// Film çekmecesi: her bölüm yan yana dizilmiş kartlardan oluşur.
// Kartın kenarı o anın renkleri, yüksekliği sesidir. İmlecin altındaki kartlar açılıp gerçek kareyi gösterir.
const ROWS = 18, MAXC = 512, SLOTS = 40, SHEETS = 6, STRIDE = 12;
export const L = 12.4, STEP = 2.15;
// öndeki sıralar, açılan karta yer bırakacak kadar geri çekilir
export const zOf = k => -k * STEP + (k < 0 ? 1.2 * Math.min(1, -k) : 0);

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec4 a; layout(location=3) in vec4 b; layout(location=4) in vec4 c;
uniform mat4 vp, lvp; out vec3 N, W, Q; out vec4 S; flat out vec4 B; flat out vec4 C; flat out vec3 M;
void main(){ float s=sin(a.w), k=cos(a.w); vec3 q=p*vec3(b.x,b.y,b.z);
 W=vec3(q.x*k+q.z*s, q.y, -q.x*s+q.z*k)+a.xyz; N=vec3(n.x*k+n.z*s,n.y,-n.x*s+n.z*k); M=n; Q=p; B=b; C=c; S=lvp*vec4(W,1.); gl_Position=vp*vec4(W,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
in vec3 N,W,Q; in vec4 S; flat in vec4 B; flat in vec4 C; flat in vec3 M;
uniform sampler2DArray cols, sheets; uniform sampler2DShadow sh; uniform vec3 eye, bg; uniform vec2 fogR; out vec4 o;
const vec3 LD=normalize(vec3(-.42,.86,.52));
float shadow(vec3 w){ vec3 s=S.xyz/S.w*.5+.5; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) return 1.; float r=0.; 
 float g=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;
 for(int i=0;i<12;i++){ float f=(float(i)+.5)/12., t=float(i)*2.4+g; r+=texture(sh,vec3(s.xy+vec2(cos(t),sin(t))*sqrt(f)*.0032,s.z-.0016)); } return r/12.; }
void main(){
 float slot=C.x, card=C.y, ghost=B.w; vec3 al; float lit=1.; vec3 plaster=vec3(.80,.82,.83);
 if(slot<0.){ // zemin
   float s=shadow(W); vec3 g=bg*mix(vec3(.70,.74,.79),vec3(1.),s); float d=smoothstep(fogR.x,fogR.y,length(W-eye)); o=vec4(mix(g,bg,d),1.); return; }
 float u=(card+.5)/${MAXC}.; bool face=abs(M.z)>.5;
 vec3 colr=texture(cols,vec3(u,(1.-clamp(Q.y,.0,1.))*${ROWS - 1}./${ROWS}.+.5/${ROWS}.,slot)).rgb;
 vec3 top=texture(cols,vec3(u,.22,slot)).rgb;
 al=M.y>.5?top:colr; float gy=dot(al,vec3(.3,.6,.1)); al=max(mix(vec3(gy),al,1.6),0.); al=pow(al,vec3(.86))+.025;
 if(face){ al=mix(al,al*.93,.5); }
 al=mix(al,plaster,ghost);
 vec3 nn=normalize(N); float s=shadow(W), nl=max(dot(nn,LD),0.);
 vec3 amb=mix(vec3(.56,.60,.66),vec3(.80,.84,.88),nn.y*.5+.5);
 float ao=mix(.55,1.,smoothstep(0.,.5,W.y));
 vec3 c=al*(amb*ao+vec3(1.,.96,.88)*.62*nl*s);
 if(face&&C.w>=0.&&M.z>.0){ // açılmış kart: gerçek kare
   vec2 uv=vec2(Q.x+.5,1.-Q.y); float cell=C.z; vec2 g=vec2(mod(cell,10.),floor(cell/10.));
   uv=clamp(uv,.004,.996); vec3 t=texture(sheets,vec3((g+uv)/10.,C.w)).rgb; float op=smoothstep(.10,.55,nn.z);
   c=mix(c,t*mix(.72,1.02,smoothstep(.3,1.,nn.z)),op); }
 float d=smoothstep(fogR.x,fogR.y,length(W-eye)); o=vec4(mix(c,bg,d),1.); }`;
const FD = `#version 300 es
precision highp float; flat in vec4 C; void main(){ if(C.x<0.) discard; }`;

const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[i + 4] * b[j * 4 + 1] + a[i + 8] * b[j * 4 + 2] + a[i + 12] * b[j * 4 + 3]; return o; };
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function look(e, t) { const z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export class Scene {
  constructor(canvas) {
    this.cv = canvas; const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 yok');
    this.bg = [0.827, 0.855, 0.867];
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = f => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (const n of ['vp', 'lvp', 'cols', 'sheets', 'sh', 'eye', 'bg', 'fogR']) u[n] = gl.getUniformLocation(p, n); return { p, u }; };
    this.main = prog(FS); this.depth = prog(FD);
    // birim kutu
    const v = []; for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const n = [0, 0, 0]; n[ax] = sg; const u = (ax + 1) % 3, w = (ax + 2) % 3; const q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; for (const [a, b] of sg > 0 ? q : q.map(z => [z[1], z[0]])) { const p = [0, 0, 0]; p[ax] = sg * .5; p[u] = a * .5; p[w] = b * .5; v.push(p[0], p[1] + .5, p[2], ...n); } }
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    this.inst = new Float32Array(STRIDE * 16000); this.ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
    const arr = (unit, w, h, d, f) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, h, d); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    this.colT = arr(0, MAXC, ROWS, SLOTS, gl.LINEAR); this.sheetT = arr(1, 3200, 1800, SHEETS, gl.LINEAR);
    this.SZ = 3072; const st = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, st); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.SZ, this.SZ);
    for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
    canvas.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 400));
    this.slots = new Map(); this.pan = 0; this.sheetL = []; this.pending = new Set(); this.onDirty = () => {}; this.resize();
  }

  resize() {
    const r = Math.min(devicePixelRatio || 1, 2), w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (this.cv.width !== Math.round(w * r) || this.cv.height !== Math.round(h * r)) { this.cv.width = Math.round(w * r); this.cv.height = Math.round(h * r); }
    const asp = w / h, tan = Math.tan(12 * Math.PI / 180), dist = Math.max(13, (L / 0.76) / (2 * tan * asp)) , el = 25 * Math.PI / 180;
    const tgt = [0, .15, -1.0 + this.pan]; this.eye = [0, tgt[1] + Math.sin(el) * dist, tgt[2] + Math.cos(el) * dist];
    // modeli ekranın ortasının biraz üstüne taşı
    const f = 1 / tan, n = 2, fr = 80, P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0.02, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]);
    this.view = look(this.eye, tgt); this.vp = mul(P, this.view); this.w = w; this.h = h; this.fog = [dist + 5, dist + 20];
    const q = this.pan, le = [-4.2, 8.6, 4.2 + q], lv = look(le, [0, 0, -1 + q]), X = 8.4, Y = 8.2, N = -8, F = 26;
    this.lvp = mul(new Float32Array([1 / X, 0, 0, 0, 0, 1 / Y, 0, 0, 0, 0, -2 / (F - N), 0, 0, 0, -(F + N) / (F - N), 1]), lv);
  }
  project(x, y, z) { const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 * this.w + .5 * this.w, .5 * this.h - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5 * this.h]; }
  // ekrandaki x'i z düzlemindeki dünya x'ine çevirir
  worldX(px, z, y = .3) { const a = this.project(-1, y, z)[0], b = this.project(1, y, z)[0]; return -1 + 2 * (px - a) / (b - a); }

  // renkleri bir dilime yükle (from..to kart aralığı)
  setCols(id, cards, rgba) {
    const gl = this.gl; let s = this.slots.get(id);
    if (!s) { if (this.slots.size >= SLOTS) { const [k, o] = [...this.slots].sort((a, b) => a[1].used - b[1].used)[0]; this.slots.delete(k); s = { i: o.i }; } else s = { i: this.slots.size }; this.slots.set(id, s); }
    s.used = performance.now(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.colT);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, s.i, cards, ROWS, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  }
  sheet(id, n) {
    const key = id + '_' + String(n + 1).padStart(3, '0'), hit = this.sheetL.find(s => s.key === key);
    if (hit) { hit.used = performance.now(); return hit.i; }
    if (!this.pending.has(key) && this.pending.size < 3) {
      this.pending.add(key);
      fetch('serit://app/data/' + key + '.jpg').then(r => r.ok ? r.blob() : null).then(b => b && createImageBitmap(b)).then(bm => {
        this.pending.delete(key); if (!bm) { this.sheetL.push({ key, i: -1, used: 1e15 }); return; }
        const live = this.sheetL.filter(s => s.i >= 0); let i = live.length;
        if (i >= SHEETS) { const o = live.sort((a, b) => a.used - b.used)[0]; i = o.i; this.sheetL.splice(this.sheetL.indexOf(o), 1); }
        const gl = this.gl; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sheetT); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, bm.width, bm.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, bm); bm.close();
        this.sheetL.push({ key, i, used: performance.now() }); this.onDirty();
      }).catch(() => this.pending.delete(key));
    }
    return -1;
  }

  // strips: [{ id, k, cards, step, height:Float32Array, ghost:Float32Array, meta, lens:{c,s}|null }]  k: odağa göre sıra
  draw(strips) {
    this.resize(); const I = this.inst; let q = 0; this.open = null;
    I.set([0, -.02, -14, 0, 90, .02, 80, 0, -1, 0, 0, -1], 0); q++;
    for (const st of strips) {
      const slot = this.slots.get(st.id), n = st.cards, d = L / n, z = zOf(st.k), sink = st.k < 0 ? Math.max(.42, 1 + st.k * .58) * clamp((st.k + this.pan / 1.25 + .5) / .5, 0, 1) : 1;
      if (sink <= 0 || st.k > 9 || q + n > 15990) continue; if (slot) slot.used = performance.now();
      const W0 = .82, lens = st.lens && st.lens.s > .002 ? st.lens : null, c = lens ? lens.c : 0, s = lens ? lens.s : 0;
      const xb = -L / 2 + (c + .5) * d, xc = clamp(xb, -L / 2 + 2.9, L / 2 - 2.9), R = 5.2, CH = 2.0, CW = CH * 16 / 9;
      // açılmış kartların yana kapladığı yer
      const spread = u => { const a = Math.abs(u); return a < .5 ? a * 2 * 1.28 : 1.28 + (1 - Math.exp(-(a - .5) * .62)) * 1.28; };
      for (let i = 0; i < n; i++) {
        let x = -L / 2 + (i + .5) * d, h = Math.max(.04, st.height[i]) * sink, rot = Math.PI / 2, w = W0, t = Math.min(.3, d * .8), zz = z, open = 0, cell = 0, layer = -1, g = st.ghost[i];
        if (s) {
          const u = i - c, a = Math.abs(u); open = s * (1 - ss(.35, R, a));
          if (a < n) {
            const side = Math.sign(u) || 1, S = side > 0 ? L / 2 - xc : xc + L / 2, um = Math.max(1, side > 0 ? n - 1 - c : c), D = spread(u), Dm = spread(um);
            const xx = xc + side * (D + Math.max(S - Dm, um * d * .35) * Math.max(0, a - .5) / um); x += (xx - x) * s;
          }
          if (open > .001) {
            const e = open; rot = (1 - Math.pow(e, 1.25)) * Math.PI / 2 * (u < 0 ? 1 : -1) ; if (u < 0) rot = rot; 
            h += (CH * (.62 + .38 * e) - h) * ss(0, .8, e); w = W0 + (CW * (.62 + .38 * e) - W0) * ss(0, .9, e); t = t + (.035 - t) * e; zz = z + e * 1.05; g *= 1 - ss(.1, .5, e);
            const th = Math.round(i * st.step / st.meta.thumbEvery), sh = Math.floor(th / 100); if (st.meta.ready) { cell = th % 100; layer = this.sheet(st.id, Math.min(sh, st.meta.sheets - 1)); }
            if (a <= .5) this.open = { x, z: zz, w, h, i };
          }
        }
        const o = q++ * STRIDE, back = Math.abs(Math.sin(rot)) * w * .5;
        I[o] = x; I[o + 1] = 0; I[o + 2] = zz - back; I[o + 3] = rot; I[o + 4] = w; I[o + 5] = h; I[o + 6] = t; I[o + 7] = slot ? g : 1; I[o + 8] = slot ? slot.i : 0; I[o + 9] = i; I[o + 10] = cell; I[o + 11] = layer;
      }
    }
    const gl = this.gl; gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, I, 0, q * STRIDE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.SZ, this.SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    gl.useProgram(this.depth.p); gl.uniformMatrix4fv(this.depth.u.vp, false, this.lvp); gl.uniformMatrix4fv(this.depth.u.lvp, false, this.lvp); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, q); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(...this.bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { p, u } = this.main; gl.useProgram(p); gl.uniformMatrix4fv(u.vp, false, this.vp); gl.uniformMatrix4fv(u.lvp, false, this.lvp); gl.uniform1i(u.cols, 0); gl.uniform1i(u.sheets, 1); gl.uniform1i(u.sh, 2);
    gl.uniform3fv(u.eye, this.eye); gl.uniform3fv(u.bg, this.bg); gl.uniform2fv(u.fogR, this.fog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.colT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sheetT);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, q);
  }
}
