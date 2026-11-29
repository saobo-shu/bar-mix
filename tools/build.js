/* =========================================================
   把 index.html / app.css / data.js / app.js 打包成一个单文件
   产物：dist/index.html（托管用）和 dist/调酒台.html（发给别人用）
   跑法：node tools/build.js
   ========================================================= */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const dir = path.join(__dirname, '..');
const dist = path.join(dir, 'dist');

const read = f => fs.readFileSync(path.join(dir, f), 'utf8');

let html = read('dev.html');
const css = read('app.css');
const dataJs = read('data.js');
const refJs = read('ref-recipes.js');
const ibaJs = read('iba-recipes.js');    /* IBA 官方配方，tools/fetch-iba.js 生成 */
const photosJs = read('photos.js');      /* 酒单 AI 示意图路径，assets/.../manifest.json 生成 */
const qrJs = read('qrcode.js');          /* 二维码生成（MIT，见文件头的版权声明） */
const appJs = read('glassware.js') + '\n' + read('app.js');

/* 内联的 JS 里如果出现 </script> 会把标签提前闭合，必须拆开 */
const safe = s => s.replace(/<\/script/gi, '<\\/script');

/* 一个不用外部图片的图标：杯子里三颗颗粒 */
const favicon = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
  '<rect width="64" height="64" rx="12" fill="#efe7d8"/>' +
  '<path d="M18 14 L22 52 L42 52 L46 14" fill="none" stroke="#3b3229" stroke-width="4" stroke-linejoin="round"/>' +
  '<circle cx="28" cy="38" r="4" fill="#d9782e"/><circle cx="37" cy="32" r="4" fill="#6b4322"/>' +
  '<polygon points="33,44 38,49 33,54 28,49" fill="#ffffff" stroke="#3b3229" stroke-width="2"/>' +
  '</svg>');

html = html.replace(/<link rel="stylesheet" href="app\.css">\s*/, '');
html = html.replace(/<script src="data\.js"><\/script>\s*/, '');
html = html.replace(/<script src="ref-recipes\.js"><\/script>\s*/, '');
html = html.replace(/<script src="iba-recipes\.js"><\/script>\s*/, '');
html = html.replace(/<script src="photos\.js"><\/script>\s*/, '');
html = html.replace(/<script src="qrcode\.js"><\/script>\s*/, '');
html = html.replace(/<script src="(?:glassware|app)\.js"><\/script>\s*/g, '');

/* 分享用的 meta + 图标 */
/* 注意：替换文本一定要用函数返回。字符串替换里 $&、$'、$`、$$ 是特殊记号——
   源码里一句 case '$' 就够了：它会被换成"匹配位置之后的整段 HTML"，
   插进去的代码当场废掉（2026-10-13 内嵌二维码库时真踩了这个坑）。 */
html = html.replace('</head>', () =>
  '<link rel="icon" href="' + favicon + '">\n' +
  '<link rel="manifest" href="manifest.webmanifest">\n' +
  '<link rel="apple-touch-icon" href="icon-192.png">\n' +
  '<meta name="description" content="挑材料倒进杯子，实时看风味图、评分和调节建议。不用登录、不用联网、不用装东西。">\n' +
  '<meta property="og:title" content="调酒台 · 风味配比实验室">\n' +
  '<meta property="og:description" content="挑材料倒进杯子，实时看风味图、评分和调节建议。">\n' +
  '<style>\n' + css + '\n</style>\n</head>');

html = html.replace('</body>', () =>
  '<script>\n' + safe(dataJs) + '\n</script>\n' +
  '<script>\n' + safe(refJs) + '\n</script>\n' +
  '<script>\n' + safe(ibaJs) + '\n</script>\n' +
  '<script>\n' + safe(photosJs) + '\n</script>\n' +
  '<script>\n' + safe(qrJs) + '\n</script>\n' +
  '<script>\n' + safe(appJs) + '\n</script>\n</body>');

fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'index.html'), html, 'utf8');
fs.writeFileSync(path.join(dist, '调酒台.html'), html, 'utf8');

/* 酒单 AI 示意图：只拷 800/400 WebP 和 manifest，不拷 1024 母版 */
const photoSrc = path.join(dir, 'assets', 'cocktails-ai');
const photoDst = path.join(dist, 'assets', 'cocktails-ai');
fs.mkdirSync(photoDst, { recursive: true });
['full', 'thumb'].forEach(f => {
  const from = path.join(photoSrc, f), to = path.join(photoDst, f);
  if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true });
});
['manifest.json', 'README.md'].forEach(f => {
  const from = path.join(photoSrc, f);
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(photoDst, f));
});

/* 自检：产物里不该再有任何本地文件引用 */
const leftovers = [];
['app.css', 'glassware.js', 'app.js', 'data.js', 'ref-recipes.js', 'photos.js', 'qrcode.js'].forEach(f => {
  if (html.includes('"' + f + '"') || html.includes("'" + f + "'")) leftovers.push(f);
});
const scripts = (html.match(/<script/g) || []).length;
const closes = (html.match(/<\/script>/g) || []).length;

console.log('产物：dist/index.html 和 dist/调酒台.html');
const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(1);
console.log('  大小 ' + kb(html) + ' KB　（原始文件合计 '
+ kb(css + dataJs + refJs + ibaJs + photosJs + qrJs + appJs) + ' KB）');
console.log('  <script> ' + scripts + ' 个，</script> ' + closes + ' 个' + (scripts === closes ? '　配平 ✓' : '　⚠ 不配平'));
console.log('  残留的本地文件引用：' + (leftovers.length ? leftovers.join('、') + ' ⚠' : '无 ✓'));
/* 外部请求：只允许百度统计那一处（文件里其它 http 都是 XML 命名空间之类的死字符串）。
   统计脚本只在 http(s) 下加载，而且是动态插入的——它挂了或者断网，页面照常跑。 */
/* 分享卡上印的那个网址是给用户扫的字符串，不是请求；二维码库注释里的链接也只是出处说明 */
const extUrls = (html.replace(/https?:\/\/www\.w3\.org\/[^"'\s)]*/g, '')
  .match(/https?:\/\/[^"'\s)]+/g) || [])
  .filter(u => u.indexOf('https://hm.baidu.com/hm.js?') !== 0)
  /* IBA 配方的来源 URL 是署名用的字符串（数据里每杯都带一条），不是请求 */
  .filter(u => u.indexOf('https://iba-world.com/') !== 0)
  .filter(u => u.indexOf('https://saobo-shu.github.io/bar-mix/') !== 0)
  .filter(u => u.indexOf('www.d-project.com') < 0 && u.indexOf('opensource.org') < 0
    && u.indexOf('www.denso-wave.com') < 0 && u.indexOf('stackoverflow.com') < 0);
console.log('  外部网络请求：' + (extUrls.length
  ? extUrls.join('、') + ' ⚠'
  : '只有百度统计 1 处（hm.baidu.com）✓　离线时它加载失败，页面照常跑'));
console.log('  统计代码：' + (/hm\.baidu\.com\/hm\.js\?[0-9a-f]{32}/.test(html)
  ? '自带（ID ' + html.match(/hm\.js\?([0-9a-f]{32})/)[1].slice(0, 8) + '…）✓'
  : '没有 ⚠'));

/* ---------------- 真的跑一遍：把内联脚本抽出来执行 ----------------
   要按"用户上次停在哪一页"各跑一遍。因为 setPage() 在初始化时就会调用，
   而它可能顺手渲染某一页——如果那一页的代码依赖了后面才赋值的变量，整个脚本会挂掉，
   用户看到的就是"空白页 + 一条红色错误提示"。
   2026-10-13 真出过这个事故：「今晚喝什么」的 MOODS 还没赋值，renderTonight 先跑了。 */
const blocks = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g)).map(m => m[1]);
const realSetTimeout = global.setTimeout;
global.window = global;
global.addEventListener = function () {};   /* 页面里那段"启动自检"用得到 */
global.setTimeout = function () {};

function bootWith(pageId) {
  const els = {};
  global.document = {
    getElementById(id) {
      if (!els[id]) els[id] = { innerHTML: '', textContent: '', hidden: false, dataset: {},
        setAttribute() {}, addEventListener() {}, scrollIntoView() {}, closest() { return null; },
        appendChild(child) { child.parentNode = this; return child; },
        classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } } };
      return els[id];
    },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    body: { classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } } }
  };
  global.localStorage = {
    getItem(k) { return k === 'barmix.page' ? pageId : null; },
    setItem() {}, removeItem() {}
  };
  let err = '';
  try { eval(blocks.join('\n')); } catch (e) { err = e.message; }
  return { els: els, err: err };
}

const PAGES = ['bar', 'tonight', 'menu', 'tips'];
const boots = {};
PAGES.forEach(p => { boots[p] = bootWith(p); });
const crashed = PAGES.filter(p => boots[p].err);
console.log('  跑起来（上次停在哪一页都要画得出来）：'
  + (crashed.length
      ? '❌ ' + crashed.map(p => p + '（' + boots[p].err + '）').join('、')
      : 'bar / tonight / menu / tips 四种都 ✓'));
if (crashed.length) process.exitCode = 1;

/* 首页那次（停在"调酒台"）看细节：杯子预览、材料、手边有什么 */
const els = boots.bar.els;
const glassChips = (els.glassPick.innerHTML.match(/class="gchip/g) || []).length;
const libChips = (els.lib.innerHTML.match(/class="chip/g) || []).length;
const glassDrawn = els.glassPreview.innerHTML.length > 200;
const haveRows = (els.haveList.innerHTML.match(/data-have=/g) || []).length;
/* 配方已经搬去酒单那一页（那一页是懒加载，开屏不画），所以这里查导航和四页齐不齐 */
const navItems = (html.match(/class="navitem/g) || []).length;
const pageCount = (html.match(/id="page-\w+"/g) || []).length;
const ok = !crashed.length && glassChips > 0 && libChips > 0 && glassDrawn && haveRows > 0
  && navItems === 4 && pageCount === 4;
console.log('  杯型 ' + glassChips + ' 个、材料 ' + libChips
  + ' 个、手边有什么 ' + haveRows + ' 样、杯子预览 ' + (glassDrawn ? '画出来了' : '没画出来')
  + '、导航 ' + navItems + ' 项 / 页面 ' + pageCount + ' 个　' + (ok ? '✓' : '⚠'));
if (!ok) process.exitCode = 1;

/* 停在"今晚喝什么"那次：心情按钮要出来（这条就是上面那个事故的看门狗） */
const moodBtns = (boots.tonight.els.moodRow.innerHTML.match(/class="moodbtn/g) || []).length;
console.log('  停在「今晚喝什么」时：心情按钮 ' + moodBtns + ' 个'
  + (moodBtns >= 5 ? ' ✓' : ' ⚠'));
if (moodBtns < 5) process.exitCode = 1;

global.setTimeout = realSetTimeout;

/* =========================================================
   发布用的附属文件：图标（PNG）+ PWA 清单 + .nojekyll
   图标用纯 JS 画：一个小杯子 + 三颗颗粒 + 一块冰，跟页面里的预览图同款
   ========================================================= */
var crcTable = (function () {
  var t = [];
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  var c = 0xFFFFFFFF;
  for (var i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function png(w, h, rgba) {
  var raw = Buffer.alloc((w * 4 + 1) * h);
  for (var y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  function chunk(type, data) {
    var len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    var t = Buffer.from(type, 'ascii');
    var crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))]);
}

function drawIcon(size) {
  var buf = Buffer.alloc(size * size * 4);
  var S = size / 512;
  function put(x, y, r, g, b, a) {
    var i = (y * size + x) * 4;
    var A = (a === undefined ? 255 : a) / 255;
    buf[i] = Math.round(buf[i] * (1 - A) + r * A);
    buf[i + 1] = Math.round(buf[i + 1] * (1 - A) + g * A);
    buf[i + 2] = Math.round(buf[i + 2] * (1 - A) + b * A);
    buf[i + 3] = 255;
  }
  /* 杯身：外梯形减内梯形 = 一圈描边，跟页面里预览图的画法一致 */
  var TOP = 108, BOT = 412, TOPHW = 142, BOTHW = 80, CX = 256;
  function inTrap(X, Y, inset) {
    if (Y < TOP + inset || Y > BOT - inset) return false;
    var t = (Y - (TOP + inset)) / ((BOT - inset) - (TOP + inset));
    var hw = (TOPHW - inset) + ((BOTHW - inset) - (TOPHW - inset)) * t;
    return Math.abs(X - CX) <= hw;
  }
  for (var y = 0; y < size; y++) {
    for (var x = 0; x < size; x++) {
      var X = x / S, Y = y / S;
      put(x, y, 239, 231, 216);                       /* 米白纸 */
      if (inTrap(X, Y, 0) && !inTrap(X, Y, 13)) {
        put(x, y, 59, 50, 41);                        /* 杯子描边 */
      }
      /* 三颗颗粒：酸（黄）/ 酒（深棕）/ 果汁（橙） */
      [[206, 312, 26, 224, 169, 44], [256, 276, 24, 107, 67, 34],
       [232, 372, 25, 217, 120, 46]].forEach(function (c) {
        var dx = X - c[0], dy = Y - c[1];
        if (dx * dx + dy * dy <= c[2] * c[2]) put(x, y, c[3], c[4], c[5]);
      });
      /* 一块冰（白色菱形），放在颗粒上面、杯子里面 */
      var dd = Math.abs(X - 292) + Math.abs(Y - 336);
      if (dd <= 36) {
        put(x, y, 255, 255, 255);
        if (dd > 33.5) put(x, y, 59, 50, 41);
      }
    }
  }
  return png(size, size, buf);
}

fs.writeFileSync(path.join(dist, 'icon-192.png'), drawIcon(192));
fs.writeFileSync(path.join(dist, 'icon-512.png'), drawIcon(512));
fs.writeFileSync(path.join(dist, '.nojekyll'), '', 'utf8');   /* GitHub Pages 需要它 */
fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify({
  name: '调酒台 · 风味配比实验室',
  short_name: '调酒台',
  description: '挑材料倒进杯子，实时看风味图、评分和调节建议。不用登录、不用联网。',
  start_url: '.',
  display: 'standalone',
  background_color: '#211d19',
  theme_color: '#211d19',
  lang: 'zh-CN',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
  ]
}, null, 1) + '\n', 'utf8');

console.log('  附属文件：icon-192.png、icon-512.png、manifest.webmanifest、.nojekyll');
