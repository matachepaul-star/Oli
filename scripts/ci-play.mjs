// Plays the published build in a headless browser, chapter by chapter, with the game's own bot.
//   node scripts/ci-play.mjs OUT URL CHAPTER
// Every level: a look at the start of each section, then the bot plays the last section and the finale to the end.
// The last level of the chapter is played whole, from the first beat to the results screen.
import { chromium } from 'playwright'; import { mkdirSync, writeFileSync } from 'node:fs';
const [out, url, chapter] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = []; let failed = false;
const note = (kind, title, msg) => { console.log(`::${kind} title=${title}::${msg.replace(/\n/g, ' | ')}`); report.push(`${kind.toUpperCase()} ${title}: ${msg}`); if (kind === 'error') failed = true; };

async function open(level) {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }), bad = [];
  p.on('console', m => m.type() === 'error' && bad.push(m.text())); p.on('pageerror', e => bad.push('PAGEERROR ' + e.message));
  p.on('requestfailed', r => { const e = r.failure()?.errorText; if (e !== 'net::ERR_ABORTED') bad.push(`FAILED ${r.url()} ${e}`); });
  await p.addInitScript(() => { localStorage.setItem('robolt.input.v1', 'keys'); localStorage.setItem('robolt.lang.v1', 'ro'); });
  await p.goto(`${url}?test&level=${level}`);
  await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 180000 });
  await p.evaluate(() => { window.__frames = 0; const f = () => { window.__frames++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  return { p, bad };
}
const fps = async (p, ms = 3000) => { const a = await p.evaluate(() => window.__frames); await p.waitForTimeout(ms); return ((await p.evaluate(() => window.__frames)) - a) / (ms / 1000); };
async function finish(p, level, limit) {
  const t0 = Date.now();
  await p.waitForFunction(() => window.game.mode === 'results', null, { timeout: limit, polling: 1000 }).catch(() => {}); // the results come 2.4 s of game time after the win, which is long at 2 frames a second
  const s = await p.evaluate(() => ({ mode: window.game.mode, phase: window.game.sim.phase, hits: window.game.sim.hits, score: window.game.sim.score, beat: Math.round(window.game.sim.beat), world: Math.round(window.game.sim.world) }));
  await p.waitForTimeout(2000); await p.screenshot({ path: `${out}/${level}-end.png` });
  const screen = await p.evaluate(() => document.querySelector('.td')?.dataset.screen);
  return { ...s, screen, secs: Math.round((Date.now() - t0) / 1000) };
}

const levels = await (async () => { const { p } = await open('city'); const l = await p.evaluate(() => window.game.levels); await p.close(); return l; })();
const mine = levels.filter(l => l === chapter || l.startsWith(chapter + '-')), lastOne = mine.includes(chapter) ? chapter : mine[mine.length - 1];
console.log('levels:', mine.join(', '));
for (const level of mine) {
  const { p, bad } = await open(level);
  await p.screenshot({ path: `${out}/${level}-menu.png` });
  await p.evaluate(() => window.game.start()); await p.waitForFunction(() => window.game.mode === 'play', null, { timeout: 30000 });
  const sections = await p.evaluate(() => window.game.sim.level.sections.map(s => s.beat));
  let f = 0;
  if (level !== lastOne) {
    for (const [i, beat] of sections.entries()) {
      await p.evaluate(b => { window.game.sim.startAt(b); window.game.setBot(1); }, beat); await p.waitForTimeout(2500);
      if (i === 0) f = await fps(p); await p.screenshot({ path: `${out}/${level}-s${i}.png` });
    }
    await p.evaluate(b => { window.game.sim.startAt(b); window.game.setBot(1); }, sections[sections.length - 1]);
  } else { await p.evaluate(() => window.game.setBot(1)); f = await fps(p); }
  const r = await finish(p, level, level === lastOne ? 1500000 : 900000);
  const ok = r.phase === 'won' && r.screen === 'results' && bad.length === 0;
  note(ok ? 'notice' : 'error', level, `${ok ? 'jucat până la capăt' : 'PROBLEMĂ'}: phase=${r.phase} screen=${r.screen} hits=${r.hits} score=${r.score} beat=${r.beat} în ${r.secs}s, ${f.toFixed(1)} cadre/s${bad.length ? ' | erori: ' + [...new Set(bad)].slice(0, 6).join(' ; ') : ''}`);
  await p.close();
}
writeFileSync(`${out}/report.txt`, report.join('\n') + '\n'); await b.close(); process.exit(failed ? 1 : 0);
