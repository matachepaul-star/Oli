import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { BEND, NOISE, PARS } from './vfx/glsl.ts';

const SPARKS = 46, STARS = 4, damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Frame along the beam: s in metres from the palms, `sd` across the view, `up` towards it. */
const AXIS = /* glsl */`uniform vec3 uA,uB; uniform float t,a,uHit;
  vec3 ax,sd,up; float len; void frame(){ ax=uB-uA; len=length(ax); ax/=max(len,1e-4); vec3 c=cameraPosition-uA; sd=normalize(cross(c-ax*dot(c,ax),ax)); up=cross(ax,sd); }`;

/**
 * The Raza. Four draw calls: the ribbon (all beam layers in one cross-section profile), travelling spiral rings,
 * light spilled on the road, and one instanced batch with the palm flares, the impact star and its sparks.
 * The camera looks almost straight down the beam, so nothing here relies on fresnel: the profile is computed
 * across the beam's own cross-section.
 */
export class Beam {
  private root = new THREE.Group(); private light = new THREE.PointLight('#ff9ee0', 0, 18, 1.5); private warm = 4; private last = 0;
  private A = new THREE.Vector3(); private B = new THREE.Vector3(0, 0, -1); private L = new THREE.Vector3(-0.7, 1, -0.9); private R = new THREE.Vector3(0.7, 1, -0.9);
  private len = 0; private aimX = 0; private aimY = 1; private fists: (THREE.Object3D | null)[] | null = null; private given = false; private tmp = new THREE.Vector3();
  private u = { t: { value: 0 }, a: { value: 0 }, uA: { value: this.A }, uB: { value: this.B }, uL: { value: this.L }, uR: { value: this.R }, uHit: { value: 0 }, uCh: { value: 0 }, uPow: { value: 0 }, uBig: { value: 1 } };
  constructor(private scene: THREE.Scene) {
    const mat = (vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; this.root.add(o); return o; };
    const strip = (n: number) => { const p: number[] = [], ix: number[] = []; for (let i = 0; i <= n; i++) { p.push(-1, i / n, 0, 1, i / n, 0); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };

    // light on the road plates: broad turquoise wash plus a hot streak under the core
    add(strip(48), mat(`${PARS} ${AXIS} varying vec2 vP; varying float vS;
      void main(){ frame(); float s=position.y*position.y*(len+1.5)-1.5; vS=s; vP=position.xy; vec3 p=vec3(uA.x+ax.x*s+position.x*4.2,.045,uA.z+ax.z*s); vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`,
    `${NOISE} uniform float t,a; varying vec2 vP; varying float vS;
      void main(){ float x=abs(vP.x); float g=exp(-x*x*7.)-.001, core=exp(-x*x*60.); float n=vn(vec2(vP.x*22.,vS*.35+t*30.)); float e=smoothstep(-1.5,1.,vS)*(1.-smoothstep(.75,1.,vP.y))*a*(1.-smoothstep(.8,1.,x));
        vec3 c=vec3(.6,.2,.5)*g*(.42+.28*n)+vec3(1.,.75,.95)*core*.35; gl_FragColor=vec4(c*e,g*.16*e); }`), 4);

    // the beam itself
    add(strip(64), mat(`${PARS} ${AXIS} varying vec2 vP; varying float vS,vW,vL;
      void main(){ frame(); float s=position.y*position.y*len; vS=s; vL=len; float w=1.02+.75*exp(-s*.55); vW=w; vP=position.xy; vec3 p=uA+ax*s+sd*position.x*w; vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`,
    `${NOISE} uniform float t,a,uHit,uPow; varying vec2 vP; varying float vS,vW,vL; vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
      void main(){ float x=abs(vP.x)*vW/1.02, m=vP.x*vW;
        float n=vn(vec2(m*3.2,vS*.32-t*26.)), n2=vn(vec2(m*8.+7.,vS*.9-t*44.));
        float cw=.40+.05*sin(vS*1.1-t*60.)+uPow*.35;
        float core=1.-smoothstep(cw-.16,cw,x+(n-.5)*.14);
        float body=1.-smoothstep(cw,.86,x+(n2-.5)*.16);
        float sheath=1.-smoothstep(.62,1.02,x), q=(x-.8)/.045, rim=exp(-q*q);
        float streak=smoothstep(.45,.95,n)*body, tip=1.-(1.-uHit)*smoothstep(vL-9.,vL,vS), start=smoothstep(0.,.7,vS);
        vec3 teal=vec3(.2,.05,.22), tq=mix(hue(fract(vP.x*.5+.5+vS*.015-t*.5)),vec3(1.),.18)*.9, c=mix(teal,tq,body); float al=max(sheath*.42,body*.9);
        c=mix(c,tq*1.3+.1,streak*.65); c=mix(c,vec3(1.62,1.55,1.6),core); al=max(al,core);
        vec3 o=c*al+tq*rim*(.35+.5*n); float k=tip*start*a; gl_FragColor=vec4(o*k,min(al+rim*.3,1.)*k); }`), 7);

    // spiral rings: two strands wound round the beam, running outwards
    const helix = strip(260);
    add(helix, mat(`${PARS} ${AXIS} varying vec2 vP; varying float vF,vK;
      void main(){ frame(); float k=position.y, L=min(len,30.), s=k*L; float an=s*2.1-t*34.; float r=1.0+.42*exp(-s*.4)+.05*sin(s*3.);
        vec3 rd=sd*cos(an)+up*sin(an); float pulse=.35+.65*pow(.5+.5*sin(an*.5+.6),2.); vF=sin(an); vK=(1.-k*k)*smoothstep(0.,.9,s)*pulse*step(s,len-.4); vP=position.xy;
        vec3 p=uA+ax*(s+position.x*(.08+.14*pulse))+rd*r+(up*.09+sd*.05)*position.x*(.5+pulse); vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`,
    `uniform float a; varying vec2 vP; varying float vF,vK; vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); } void main(){ float w=max(0.,1.-vP.x*vP.x), top=smoothstep(-.55,.25,vF); float g=w*vK*mix(.12,1.,top)*a; vec3 c=mix(mix(hue(fract(vP.y*5.)),vec3(1.),.2),vec3(1.5,1.4,1.5),w*w*.75); gl_FragColor=vec4(c*g*1.3,g*.6); }`), 8);

    // flares (first instances) and sparks: at the impact while firing, streaming into the palms while charging
    const g = new THREE.InstancedBufferGeometry(), h = new Float32Array((SPARKS + STARS) * 4); for (let i = 0; i < h.length; i += 4) { h[i] = i / 4; h[i + 1] = Math.random(); h[i + 2] = Math.random(); h[i + 3] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('h', new THREE.InstancedBufferAttribute(h, 4)); g.instanceCount = SPARKS + STARS;
    add(g, mat(`${PARS} ${AXIS} attribute vec4 h; uniform vec3 uL,uR; uniform float uCh,uPow,uBig; varying vec2 vP; varying vec4 vC; varying float vS;
      void main(){ frame(); vP=position.xy; vec2 c=position.xy; vec4 mvPosition; vS=h.y; float fl=.9+.1*sin(t*73.+h.x*2.);
        if(h.x<3.5){ vec3 p; float s; float pull=.25; vC=vec4(1.,.45,.85,1.); float palm=(uCh*uCh*.75+a*.95+uPow*.5)*fl;
          if(h.x<.5){ p=uL; s=.56*palm; } else if(h.x<1.5){ p=uR; s=.56*palm; } else if(h.x<2.5){ p=uA+ax*.25; s=(a*1.15+uCh*(1.-a)*.55+uPow*.9)*fl; pull=0.; }
          else { p=uB; s=mix(1.1,2.5*uBig,uHit)*a*fl; pull=.9*uBig; vC=mix(vec4(1.,.45,.85,1.),vec4(1.,.75,.15,1.),uHit); vS=.99; }
          mvPosition=viewMatrix*vec4(p,1.); ${BEND} mvPosition.xyz-=normalize(mvPosition.xyz)*pull; mvPosition.xy+=c*s; if(s<.01){ gl_Position=vec4(2.,2.,2.,1.); return; }
        } else { float rate=mix(3.2,2.,h.w), q=t*rate+h.y*9., f=fract(q), id=floor(q), an=6.283*fract(h.z+id*.618), el=fract(h.w*7.+id*.37); vec3 p,v; float s,l;
          bool palm=h.x<17.5;
          if(palm){ // energy drawn into the palms
            f=fract(uCh*1.6+h.y); vec3 d=vec3(cos(an),sin(an)*.9,mix(-.9,.5,el)); p=mix(uL,uR,step(.5,h.w))+d*(1.-f)*1.7; v=d; s=.055*f; l=.3*(1.-f)+.05; s*=(1.-step(.999,uCh))*step(.02,uCh); vC=vec4(.75,.55,1.,1.); }
          else { float gold=step(.36,h.y); f=min(f,.999); vec3 d=normalize(vec3(cos(an),sin(an)+.25,.15+el*.9)); float R=(1.-(1.-f)*(1.-f))*mix(2.2,5.,h.w)*uBig; p=uB+d*R-vec3(0.,f*f*1.6*uBig,0.); v=d-vec3(0.,f*.7,0.); s=.055*uBig*(1.-f)*a*uHit; l=.55*uBig*(1.-f)+.1; vC=mix(vec4(.45,.9,1.,1.),vec4(1.,.6,.9,1.),gold); }
          if(s<.001){ gl_Position=vec4(2.,2.,2.,1.); return; } vS=2.;
          mvPosition=viewMatrix*vec4(p,1.); ${BEND} vec3 vv=normalize((viewMatrix*vec4(v,0.)).xyz); mvPosition.xyz-=normalize(mvPosition.xyz)*(palm?.2:.9*uBig); mvPosition.xyz+=normalize(cross(vv,-mvPosition.xyz)+1e-5)*c.x*s+vv*c.y*l; }
        gl_Position=projectionMatrix*mvPosition; }`,
    `${NOISE} uniform float t; varying vec2 vP; varying vec4 vC; varying float vS;
      void main(){ float r=length(vP); if(vS>1.5){ float w=max(0.,1.-abs(vP.x)), l=1.-abs(vP.y), g=w*w*smoothstep(0.,.6,l); gl_FragColor=vec4(mix(vC.rgb,vec3(1.5),smoothstep(.5,1.,g))*g*1.8,g*.4); return; }
        float th=atan(vP.y,vP.x)*3.8197, id=floor(th), k=fract(th)-.5, j=floor(t*24.); // 24 rays, re-dealt 24 times a second
        float ln=.42+.58*vh(vec2(id+vS*31.,j)); float ray=max(0.,1.-abs(k)*2.3)*max(0.,1.-r/ln); float glow=exp(-r*r*9.)*(1.-smoothstep(.75,1.,r)), hot=exp(-r*r*42.);
        vec3 c=vC.rgb*(glow*.9+ray*1.5)+vec3(1.5)*(hot*1.1+ray*ray*.8); gl_FragColor=vec4(c,min(1.,glow*.45+ray*.5+hot)); }`), 13);
    scene.add(this.root, this.light); // the light stays outside root: toggling a light's visibility recompiles every material
  }
  /** Optional: exact world positions of the palms. Without it the hero's `fistL` / `fistR` nodes are used. */
  setPalms(l: THREE.Vector3, r: THREE.Vector3) { this.L.copy(l); this.R.copy(r); this.given = true; }

  update(sim: Sim, time: number, on: boolean) {
    const dt = Math.min(0.05, Math.max(0, time - this.last)); this.last = time;
    const u = sim.ultraT, end = T.ultraCharge + T.ultraBeam, live = on && u < end + 0.14;
    this.root.visible = live || this.warm-- > 0; if (this.warm < 0) this.warm = 0;
    if (!live) { this.light.intensity = 0; this.u.a.value = this.u.uCh.value = this.u.uPow.value = 0; this.len = 0; return; }
    const y = sim.y + 1.02, k = u - T.ultraCharge, firing = k > 0, fade = Math.min(1, Math.max(0, end + 0.14 - u) / 0.18);
    if (!this.given) {
      // Oli fires from the tip of her horn; a hero with fists fires from between them
      this.fists ??= ((h) => h ? [h, h] : [this.scene.getObjectByName('fistL') ?? null, this.scene.getObjectByName('fistR') ?? null])(this.scene.getObjectByName('hornTip'));
      for (let i = 0; i < 2; i++) { const o = this.fists[i], v = i ? this.R : this.L; if (o) o.getWorldPosition(v); else v.set(sim.x + (i ? 0.7 : -0.7), y, -0.8); v.z -= 0.12; }
    }
    this.A.copy(this.L).add(this.R).multiplyScalar(0.5); this.A.x += (sim.x - this.A.x) * 0.5; this.A.y = Math.max(this.A.y, 0.6); this.A.z -= 0.25;

    // where it ends: a Colossus it is still burning, else the Queen's chest, else as far as it reaches
    let stop = Infinity; for (const e of sim.entities) if (e.kind === 'brute' && e.burn > 0 && e.state !== 'dead') { const rel = e.d - sim.dist; if (rel > 0 && rel < stop) stop = rel; }
    const boss = sim.boss && sim.boss.state !== 'in' ? sim.boss : null, brute = stop < Infinity, far = firing ? Math.min(T.ultraRange, k * T.ultraSpeed) : 0.01;
    if (boss && !brute) { this.aimX = boss.x; this.aimY = 6.4; stop = boss.rel - 1.2; }
    const toBoss = !!boss && !brute, hit = firing && far >= stop - 1; const goal = Math.min(far, Math.max(1.2, stop - (brute ? 1.2 : 0) + this.A.z));
    this.len = goal < this.len ? goal : Math.min(goal, this.len + T.ultraSpeed * 1.2 * Math.max(dt, 1 / 120));
    this.tmp.set(toBoss ? this.aimX - this.A.x : (sim.x - this.A.x), toBoss ? this.aimY - this.A.y : brute ? 0.25 : 0, toBoss || brute ? -Math.max(2, stop) : -T.ultraRange).normalize();
    this.B.copy(this.A).addScaledVector(this.tmp, Math.max(0.01, this.len));

    const v = this.u; v.t.value = time % 600; v.a.value = firing ? fade : 0; v.uCh.value = firing ? 1 : Math.min(0.99, u / T.ultraCharge); v.uPow.value = firing ? Math.exp(-k * 13) : 0;
    v.uHit.value = hit ? 1 : damp(v.uHit.value, 0, 24, dt); v.uBig.value = toBoss ? 1.7 : 1;
    if (!firing) v.uHit.value = 0; else if (fade < 1) v.uCh.value = 1;
    this.light.intensity = (firing ? 13 + 9 * v.uPow.value : v.uCh.value * 9) * fade; this.light.position.set(sim.x, y + 0.7, -2.6);
  }
}
