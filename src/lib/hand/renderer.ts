import type { Landmark, SignPose } from '@/lib/signs/types';
import { REST, buildSkin, solve, sub, unit, type V3 } from './rig';

// One shared WebGL context draws every hand in the app and copies the result
// into ordinary 2D canvases, so a page can show dozens of hands without hitting
// the browser's context limit. The hand is a sculpted mesh (hand-mesh.json) bent
// to the 21 tracked joints. Three passes: depth from the light (cast shadows),
// depth from the viewer (soft shade where parts touch), then colour.

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in uvec4 aBone; layout(location=3) in vec4 aW;
uniform mat4 uB[16]; uniform mat4 uCam; uniform mat4 uSun; uniform highp int uPass;
out vec3 vN, vR, vRN; out vec4 vS; out vec3 vP;
out float vFinger[5];
void main(){
  mat4 m=uB[aBone.x]*aW.x+uB[aBone.y]*aW.y+uB[aBone.z]*aW.z+uB[aBone.w]*aW.w;
  for(int i=0;i<5;i++) vFinger[i]=0.;
  for(int i=0;i<4;i++){ int b=int(aBone[i]); if(b>0) vFinger[(b-1)/3]+=aW[i]; }
  // The sculpt's fingers are slim; fill them out a little.
  float f=vFinger[1]+vFinger[2]+vFinger[3]+vFinger[4];
  vec4 p=m*vec4(aPos+aNor*.028*smoothstep(.3,1.,f),1.);
  vN=mat3(m)*aNor; vR=aPos; vRN=aNor; vS=uSun*p; vec4 c=uCam*p; vP=c.xyz;
  gl_Position=uPass==1?vS:c;
}`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN, vR, vRN; in vec4 vS; in vec3 vP; in float vFinger[5];
uniform sampler2DShadow uShadow; uniform sampler2D uDepth;
uniform highp int uPass; uniform vec3 uSkin, uL; uniform float uTint[5]; uniform mat3 uCamR;
uniform vec2 uSpan;   // half width/height in world units
uniform vec2 uUvMax;  // part of the depth texture in use
uniform vec3 uTip[5]; uniform vec3 uTipAx[5]; uniform vec3 uTipUp[5]; // nails, in the resting hand
uniform vec3 uFold[10]; uniform vec3 uFoldAx[10];
out vec4 o;
float hash(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  if(uPass<2){ o=vec4(1); return; }
  vec3 n=normalize(uCamR*vN);
  // Shade where parts of the hand are close together.
  vec2 uv=vP.xy*.5+.5; float z=vP.z*8., occ=0., spin=hash(gl_FragCoord.xy)*6.283;
  const int N=22;
  for(int i=0;i<N;i++){
    float k=(float(i)+.5)/float(N), a=spin+float(i)*2.39996; float r=.62*k*k+.03;
    vec2 d=vec2(cos(a),sin(a))*r; vec2 q=uv+d/uSpan*.5;
    float zz=(texture(uDepth,q*uUvMax).r*2.-1.)*8.;
    vec3 v=vec3(d,z-zz); float l=dot(v,v);
    occ+=max(0.,dot(n,v)-.02)/(l+.012)*sqrt(l)*(1.-smoothstep(.25,.9,l));
  }
  float ao=clamp(1.-occ/float(N)*1.75,0.,1.);
  // Cast shadow.
  float sh=0.; vec3 s=vS.xyz*.5+.5; s.z-=.0022;
  for(int i=0;i<12;i++){ float a=spin+float(i)*2.39996; vec2 d=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/12.)*.0075; sh+=texture(uShadow,vec3(s.xy+d,s.z)); }
  sh/=12.;
  // The arm runs on past the shadow map; there it is simply lit.
  vec3 past=abs(vS.xyz); sh=mix(sh,1.,smoothstep(.9,.98,max(past.x,max(past.y,past.z))));
  float ndl=dot(n,uL);
  // Skin: palms are paler and pinker, light bleeds red at the shadow edge.
  float palmSide=smoothstep(-.35,.45,normalize(vRN).z);
  vec3 c=mix(uSkin*vec3(.90,.86,.84),uSkin*vec3(1.12,1.06,1.05),palmSide);
  float tips=0.; for(int i=0;i<5;i++) tips=max(tips,1.-smoothstep(.0,.55,length(vR-uTip[i])));
  c*=mix(vec3(1),vec3(1.06,.93,.92),tips*.8);
  float line=0.;
  for(int i=0;i<10;i++){ float t=dot(vR-uFold[i],uFoldAx[i]); // two faint folds at each joint
    float k=1.-smoothstep(0.,.045,min(abs(t-.028),abs(t+.028))); line=max(line,k*palmSide*smoothstep(.45,.9,vFinger[i/2])*step(length(vR-uFold[i]),.5)*.13); }
  float nail=0.;
  for(int i=0;i<5;i++){
    vec3 d=vR-uTip[i]; vec3 sd=cross(uTipAx[i],uTipUp[i]); if(dot(d,uTipUp[i])<0.) continue;
    vec2 g=vec2(dot(d,uTipAx[i])+.04,dot(d,sd)); float w=i==0?.165:i==4?.105:.13;
    vec2 e=abs(g)-vec2(.17,w)+.085; float nd=length(max(e,0.))+min(max(e.x,e.y),0.)-.085;
    float on=smoothstep(.15,.4,dot(normalize(vRN),uTipUp[i]));
    nail=max(nail,(1.-smoothstep(-.012,.012,nd))*on); line=max(line,(1.-smoothstep(.0,.022,abs(nd)))*on*.16);
  }
  c=mix(c,vec3(.95,.74,.66),nail*.6*smoothstep(.25,.7,ao));
  float tint=0.; for(int i=0;i<5;i++) tint+=uTint[i]*smoothstep(.35,.75,vFinger[i]);
  c=mix(c,vec3(.95,.38,.15),tint*.8);
  vec3 wrap=clamp((vec3(ndl)+vec3(.34,.16,.10))/(1.+vec3(.34,.16,.10)),0.,1.);
  vec3 key=wrap*mix(vec3(.22,.10,.08),vec3(1),sh);
  float sky=n.y*.25+n.z*.35+.55;
  vec3 aoc=pow(vec3(ao),vec3(.85,1.15,1.25));
  vec3 col=c*(key*vec3(1.02,.98,.92)*mix(vec3(1),aoc,.45)+sky*vec3(.40,.40,.43)*aoc);
  vec3 h=normalize(uL+vec3(0,0,1)); float sp=pow(max(dot(n,h),0.),mix(18.,60.,nail));
  col+=vec3(1.,.95,.9)*sp*mix(.07,.22,nail)*sh*ao;
  col+=c*pow(1.-max(n.z,0.),3.)*.20*ao;
  col*=1.-line;
  o=vec4(pow(clamp(col,0.,1.),vec3(.90)),1.);
}`;

interface GL {
  gl: WebGL2RenderingContext; canvas: HTMLCanvasElement; u: Record<string, WebGLUniformLocation | null>;
  count: number; sun: WebGLFramebuffer; view: WebGLFramebuffer; sunTex: WebGLTexture; viewTex: WebGLTexture; vw: number; vh: number;
}
let shared: GL | null | undefined;
const SUN = 1024;

/** Where the nails and finger creases sit on the resting hand. */
function details() {
  const tip: number[] = [], ax: number[] = [], up: number[] = [], fold: number[] = [], foldAx: number[] = [];
  for (let f = 0; f < 5; f++) {
    const a = unit(sub(REST[4 + f * 4], REST[3 + f * 4]));
    tip.push(...REST[4 + f * 4]); ax.push(...a);
    // The back of a finger is away from the palm; the thumb's nail faces out sideways.
    const b: V3 = f === 0 ? [0.62, -0.1, -0.6] : [0, 0, -1];
    const k = b[0] * a[0] + b[1] * a[1] + b[2] * a[2];
    up.push(...unit([b[0] - a[0] * k, b[1] - a[1] * k, b[2] - a[2] * k]));
    for (const s of [2, 3]) {
      const i = 1 + f * 4 + (s - 1);
      fold.push(...REST[i]); foldAx.push(...unit(sub(REST[i + 1], REST[i - 1])));
    }
  }
  return { tip, ax, up, fold, foldAx };
}

function init(): GL | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('[SignBridge] hand shader:', gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('[SignBridge] hand link:', gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);

  const skin = buildSkin(), nor = new Float32Array(skin.pos.length);
  for (let t = 0; t < skin.tri.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => skin.tri[t + k] * 3), p = skin.pos;
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], X = p[c] - p[a], Y = p[c + 1] - p[a + 1], Z = p[c + 2] - p[a + 2];
    const nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X;
    for (const i of [a, b, c]) { nor[i] += nx; nor[i + 1] += ny; nor[i + 2] += nz; }
  }
  for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  gl.bindVertexArray(gl.createVertexArray());
  const buf = (data: ArrayBufferView<ArrayBuffer>, target: number = gl.ARRAY_BUFFER) => { gl.bindBuffer(target, gl.createBuffer()); gl.bufferData(target, data, gl.STATIC_DRAW); };
  buf(skin.pos as Float32Array<ArrayBuffer>); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  buf(nor); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  buf(skin.bone as Uint8Array<ArrayBuffer>); gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 0, 0);
  buf(skin.weight as Float32Array<ArrayBuffer>); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
  buf(skin.tri as Uint16Array<ArrayBuffer>, gl.ELEMENT_ARRAY_BUFFER);

  const u = Object.fromEntries(['uB', 'uCam', 'uCamR', 'uSun', 'uPass', 'uShadow', 'uDepth', 'uSkin', 'uL', 'uTint', 'uSpan', 'uUvMax', 'uTip', 'uTipAx', 'uTipUp', 'uFold', 'uFoldAx'].map(n => [n, gl.getUniformLocation(prog, n)]));
  const d = details();
  gl.uniform3fv(u.uTip, d.tip); gl.uniform3fv(u.uTipAx, d.ax); gl.uniform3fv(u.uTipUp, d.up); gl.uniform3fv(u.uFold, d.fold); gl.uniform3fv(u.uFoldAx, d.foldAx);
  gl.uniform1i(u.uShadow, 0); gl.uniform1i(u.uDepth, 1);
  const target = (unitNo: number, compare: boolean) => {
    const tex = gl.createTexture()!, fb = gl.createFramebuffer()!;
    gl.activeTexture(gl.TEXTURE0 + unitNo);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, compare ? SUN : 4, compare ? SUN : 4, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    const f = compare ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (compare) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    return { tex, fb };
  };
  const sun = target(0, true), view = target(1, false);
  gl.enable(gl.DEPTH_TEST);
  // A lost context is rebuilt on the next draw.
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); shared = undefined; });
  return { gl, canvas, u, count: skin.tri.length, sun: sun.fb, view: view.fb, sunTex: sun.tex, viewTex: view.tex, vw: 4, vh: 4 };
}

export interface HandFrame { cx: number; cy: number; r: number }

// The sculpt is a right hand. A left hand is solved as its mirror image, then flipped back.
const mirror = (l: Landmark[]) => l.map(([x, y, z]) => [-x, y, z] as Landmark);

/** View window that keeps every pose of a sign in shot. `others` are left hands. */
export function frameFor(poses: Landmark[][], others: Landmark[][] = []): HandFrame {
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  const joints = [...poses.flatMap(p => solve(p).joints), ...others.flatMap(p => mirror(solve(mirror(p)).joints))];
  for (const [x, y] of joints) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const r = Math.max((x1 - x0) / 2, (y1 - y0) / 2) + 0.7;
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r: Math.max(r, 2.6) };
}

export const framePoses = (poses: SignPose[]) => frameFor(poses.map(p => p.landmarks), poses.flatMap(p => (p.secondHandLandmarks ? [p.secondHandLandmarks] : [])));

export interface DrawOptions { yaw?: number; pitch?: number; frame?: HandFrame; /** Fingers to mark, thumb first. Five more mark the second hand. */ tint?: number[]; skin?: V3; /** Show the other hand. */ flip?: boolean; /** A left hand drawn with it, for two-handed signs. */ second?: Landmark[] }

const SKIN: V3 = [0.80, 0.53, 0.39];
const LIGHT = unit([-0.45, 0.62, 0.72]);
const DEPTH = 8; // the view reaches this far in front of and behind the hand
const bones = new Float32Array(256), bones2 = new Float32Array(256);

/** Draw a hand into a 2D canvas. Returns false when WebGL2 is unavailable. */
export function drawHand(target: HTMLCanvasElement, landmarks: Landmark[], opts: DrawOptions = {}): boolean {
  if (landmarks.length < 21 || !target.width || !target.height) return true;
  if (shared === undefined) shared = init();
  if (!shared) return false;
  const { gl, canvas, u } = shared;
  const { yaw = 0, pitch = 0, tint = [], skin = SKIN, flip = false, second } = opts;
  const frame = opts.frame ?? frameFor([landmarks], second ? [second] : []);
  const w = target.width, h = target.height;
  if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
  if (shared.vw < w || shared.vh < h) {
    shared.vw = Math.max(shared.vw, w); shared.vh = Math.max(shared.vh, h);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, shared.vw, shared.vh, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  }
  solve(landmarks, bones);
  if (second) {
    solve(mirror(second), bones2);
    for (let i = 0; i < 256; i += 4) bones2[i] = -bones2[i];
  }

  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), m = flip ? -1 : 1;
  const R = [[cy * m, 0, sy], [sp * sy * m, cp, -sp * cy], [-cp * sy * m, sp, cp * cy]]; // turn, rows
  const aspect = w / h, sx = aspect >= 1 ? frame.r * aspect : frame.r, syy = aspect >= 1 ? frame.r : frame.r / aspect;
  const mat = (rows: number[][], scale: number[]) => {
    const c = [frame.cx, frame.cy, 0], o = new Float32Array(16);
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 3; k++) o[k * 4 + r] = rows[r][k] * scale[r];
      o[12 + r] = -(rows[r][0] * c[0] + rows[r][1] * c[1] + rows[r][2] * c[2]) * scale[r];
    }
    o[15] = 1;
    return o;
  };
  // Light axes, fixed to the viewer and so turned with the hand.
  const lx = unit([LIGHT[2], 0, -LIGHT[0]]), ly: V3 = [LIGHT[1] * lx[2], LIGHT[2] * lx[0] - LIGHT[0] * lx[2], -LIGHT[1] * lx[0]];
  const toLight = [lx, ly, LIGHT].map(a => [0, 1, 2].map(k => a[0] * R[0][k] + a[1] * R[1][k] + a[2] * R[2][k]));

  const sunSpan = Math.max(4.6, second ? frame.r * 1.35 : 0);
  gl.uniformMatrix4fv(u.uCam, false, mat(R, [1 / sx, 1 / syy, -1 / DEPTH]));
  gl.uniformMatrix4fv(u.uSun, false, mat(toLight, [1 / sunSpan, 1 / sunSpan, -1 / DEPTH]));
  gl.uniformMatrix3fv(u.uCamR, false, [0, 1, 2].flatMap(k => [R[0][k], R[1][k], R[2][k]]));
  gl.uniform3fv(u.uL, LIGHT);
  gl.uniform3fv(u.uSkin, skin);
  gl.uniform2f(u.uSpan, sx, syy);
  gl.uniform2f(u.uUvMax, w / shared.vw, h / shared.vh);
  const fingers = [0, 1, 2, 3, 4].map(i => tint[i] ?? 0), fingers2 = [5, 6, 7, 8, 9].map(i => tint[i] ?? 0);

  const pass = (id: number, fb: WebGLFramebuffer | null, pw: number, ph: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, pw, ph);
    // A texture can't be read while it is being drawn to.
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, id === 1 ? null : shared!.sunTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, id === 0 ? null : shared!.viewTex);
    gl.uniform1i(u.uPass, id);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const b of second ? [bones2, bones] : [bones]) {
      gl.uniformMatrix4fv(u.uB, false, b);
      gl.uniform1fv(u.uTint, b === bones ? fingers : fingers2);
      gl.drawElements(gl.TRIANGLES, shared!.count, gl.UNSIGNED_SHORT, 0);
    }
  };
  pass(1, shared.sun, SUN, SUN);
  pass(0, shared.view, w, h);
  pass(2, null, w, h);

  const ctx = target.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  // GL's origin is bottom-left, so the drawn region sits at the bottom of the shared canvas.
  ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  return true;
}
