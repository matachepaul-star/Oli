import { levelText } from './levels.ts';
import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';
import './ui.css';
import { icons } from './icons.ts';
import { guideCards } from './howto.ts';
import { avatar, chipHtml, createPlayersDialog, ico } from './players.ts';
import { players, record, unlocked } from '../players.ts';
import { CHAPTER_IDS, chapterLevelIds, chapterPosition, LEVEL_IDS, nextLevel, type LevelId, type ThemeId } from '../game/level.ts';
import { DIFFICULTIES, POINTS, type Difficulty } from '../game/difficulty.ts';
import { formatNumber as num, formatTimes, GAME_NAME, getLang, HERO_NAME, onLangChange, setLang, t, upper, type Lang, type TextKey } from '../i18n.ts';
import type { ControlMode, HudState, Popup, RunResult, Ui, UiCallbacks } from '../contracts.ts';

type Screen = 'loading' | 'menu' | 'play' | 'pause' | 'results';
type Tone = 'normal' | 'ultra' | 'boss' | 'win';

// ───────────── display text
// Lilita One has no ă ș ț, so those are built from the base letter plus a drawn mark.
const COMPOSED: Record<string, [string, 'breve' | 'comma']> = {
  'ă': ['a', 'breve'], 'Ă': ['A', 'breve'], 'ș': ['s', 'comma'], 'Ș': ['S', 'comma'],
  'ț': ['t', 'comma'], 'Ț': ['T', 'comma'], 'ş': ['s', 'comma'], 'Ş': ['S', 'comma'],
  'ţ': ['t', 'comma'], 'Ţ': ['T', 'comma'],
};
const MARK_PATH = { breve: 'M7 5Q16 17 25 5', comma: 'M17 5Q19 11 12 16' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** HTML for a string set in the display font. */
function disp(text: string): string {
  const word = (w: string) => Array.from(w, (ch) => {
    const c = COMPOSED[ch];
    if (!c) return esc(ch);
    const [base, mark] = c;
    const cap = base !== base.toLowerCase() ? ' cap' : '';
    return `<span class="dc ${mark}${cap}">${base}<svg viewBox="0 0 32 22" aria-hidden="true">` +
      `<path class="o" d="${MARK_PATH[mark]}"/><path class="f" d="${MARK_PATH[mark]}"/></svg></span>`;
  }).join('');
  const html = text.split(' ').map((w) => `<span class="w">${word(w)}</span>`).join(' ');
  return `<span class="disp" aria-hidden="true">${html}</span><span class="sr">${esc(text)}</span>`;
}

function make<T extends HTMLElement = HTMLDivElement>(cls: string, html = '', tag = 'div'): T {
  const e = document.createElement(tag) as T;
  e.className = cls;
  e.innerHTML = html;
  return e;
}
const q = <T extends Element = HTMLElement>(root: Element, sel: string) => root.querySelector(sel) as unknown as T;
const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
/** Set once the player has confirmed the "Cum te miști" guide. */
const HOWTO = 'robolt.howto.v1';
/** How this device is played; the camera until somebody picks the keyboard. */
const INPUT = 'robolt.input.v1', MODES: ControlMode[] = ['camera', 'keys'];
const storedMode = (): ControlMode => { try { return localStorage.getItem(INPUT) === 'keys' ? 'keys' : 'camera'; } catch { return 'camera'; } };
/** Sound on this device: the level and whether it is on, kept apart so that turning it back on restores the level. */
const SOUND = 'robolt.sound.v1';
const storedSound = (): { on: boolean; vol: number } => {
  try {
    const s = JSON.parse(localStorage.getItem(SOUND) ?? 'null');
    if (s && typeof s.on === 'boolean' && Number.isFinite(s.vol)) return { on: s.on, vol: clamp01(s.vol) };
  } catch { /* private mode or damaged */ }
  return { on: true, vol: 1 };
};
/** Every chapter has the same number of levels. */
const LEVELS_IN_ROW = chapterLevelIds(CHAPTER_IDS[0]).length;
const howtoSeen = () => { try { return localStorage.getItem(HOWTO) === '1'; } catch { return false; } };

let logoId = 0;
// each copy needs its own gradient: a paint server inside a display:none screen does not render
const logo = (id = `td-gold-${++logoId}`) => `
<svg class="logo" viewBox="0 48 620 212" role="img" aria-label="${GAME_NAME}">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFDFB"/><stop offset=".5" stop-color="#FFE3F2"/>
    <stop offset=".54" stop-color="#FFB0DA"/><stop offset="1" stop-color="#C98CFF"/>
  </linearGradient></defs>
  <g class="streaks" stroke="#23263A" stroke-width="6" stroke-linecap="round">
    <rect x="10" y="92" width="92" height="17" rx="8" fill="#FF86C2"/>
    <rect x="40" y="124" width="52" height="15" rx="7" fill="#FFE27A"/>
    <rect x="4" y="158" width="88" height="19" rx="9" fill="#72E3D8"/>
    <rect x="34" y="191" width="54" height="15" rx="7" fill="#B49BFF"/>
  </g>
  <g transform="skewX(-10)" font-family="'Lilita One', sans-serif" stroke-linejoin="round">
    ${[[GAME_NAME, 152 + (450 - Math.min(450, GAME_NAME.length * 95)) / 2, 204, 176, Math.min(450, GAME_NAME.length * 95)]].map(([t, x, y, size, len]) => `
    <g font-size="${size}">
      <text x="${x}" y="${+y + 13}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="#23263A" stroke="#23263A" stroke-width="34">${t}</text>
      <text x="${x}" y="${+y + 7}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="#8A3A78" stroke="#8A3A78" stroke-width="20">${t}</text>
      <text x="${x}" y="${y}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="#D46AB4" stroke="#D46AB4" stroke-width="20">${t}</text>
      <text x="${x}" y="${y}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="url(#${id})" stroke="#23263A" stroke-width="5" paint-order="stroke">${t}</text>
    </g>`).join('')}
  </g>
  <g transform="translate(520 178) scale(3.2) rotate(10 12 12)">${icons.star.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
</svg>`;

const soundCtl = `<div class="snd" role="group" data-aria="sound.title"><button type="button" class="bMute" data-title="sound.title"></button><input type="range" class="vol" min="0" max="100" step="5" data-aria="sound.volume"></div>`;
const kc = (k: string, wide = false) => `<kbd class="kc${wide ? ' wide' : ''}">${k}</kbd>`;

export function createUi(root: HTMLElement, cb: UiCallbacks): Ui {
  const el = make('td');
  el.dataset.screen = 'none';

  // ───────────── HUD
  const hud = make('hud', `
    <div class="tl">
      <div class="scoreRow">
        <div class="score"><span class="scoreNum">0</span></div>
        <div class="combo" data-mult="1">
          <svg viewBox="0 0 40 40"><circle class="back" cx="20" cy="20" r="16"/><circle class="ring" cx="20" cy="20" r="16" pathLength="100" transform="rotate(-90 20 20)"/></svg>
          <b class="mult">×1</b>
        </div>
      </div>
      <div class="hearts" role="img" data-aria="hud.lives"></div>
    </div>
    <div class="top">
      <div class="road">
        <div class="track"><div class="fill"></div></div>
        <div class="pips"></div>
        <div class="marker">${icons.hero}</div>
        <div class="goal">${icons.flag}</div>
      </div>
      <div class="boss" hidden>
        <div class="bossName">${icons.crown}<span></span></div>
        <div class="bossBar"><div class="ghost"></div><div class="hp"></div><div class="marks"></div></div>
      </div>
    </div>
    <div class="tr">
      <button class="round bPause" data-aria="hud.pause" data-title="hud.pause">${icons.pause}</button>
      <button class="round bMute" data-title="sound.title"></button>
    </div>
    <div class="ultra" role="img" data-aria="ultra.name" hidden>
      <div class="uBtn">
        <div class="uGlow"></div>
        <svg class="uRing" viewBox="0 0 40 40"><circle class="back" cx="20" cy="20" r="17.500"/><circle class="ring" cx="20" cy="20" r="17.500" pathLength="100" transform="rotate(-90 20 20)"/></svg>
        <div class="uIcon">${icons.ultra}</div>
      </div>
      <span class="uLabel" data-t="ultra.label"></span>
      ${kc('E')}
    </div>`);

  const scoreNum = q(hud, '.scoreNum');
  const combo = q(hud, '.combo');
  const multEl = q(hud, '.mult');
  const ring = q<SVGCircleElement>(hud, '.ring');
  const hearts = q(hud, '.hearts');
  const road = q(hud, '.road');
  const roadFill = q(hud, '.road .fill');
  const marker = q(hud, '.marker');
  const pips = q(hud, '.pips');
  const boss = q(hud, '.boss');
  const bossHp = q(hud, '.boss .hp');
  const bossGhost = q(hud, '.boss .ghost');
  const ultra = q(hud, '.ultra');
  const uBtn = q(hud, '.uBtn');
  const uRing = q<SVGCircleElement>(hud, '.uRing .ring');

  // cached HUD values, so that hud() touches the DOM only on change
  let shown = 0, sScore = '0', sMult = 1, sFrac = -1, sHearts = -1, sMax = -1, sCharge = -1, sUltra = 'hidden';
  let sProg = -1, sPips = '', sBoss = -1, bossOn = false;

  // ───────────── popups, hint, banner, hurt
  const popups = make('popups');
  const pool = Array.from({ length: 16 }, () => popups.appendChild(make('pop')));
  let popNext = 0;
  const hintEl = make('hint');
  hintEl.setAttribute('role', 'status');
  let sHint = '';
  const bannerEl = make('banner', `
    <div class="band"></div><div class="word" role="status"></div>`);
  const bannerWord = q(bannerEl, '.word');
  let bannerAnims: Animation[] = [];
  const hurtEl = make('hurtFx');

  // ───────────── screens
  const loading = make('screen loading', `
    ${logo()}
    <div class="loadBar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="loadFill"></div></div>
    <p class="loadText"><span data-t="loading"></span> <b>0%</b></p>`);

  const menu = make('screen menu', `
    <div class="menuTop">
      ${soundCtl}
      <div class="best">${icons.star}<span data-t="menu.best"></span><b>0</b></div>
      <div class="langs" role="group" data-aria="lang.label">
        <button type="button" class="bLang" data-lang="en" lang="en" aria-label="English">EN</button>
        <button type="button" class="bLang" data-lang="ro" lang="ro" aria-label="Română">RO</button>
      </div>
      <button type="button" class="btn plain bFull"></button>
    </div>
    <div class="col">
      ${logo()}
      <p class="tag" data-t="menu.tag"></p>
      <div class="whoRow">
        <button type="button" class="who" aria-haspopup="dialog"></button>
        <div class="diff" role="radiogroup" data-aria="difficulty.label">
          ${DIFFICULTIES.map((d) => `<button type="button" role="radio" class="bDiff" data-diff="${d}"><span data-t="difficulty.${d}"></span><small></small></button>`).join('')}
        </div>
      </div>
      <div class="lvl" role="group" data-aria="level.label">
        <div class="chaps" role="radiogroup" data-aria="chapter.label">
          ${CHAPTER_IDS.map((c) => `<button type="button" role="radio" class="bChap" data-chapter="${c}"></button>`).join('')}
        </div>
        <div class="lvls" role="radiogroup" data-aria="level.label">
          ${Array.from({ length: LEVELS_IN_ROW }, (_, i) => `<button type="button" role="radio" class="bLvl" data-index="${i}"></button>`).join('')}
        </div>
        <div class="lvlText" role="status"></div>
      </div>
      <div class="actions">
        <div class="playRow">
          <button class="btn primary bPlay">${icons.play}<span class="lbl"><span class="dw" data-td="menu.play"></span></span>${kc('Enter', true)}</button>
          <button type="button" class="btn secondary bMode" aria-haspopup="menu" aria-expanded="false"></button>
          <div class="modes" role="menu" data-aria="mode.label" hidden>
            ${MODES.map((m) => `<button type="button" role="menuitemradio" tabindex="-1" data-mode="${m}">${icons[m === 'camera' ? 'camera' : 'keys']}<span data-t="mode.${m}"></span></button>`).join('')}
          </div>
        </div>
      </div>
      <div class="helpRow">
        <button class="btn plain bHow">${icons.body}<span class="lbl"><span class="dw" data-td="how.title"></span></span></button>
        ${soundCtl}
      </div>
      <ul class="legend" data-aria="menu.controls">
        <li><span class="ks">${kc('←')}${kc('→')}</span><span data-t="legend.lanes"></span></li>
        <li><span class="ks">${kc('↑')}</span><span data-t="legend.jump"></span></li>
        <li><span class="ks">${kc('↓')}</span><span data-t="legend.duck"></span></li>
        <li><span class="ks">${kc('Space', true)}${kc('F')}</span><span data-t="legend.strike"></span></li>
        <li><span class="ks">${kc('D')}</span><span data-t="legend.shield"></span></li>
        <li><span class="ks">${kc('E')}</span><span data-t="legend.ultra"></span></li>
      </ul>
    </div>`);

  const pause = make('screen pause dim', `
    <div class="card" role="dialog" data-aria="pause.title">
      <h2 data-td="pause.title"></h2>
      <p class="sub" data-t="pause.sub"></p>
      <div class="actions">
        <button class="btn primary bResume">${icons.play}<span class="lbl"><span class="dw" data-td="pause.resume"></span></span></button>
        <button class="btn secondary bRestart">${icons.restart}<span class="lbl"><span class="dw" data-td="pause.restart"></span></span></button>
        <button class="btn plain bHow">${icons.body}<span class="lbl"><span class="dw" data-td="how.title"></span></span></button>
        <div class="pair">
          <button class="btn plain bMenu">${icons.home}<span class="lbl"><span class="dw" data-td="menu"></span></span></button>
        </div>
        ${soundCtl}
      </div>
    </div>`);

  const results = make('screen results dim', `
    <div class="card" role="dialog" data-aria="results.title">
      <h2></h2>
      <p class="resLevel"></p>
      <div class="stars" role="img"></div>
      <div class="total"><span class="totalNum">0</span></div>
      <div class="record"></div>
      <dl class="stats"></dl>
      <p class="opened" hidden></p>
      <div class="actions row">
        <button class="btn primary bNext" hidden>${icons.play}<span class="lbl"><span class="dw" data-td="level.next"></span></span>${kc('Enter', true)}</button>
        <button class="btn primary bAgain">${icons.restart}<span class="lbl"><span class="dw" data-td="results.again"></span></span>${kc('Enter', true)}</button>
        <button class="btn plain bMenu">${icons.home}<span class="lbl"><span class="dw" data-td="menu"></span></span></button>
      </div>
    </div>`);

  const cameraSlot = make('cameraSlot');

  const guide = make('howto', `
    <div class="hwPanel" role="dialog" aria-modal="true" data-aria="how.title">
      <header>
        <button class="round bBack" data-aria="back" data-title="back.esc">${icons.back}</button>
        <div><h2 data-td="how.title"></h2><p data-t="how.mirror"></p></div>
      </header>
      <ul class="hwGrid" tabindex="0" data-aria="how.moves"></ul>
      <footer><button class="btn primary bGot">${icons.play}<span class="lbl"><span class="dw" data-td="how.got"></span></span></button></footer>
    </div>`);
  guide.hidden = true;
  const guideList = q(guide, '.hwGrid');

  const who = createPlayersDialog(esc, () => closeModal());

  el.append(hurtEl, hud, popups, hintEl, loading, menu, pause, results, bannerEl, cameraSlot, guide, who.el);
  root.appendChild(el);

  // ───────────── state
  let screen: Screen | 'none' = 'none';
  let shownAt = 0;
  let countRaf = 0;
  let focusTimer = 0;

  // ───────────── language: static markup names its text with data-* keys
  let hMax = 0, hNow = 0;
  const aria = (e: Element, key: TextKey) => { e.setAttribute('data-aria', key); e.setAttribute('aria-label', t(key)); };
  function applyLang() {
    el.lang = getLang();
    const each = (attr: string, fn: (e: HTMLElement, key: TextKey) => void) => {
      for (const e of el.querySelectorAll<HTMLElement>(`[data-${attr}]`)) fn(e, e.getAttribute(`data-${attr}`) as TextKey);
    };
    each('t', (e, k) => { e.textContent = t(k, { hero: HERO_NAME }); });
    each('td', (e, k) => { e.innerHTML = disp(t(k)); });
    each('aria', (e, k) => e.setAttribute('aria-label', t(k)));
    each('title', (e, k) => { e.title = t(k); });
    for (const b of el.querySelectorAll<HTMLElement>('.bLang')) b.setAttribute('aria-pressed', String(b.dataset.lang === getLang()));
    drawPlayer();
    drawFull();
    drawSound();
    drawMode();
    scoreNum.textContent = sScore = num(shown);
    if (hMax) hearts.setAttribute('aria-label', t('hud.livesCount', { n: hNow, max: hMax }));
    if (!guide.hidden) drawGuide();
    if (!who.el.hidden) who.render();
  }

  // sound: the on/off button (also in the game) and the volume slider (menu and pause) show one shared state
  const sound = storedSound();
  const level = () => (sound.on ? sound.vol : 0);
  function drawSound() {
    const v = Math.round(level() * 100);
    for (const b of el.querySelectorAll<HTMLElement>('.bMute')) {
      b.innerHTML = v ? icons.sound : icons.muted;
      b.setAttribute('aria-pressed', String(!v));
      aria(b, v ? 'sound.off' : 'sound.on');
    }
    for (const r of el.querySelectorAll<HTMLInputElement>('.vol')) {
      r.value = String(v);
      r.style.setProperty('--v', `${v}%`);
      r.setAttribute('aria-valuetext', `${v}%`);
    }
  }
  function setSound(on: boolean, vol: number) {
    sound.on = on; sound.vol = vol;
    try { localStorage.setItem(SOUND, JSON.stringify(sound)); } catch { /* private mode */ }
    drawSound();
    cb.onVolume(level(), true);
  }
  for (const r of el.querySelectorAll<HTMLInputElement>('.vol')) {
    // dragging to zero turns the sound off but remembers the last level that could be heard
    r.addEventListener('input', () => { const v = Number(r.value) / 100; setSound(v > 0, v || sound.vol); });
    r.addEventListener('pointerup', () => r.blur()); // after a drag, Enter means Play again
  }

  // one Play button; the drop-down beside it says with what
  let input = storedMode();
  const modeBtn = q<HTMLButtonElement>(menu, '.bMode'), modeList = q(menu, '.modes');
  function drawMode() {
    modeBtn.innerHTML = `${icons[input === 'camera' ? 'camera' : 'keys']}<span class="modeName">${t(`mode.${input}`)}</span>${ico.down}`;
    modeBtn.setAttribute('aria-label', `${t('mode.label')}: ${t(`mode.${input}`)}`);
    q(menu, '.bPlay').setAttribute('aria-label', t(input === 'camera' ? 'menu.withCamera' : 'menu.withKeys')); // the selector beside it shows the same thing
    el.dataset.input = input; // the key list is for keyboard players, "How to move" for camera players
    for (const b of modeList.querySelectorAll<HTMLElement>('button')) b.setAttribute('aria-checked', String(b.dataset.mode === input));
  }
  function openModes(on: boolean, refocus = false) {
    modeList.hidden = !on; modeBtn.setAttribute('aria-expanded', String(on));
    if (on) q<HTMLElement>(modeList, `[data-mode="${input}"]`).focus({ preventScroll: true }); else if (refocus) modeBtn.focus({ preventScroll: true });
  }
  modeBtn.addEventListener('click', () => openModes(!!modeList.hidden));
  modeList.addEventListener('click', (e) => {
    const m = (e.target as Element).closest<HTMLElement>('[data-mode]')?.dataset.mode as ControlMode | undefined; if (!m) return;
    input = m; try { localStorage.setItem(INPUT, m); } catch { /* private mode */ }
    drawMode(); openModes(false); (levelOpen() ? q<HTMLElement>(menu, '.bPlay') : modeBtn).focus({ preventScroll: true });
  });
  modeList.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); openModes(false, true); return; }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault(); const all = [...modeList.querySelectorAll<HTMLElement>('button')]; all[(all.indexOf(document.activeElement as HTMLElement) + 1) % all.length].focus();
  });
  window.addEventListener('pointerdown', (e) => { if (!modeList.hidden && !(e.target as Element).closest?.('.modes, .bMode')) openModes(false); });

  // full screen: the browser can also leave it on its own (Esc), so the button follows the real state
  function drawFull() {
    const on = !!document.fullscreenElement, b = q(menu, '.bFull');
    b.innerHTML = `${on ? icons.unfull : icons.full}<span class="lbl"><span class="dw">${disp(t(on ? 'full.off' : 'full.on'))}</span></span>`;
    b.setAttribute('aria-label', t(on ? 'full.off' : 'full.on'));
    b.hidden = !document.fullscreenEnabled; // iPhones have no full screen for pages
  }
  document.addEventListener('fullscreenchange', drawFull);

  // the level picker: a locked level can be looked at, but only an open one is stored and played
  let seen = players.active.level, seenBy = '';
  const isOpen = (l: LevelId) => l === players.active.level || unlocked(players.active, l);
  const levelOpen = () => isOpen(seen);
  function drawLevel() {
    const p = players.active, by = `${p.id} ${p.level}`;
    if (by !== seenBy) { seenBy = by; seen = p.level; } // another player, or another stored level
    const { theme } = chapterPosition(seen), ids = chapterLevelIds(theme), open = levelOpen();
    // one tab stop for each row; the arrows move inside it
    const draw = (b: HTMLElement, on: boolean, locked: boolean, html: string, label: string) => {
      if (b.innerHTML !== html) b.innerHTML = html;
      b.setAttribute('aria-checked', String(on));
      b.setAttribute('aria-label', label);
      b.classList.toggle('locked', locked);
      b.tabIndex = on ? 0 : -1;
    };
    for (const b of menu.querySelectorAll<HTMLElement>('.bChap')) {
      const c = b.dataset.chapter as ThemeId, locked = !chapterLevelIds(c).some(isOpen), name = t(`chapter.${c}`);
      draw(b, c === theme, locked, `${locked ? icons.lock : ''}<span>${name}</span>`, locked ? `${name}. ${lockText(chapterLevelIds(c)[0])}` : name);
    }
    menu.querySelectorAll<HTMLElement>('.bLvl').forEach((b, i) => {
      const l = ids[i], locked = !isOpen(l);
      draw(b, l === seen, locked, `${locked ? icons.lock : ''}<span>${i + 1}</span>`, locked ? `${levelText(l)}. ${lockText(l)}` : levelText(l));
    });
    const html = `<b>${t(`level.${seen}`)}</b>${open ? '' : `<small>${lockText(seen)}</small>`}`;
    const text = q(menu, '.lvlText');
    if (text.innerHTML !== html) text.innerHTML = html;
    q<HTMLButtonElement>(menu, '.bPlay').disabled = !open;
  }
  /** What opens a locked level. The chapter is named only when it is another one. */
  function lockText(l: LevelId): string {
    const before = LEVEL_IDS[LEVEL_IDS.indexOf(l) - 1];
    if (!before) return '';
    return t('level.locked', { name: chapterPosition(before).theme === chapterPosition(l).theme ? t(`level.${before}`) : levelText(before) });
  }
  function pickLevel(l: LevelId | undefined) {
    if (!l) return;
    seen = l;
    if (levelOpen() && l !== players.active.level) players.update(players.active.id, { level: l }); // redraws through onChange
    else drawPlayer();
  }
  /** A chapter opens at the chosen level if it holds it, else at the furthest open one; a locked chapter at its first. */
  function pickChapter(c: ThemeId | undefined) {
    if (!c || c === chapterPosition(seen).theme) return;
    const ids = chapterLevelIds(c);
    pickLevel(ids.find((l) => l === players.active.level) ?? ids.filter(isOpen).at(-1) ?? ids[0]);
  }

  // the chip, the level, the best score and the results name all follow the active player
  function drawPlayer() {
    const p = players.active, chip = q(menu, '.who');
    chip.innerHTML = chipHtml(p, esc);
    chip.setAttribute('aria-label', t('players.chip', { name: p.name }));
    for (const b of menu.querySelectorAll<HTMLElement>('.bDiff')) {
      const on = b.dataset.diff === p.difficulty;
      q(b, 'small').textContent = formatTimes(POINTS[b.dataset.diff as Difficulty]);
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1; // one tab stop for the group; the arrows move inside it
    }
    drawLevel();
    const best = levelOpen() ? record(p) : 0;
    q(menu, '.best b').textContent = num(best);
    q(menu, '.best').hidden = best <= 0;
    const name = results.querySelector('.recWho');
    if (name) name.innerHTML = `${avatar(p, esc)}<span>${esc(p.name)}</span><span class="recDiff">${t(`difficulty.${p.difficulty}`)} ${formatTimes(POINTS[p.difficulty])}</span>`;
  }

  // ───────────── modal overlays ("Cum te miști", "Who's playing?"), on top of the menu or the pause screen
  let modal: HTMLElement | null = null;
  let guideThen: (() => void) | null = null;
  let opener: HTMLElement | null = null;
  function openModal(m: HTMLElement) {
    opener = document.activeElement as HTMLElement | null;
    modal = m;
    m.hidden = false;
    for (const c of el.children) (c as HTMLElement).inert = c !== m;
  }
  function closeModal(refocus = true) {
    if (!modal) return;
    modal.hidden = true;
    if (modal === guide) { guideThen = null; guideList.innerHTML = ''; }
    else who.clear();
    modal = null;
    for (const c of el.children) (c as HTMLElement).inert = false;
    if (refocus && opener && el.contains(opener)) opener.focus({ preventScroll: true });
  }
  const drawGuide = () => { guideList.innerHTML = guideCards(reduced.matches); };
  function openGuide(then: (() => void) | null = null) {
    guideThen = then;
    drawGuide();
    openModal(guide);
    guideList.scrollTop = 0;
    q<HTMLButtonElement>(guide, '.bGot').focus({ preventScroll: true });
  }
  reduced.addEventListener('change', () => { if (!guide.hidden) drawGuide(); });
  // capture phase: while a modal is open no key may reach the menu, the pause screen or the game
  window.addEventListener('keydown', (e) => {
    if (!modal) return;
    e.stopImmediatePropagation();
    if (modal === who.el && who.onKey(e)) return;
    if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); if (!e.repeat) closeModal(); return; }
    // a held Enter or Space must not click through
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  }, true);
  window.addEventListener('keyup', (e) => { if (modal) e.stopImmediatePropagation(); }, true);

  function setScreen(s: Screen, focus?: string, focusDelay = 0) {
    closeModal(false);
    openModes(false);
    screen = s;
    shownAt = performance.now();
    el.dataset.screen = s;
    cancelAnimationFrame(countRaf);
    clearTimeout(focusTimer);
    const a = document.activeElement as HTMLElement | null;
    if (a && el.contains(a)) a.blur();
    if (s !== 'play' && s !== 'pause') {
      api.hint(null);
      clearFx();
    }
    if (focus) {
      const f = () => q<HTMLButtonElement>(el, focus).focus({ preventScroll: true });
      if (focusDelay) focusTimer = window.setTimeout(f, focusDelay);
      else f();
    }
  }
  function clearFx() {
    for (const p of pool) for (const a of p.getAnimations()) a.cancel();
    for (const a of bannerAnims) a.cancel();
    bannerEl.classList.remove('on');
    for (const a of hurtEl.getAnimations()) a.cancel();
  }

  // ───────────── events
  const click = (sel: string, fn: () => void) => {
    for (const b of el.querySelectorAll<HTMLButtonElement>(sel)) {
      b.addEventListener('click', (e) => {
        // drop focus after a mouse/touch click so that Space keeps meaning "strike"
        if (e.detail > 0) b.blur();
        fn();
      });
    }
  };
  const play = (m: ControlMode) => cb.onPlay(m);
  const go = () => {
    if (!levelOpen()) return;
    if (input === 'camera' && !howtoSeen()) openGuide(() => play('camera'));
    else play(input);
  };
  click('.bPlay', go);
  click('.bHow', () => openGuide());
  click('.bBack', () => closeModal());
  click('.who', () => { openModal(who.el); who.open(); });
  click('.bGot', () => {
    try { localStorage.setItem(HOWTO, '1'); } catch { /* private mode */ }
    const then = guideThen;
    closeModal(!then);
    then?.();
  });
  for (const l of ['en', 'ro'] satisfies Lang[]) click(`.bLang[data-lang="${l}"]`, () => setLang(l));
  const setDifficulty = (d: Difficulty) => players.update(players.active.id, { difficulty: d });
  for (const d of DIFFICULTIES) click(`.bDiff[data-diff="${d}"]`, () => setDifficulty(d));
  // the keys a radio group owns stay in it: they must not reach the menu shortcuts or the game
  const diff = q(menu, '.diff');
  const STEP: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
  diff.addEventListener('keydown', (e) => {
    const step = STEP[e.key];
    if (!step && e.key !== 'Enter' && e.key !== ' ') return;
    e.stopPropagation(); // Enter and Space still click the focused radio
    if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const n = DIFFICULTIES.length, d = DIFFICULTIES[(DIFFICULTIES.indexOf(players.active.difficulty) + step + n) % n];
    setDifficulty(d);
    q<HTMLButtonElement>(diff, `[data-diff="${d}"]`).focus();
  });
  for (const c of CHAPTER_IDS) click(`.bChap[data-chapter="${c}"]`, () => pickChapter(c));
  for (let i = 0; i < LEVELS_IN_ROW; i++) click(`.bLvl[data-index="${i}"]`, () => pickLevel(chapterLevelIds(chapterPosition(seen).theme)[i]));
  // left and right move in the row (the levels go on into the next chapter), up and down change the row
  q(menu, '.lvl').addEventListener('keydown', (e) => {
    const step = STEP[e.key];
    if (!step && e.key !== 'Enter' && e.key !== ' ') return;
    e.stopPropagation(); // Enter and Space still click the focused button
    if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    let row = (e.target as Element).closest('.chaps') ? '.chaps' : '.lvls';
    if (e.key === 'ArrowUp') row = '.chaps';
    else if (e.key === 'ArrowDown') row = '.lvls';
    else if (row === '.chaps') pickChapter(CHAPTER_IDS[CHAPTER_IDS.indexOf(chapterPosition(seen).theme) + step]);
    else pickLevel(LEVEL_IDS[LEVEL_IDS.indexOf(seen) + step]);
    q<HTMLButtonElement>(menu, `${row} [aria-checked="true"]`).focus({ preventScroll: true });
  });
  q(menu, '.bFull').addEventListener('click', (e) => {
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => { /* refused: stay as we are */ });
    if (e.detail) (e.currentTarget as HTMLElement).blur(); // after a mouse click, Enter means Play again
  });
  click('.bPause', () => cb.onPause());
  click('.bResume', () => cb.onResume());
  click('.bRestart', () => cb.onRestart());
  click('.bAgain', () => cb.onRestart());
  /** After a win: the level that comes next, null after the last one. */
  let upNext: LevelId | null = null;
  const playNext = () => {
    if (upNext) players.update(players.active.id, { level: upNext });
    cb.onRestart();
  };
  click('.bNext', playNext);
  click('.bMenu', () => cb.onMenu());
  click('.bMute', () => setSound(!level(), sound.vol || 0.5));

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (cameraSlot.classList.contains('big')) return;
    // a focused button handles Enter natively
    if (e.target instanceof Element && e.target.closest('button, input, select, textarea, a')) return;
    if (screen === 'menu') go();
    else if (screen === 'pause') cb.onResume();
    else if (screen === 'results' && performance.now() - shownAt > 600) playNext();
    else return;
    e.preventDefault();
  });

  // ───────────── helpers
  const restartAnim = (e: Element, frames: Keyframe[], duration: number, easing = 'cubic-bezier(.2,1.6,.4,1)') => {
    for (const a of e.getAnimations()) if (!(a instanceof CSSAnimation)) a.cancel();
    return e.animate(reduced.matches ? [{ opacity: 0.4 }, { opacity: 1 }] : frames, { duration, easing });
  };

  function buildHearts(n: number, max: number) {
    if (max !== sMax) {
      hearts.innerHTML = Array.from({ length: max }, () => `<span class="heart">${icons.heartEmpty}<span class="live">${icons.heart}</span></span>`).join('');
      sMax = max;
      sHearts = -1;
    }
    const list = hearts.children;
    for (let i = 0; i < list.length; i++) {
      const h = list[i] as HTMLElement;
      const lost = i >= n;
      const was = h.classList.contains('lost');
      if (lost === was) continue;
      h.classList.toggle('lost', lost);
      h.classList.toggle('breaking', lost && sHearts >= 0);
      if (!lost && sHearts >= 0) restartAnim(h, [{ transform: 'scale(.3)' }, { transform: 'scale(1)' }], 420);
    }
    hNow = n; hMax = max;
    hearts.setAttribute('aria-label', t('hud.livesCount', { n, max }));
    sHearts = n;
  }

  // ───────────── API
  const api: Ui = {
    cameraSlot,

    hud(s: HudState) {
      // score counts up towards the real value
      const target = Math.round(s.score);
      if (target < shown) shown = target;
      else if (target > shown) shown += Math.max(1, Math.ceil((target - shown) * 0.16));
      const txt = num(shown);
      if (txt !== sScore) scoreNum.textContent = sScore = txt;

      if (s.mult !== sMult) {
        multEl.textContent = `×${s.mult}`;
        combo.dataset.mult = String(s.mult);
        if (s.mult > sMult) restartAnim(combo, [{ transform: 'scale(1.6) rotate(-14deg)' }, { transform: 'scale(1) rotate(0)' }], 450);
        sMult = s.mult;
      }
      const frac = Math.round(clamp01(s.comboFrac) * 100);
      if (frac !== sFrac) {
        sFrac = frac;
        ring.style.strokeDasharray = `${frac} 100`;
        ring.style.opacity = frac ? '1' : '0';
      }
      if (s.hearts !== sHearts || s.maxHearts !== sMax) buildHearts(s.hearts, s.maxHearts);

      const u = s.ultra;
      const state = !u ? 'hidden' : u.active ? 'active' : u.ready ? 'ready' : 'charging';
      if (state !== sUltra) {
        const was = sUltra;
        sUltra = state;
        ultra.hidden = !u;
        el.classList.toggle('hasUltra', !!u);
        ultra.classList.toggle('ready', state === 'ready');
        ultra.classList.toggle('active', state === 'active');
        aria(ultra, state === 'ready' ? 'ultra.ready' : state === 'active' ? 'ultra.active' : 'ultra.charging');
        // translate: -50% lives in its own CSS property, so these transforms only move and scale
        if (was === 'hidden') restartAnim(ultra, [{ transform: 'translateY(160%) scale(.4)' }, { transform: 'none' }], 620);
        else if (state === 'ready') restartAnim(uBtn, [{ transform: 'scale(1)' }, { transform: 'scale(1.38) rotate(-10deg)', offset: 0.35 }, { transform: 'scale(1)' }], 520);
      }
      if (u) {
        const c = state === 'ready' ? 100 : Math.round(clamp01(u.charge) * 100);
        if (c !== sCharge) {
          sCharge = c;
          uRing.style.strokeDasharray = `${c} 100`;
          uRing.style.opacity = c ? '1' : '0';
        }
      }

      const hasBoss = s.boss !== null;
      if (hasBoss !== bossOn) {
        bossOn = hasBoss;
        boss.hidden = !hasBoss;
        road.hidden = hasBoss;
        sBoss = -1;
        if (s.boss) { const n = q(boss, '.bossName span'), k = s.boss.kind === 'queen' ? 'hud.boss' : `hud.${s.boss.kind}` as const; n.setAttribute('data-td', k); n.innerHTML = disp(t(k)); q(boss, '.marks').innerHTML = s.boss.marks.map(m => `<i style="left:${m * 100}%"></i>`).join(''); }
        if (hasBoss) restartAnim(boss, [{ transform: 'translateY(-140%)' }, { transform: 'translateY(0)' }], 600);
      }
      if (s.boss) {
        const hp = clamp01(s.boss.hp / s.boss.max);
        if (hp !== sBoss) {
          if (sBoss > hp) restartAnim(boss, [{ transform: 'translateX(-10px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], 260, 'ease-out');
          sBoss = hp;
          bossHp.style.transform = bossGhost.style.transform = `scaleX(${hp})`;
        }
      } else {
        const p = Math.round(clamp01(s.progress) * 1000) / 1000;
        const key = s.checkpoints.join();
        if (key !== sPips) {
          sPips = key;
          pips.innerHTML = s.checkpoints.map((c) => `<i style="left:${clamp01(c) * 100}%" data-at="${c}"></i>`).join('');
          sProg = -1;
        }
        if (p !== sProg) {
          sProg = p;
          roadFill.style.transform = `scaleX(${p})`;
          marker.style.transform = `translateX(${p * 100}%)`;
          for (const i of pips.children as HTMLCollectionOf<HTMLElement>) i.classList.toggle('done', p >= +i.dataset.at!);
        }
      }
    },

    popup(kind: Popup, text: string, x: number, y: number) {
      const p = pool[popNext];
      popNext = (popNext + 1) % pool.length;
      for (const a of p.getAnimations()) a.cancel();
      p.className = `pop k-${kind}`;
      const calm = kind === 'info';
      p.innerHTML = disp(text);
      p.style.left = `clamp(5.5rem, ${clamp01(x) * 100}%, 100% - 5.5rem)`;
      p.style.top = `clamp(3rem, ${clamp01(y) * 100}%, 100% - 3rem)`;
      const tilt = kind === 'hurt' || calm ? 0 : ((popNext % 2 ? 1 : -1) * (kind === 'near' ? 10 : 6));
      const at = (dy: number, s: number, r = tilt) => `translate(-50%, -50%) translateY(${dy}px) rotate(${r}deg) scale(${s})`;
      const frames: Keyframe[] = calm
        ? [{ opacity: 0, transform: at(6, 1) }, { opacity: 1, transform: at(0, 1), offset: 0.12 }, { opacity: 1, transform: at(0, 1), offset: 0.82 }, { opacity: 0, transform: at(-8, 1) }]
        : reduced.matches
        ? [{ opacity: 1, transform: at(0, 1) }, { opacity: 1, transform: at(0, 1), offset: 0.8 }, { opacity: 0, transform: at(0, 1) }]
        : [
            { opacity: 0, transform: at(14, 0.3, tilt * 3) },
            { opacity: 1, transform: at(-6, 1.22), offset: 0.18 },
            { opacity: 1, transform: at(-14, 1), offset: 0.32 },
            { opacity: 1, transform: at(-38, 1), offset: 0.74 },
            { opacity: 0, transform: at(-74, 0.86) },
          ];
      p.animate(frames, { duration: calm ? 1600 : kind === 'ultra' || kind === 'chain' ? 1100 : 850, easing: 'ease-out' });
    },

    hint(h) {
      const key = h ? `${h.icon}|${h.key}|${h.text}` : '';
      if (key === sHint) return;
      sHint = key;
      hintEl.classList.toggle('on', !!h);
      if (!h) return;
      hintEl.dataset.icon = h.icon;
      hintEl.innerHTML = `${h.key ? kc(esc(h.key), h.key.length > 1) : ''}<span class="hIcon">${icons[h.icon]}</span><span class="hText">${esc(h.text)}</span>`;
      restartAnim(hintEl, [{ scale: '.5', opacity: 0 }, { scale: '1', opacity: 1 }], 360);
    },

    banner(text: string, tone: Tone = 'normal') {
      for (const a of bannerAnims) a.cancel();
      bannerEl.className = `banner on t-${tone}`;
      const up = upper(text);
      const side = tone === 'boss' ? icons.warning : tone === 'win' ? icons.star : '';
      bannerWord.innerHTML = `${side}<span>${disp(up)}</span>${side}`;
      // long words shrink to fit
      bannerWord.style.setProperty('--len', String(Math.max(5, up.length + (side ? 3 : 0))));
      const dur = tone === 'boss' || tone === 'win' ? 1500 : 900;
      const frames: Keyframe[] = reduced.matches
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
        : [
            { opacity: 0, transform: 'scale(2.4) rotate(-8deg)' },
            { opacity: 1, transform: 'scale(.9) rotate(-3deg)', offset: 0.17 },
            { opacity: 1, transform: 'scale(1.06) rotate(-3deg)', offset: 0.27 },
            { opacity: 1, transform: 'scale(1) rotate(-3deg)', offset: 0.78 },
            { opacity: 0, transform: tone === 'ultra' ? 'scale(1.6, .2)' : 'scale(.6) rotate(4deg)' },
          ];
      const main = bannerWord.animate(frames, { duration: dur, fill: 'both' });
      const back = q(bannerEl, '.band').animate(
        [{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)', offset: 0.15 }, { opacity: 1, transform: 'scaleY(1)', offset: 0.8 }, { opacity: 0, transform: 'scaleY(0)' }],
        { duration: dur, fill: 'both' });
      bannerAnims = [main, back];
      main.onfinish = () => bannerEl.classList.remove('on');
    },

    hurt() {
      restartAnim(hurtEl, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], 520, 'ease-out');
      if (!reduced.matches) restartAnim(hearts, [-9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380, 'linear');
    },

    showLoading(frac: number) {
      if (screen !== 'loading') setScreen('loading');
      const pct = Math.round(clamp01(frac) * 100);
      q(loading, '.loadFill').style.transform = `translateX(${pct - 100}%)`;
      q(loading, '.loadBar').setAttribute('aria-valuenow', String(pct));
      q(loading, '.loadText b').textContent = `${pct}%`;
    },

    showMenu() {
      seenBy = ''; // back to the stored level
      drawPlayer(); // the score comes from the active player, not from the caller
      setScreen('menu', '.menu .bPlay');
    },

    showPlay() {
      setScreen('play');
    },

    showPause() {
      setScreen('pause', '.pause .bResume');
    },

    showResults(r: RunResult) {
      // focus late, so a Space/Enter still held from the run cannot restart it by accident
      const level = players.active.level, next = nextLevel(level);
      upNext = r.won && next && unlocked(players.active, next) ? next : null;
      setScreen('results', upNext ? '.results .bNext' : '.results .bAgain', 900);
      q(results, '.bNext').hidden = !upNext;
      const again = q(results, '.bAgain');
      again.classList.toggle('primary', !upNext);
      again.classList.toggle('secondary', !!upNext);
      q(again, 'kbd').hidden = !!upNext;
      q(results, '.resLevel').textContent = levelText(level);
      const opened = q(results, '.opened');
      // the last level opens nothing: it ends the story
      opened.hidden = next ? !r.unlockedNext : !r.won;
      opened.textContent = next ? t('results.unlocked', { name: levelText(next) }) : t('results.saved');
      results.classList.toggle('won', r.won);
      q(results, 'h2').innerHTML = disp(t(r.won ? 'results.won' : 'tryAgain'));
      const stars = q(results, '.stars');
      stars.setAttribute('aria-label', t('results.stars', { n: r.stars }));
      stars.innerHTML = [0, 1, 2].map((i) => `<span class="star" style="--i:${i}">${icons.starEmpty}${i < r.stars ? `<span class="got">${icons.star}</span>` : ''}</span>`).join('');
      const rec = q(results, '.record');
      rec.classList.toggle('new', r.newBest);
      rec.innerHTML = r.newBest ? `${icons.crown}${disp(t('results.newBest'))}` : `${t('menu.best')}: <b>${num(r.best)}</b>`;
      rec.insertAdjacentHTML('beforeend', '<span class="recWho"></span>');
      drawPlayer();
      const stat = (label: string, value: string) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
      q(results, '.stats').innerHTML =
        stat(t('results.coins'), `${r.orbs}<small>/${r.orbsTotal}</small>`) +
        stat(t('results.bugs'), `${r.smashed}<small>/${r.enemiesTotal}</small>`) +
        stat(t('results.combo'), num(r.maxCombo)) +
        // the freed robots take the place of the perfects, so the card keeps its size
        (r.rescuedTotal ? stat(t('results.rescued'), `${r.rescued}<small>/${r.rescuedTotal}</small>`) : stat(t('results.perfects'), num(r.perfects))) +
        stat(t('results.hits'), num(r.hits)) +
        stat(t('results.deaths'), num(r.deaths));
      const out = q(results, '.totalNum');
      out.textContent = '0';
      const t0 = performance.now() + 250;
      const step = (now: number) => {
        const k = reduced.matches ? 1 : clamp01((now - t0) / 1100);
        out.textContent = num(r.score * (1 - (1 - k) ** 3));
        if (k < 1) countRaf = requestAnimationFrame(step);
      };
      countRaf = requestAnimationFrame(step);
    },
  };
  applyLang();
  onLangChange(applyLang);
  cb.onVolume(level(), false);
  players.onChange(() => { drawPlayer(); if (!who.el.hidden) who.render(); });
  return api;
}
