/* 파도멍 15초 영상 만들기 (내 컴퓨터에서 서버를 띄운 뒤)
   node tools/film.js [장면이름] [출력.mp4]   장면을 안 적으면 주 번호로 돌아가며 고른다.
   필요: playwright, chrome, ffmpeg. 서버는 PORT(기본 3111)에서 돌고 있어야 한다. */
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
  const b = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1, recordVideo: { dir, size: { width: 540, height: 960 } } });
  const t0 = Date.now(), p = await ctx.newPage();
  await p.addInitScript(ls => { localStorage.setItem('pm_letter1', '1'); for (const k in ls) localStorage.setItem(k, ls[k]); }, { pm_name: '파도멍', ...(sc.ls || {}) });
  await p.goto(`http://localhost:${PORT}/${sc.hash}`); await sl(1500);
  await p.evaluate(() => __film.enter()); await sl(1200);
  await p.evaluate(`(${sc.act.toString()})(window.__film)`.replace(/await sl\((\d+)\);?/g, ''));
  await sl(name === 'gohado' ? 2500 : 1500);
  const start = (Date.now() - t0) / 1000; await sl(15500);
  await ctx.close(); await b.close();
  const webm = fs.readdirSync(dir).filter(f => f.endsWith('.webm')).map(f => path.join(dir, f))[0];
  const wave = path.join(__dirname, '..', 'public', 'wave.mp3'), off = (week * 13) % 80;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(start), '-t', '15', '-i', webm, '-ss', String(off), '-t', '15', '-i', wave,
    '-filter_complex', '[0:v]scale=1080:1920:flags=lanczos,fps=30,fade=t=in:d=0.6,fade=t=out:st=14.2:d=0.8[v];[1:a]afade=t=in:d=1,afade=t=out:st=13.5:d=1.5[a]',
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
  console.log(JSON.stringify({ scene: name, title: sc.title, out }));
})().catch(e => { console.error(e); process.exit(1); });
