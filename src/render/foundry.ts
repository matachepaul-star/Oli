import * as THREE from 'three';
import { BEND_APPLY, BEND_PARS } from './bend.ts';

/** What only the Foundry has around its road: the lake of molten metal, the great forge at the end of it, smoke, sparks and the glow round the fires. */
type Uniforms = Record<string, THREE.IUniform>;
/** Points on the modules, in their own space: [kind, x, y, z, size]. */
export const FIRES: Record<string, [Source['kind'], number, number, number, number][]> = {
  stack: [['smoke', -0.9, 16.6, 0, 1.5], ['smoke', 2.75, 12.5, -0.9, 0.9]],
  furnace: [['smoke', 0, 13.3, 0, 1.7], ['halo', 0, 4.4, 4.9, 11]], furnace_x: [['smoke', 0, 13.3, 0, 1.7], ['halo', 0, 4.4, 4.9, 9]],
  ladle: [['halo', 0, 6.7, 5.2, 5], ['sparks', 0, 6.2, 6.4, 0.45], ['sparks', 0, -7.3, 6.6, 1.5], ['halo', 0, -7.0, 6.6, 7]],
  forge_hall: [['halo', -3.5, 2.2, -2.6, 8], ['halo', 3.5, 3.6, 0.2, 4]], brazier: [['halo', 0, 1.35, 0, 1.9]], mold_rack: [['sparks', -3, 0.95, 0.15, 0.4], ['halo', -3, 1.1, 0.3, 3]],
};

/** The lake of fire: slabs of dark crust drifting over molten metal. Bright only in the cracks, so the road stays the brightest thing you must read. It rises out of the mist as `lava` goes to 1. */
function makeLake(sky: Record<string, THREE.IUniform>): THREE.Mesh {
  const p: number[] = [], ix: number[] = [], rings = 44, segs = 96;
  for (let i = 0; i <= rings; i++) { const r = 3 * (330 / 3) ** (i / rings); for (let j = 0; j < segs; j++) { const a = (j + (i % 2) / 2) / segs * Math.PI * 2; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const k = (j + 1) % segs, o = i * segs, q = o + segs; if (i % 2) ix.push(o + j, q + j, q + k, o + j, q + k, o + k); else ix.push(o + j, q + j, o + k, o + k, q + j, q + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: sky, fog: false,
    vertexShader: `${BEND_PARS} varying vec3 vW; uniform float lava; void main(){ vec3 w=position+vec3(cameraPosition.x,mix(-15.,-7.6,smoothstep(0.,1.,lava)),cameraPosition.z); vW=w; vec4 mvPosition=viewMatrix*vec4(w,1.); ${BEND_APPLY} gl_Position=projectionMatrix*mvPosition; }`,
    fragmentShader: /* glsl */`varying vec3 vW; uniform sampler2D noise; uniform float time,scroll,fogFar; uniform vec3 uHaze; uniform vec4 uGlow;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
      // distance to the nearest gap between two slabs, and the number of the slab
      vec3 plates(vec2 x){ vec2 n=floor(x),f=x-n,mg,mr; float md=8.; vec2 id=vec2(0.);
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),o=h2(n+g); o=.5+.42*sin(time*.10+6.2831*o); vec2 r=g+o-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;id=n+g;} }
        md=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=mg+vec2(i,j),o=h2(n+g); o=.5+.42*sin(time*.10+6.2831*o); vec2 r=g+o-f; if(dot(mr-r,mr-r)>.0001) md=min(md,dot(.5*(mr+r),normalize(r-mr))); }
        return vec3(md,h2(id+3.)); }
      void main(){ vec2 v=vW.xz-cameraPosition.xz; float d=length(v); vec2 p=vec2(vW.x,vW.z-scroll);
        vec2 w=vec2(texture2D(noise,p*.012+time*.0012).r,texture2D(noise,p.yx*.012-time*.0010).r)-.5; vec2 q=p*vec2(.150,.105)+w*2.1;
        vec3 c=plates(q); float n=texture2D(noise,p*.050+c.yz).g, fine=texture2D(noise,p*.16+c.zy*3.).g, big=texture2D(noise,p*.0062+time*.0006).r;
        float open=smoothstep(.50,.74,big);                              // where the crust has torn wide open
        float edge=c.x+(fine-.6)*.10, width=mix(.03,.13,open);
        float hot=1.-smoothstep(width*.25,width,edge), halo=exp(-max(edge,0.)*mix(13.,6.,open));
        float flow=texture2D(noise,q*.35+vec2(time*.012,-time*.02)).g;
        vec3 crust=mix(vec3(.020,.016,.040),vec3(.080,.062,.140),smoothstep(.35,.9,n))*(.72+.6*c.y); crust+=vec3(.06,.05,.10)*smoothstep(.70,.95,fine)*.7;
        vec3 melt=mix(vec3(.72,.22,1.05),vec3(.50,1.15,1.35),smoothstep(.42,.86,flow)); melt=mix(melt,vec3(1.55,.8,1.45),smoothstep(.74,.95,flow)*open); // the lake of the Crystal Cave: magic, not metal
        float throb=.86+.14*sin(time*1.1+c.y*20.);
        vec3 col=mix(crust,melt*throb,hot)+vec3(.55,.2,.85)*halo*.36*throb*(1.-hot);
        float far=smoothstep(45.,170.,d); col=mix(col,mix(vec3(.08,.05,.16),vec3(.45,.28,.85),.22+.5*open),far*.75);  // cracks melt together in the distance
        float az=pow(max(dot(v/d,vec2(.1676,-.9859)),0.),9.); vec3 hz=mix(uHaze,uGlow.rgb,az*uGlow.w);
        gl_FragColor=vec4(mix(col,hz,smoothstep(50.,fogFar,d)*.92),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 48; return m;
}

/** Smoke over chimneys, sparks where metal falls, halos round the fires. Sources are points on the road's scenery; only the nearest ones are drawn. */
export interface Source { x: number; y: number; /** Distance along the road. */ d: number; kind: 'smoke' | 'sparks' | 'halo'; size: number }
const PUFFS = 9, SPARKS = 16;
const HAZE = 'uniform vec3 uHaze; uniform float fogFar,lava;';

class Air {
  root = new THREE.Group(); private sources: Record<Source['kind'], Source[]> = { smoke: [], sparks: [], halo: [] };
  private sets: { kind: Source['kind']; max: number; per: number; a: THREE.InstancedBufferAttribute; mesh: THREE.Mesh<THREE.InstancedBufferGeometry> }[] = []; private at = NaN;
  constructor(private sky: Record<string, THREE.IUniform>) {
    const quad = `attribute vec4 a; attribute float n; uniform float time,scroll; varying vec2 vU; varying vec4 vI; varying float vD;
      float h(float x){ return fract(sin(x*91.345)*47453.545); }`;
    const place = `vec4 mv=viewMatrix*vec4(w,1.); float bz=min(0.,mv.z+6.); mv.y-=uBend.y*bz*bz; vD=-mv.z;`;
    this.add('smoke', 16, PUFFS, `${quad} uniform vec2 uBend; void main(){ float k=n/${PUFFS}., seed=h(a.x*3.1+a.z*.37), t=fract(time*(.085+.02*seed)+k), s=a.w*(.9+t*5.2);
        vec3 w=vec3(a.x+t*t*(5.+3.*seed)+sin(time*.5+n*2.+seed*9.)*.5*t,a.y+t*(9.+4.*seed),a.z+scroll+sin(n*7.+seed*5.)*t); ${place}
        float r=n*1.7+seed*6.+time*.12; vec2 p=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy; mv.xy+=p*s; vU=uv; vI=vec4(seed+k,t,smoothstep(0.,.10,t)*pow(1.-t,1.4),position.y+p.y); gl_Position=projectionMatrix*mv; }`,
      `varying vec2 vU; varying vec4 vI; varying float vD; uniform sampler2D noise; ${HAZE} void main(){ vec2 p=vU*2.-1.; float n=texture2D(noise,vU*.33+vI.x*3.7).g, r=1.-smoothstep(.12,1.,length(p)+(.60-n)*1.25); float al=r*vI.z*.62*lava*smoothstep(4.,14.,vD); if(al<.005) discard;
        vec3 c=mix(vec3(.16,.10,.14),vec3(.42,.28,.30),clamp(n*1.1+vU.y*.35-.25,0.,1.)); c=mix(c,vec3(.70,.42,1.05),(1.-smoothstep(0.,.22,vI.y))*.75); c=mix(c,uHaze,smoothstep(30.,fogFar,vD)*.85); gl_FragColor=vec4(c,al); }`, false);
    this.add('halo', 26, 1, `${quad} uniform vec2 uBend; void main(){ vec3 w=vec3(a.x,a.y,a.z+scroll); ${place} mv.xy+=position.xy*a.w; mv.z+=1.2; vU=uv; vI=vec4(h(a.z),0.,0.,0.); gl_Position=projectionMatrix*mv; }`,
      `varying vec2 vU; varying vec4 vI; varying float vD; uniform float time,lava; void main(){ float r=length(vU*2.-1.), g=pow(max(0.,1.-r),2.2); gl_FragColor=vec4(vec3(.78,.46,1.)*g*.36*lava*(.88+.12*sin(time*3.1+vI.x*40.))*smoothstep(150.,40.,vD)*smoothstep(3.,10.,vD),1.); }`, true);
    this.add('sparks', 14, SPARKS, `${quad} uniform vec2 uBend; void main(){ float s1=h(n*1.3+a.x), s2=h(n*2.7+a.z), t=fract(time*(.55+.35*s1)+s2), an=s2*6.283, v=1.2+2.6*s1;
        vec3 w=vec3(a.x+cos(an)*v*t*a.w,a.y+(2.2+3.2*s1)*t*a.w-7.5*t*t*a.w,a.z+scroll+sin(an)*v*t*a.w); ${place} mv.xy+=position.xy*(.13+.11*s1)*(1.-t*.6)*vec2(.7,1.5); vU=uv; vI=vec4(t); gl_Position=projectionMatrix*mv; }`,
      `varying vec2 vU; varying vec4 vI; varying float vD; uniform float lava; void main(){ float r=length(vU*2.-1.); gl_FragColor=vec4(mix(vec3(1.9,1.7,2.4),vec3(.95,.4,1.7),vI.x)*smoothstep(1.,.2,r)*(1.-vI.x)*smoothstep(90.,50.,vD)*lava,1.); }`, true);
  }
  private add(kind: Source['kind'], max: number, per: number, vertexShader: string, fragmentShader: string, glow: boolean) {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.attributes.position = b.attributes.position; g.attributes.uv = b.attributes.uv;
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * per * 4), 4); g.setAttribute('a', a); g.setAttribute('n', new THREE.InstancedBufferAttribute(Float32Array.from({ length: max * per }, (_, i) => i % per), 1)); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.sky, vertexShader, fragmentShader, fog: false, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }));
    mesh.frustumCulled = false; mesh.renderOrder = glow ? -6 : -7; mesh.name = kind; this.root.add(mesh); this.sets.push({ kind, max, per, a, mesh });
  }
  /** Low quality goes without the smoke: big soft sheets, one over the other. */
  setSimple(simple: boolean) { for (const s of this.sets) s.mesh.visible = !(simple && s.kind === 'smoke'); }
  set(list: Source[]) { for (const k of ['smoke', 'sparks', 'halo'] as const) this.sources[k] = list.filter(s => s.kind === k).sort((p, q) => q.d - p.d); this.at = NaN; }
  update(dist: number) {
    if (Math.abs(dist - this.at) < 3) return; this.at = dist;
    for (const { kind, max, per, a, mesh } of this.sets) {
      const near = this.sources[kind].filter(s => s.d > dist - 9 && s.d < dist + 170).slice(-max); let i = 0; // far to near
      for (const s of near) for (let k = 0; k < per; k++) a.setXYZW(i++, s.x, s.y, -s.d, s.size);
      mesh.geometry.instanceCount = i; a.needsUpdate = true;
    }
  }
}

/** Lives in the sky and shares its uniforms; `lava` (0..1) fades all of it, and at 0 nothing here is drawn. */
export class Forge {
  readonly root = new THREE.Group(); private air: Air; private far: THREE.Material; private hot: THREE.Material;
  constructor(private sky: Uniforms) {
    this.air = new Air(sky); this.root.add(makeLake(sky), this.air.root); this.root.visible = false;
    this.far = this.silhouette(0); this.hot = this.silhouette(1);
  }
  private silhouette(hot: number) {
    return new THREE.ShaderMaterial({ uniforms: { ...this.sky, hot: { value: hot } }, fog: false, transparent: true,
      vertexShader: 'attribute vec3 color; varying vec3 vC,vN; varying float vY; void main(){ vC=color; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 vC,vN; varying float vY; uniform float hot,time,lava; uniform vec3 uHaze,horizon; void main(){ vec3 n=normalize(vN);
        vec3 c=vC*(vec3(.20,.13,.20)+vec3(.50,.20,.10)*smoothstep(.2,-1.,n.y+vY*.04)+vec3(.55,.30,.16)*pow(1.-abs(n.z),3.)); c=mix(c,mix(uHaze,horizon,.35),.40+.45*smoothstep(12.,-6.,vY));
        gl_FragColor=vec4(mix(c,vec3(1.15,.62,1.55)*(.92+.08*sin(time*1.7)),hot),smoothstep(.3,1.,lava)); }` });
  }
  /** The great forge everything here feeds: it stays as far ahead as the sky does. */
  dress(forge: THREE.Object3D | undefined) {
    if (!forge) return; const o = forge.clone(); o.position.set(0, -9, -205); o.scale.setScalar(1.05); this.root.add(o);
    o.traverse((m: any) => { if (!m.isMesh) return; m.frustumCulled = m.castShadow = m.receiveShadow = false; m.renderOrder = -20; m.material = m.material.name === 'molten' ? this.hot : this.far; });
  }
  set(sources: Source[]) { this.air.set(sources); }
  show(lava: number, simple: boolean) { this.root.visible = lava > 0.001; this.air.setSimple(simple); }
  update(dist: number) { if (this.root.visible) this.air.update(dist); }
}
