import { POINTS, TEMPO } from './game/difficulty.ts';
import { LEVEL_IDS, chapterPosition, levelById, nextLevel, type LevelId } from './game/level.ts';
import { players, record, unlocked } from './players.ts';
import './render/bend.ts';
import * as THREE from 'three';
import { LANE_W, type Action, type BodyControl, type ControlMode, type Sfx } from './contracts.ts';
import { createAudio } from './audio/engine.ts';
import { createUi } from './ui/ui.ts';
import { t as tr, type TextKey } from './i18n.ts';
import { Bot } from './game/bot.ts';
import { Sim, type Entity } from './game/sim.ts';
import { T } from './game/tuning.ts';
import { loadAssets } from './render/assets.ts';
import { Actors } from './render/actors.ts';
import { Beam } from './render/beam.ts';
import { bend } from './render/bend.ts';
import { Fx } from './render/fx.ts';
import { Hero } from './render/hero.ts';
import { Stage } from './render/stage.ts';
import { World } from './render/world.ts';

const params = new URLSearchParams(location.search), DEV = import.meta.env.DEV;
/** Bosses spoken of as "he": the Bridge Troll, the Storm Dragon, the Crystal Golem (the Jellyfish and Noxa are "she"). */
const HE = new Set<string>(['guard', 'hornet', 'smith']);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

async function boot() {
  const audio = createAudio(), sim = new Sim(), stage = new Stage(document.querySelector('canvas')!);
  type Mode = 'loading' | 'menu' | 'play' | 'pause' | 'calib' | 'results';
  let mode: Mode = 'loading', control: ControlMode = 'keys', body: BodyControl | null = null, bot: Bot | null = null, swoop = 1, menuDist = 0, menuT = 0;
  const ui = createUi(document.querySelector('#ui')!, {
    onPlay: m => void begin(m), onResume: () => resume(), onRestart: () => start(), onMenu: () => menu(), onPause: () => pause(),
    onVolume: (v, byPlayer) => { audio.setVolume(v); if (byPlayer) void audio.unlock().then(() => audio.sfx('ui')); }, // a blip to judge the level by
  });
  ui.showLoading(0);
  const assets = await loadAssets(f => ui.showLoading(f * 0.95));
  const world = new World(stage.scene, assets, stage.sky.forge, stage.sky.nest);
  const pivot = new THREE.Group(); stage.scene.add(pivot); // turns Bolt toward the camera in the menu and after a win
  const hero = new Hero(pivot as unknown as THREE.Scene, assets.hero), actors = new Actors(stage.scene, world.track, assets), fx = new Fx(stage.scene), beam = new Beam(stage.scene);

  // ───────── level
  let level: LevelId | null = null, cps: number[] = [];
  function loadLevel(id: LevelId = players.active.level) {
    if (id === level) return;
    level = id;
    const def = levelById(id);
    sim.load(def);
    sim.events.length = 0;
    world.load(sim.level, def.theme, chapterPosition(id));
    actors.skin(def.theme);
    audio.setSong(def.song);
    cps = sim.level.sections.filter(s => s.checkpoint && s.beat < sim.level.endBeat).map(s => s.beat / sim.level.endBeat);
  }
  /** The gate stands from the start in a level without a boss; otherwise it appears when she falls. */
  const showGate = () => world.showFinish(sim.finishBeat < Infinity ? sim.finishBeat : null);
  const setting = (i: number, instant = false) => { const m = sim.level.sections[i].mood; stage.setMood(m, instant); fx.ambient(m); };
  players.onChange(() => { if (mode === 'menu') { loadLevel(); setting(0); } });

  // ───────── flow
  const learned: Record<string, number> = {};
  // Boss and turbine cues run on the play clock, so a pause or retry cannot
  // deliver an old banner or burst into the next attempt.
  const cues: { delay: number; play: () => void }[] = [];
  function later(play: () => void, ms: number) { cues.push({ delay: ms / 1000, play }); }
  function advanceCues(dt: number) {
    for (let i = cues.length - 1; i >= 0; i--) {
      const cue = cues[i];
      if ((cue.delay -= dt) <= 0) { cues.splice(i, 1); cue.play(); }
    }
  }
  function menu() { cues.length = 0; mode = 'menu'; menuT = 0; body?.stop(); body = null; bot = null; control = 'keys'; loadLevel(); sim.reset(); sim.events.length = 0; actors.update(sim, 0, 0); world.showFinish(null); audio.setMuffle(0); audio.setSection('menu'); world.reset(); setting(0, true); ui.showMenu(record(players.active)); }
  function start() {
    cues.length = 0;
    void audio.unlock(); loadLevel(); sim.tempo = TEMPO[players.active.difficulty]; sim.worth = POINTS[players.active.difficulty]; sim.reset(); world.reset(); sim.assist = control === 'camera' ? bodyAssist() : 0; swoop = mode === 'menu' || mode === 'calib' ? 0 : 0.55; mode = 'play'; showGate(); setting(0, true);
    audio.setMuffle(0); ui.showPlay(); ui.banner(tr('banner.start')); audio.sfx('count');
  }
  const bodyAssist = () => 0.16; // measured: a movement is recognised ~160-260 ms after it starts
  async function begin(m: ControlMode) {
    void audio.unlock(); control = m; if (m === 'keys') { body?.stop(); body = null; start(); return; }
    mode = 'calib'; ui.showPlay();
    try {
      const who = players.active; const { createBodyControl } = await import('./input/body/index.ts');
      const b = body = createBodyControl({ action: a => { if (mode === 'play') sim.action(a); }, lane: l => { if (mode === 'play') sim.sink.lane(l); } }, {}, {}, { load: () => who, save: p => players.update(who.id, p) });
      await b.start(ui.cameraSlot); if (body === b) start();
    } catch (e) { body?.stop(); body = null; menu(); ui.banner(''); toast(e instanceof Error ? e.message : tr('error.camera')); }
  }
  function toast(text: string) { const d = document.createElement('div'); d.className = 'td-toast'; d.setAttribute('role', 'alert'); d.textContent = text; document.body.append(d); setTimeout(() => d.remove(), 6500); }
  function pause() { if (mode !== 'play' || sim.phase === 'won') return; mode = 'pause'; audio.setMuffle(1); ui.showPause(); }
  function resume() { if (mode !== 'pause') return; mode = 'play'; audio.setMuffle(0); ui.showPlay(); }
  function results() {
    mode = 'results'; const p = players.active, b = record(p), nb = sim.score > b, next = nextLevel(p.level), shut = !!next && !unlocked(p, next);
    if (nb) players.update(p.id, { best: { ...p.best, [p.level]: { ...p.best[p.level], [p.difficulty]: sim.score } } });
    const orbs = Math.min(sim.orbs, sim.orbsTotal), stars = sim.deaths === 0 && sim.hits <= 1 && orbs > sim.orbsTotal * 0.8 ? 3 : sim.deaths <= 1 && sim.hits <= 5 ? 2 : 1;
    ui.showResults({ won: true, score: sim.score, best: Math.max(b, sim.score), newBest: nb, orbs, orbsTotal: sim.orbsTotal, smashed: Math.min(sim.smashed, sim.enemiesTotal), enemiesTotal: sim.enemiesTotal, rescued: Math.min(sim.rescued, sim.rescuedTotal), rescuedTotal: sim.rescuedTotal, maxCombo: sim.maxCombo, perfects: sim.perfects, hits: sim.hits, deaths: sim.deaths, stars, unlockedNext: shut && unlocked(players.active, next!) });
  }

  // ───────── keyboard
  const KEYS: Record<string, Action> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', ArrowDown: 'duck', KeyA: 'left', KeyW: 'jump', KeyS: 'duck', Space: 'strike', KeyF: 'strike', KeyJ: 'strike', KeyD: 'shield', KeyK: 'shield', ShiftLeft: 'shield', ShiftRight: 'shield', KeyE: 'ultra', KeyL: 'ultra' };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); return; }
    const a = KEYS[e.code]; if (!a || mode !== 'play' || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (!e.repeat) sim.action(a);
  });
  window.addEventListener('keyup', e => { if (KEYS[e.code] === 'duck') sim.action('duckEnd'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !params.has('bot')) pause(); }); addEventListener('blur', () => { if (!params.has('bot')) pause(); });

  // ───────── feedback
  let trauma = 0, kick = 0, fov = 0, hurtFx = 0; const tmp = V(0, 0, 0);
  const at = (e: Entity | null, y = 1): THREE.Vector3 => e ? V(e.x, (e.kind === 'beetle' ? 0 : e.y) + y, -(e.d - sim.dist)) : V(sim.x, 2, -2);
  const popAt = (kind: Parameters<typeof ui.popup>[0], text: string, p: THREE.Vector3) => { tmp.copy(p).project(stage.camera); ui.popup(kind, text, THREE.MathUtils.clamp(tmp.x * 0.5 + 0.5, 0.12, 0.88), THREE.MathUtils.clamp(0.5 - tmp.y * 0.5, 0.2, 0.75)); };
  const VIOLET = ['#7b3fe4', '#4a1fa0', '#ff3da5', '#a77bff'], STONE = ['#3b2f45', '#5a4866', '#ff5a1f'], GOLD = ['#ffd23f', '#fff3c0', '#ffb52e'], CYAN = ['#7df3ff', '#ffffff', '#2fa8ff'];
  const snd = (n: Sfx, o?: { step?: number; pan?: number; gain?: number }) => audio.sfx(n, o);
  function explode(e: Entity, big = 1) { fx.impact(e.kind === 'shot' ? 'shot' : e.kind === 'beetle' || e.kind === 'spitter' || e.kind === 'maw' || e.kind === 'hopper' || e.kind === 'wasp' || (e.kind === 'pillar' && sim.level.closed.has(e.beat)) ? 'bug' : 'machine', at(e, 0.8), big); }
  function drain() {
    for (const ev of sim.events) switch (ev.type) {
      case 'orb': { const p = at(ev.e, 0); snd('orb', { step: Math.min(ev.streak, 14), pan: sim.lane * 0.25 }); fx.pickup(p); break; }
      case 'battery': snd('perfect'); fx.impact('gold', at(ev.e, 0.3), 1.2); break;
      case 'lane': snd('lane', { pan: ev.dir * 0.4 }); break;
      case 'jump': snd('jump'); hero.jump(); fx.puff(V(sim.x, 0.1, 0.2), 7); break;
      case 'land': snd('land'); hero.land(); fx.puff(V(sim.x, 0.1, 0), 9, 3); kick -= 0.12; break;
      case 'slam': snd('slam'); break;
      case 'slide': snd('slide'); fx.puff(V(sim.x, 0.1, 0.4), 6, 2); break;
      case 'strike': snd('strike'); hero.bark(); fx.punch(sim.x, sim.y + 0.95, -1.3, sim.strikeHand); break;
      case 'shield': snd('shield'); break;
      case 'smash': snd('smash', { pan: ev.e.lane * 0.3 }); if (ev.perfect) snd('perfect', { gain: 0.6 }); trauma = Math.max(trauma, 0.42); kick += 0.5; fx.impact('bug', at(ev.e, 0.9), 0.8); learned.strike = (learned.strike ?? 0) + 1; break;
      case 'chain': snd('chain', { step: ev.n }); explode(ev.e, 1.3); trauma = Math.max(trauma, 0.35); if (ev.n === 2 || ev.n > 3) popAt('chain', ev.n > 3 ? tr('pop.chainN', { n: ev.n }) : tr('pop.chain'), at(ev.e, 2.4)); break;
      case 'boom': explode(ev.e); snd('smash', { gain: 0.45 }); break;
      case 'stomp': snd('stomp'); explode(ev.e); hero.bounce(); popAt('good', tr('pop.stomp'), at(ev.e, 2)); break;
      case 'shot': snd('shot', { pan: ev.e.lane * 0.4 }); fx.spark(at(ev.e, 0), CYAN, 10, 8); break;
      case 'parry': snd('parry'); hero.shieldHit(); if (ev.perfect) snd('perfect'); trauma = Math.max(trauma, 0.3); fx.ring(at(ev.e, 0), '#7df3ff', ev.perfect ? 3.4 : 2.6, 0.4); fx.spark(at(ev.e, 0), CYAN, ev.perfect ? 34 : 18, 18, 0.13, 2.6, 8); learned.shield = (learned.shield ?? 0) + 1; break;
      case 'deflect': snd('parry', { gain: 0.5 }); explode(ev.e); break;
      case 'hop': snd('hop', { pan: ev.e.lane * 0.3 }); fx.puff(at(ev.e, 0.1), 5, 2); break;
      case 'lift': snd('lift'); hero.jump(); fx.puff(V(sim.x, 0.1, 0.2), 16, 5); fx.ring(V(sim.x, 0.2, 0), '#9fe8e4', 3, 0.5, true); kick += 0.35; learned.lift = (learned.lift ?? 0) + 1; break;
      case 'cargo': snd('cargo', { pan: ev.e.from * 0.4 }); break;
      case 'wave': snd(sim.boss ? 'wave' : 'pulse'); trauma = Math.max(trauma, 0.7); break;
      case 'sweep': snd(sim.boss ? 'sweep' : 'tentacle'); break;
      case 'rayAim': snd(sim.boss ? 'rayAim' : 'eyeOpen', { pan: ev.e.lane * 0.4 }); break;
      case 'ray': snd(sim.boss ? 'ray' : 'eyeBurn', { pan: ev.e.lane * 0.4 }); trauma = Math.max(trauma, 0.6); break;
      case 'pressAim': snd('pressAim', { pan: ev.e.lane * 0.3 }); break;
      case 'pressLock': snd('pressLock', { pan: ev.e.lane * 0.4 }); break;
      case 'press': { snd('press', { pan: ev.e.lane * 0.4 }); trauma = Math.max(trauma, 0.6); const p = V(ev.e.x, 0.15, -T.pressRel + 1.6); fx.puff(p, 14, 6); fx.spark(p, ['#ffb52e', '#ff7a2e', '#fff3c0'], 22, 13, 0.14, 2.4); fx.ring(V(ev.e.x, 0.2, -T.pressRel), '#ff9a3c', 4.2, 0.4, true); if (ev.e.lane !== sim.lane) learned.press = (learned.press ?? 0) + 1; break; }
      case 'bossRage': { snd(sim.boss?.kind === 'smith' ? 'smithRage' : sim.boss?.kind === 'queen' ? 'queenRage' : 'rage'); const p = actors.bossAt.clone(); fx.ring(p, '#ff3dc8', 16, 0.9); fx.burst(p, sim.boss?.kind === 'smith' ? STONE : VIOLET, 30, 16, 0.6); trauma = 1; if (sim.boss?.kind === 'queen') stage.setMood(ev.phase >= 2 ? 'frenzy' : 'throne'); later(() => { if (sim.boss?.state === 'rage') ui.banner(tr(sim.boss.kind === 'smith' ? ev.last ? 'banner.lastLaser' : 'banner.rageHim' : ev.last ? 'banner.last' : HE.has(sim.boss.kind) ? 'banner.rageHim' : 'banner.rage'), 'boss'); }, 350); break; }
      case 'lunge': snd('lunge', { pan: ev.e.lane * 0.3 }); break;
      case 'rescue': snd('rescue', { step: Math.min(ev.n, 12), pan: ev.e.lane * 0.3 }); fx.spark(at(ev.e, 0.4), ['#22e3dc', '#ffffff', '#efe6f4'], 30, 12, 0.16); fx.ring(at(ev.e, 0.2), '#22e3dc', 2.6, 0.45); kick += 0.25; popAt(ev.heal ? 'perfect' : 'good', ev.heal ? tr('pop.rescueHeal') : tr('pop.rescue', { n: ev.n, max: sim.rescuedTotal }), at(ev.e, 2)); learned.rescue = (learned.rescue ?? 0) + 1; break;
      case 'near': snd('nearmiss'); popAt('near', tr('pop.near'), V(sim.x, 2.4, -1)); break;
      case 'clear': if (ev.e.kind === 'acid') learned.jump = (learned.jump ?? 0) + 1; for (const k of ['wave', 'sweep']) if (ev.e.kind === k) learned[k] = (learned[k] ?? 0) + 1; if (ev.e.kind === 'cargo') learned.cargo = (learned.cargo ?? 0) + 1; if (ev.e.kind === 'maw') learned.duck = (learned.duck ?? 0) + 1; break;
      case 'points': if (ev.pts >= 100 && ev.e && ev.e.deadBy !== 'chain' && ev.e.deadBy !== 'beam' && (ev.e.kind !== 'shot' || ev.e.state === 'reflect') && !['acid', 'maw', 'pillar', 'cargo'].includes(ev.e.kind)) popAt(ev.e.state === 'reflect' ? 'parry' : 'good', `+${ev.pts}`, at(ev.e, 1.6)); break;
      case 'mult': if (ev.up) { snd('multUp'); popAt('perfect', `×${ev.mult}!`, V(sim.x, sim.y + 2.9, 0)); } break;
      case 'hurt': snd('hurt'); ui.hurt(); trauma = 1; hurtFx = 1; hero.land(); if (ev.e.kind === 'acid') { fx.spark(V(sim.x, 0.3, 0), ['#b6f03a', '#6fb80a', '#e6ff8a'], 40, 13, 0.2); fx.ring(V(sim.x, 0.2, 0), '#a8e82e', 2.8, 0.45); } else if (ev.e.kind !== 'wave' && ev.e.kind !== 'sweep' && ev.e.kind !== 'ray' && ev.e.kind !== 'press') explode(ev.e); break;
      case 'die': cues.length = 0; snd('die'); audio.setMuffle(1); fx.burst(V(sim.x, 1, 0), ['#fff3dc', '#ffb52e', '#ff4b3e'], 20, 9, 0.25); ui.banner(tr('tryAgain')); break;
      case 'respawn': audio.setMuffle(0); showGate(); snd('checkpoint'); swoop = 0.55; break;
      case 'section': { setting(ev.index); if (ev.index > 0 && ev.checkpoint && sim.phaseT > 0.5) { snd('checkpoint'); popAt('info', tr('pop.checkpoint'), V(0, 5.2, -6)); } break; }
      case 'ultraReady': snd('ultraReady'); break;
      case 'ultra': snd('ultra'); if (!learned.ultra) ui.banner(tr('banner.ultra'), 'ultra'); trauma = 0.45; kick -= 0.8; learned.ultra = (learned.ultra ?? 0) + 1; break;
      case 'ultraEmpty': popAt('info', tr('pop.ultraWait', { s: Math.ceil(sim.ultraCd) }), V(sim.x, 2.9, -1)); break;
      case 'ultraEnd': break;
      case 'beam': explode(ev.e, 1.2); snd('smash', { pan: ev.e.lane * 0.3, gain: 0.5 }); trauma = Math.max(trauma, 0.4); break;
      case 'clang': snd('clang'); fx.spark(at(ev.e, 1.2), ['#ffd98a', '#ffffff'], 14, 14); trauma = Math.max(trauma, 0.3); popAt('info', tr(control === 'camera' ? 'pop.clangBody' : 'pop.clangKeys'), at(ev.e, 3)); break;
      case 'bruteDie': { snd('bruteDie'); const p = at(ev.e, 1.4); fx.impact('machine', p, 2); trauma = 0.8; popAt('ultra', tr('pop.brute'), at(ev.e, 3)); const t = world.revive(sim.dist); if (t) { snd('revive'); fx.ring(t, '#22e3dc', 9, 0.9); fx.spark(t, ['#22e3dc', '#ffffff', '#ffc52e'], 40, 16, 0.2); later(() => popAt('info', tr('pop.turbine'), t), 650); } break; }
      case 'bossIn': snd(sim.boss?.kind === 'smith' ? 'smithRoar' : sim.boss?.kind === 'queen' ? 'queenRoar' : 'bossRoar'); trauma = 0.8; later(() => { if (sim.boss && sim.boss.state !== 'dying' && mode === 'play') ui.banner(tr(`banner.${sim.boss.kind}`), 'boss'); }, 1300); /* first she arrives, then her name */ break;
      case 'bossHit': { snd(sim.boss?.kind === 'smith' ? 'smithHit' : 'bossHit'); const p = actors.bossAt.clone(); p.z += sim.boss?.kind === 'hornet' ? 0.4 : 1.5; if (sim.boss?.kind === 'smith') { fx.impact('machine', p, 1.5); fx.spark(p, ['#ffb52e', '#ff7a2e', '#fff3c0'], 34, 18, 0.2, 3); } else fx.impact('boss', p); trauma = 0.75; break; }
      case 'bossDie': { snd(sim.boss?.kind === 'smith' ? 'smithDie' : sim.boss?.kind === 'queen' ? 'queenDie' : 'bossDie'); const p = actors.bossAt.clone(); for (let i = 0; i < 4; i++) later(() => { fx.burst(p, [...VIOLET, ...GOLD], 34, 17, 0.7); fx.ring(p, i % 2 ? '#ffd23f' : '#ff7ad0', 12 + i * 4, 0.8); fx.spark(p, GOLD, 40, 30, 0.22); }, i * 260); trauma = 1; showGate(); stage.setMood('victory'); later(() => { if (mode === 'play' && sim.boss?.state === 'dying') ui.banner(tr(HE.has(sim.boss.kind) ? 'banner.beatenHim' : 'banner.beaten'), 'win'); }, sim.boss?.kind === 'queen' ? 3000 : sim.boss?.kind === 'smith' ? 2400 : 1500); /* let her fall first */ break; }
      case 'win': snd(sim.boss?.kind === 'queen' ? 'freed' : 'win'); ui.banner(tr(sim.boss?.kind === 'queen' ? 'banner.saved' : 'banner.victory'), 'win'); for (let i = 0; i < 5; i++) later(() => fx.burst(V((i - 2) * 2, 3, -4), ['#ff4b3e', '#ffd23f', '#2fe6c8', '#fff3dc'], 26, 11, 0.24), i * 180); break;
    }
    sim.events.length = 0;
  }
  const phaseMarks = () => { const f = levelById(level!).finale; if (f.kind === 'gate') return []; const max = f.phases.reduce((a, p) => a + p.hp, 0); return f.phases.slice(1).map((_, i) => f.phases.slice(i + 1).reduce((a, p) => a + p.hp, 0) / max); };
  const HINTS: Record<string, [{ text: TextKey; key: string; icon: 'jump' | 'duck' | 'strike' | 'shield' }, string]> = {
    wave: [{ text: 'hint.jump', key: '↑', icon: 'jump' }, 'wave'], sweep: [{ text: 'hint.duck', key: '↓', icon: 'duck' }, 'sweep'], acid: [{ text: 'hint.jump', key: '↑', icon: 'jump' }, 'jump'], maw: [{ text: 'hint.duck', key: '↓', icon: 'duck' }, 'duck'], beetle: [{ text: 'hint.strike', key: 'Space', icon: 'strike' }, 'strike'], spitter: [{ text: 'hint.strike', key: 'Space', icon: 'strike' }, 'strike'], hopper: [{ text: 'hint.strike', key: 'Space', icon: 'strike' }, 'strike'], wasp: [{ text: 'hint.strike', key: 'Space', icon: 'strike' }, 'strike'], lunge: [{ text: 'hint.lunge', key: 'Space', icon: 'strike' }, 'lunge'], shot: [{ text: 'hint.shield', key: 'D', icon: 'shield' }, 'shield'],
  };
  /** Only the laser can end it now. */
  const lastBeam = () => { const f = levelById(level!).finale; return f.kind !== 'gate' && sim.boss?.state === 'fight' && !!f.phases[sim.boss.phase].beam; };
  let hintKey = '';
  function hints() {
    let k = ''; const t = sim.threat(sim.lane, 26);
    if (sim.phase === 'run') { if (sim.ultraReady && lastBeam()) k = 'ultra'; else if (sim.ultraReady && sim.wallAhead()) k = 'wall'; else if (t?.e.kind === 'brute') k = sim.ultraReady ? 'ultra' : 'lanes'; else if (t && HINTS[t.e.kind] && (learned[HINTS[t.e.kind][1]] ?? 0) < 2) k = t.e.kind; else if (t?.e.kind === 'pillar' && sim.world < 34) k = 'lanes'; else if (t?.e.kind === 'ray') k = 'ray'; else if (t?.e.kind === 'press' && (learned.press ?? 0) < 4) k = 'press'; else if (t?.e.kind === 'cargo' && (learned.cargo ?? 0) < 3) k = 'cargo'; else if (!t && (learned.lift ?? 0) < 2 && !sim.flying && sim.entities.some(e => e.kind === 'lift' && e.state === 'idle' && e.d - sim.dist > 0 && e.d - sim.dist < 32)) k = 'lift'; else if (!t && (learned.rescue ?? 0) < 2 && sim.entities.some(e => e.kind === 'cocoon' && e.state === 'idle' && e.d - sim.dist > 0 && e.d - sim.dist < 26)) k = 'cocoon'; else if (!t && sim.ultraReady && !learned.ultra && !sim.entities.some(e => e.kind === 'ray' && e.state === 'idle' && e.hop > 0) && (sim.world < 11 || sim.level.sections[sim.section]?.laser)) k = 'ultra'; }
    if (k === hintKey) return; hintKey = k; const cam = control === 'camera';
    const h = k === 'lift' || k === 'cargo' || k === 'ray' || k === 'press' ? { text: tr(k === 'cargo' && levelById(level!).theme === 'foundry' ? 'hint.ladle' : `hint.${k}`), key: '← →', icon: 'lanes' as const } : k === 'cocoon' ? { text: tr('hint.rescue'), key: 'Space', icon: 'strike' as const } : k === 'wall' ? { text: tr(cam ? 'hint.wallBody' : 'hint.wallKeys'), key: 'E', icon: 'ultra' as const } : k === 'ultra' ? { text: tr(cam ? 'hint.ultraBody' : 'hint.ultraKeys'), key: 'E', icon: 'ultra' as const } : k === 'lanes' ? { text: tr(cam ? 'hint.lanesBody' : 'hint.lanesKeys'), key: '← →', icon: 'lanes' as const } : k ? { ...HINTS[k][0], text: tr(HINTS[k][0].text) } : null;
    ui.hint(h ? { ...h, key: cam ? null : h.key } : null);
  }

  // ───────── frame
  const camPos = V(0, 4, 7), camAim = V(0, 1, -8), ease = (t: number) => 1 - (1 - t) ** 3; let last = 0, time = 0, sentSection = '';
  function tick(dt: number) {
    const paused = mode === 'pause', vdt = paused ? 0 : dt; time += vdt; const inMenu = mode === 'menu' || mode === 'calib' || mode === 'loading'; const before = sim.dist;
    if (mode === 'play') {
      advanceCues(dt);
      body?.setContext({ ultraReady: sim.ultraReady, shotIncoming: sim.shotIncoming }); bot?.update(dt); sim.update(dt); drain(); hints();
      ui.hud({ score: sim.score, combo: sim.combo, mult: sim.mult, comboFrac: sim.comboFrac, hearts: Math.max(0, sim.hearts), maxHearts: T.hearts, ultra: sim.laserEnabled && sim.boss?.state !== 'dying' ? { charge: sim.ultraOn ? 1 - sim.ultraT / (T.ultraCharge + T.ultraBeam) : 1 - sim.ultraCd / T.ultraCooldown, ready: sim.ultraReady, active: sim.ultraOn } : null, progress: sim.progress, checkpoints: cps, boss: sim.boss && sim.boss.state !== 'dying' ? { kind: sim.boss.kind, hp: Math.max(0, sim.boss.hp), max: sim.boss.max, marks: phaseMarks() } : null });
      if (sim.phase === 'won' && sim.phaseT > 2.4) results();
    } else if (inMenu) { menuDist += vdt * 11; menuT += vdt; sim.world = menuDist / 8 % 8; sim.beat += vdt * 112 / 60; }
    else if (mode === 'results') { sim.update(vdt); sim.events.length = 0; }
    const scroll = inMenu ? vdt * 11 : Math.max(0, sim.dist - before), dist = inMenu ? 40 + (menuDist % 480) : sim.dist;
    // music
    if (!inMenu) { const S = sim.level.sections; let i = 0; while (i + 1 < S.length && sim.beat + 1.4 >= S[i + 1].beat) i++; const m = sim.phase === 'won' || sim.boss?.state === 'dying' ? 'win' : S[i].music; if (m !== sentSection) audio.setSection(m); sentSection = m; } else sentSection = 'menu';
    audio.sync(sim.beat, inMenu ? 112 : sim.bpm * sim.rate, !paused && mode !== 'loading', inMenu ? undefined : sim.boss?.phase);
    // world
    const speed = inMenu ? 11 : sim.speed; world.update(dist, time, vdt);
    bend.value.set(inMenu ? 0 : Math.sin(sim.world * 0.045) * 0.00042, 0.00055);
    // in the menu he runs at the queen, and every now and then turns round to wave us along
    { const c = (menuT + 7.5) % 10, s = (a: number) => THREE.MathUtils.smoothstep(c, a, a + 0.6); hero.greet = inMenu ? s(0) * (1 - s(3)) : 0; }
    hero.update(vdt || 1e-4, sim, time, speed, inMenu); { const turned = inMenu ? hero.greet : ease(win) * (mode === 'results' || sim.phase === 'won' ? 1 : 0), a = turned * (Math.PI + 0.35); pivot.rotation.y = a; pivot.position.set(sim.x * (1 - Math.cos(a)), 0, sim.x * Math.sin(a)); } if (!inMenu) actors.update(sim, vdt, time);
    if (sim.sliding && !paused && Math.random() < dt * 40) fx.spark(V(sim.x, 0.1, 0.4), ['#ffb52e', '#ff7a2e'], 2, 6, 0.08, 2, -5);
    beam.update(sim, time, !inMenu); if (sim.beaming && !paused) { trauma = Math.max(trauma, 0.36); if (Math.random() < dt * 60) fx.spark(V(sim.x, sim.y + 1, -2), ['#7df3ff', '#ffd98a'], 2, 9, 0.1, 2, 20); }
    const tb = sim.beaming && !inMenu ? 0.55 : 0; stage.rush += (tb - stage.rush) * (1 - Math.exp(-dt * 6)); hurtFx = Math.max(0, hurtFx - dt * 2.4); stage.hurt = Math.max(hurtFx, sim.phase === 'dead' ? 0.9 : 0);
    fx.hero.set(sim.x, sim.y + 1, 0); fx.update(vdt, scroll, inMenu ? 0 : stage.rush * 0.8);
    // camera
    trauma = Math.max(0, trauma - dt * 1.9); kick += (0 - kick) * (1 - Math.exp(-dt * 9)); swoop = Math.min(1, swoop + dt / 1.5);
    const cam = stage.camera, tall = cam.aspect < 1 ? 1.5 : 1;
    if (inMenu) { const a = Math.sin(time * 0.35) * 0.16; const wide = cam.aspect > 1.1; camPos.set((wide ? -1.5 : -0.4) + a, 1.5 + Math.sin(time * 0.5) * 0.06, wide ? 5 : 7.6); camAim.set(wide ? -1.7 : 0, wide ? 1.35 : 0.95, 0); }
    else {
      const w = stage.rush, b = sim.boss ? 1 : 0; bossCam += (b - bossCam) * (1 - Math.exp(-dt * 1.5)); { const w = sim.boss?.sweep; duck += ((w ? 1 : 0) - duck) * (1 - Math.exp(-dt * 4)); if (w && Math.abs(w.beat - sim.world) < 0.08) trauma = Math.max(trauma, 0.5); } fly += ((sim.flying ? sim.y / T.flyHeight : 0) - fly) * (1 - Math.exp(-dt * 7));
      const px = sim.x * 0.62, z = 6.3 * tall - kick * 0.7 - w * 0.5; const p = V(px, 4.0 * tall + sim.y * 0.22 + kick * 0.05 - w * 0.4 - bossCam * 0.4 + fly * 3.3, z + fly * 0.5 + duck * 1.1), t = V(sim.x * 0.5, 1.15 + sim.y * 0.16 + bossCam * (sim.boss?.kind === 'queen' ? 1.85 : 0.85) + fly * 2.1 + duck * 0.4, -8);
      const k = ease(swoop); if (k < 1) { const s = V(3.6, 1.6, -3.2); const mid = V(6.5, 3.2, 3); p.copy(s.multiplyScalar((1 - k) ** 2).add(mid.multiplyScalar(2 * k * (1 - k))).add(p.multiplyScalar(k * k))); t.lerp(V(sim.x, 1.1, 0), 1 - k); }
      camPos.copy(p); camAim.copy(t);
      if (mode === 'results' || (sim.phase === 'won' && sim.phaseT > 0.4)) { win = Math.min(1, win + dt / 1.6); const a = Math.sin(time * 0.3) * 0.25, e = ease(win), side = cam.aspect > 1.2 && mode === 'results' ? 1 : 0; camPos.lerp(V(Math.sin(a) * 4.8 + sim.x, 1.8, Math.cos(a) * 4.8), e); camAim.lerp(V(sim.x + side * 2.9, 1.3, 0), e); } else win = 0;
    }
    const sh = trauma * trauma; cam.position.copy(camPos).add(tmp.set(Math.sin(time * 71) * 0.28 * sh, Math.sin(time * 83 + 1) * 0.24 * sh, 0)); cam.lookAt(camAim); cam.rotateZ(Math.sin(time * 61) * 0.02 * sh - (inMenu ? 0 : (sim.lane * LANE_W - sim.x) * 0.008));
    fov += ((stage.rush * 15 + kick * 2) - fov) * (1 - Math.exp(-dt * 10)); const F = (inMenu ? 38 : 59) + fov + (inMenu ? 0 : (cam.aspect < 1 ? 10 : 0)); if (Math.abs(F - cam.fov) > 0.01) { cam.fov = F; cam.updateProjectionMatrix(); }
    stage.render(dt, time, dist);
  }
  let duck = 0, bossCam = 0, fly = 0, win = 0, held = false;

  menu();
  // Warm every shader before the first frame the player sees, including things that only appear later.
  stage.camera.position.set(0, 4, 7); stage.camera.lookAt(0, 1, -8); await stage.warm();
  if (DEV || params.has('test')) { // ?test turns the helpers on in the published game too: ?test&level=…&bot=1 plays a level by itself
    const w = window as any; w.game = { sim, stage, start, tick, menu, levels: LEVEL_IDS, setBot: (s = 1) => { bot = new Bot(sim, s); }, hold: () => { held = true; }, get mode() { return mode; } };
    const want = params.get('level') as LevelId | null; if (want && LEVEL_IDS.includes(want)) players.update(players.active.id, { level: want }); // opens locked ones too
    if (params.has('bot')) { start(); bot = new Bot(sim, Number(params.get('bot')) || 1); }
    if (params.has('at')) { if (!params.has('bot')) start(); sim.startAt(Number(params.get('at'))); swoop = 1; }
  }
  const loop = (n: number) => { if (held) { last = n; requestAnimationFrame(loop); return; } frame0(n); };
  const frame0 = (n: number) => { const dt = Math.min(0.05, Math.max(0.0001, (n - last) / 1000)); last = n; tick(dt); requestAnimationFrame(loop); };
  last = performance.now(); requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); const d = document.createElement('p'); d.className = 'td-toast'; d.textContent = tr('error.boot'); document.body.append(d); });
