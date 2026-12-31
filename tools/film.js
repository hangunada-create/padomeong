/* 파도멍 15초 영상 만들기 (내 컴퓨터에서 서버를 띄운 뒤)
   node tools/film.js [장면이름] [출력.mp4]   장면을 안 적으면 주 번호로 돌아가며 고른다.
   필요: playwright, chrome, ffmpeg. 서버는 PORT(기본 3111)에서 돌고 있어야 한다.
   시계를 붙잡고 한 장씩 찍는다: 컴퓨터가 느려도 영상은 끊기지 않는다(대신 몇 분 걸린다). */
const { chromium } = require(process.env.PW || 'playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const PORT = process.env.PORT || 3111, CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const sl = ms => new Promise(r => setTimeout(r, ms));
const SCENES = {
  sunset:   { hash: '#film#at=17:10', title: '노을 지는 대반동', act: async f => { f.goto(1500, 0.55); await sl(300); f.walk(1900, 0.5); } },
  fireworks:{ hash: '#film#fwtest#at=20:31', title: '토요일 밤 불꽃', act: async f => { f.goto(1650, 0.6); f.sit(true); } },
  gohado:   { hash: '#film#gohado#at=14:00', title: '배 타고 고하도', act: async f => { f.cross('gohado'); setTimeout(() => f.walk(f.me().x + 420, 0.8), 3500); } },
  night:    { hash: '#film#at=22:30', title: '랜턴 들고 밤바다', act: async f => { f.goto(500, 0.7); f.walk(900, 0.55); } },
  dawn:     { hash: '#film#at=07:15', title: '새벽 대반동', act: async f => { f.goto(1200, 0.6); f.sit(true); } },
  romantic: { hash: '#film#at=17:55', title: '양 끝에 선 것들', ls: { pm_clue: '6', pm_back: '0,1' }, act: async f => { f.goto(260, 0.6); f.walk(40, 0.55); } },
};
const ORDER = ['sunset', 'fireworks', 'gohado', 'night', 'dawn', 'romantic'];
const week = Math.floor((Date.now() + 9 * 3600e3) / (7 * 864e5));
const name = process.argv[2] && SCENES[process.argv[2]] ? process.argv[2] : ORDER[week % ORDER.length];
const out = path.resolve(process.argv[3] || `padomeong-${name}.mp4`);
(async () => {
  const sc = SCENES[name], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
  const FPS = 30, N = FPS * 15;
  const b = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); p.setDefaultTimeout(120000);
  await p.addInitScript(ls => { localStorage.setItem('pm_letter1', '1'); for (const k in ls) localStorage.setItem(k, ls[k]); }, { pm_name: '파도멍', ...(sc.ls || {}) });
  await p.addInitScript(() => {                        // 가짜 시계: __tick(ms)를 부를 때만 시간이 흐르고 한 장을 그린다
    const D0 = Date.now(), RD = Date, st = window.setTimeout.bind(window); let T = 0, on = false, r0 = performance.now(), q = [], id = 1, tm = [];
    const real = performance.now.bind(performance), cur = () => on ? T : real();
    performance.now = cur;
    window.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(D0 - r0 + cur()); } static now() { return Math.floor(D0 - r0 + cur()); } };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = f => { if (on) { q.push(f); return id++; } return raf(t => { if (on) q.push(f); else f(real()); }); };
    window.setTimeout = (f, ms, ...a) => { if (!on || typeof f !== 'function') return st(f, ms, ...a); tm.push([T + (ms || 0), f, a]); return id++; };
    window.__hold = () => { T = real(); on = true; };
    window.__tick = ms => { T += ms; const due = tm.filter(x => x[0] <= T); tm = tm.filter(x => x[0] > T); for (const x of due) x[1](...x[2]); const now = q; q = []; for (const f of now) f(T); };
  });
  await p.goto(`http://localhost:${PORT}/${sc.hash}`); await sl(2500);
  await p.evaluate(() => __film.enter()); await sl(1200);
  await p.evaluate(() => __hold()); await sl(300);
  await p.evaluate(`(${sc.act.toString()})(window.__film)`.replace(/await sl\((\d+)\);?/g, ''));
  const warm = Math.round((name === 'gohado' ? 2.5 : 1.5) * FPS);
  for (let i = 0; i < warm; i++) await p.evaluate(ms => __tick(ms), 1000 / FPS);
  for (let i = 0; i < N; i++) {
    const d = await p.evaluate(ms => { __tick(ms); return document.getElementById('sea').toDataURL('image/jpeg', 0.93); }, 1000 / FPS);
    fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'));
  }
  await ctx.close(); await b.close();
  const wave = path.join(__dirname, '..', 'public', 'wave.mp3'), off = (week * 13) % 80;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-ss', String(off), '-t', '15', '-i', wave,
    '-filter_complex', '[0:v]scale=1080:1920:flags=lanczos,fade=t=in:d=0.6,fade=t=out:st=14.2:d=0.8[v];[1:a]afade=t=in:d=1,afade=t=out:st=13.5:d=1.5[a]',
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(JSON.stringify({ scene: name, title: sc.title, out }));
})().catch(e => { console.error(e); process.exit(1); });
