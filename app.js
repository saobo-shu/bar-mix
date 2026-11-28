/* =========================================================
   调酒台 · 逻辑
   ========================================================= */
(function () {
  'use strict';

  var DIMS = [
    /* ref = 这根轴画到满格需要多少浓度。
       参照值原来是拍脑袋定的，量了 44 个经典配方之后发现定得太低——
       很多轴一到 14 就顶到 100%，于是"很酸"和"特别酸"在图上长得一模一样。
       现在的值是各维度的 95 分位再留一点余量。 */
    { k: 'sugar',  name: '甜',   ref: 26 },
    { k: 'acid',   name: '酸',   ref: 24 },
    { k: 'bitter', name: '苦',   ref: 28 },
    { k: 'booze',  name: '酒感', ref: 26 },
    { k: 'fruit',  name: '果香', ref: 28 },
    { k: 'spice',  name: '香料', ref: 32 },
  /* 这一维现在只认真碳酸：不冒气的材料（薄荷叶、黄瓜、冰红茶、中国版红牛…）一律 0，
     所以图上的名字还是叫「气泡」最直白——数值就是"碳酸带来的刺激有多强"。
     "杯里到底有没有气"这个事实判断看 hasFizzIng，跟这个数值分开。 */
  { k: 'fizz',   name: '气泡', ref: 10 },
    { k: 'body',   name: '醇厚', ref: 24 }
  ];

  var SRC_NAME = { near: '便利店', rt: '超市', web: '网购' };

  /* 六大基酒各占一个分类标签，用这个方法统一判断"这是不是基酒" */
  var BASE_CATS = {
    whisky: 1, gin: 1, rum: 1, vodka: 1, tequila: 1, brandy: 1, otherbase: 1
  };
  function isBase(g) { return !!BASE_CATS[g.cat]; }
  /* 这瓶酒实际用的度数：用户改过就用他改的 */
  function abvOf(g) {
    var v = state.abv[g.id];
    return (typeof v === 'number' && v >= 0 && v <= 80) ? v : g.abv;
  }

  /* 现实里的容器：一个便利店标准冰杯，加满冰之后能加的液体大约 200ml。
     大部分人在住处调酒都是往这样一个冰杯里加，液体很少超过这个数。 */
  var CUP_ML = 200;

  /* 按滴算的材料（苦精、辣椒仔、盐水……）是调味，不是 20ml 那样的主料。
     老模型里 2 滴安高天娜的 f.bitter=9，和 20ml 金巴利一样——这就是
     SCORING.md 里记的「2 滴苦精算出 20ml 金巴利的苦」。
     这里给一个估值系数：2 滴 ≈ 20ml 金巴利 1/3 的苦；等真人盲测再标定。
     只缩放风味贡献，不影响体积、ABV、糖度/酸度（那些仍按实际 ml 算）。 */
  var DASH_WEIGHT = 0.33;

  /* 每个杯型的画法：outer 是描边的外轮廓，inner 是内部区域的多边形
     （既用来裁剪、也用来铺颗粒）。画布 100 × 150，杯子站在 y≈134 的地面上。 */
  var GLASS_ART = {
    icecup: {
      outer: 'M17,20 L28,130 Q29,137 36,137 H64 Q71,137 72,130 L83,20',
      rim: 'M17,20 L83,20',
      inner: [[22, 27], [33, 132], [67, 132], [78, 27]],
      top: 27, bottom: 132,
      ice: { size: 13, columns: 2 }
    },
    highball: {
      outer: 'M22,16 L26,132 Q26,140 34,140 H66 Q74,140 74,132 L78,16',
      rim: 'M22,16 L78,16',
      inner: [[27, 23], [31, 135], [69, 135], [73, 23]],
      top: 23, bottom: 135,
      ice: { size: 14, columns: 2 }
    },
    rocks: {
      outer: 'M14,70 L19,130 Q20,141 30,141 H70 Q80,141 81,130 L86,70',
      rim: 'M14,70 L86,70',
      base: 'M21.5,133 Q24,135.5 31,135.5 H69 Q76,135.5 78.5,133',
      inner: [[20, 77], [25, 135], [75, 135], [80, 77]],
      top: 77, bottom: 135,
      ice: { size: 17, columns: 2 }
    },
    coupe: {
      outer: 'M16,34 Q16,72 50,72 Q84,72 84,34',
      rim: 'M16,34 L84,34',
      stem: 'M50,72 L50,128',
      foot: 'M26,134 Q50,125 74,134',
      inner: [[21, 39], [22, 48], [25, 56], [31, 62], [40, 67], [50, 68],
              [60, 67], [69, 62], [75, 56], [78, 48], [79, 39]],
      top: 39, bottom: 68
    },
    flute: {
      outer: 'M33,18 C32,46 33,80 43,94 Q50,103 57,94 C67,80 68,46 67,18',
      rim: 'M33,18 H67',
      stem: 'M50,99 V130',
      foot: 'M30,135 Q50,128 70,135',
      inner: [[37, 24], [37, 53], [40, 76], [46, 91], [50, 94], [54, 91], [60, 76], [63, 53], [63, 24]],
      top: 24, bottom: 94
    },
    hurricane: {
      outer: 'M20,18 Q16,56 32,74 Q42,86 44,96 L56,96 Q58,86 68,74 Q84,56 80,18',
      rim: 'M20,18 L80,18',
      stem: 'M50,96 L50,128',
      foot: 'M26,134 Q50,125 74,134',
      inner: [[25, 24], [23, 34], [24, 44], [28, 53], [34, 61], [41, 68], [45, 76],
              [46, 84], [46, 92], [54, 92], [54, 84], [55, 76], [59, 68], [66, 61],
              [72, 53], [76, 44], [77, 34], [75, 24]],
      top: 24, bottom: 92,
      ice: { size: 10, columns: 2 }
    },
    shot: {
      outer: 'M32,84 L37,140 L63,140 L68,84',
      rim: 'M32,84 L68,84',
      inner: [[36, 90], [40, 135], [60, 135], [64, 90]],
      top: 90, bottom: 135
    },
    mug: {
      outer: 'M20,30 L24,138 L76,138 L80,30',
      rim: 'M20,30 L80,30',
      handle: 'M80,54 Q98,62 98,82 Q98,102 80,110',
      inner: [[25, 36], [29, 133], [71, 133], [75, 36]],
      top: 36, bottom: 133
    }
  };

  /* 色点和杯图纹样共用这一套配色，便于对照配料表。 */
  var CAT_STYLE = {
    whisky:  '#bd8d63',
    gin:     '#b9ae79',
    rum:     '#c28869',
    vodka:   '#b6ad9f',
    tequila: '#a1af81',
    brandy:  '#ba826c',
    otherbase: '#a59a8d',
    liqueur: '#c18471',
    wine:    '#b78393',
    sour:    '#d3b66d',
    sweet:   '#e3cda0',
    juice:   '#d69a67',
    mixer:   '#b1bcc0',
    teacoffee: '#b79a76',
    dairy:   '#d9cfc0',
    bitter:  '#c47b75',
    fresh:   '#99ae86',
    garnish: '#a5b684'
  };
  var CUP_MARK = {
    whisky: 'square', brandy: 'square', gin: 'dash', vodka: 'dash', rum: 'ring', tequila: 'diamond',
    liqueur: 'square', wine: 'diamond', sour: 'slash', juice: 'slash', mixer: 'ring',
    teacoffee: 'dash', dairy: 'ring', bitter: 'slash', fresh: 'dash', garnish: 'diamond'
  };
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  /* 固定种子的随机数：同样的配方每次画出同样的图，不会闪来闪去 */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function polyPath(pts) {
    return 'M' + pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' L') + ' Z';
  }
  function insidePoly(pts, x, y) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  /* 说明：以前每种材料用不同形状（圆/三角/方/菱形/六边形）来区分"是哪一瓶"。
     现在改成《萨沙的调酒哲学》那套点阵画法——统一圆点、颜色分材料、层高分比例，
     所以形状那套连同 shapeEl 一起删了。 */
  /* 含乳脂的：碰到柠檬/青柠会结块，而且要避开"补酸"这类建议 */
  var DAIRY_FAT = {
    milk: 1, cream: 1, coconut_milk: 1, baileys: 1, yogurt: 1,
    vitasoy: 1, coconut_drink: 1, wangzai: 1
  };
  /* 乳酸菌饮料：虽然也是奶系，但又稀又自带酸，加柠檬完全没问题 */
  var LACTIC = { yakult: 1, calpis: 1 };
  /* "是不是热饮"不再写死在这里——每样材料自己带温度（见 data.js 的 TEMPS） */

  var BY_ID = {};
  INGREDIENTS.forEach(function (g) { BY_ID[g.id] = g; });

  var state = {
    cat: 'whisky',
    cup: new Map(),
    hideRisky: false,
      swapOpen: false,
      glass: 'icecup',
      taste: 'normal',
      iceLevel: 'full',
      scheme: 'balanced',
      /* 做法决定准备时加多少水（兑和 0 / 搅拌 20% / 摇和 25%） */
      method: 'build',
      /* 用户自己改过的材料温度（id → 温度 id）。默认值从材料分类来，
         因为同一瓶饮料有人从冰箱拿、有人从货架拿。 */
      temps: {},
      /* 用户自己改过的酒精度（id → 度数）。装瓶度数分国家版本，
         以手上那瓶为准，所以允许覆盖。 */
      abv: {},
      /* 杯子里哪几行说明展开了（点一下切换） */
      open: {},
      /* 酒单详情里两张来源卡片（BoyanSHI 参考本 / IBA 官方）是展开还是收起。
         全局一份、跟主题一样存本地——不要每杯各记一份。 */
      srcOpen: { ref: false, iba: false },
      /* ④ 手边有什么：勾了的材料（id → 1）、以及这杯是从哪条配方来的（备注显示在杯子下面） */
      have: {},
      haveCat: 'gin',
      recipeName: '',
      recipeSub: '',
      recipeTip: '',
      recipeFamily: '',
      refMiss: [],
      /* 参考本写了、本库确实没有的那几样（按参考本装杯时只能拿替代品顶） */
      refNotStocked: []
    };

  /* ---------------------------------------------------------
     工具函数
     --------------------------------------------------------- */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function interp(x, pts) {
    if (x <= pts[0][0]) return pts[0][1];
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      if (x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
    return pts[pts.length - 1][1];
  }

  function fmtAmt(g, amt) {
    var s = (Math.round(amt * 10) / 10).toString();
    return g.unit === 'ml' ? s + 'ml' : s + ' ' + g.unit;
  }

  /* 保存档案：单条材料没写就用它所在分类的默认值 */
  function storeOf(g) {
    return STORE[g.id] || STORE_DEFAULT[g.cat] || STORE_DEFAULT.sweet;
  }

  /* 近似 pH → 每毫升的"滴定酸量"（纯柠檬汁 pH 2.2 → 2.0，纯菠萝汁 3.5 → 0.1） */
  function acidPerMl(ph) {
    return ph >= 7 ? 0 : Math.pow(10, 2.5 - ph);
  }
  function phOf(g) {
    return PH[g.id] !== undefined ? PH[g.id] : PH_DEFAULT;
  }

  /* 一颗柠檬 ≈ 40ml 这种换算 */
  function fruitHint(g, amt) {
    if (!g.per) return '';
    var n = amt / g.per;
    var t = Math.abs(n - 0.5) < 0.01 ? '半' : (Math.round(n * 100) / 100);
    return '≈' + t + ' ' + g.perName;
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------------------------------------------------------
     核心：分析杯子里的东西
     --------------------------------------------------------- */
  function analyze() {
    var f = { sugar: 0, acid: 0, bitter: 0, booze: 0, fruit: 0, spice: 0, fizz: 0, body: 0 };
    var liquid = 0, alcoholMl = 0, hasIce = false, hasBase = false;
    var nItems = 0, nBase = 0, nNonIce = 0, hasFizzIng = false, baseMl = 0;
    var nOthers = 0;   /* 除基酒和冰以外的材料（配料） */
    var juiceMl = 0, hasDairy = false, dairyFat = false, isHot = false, hotMl = 0;
    /* 家族判断要用的体积：加强酒/利口酒（"辅料酒"）和气泡饮料 */
    var modMl = 0, mixerMl = 0;
    /* 家族判断还看"加了酸 / 加了甜 / 有蛋 / 有薄荷"这几种角色 */
    var sourMl = 0, sweetMl = 0, eggMl = 0, hasMint = false;
    /* Rickey / 骡子要靠"哪种气泡"区分：苏打 vs 姜汁 */
    var sodaMl = 0, gingerMl = 0, coffeeMl = 0;
    /* 判家族看的是"有没有加"，不是"加了多少毫升"——
       方糖、白砂糖这类块状材料 mlu 是 0，但它们是货真价实的甜味来源。 */
    var hasSourAdd = false, hasSweetAdd = false;
    /* 物量化：糖（g）、可滴定酸（g），以及"有多少体积来自有来源的数值" */
    var sugarG = 0, acidG = 0, chemMl = 0, chemCoveredMl = 0;
    var acidLoad = 0, enzymes = [], dairyName = '';
    /* 每样材料的温度，用来算冰化掉多少（见 meltFrom） */
    var parts = [], tempMix = { frozen: 0, cold: 0, room: 0, hot: 0 };
    /* 带气的材料不能进摇壶，所以摇和/搅拌的稀释只算"能摇的那部分" */
    var shakableMl = 0, fizzNames = [];
    /* 谁是这杯的"主心骨"（贡献酒精最多的那样）——用来判断"基酒是不是冷冻的" */
    var baseG = null, baseAlc = 0;

    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g) return;
      var r = amt / g.def;
      /* 按滴算的调味料不能按默认量直接和 20ml 的主料比（见 DASH_WEIGHT） */
      var dose = g.unit === '滴' ? DASH_WEIGHT : 1;
      DIMS.forEach(function (d) { f[d.k] += (g.f[d.k] || 0) * r * dose; });

      var ml = amt * (g.mlu || 0);
      if (ml > 0) liquid += ml;
      if (ml > 0 && (g.f.fizz || 0) < GAS_MIN) shakableMl += ml;
      if (ml > 0 && (g.f.fizz || 0) >= GAS_MIN && fizzNames.indexOf(g.name) < 0) fizzNames.push(g.name);
      if (ml > 0) acidLoad += ml * acidPerMl(phOf(g));
      if (g.abv) alcoholMl += ml * abvOf(g) / 100;
      if (g.abv && ml * abvOf(g) > baseAlc) { baseAlc = ml * abvOf(g); baseG = g; }
      if (g.ice) hasIce = true;
      if (isBase(g)) { hasBase = true; nBase++; baseMl += ml; }
      else if (!g.ice) nOthers++;
      if (g.cat === 'juice') juiceMl += ml;
      if (g.cat === 'wine' || g.cat === 'liqueur') modMl += ml;
      if (g.cat === 'mixer') mixerMl += ml;
      if (g.id === 'soda') sodaMl += ml;
      if (g.id === 'ginger_ale' || g.id === 'ginger_beer') gingerMl += ml;
      if (g.id === 'coffee_hot' || g.id === 'cold_brew') coffeeMl += ml;
      if (g.cat === 'sour') sourMl += ml;
      if (g.cat === 'sweet') sweetMl += ml;
      if (g.cat === 'sour') hasSourAdd = true;
      if (g.cat === 'sweet') hasSweetAdd = true;
      /* 只有蛋黄/全蛋算 Flip；蛋清是酸酒里的泡沫，威士忌酸加了蛋清还是酸酒 */
      if (g.id === 'egg_yolk') eggMl += ml;
      if (g.id === 'mint') hasMint = true;
      /* 糖度 / 可滴定酸：只有数据表里两样都有的材料才计入；
         其它材料算"未知"，最后如实报告覆盖率。 */
      if (ml > 0 && g.cat !== 'ice') {
        chemMl += ml;
        var bx = BRIX[g.id], ta0 = TA[g.id];
        if (typeof bx === 'number' && typeof ta0 === 'number') {
          sugarG += ml * bx / 100;
          acidG += ml * ta0 / 1000;
          chemCoveredMl += ml;
        }
      }
      if (DAIRY_FAT[g.id] || LACTIC[g.id]) hasDairy = true;
      if (DAIRY_FAT[g.id]) { dairyFat = true; if (!dairyName) dairyName = g.name; }
      if (ENZYMES[g.id] && ml > 0) enzymes.push(ENZYMES[g.id]);
      /* 记下热材料的体积——"有热材料"不等于"这是热饮"（意式浓缩马天尼） */
      if (isHotIng(g)) hotMl += ml;
      if (ml > 0 && g.cat !== 'ice') parts.push({ g: g, ml: ml, abv: abvOf(g), c: tempOf(g).c });
      /* "冷藏 2 样、常温 1 样"只数真有温度的材料，装饰和苦精不算 */
      if (hasTemp(g)) tempMix[tempIdOf(g)]++;
      if (g.cat !== 'ice') nNonIce++;
    /* 5 以上才算"带气的材料"：可乐、芬达、红牛都是 5，之前的门槛 6
       把它们漏掉了，于是"自由古巴"会被说成没有气泡 */
    if ((g.f.fizz || 0) >= 5) hasFizzIng = true;
      nItems++;
    });

    /* 冰不是材料，是杯子自带的。两种模式：
       inglass = 冰留在杯里（冰杯/高球杯/古典杯/飓风杯），会持续稀释
       chilled = 冰镇后滤掉（马天尼杯/一口杯）——酒一定是冰的，只是杯里没冰
       两种都有"准备时化掉的水"（摇和/搅拌），所以都算 15% 稀释；
       只有 inglass 才额外加"放置期间继续化开"的那部分（见 melt）。 */
    var gsel0 = glassOf(state.glass);
    /* 热饮看的是"这杯怎么出品"：用马克杯，或者热材料占了一半以上、又只是兑和。
       意式浓缩马天尼用热咖啡，但它是摇和、滤进冰过的杯子的冷酒（2026-10-17 修）。 */
    /* 必须有热材料才算热饮——把冷饮倒进马克杯不会把它变成热酒（审计抓到过：
       美国佬在马克杯里反而高 16 分）。热材料 + 马克杯，或者热材料占一半以上又只是兑和。 */
    isHot = hotMl > 0 && (!!gsel0.hot
      || (state.method === 'build' && hotMl / Math.max(liquid, 1) >= 0.5));
    /* 热饮不放冰——冰在热酒里只会瞬间化掉、把整杯冲淡 */
    hasIce = !isHot && iceNow(gsel0).id !== 'none';

    /* 纯饮：杯里只有一样含酒精的东西（加不加冰都算），没有任何配料。
       不限定"必须是基酒"——单喝金巴利、单喝咖啡利口酒同样是纯饮。 */
    var neatPour = nItems === 1 && alcoholMl > 3;
    /* 杯里只有一样东西、而且不是酒（比如倒了一杯纯可乐）——
       这不是调酒，不该给它打分。 */
    var singleSoft = nItems === 1 && alcoholMl <= 3;
    var singleName = '';
    if (nItems === 1) state.cup.forEach(function (amt, id) {
      if (BY_ID[id]) singleName = BY_ID[id].name;
    });

    /* 倒进去那一刻化掉的水：材料降温到 0℃ 放出的热，减去把冰从 -18℃ 捂到 0℃ 要的热。
       同时算一遍"如果这些材料都是常温的"——两个数字一比，就知道把基酒放冷冻、饮料买冷藏的
       到底省下了多少水。

       摇和 / 搅拌出来的酒不算这一笔：它在摇壶里就已经和冰换过热量、滤出来接近 0℃，
       再倒进放了冰的杯子里几乎化不出水——那部分水算在摇壶那笔里（见下）。 */
    var iceMass = hasIce ? iceMassOf(gsel0) : 0;
    var qNow = 0, qRoom = 0;
    parts.forEach(function (p) {
      var cp = cpOf(p.abv);
      qNow += p.ml * cp * p.c;
      qRoom += p.ml * cp * 25;          /* 25℃ = 常温 */
    });

    /* 摇和 / 搅拌加的水，也跟材料温度有关

       摇壶里的冰是靠材料带来的热化开的：材料越凉，化出来的水越少。
       做法表里的 25% / 20% 是"材料全常温"时的基准值，这里按热量比例缩放。
       最低留 45%——摇壶本身、室温和手温还是会化掉一些冰，不会真的趋近 0。
       （以前这里用的是固定百分比，于是把基酒从冷冻改到常温，酒精度一动不动，
        看起来像温度那个按钮坏了。） */
    var dilBase = methodOf(state.method).dil;
    var qRatio = qRoom > 0 ? clamp(qNow / qRoom, 0.45, 1) : 1;
    /* 只稀释"能摇的那部分"：气泡材料是最后加的，没进过摇壶，不该跟着一起算水 */
    var prepDil = (neatPour || isHot) ? 0 : shakableMl * dilBase * qRatio;
    /* 材料全是常温时摇壶要加多少水——用来对比"换成冷冻基酒能少加多少" */
    var prepDilRoom = (neatPour || isHot) ? 0 : shakableMl * dilBase;

    /* 材料平均"冷量"：0 = 全是常温 25℃，1 = 全都冻透了 -18℃。
       冷藏 5℃ 大约是 0.47。这是百分比，不是温度——
       它用来给结构分里"这杯端出来够不够冰"那一点打分（见 scoreStructure）。 */
    var coldSum = 0, coldVol = 0;
    parts.forEach(function (p) { coldSum += p.ml * (25 - p.c); coldVol += p.ml; });
    var cold = coldVol > 0 ? clamp(coldSum / (coldVol * 43), 0, 1) : 0;

    var meltIce = prepDil > 0 ? 0 : meltFrom(qNow, iceMass);
    var meltRoom = prepDil > 0 ? 0 : meltFrom(qRoom, iceMass);

    /* 水从哪来——原来的写法是"所有酒一律加 15%"，这是错的，会同时犯两个毛病：
       ① 纯饮（一口杯直接倒）根本没有水，却被算成 45ml 只剩 34.8%；
       ② 在杯里加冰现调的酒（高球、尼格罗尼）被算了两次水
          ——15% 准备稀释 + 化冰。可"现调"本来就没有摇和那一步。

       现在分开算：
       · 纯饮 / 热饮 → 不加水
       · 摇和 / 搅拌 → 按做法的经验值加水（20% / 25%），这一步在摇壶里发生
       · 兑和在冰上 → 水从冰来：材料把冰化开多少，就加多少水（按温度算出来）

       最后一条是用户补的：材料不是抽象的"液体"，它们各自带着温度。
       常温材料会把冰一路化开，冷冻过的基酒几乎不化冰。 */
    var dilution = prepDil + meltIce;
    var finalVol = liquid + dilution;
    var abv = finalVol > 0 ? alcoholMl / finalVol * 100 : 0;
    /* 把总酸量摊到总液量上再反推 pH：纯柠檬汁算出 2.2，纯菠萝汁算出 3.5 */
    var avgAcid = finalVol > 0 ? acidLoad / finalVol : 0;
    var ph = avgAcid > 0 ? clamp(2.5 - Math.log10(avgAcid), 2, 7) : 7;
    /* 糖度 = 每 100ml 里的糖克数；可滴定酸 = 每升里的酸克数。
       都按最终体积（含稀释水）算——喝到嘴里的是稀释后的。 */
    var brix = finalVol > 0 ? sugarG / finalVol * 100 : 0;
    var taG = finalVol > 0 ? acidG / finalVol * 1000 : 0;
    var chemCoverage = chemMl > 0 ? chemCoveredMl / chemMl : 0;
    /* 风味要按"浓度"算，不是"总量"。
       一杯 190ml 的高球和一杯 95ml 的同比例酒，每一口喝起来是一样的，
       但按总量算，前者的风味层次和气泡会翻倍——这就是"整体缩放会改变分数"的根源。
       所以按 120ml（一份典型酒量）折算成浓度。 */
    var den = liquid > 0 ? 120 / liquid : 1;
    var fd = {};
    DIMS.forEach(function (d) { fd[d.k] = f[d.k] * den; });
    /* 有没有酒精看实际酒精量，而不是看它是不是"基酒"分类——
       金巴利、君度这类利口酒当主角时，同样是一杯酒 */
    hasBase = alcoholMl >= 3;

    return {
      f: f, liquid: liquid, alcoholMl: alcoholMl, abv: abv, finalVol: finalVol,
      hasIce: hasIce, hasBase: hasBase, nItems: nItems, nBase: nBase,
      nNonIce: nNonIce, hasFizzIng: hasFizzIng, baseMl: baseMl,
      juiceMl: juiceMl, hasJuice: juiceMl > 5, hasDairy: hasDairy, dairyFat: dairyFat, isHot: isHot,
      modMl: modMl, mixerMl: mixerMl,
      sourMl: sourMl, sweetMl: sweetMl, eggMl: eggMl, hasMint: hasMint,
      hasSourAdd: hasSourAdd, hasSweetAdd: hasSweetAdd,
      sodaMl: sodaMl, gingerMl: gingerMl,
      coffeeMl: coffeeMl,
      sugarG: sugarG, acidG: acidG, brix: brix, ta: taG, chemCoverage: chemCoverage,
      ph: ph, acidLoad: acidLoad, enzymes: enzymes, dairyName: dairyName, taste: state.taste,
      fd: fd, nOthers: nOthers,
      /* 温度那条线的产物：杯里有多少克冰、倒进去就化了多少水、
         以及"如果材料全是常温的"会化多少（用来对比，不参与打分） */
      iceMass: iceMass, meltIce: meltIce, meltRoom: meltRoom, tempMix: tempMix,
      prepDil: prepDil, prepDilRoom: prepDilRoom, parts: parts,
      /* 杯里有没有带气的材料（名字列表）——摇和/搅拌时要拦一下，不能进摇壶 */
      fizzNames: fizzNames, shakableMl: shakableMl,
      cold: cold, baseTemp: baseG ? tempIdOf(baseG) : '', baseName: baseG ? baseG.name : '',
      /* 纯饮：杯里只有一样含酒精的东西（加不加冰都算），没有任何配料。
         不限定"必须是基酒"——单喝金巴利、单喝咖啡利口酒同样是纯饮。 */
      neatPour: neatPour, singleSoft: singleSoft, singleName: singleName
    };
  }

  /* ---------------------------------------------------------
     评分
     --------------------------------------------------------- */
  /* 总分的唯一出处：界面和自检都调它，避免两处权重不一致。
     权重来自用户选的方案（数据在 data.js 的 SCORING_SCHEMES）。 */
  function totalScore(a) {
    var b = scoreBalance(a), st = scoreStrength(a),
        stru = scoreStructure(a), cx = scoreComplexity(a.fd);
    var w = schemeOf(state.scheme).w;
    /* 无酒精不计烈度：把浓度那 8% 按原比例分给平衡/结构/复杂度。
       分数仍是 0–100，只是不再拿"没酒精"当缺陷。 */
    if (!a.hasBase) {
      var denom = w.balance + w.structure + w.complexity;
      var wm = {
        balance: w.balance / denom,
        strength: 0,
        structure: w.structure / denom,
        complexity: w.complexity / denom
      };
      return {
        balance: b, strength: 100, structure: stru, complexity: cx,
        weight: wm,
        total: wm.balance * b + wm.structure * stru + wm.complexity * cx
      };
    }
    return {
      balance: b, strength: st, structure: stru, complexity: cx,
      weight: w,
      total: w.balance * b + w.strength * st + w.structure * stru + w.complexity * cx
    };
  }

  /* 平衡：全部按"浓度"判断，不用绝对量。
     甜不甜、酸不酸是每口的感觉，跟杯子多大无关——用绝对量的话，
     把同一杯酒整体放大，甜度阈值就会越过去，分数跟着变。 */
  /* ---------------------------------------------------------
     家族：按材料角色自动判（用户不用知道自己调的是哪个家族）

     家族只做两件事：换一把"平衡"的尺子、解释"这杯已经不是那杯了"。
     不因为偏离经典扣分——那是复古税，会惩罚新东西。
     --------------------------------------------------------- */
  var FAMILY_LABEL = {
    hot: '热饮', neat: '纯饮', flip: '蛋类 Flip', cream: '奶类',
    fizz: '菲士 / 柯林斯', sour: '酸类', highball: '高球', long: '长饮',
    old_fashioned: '古典型', duo: '双料', spirit: '烈酒向',
    rickey: 'Rickey', mule: '骡子 Mule', coffee: '咖啡', mocktail: '无酒精'
  };
  function familyOf(a) {
    if (a.isHot) return { id: 'hot', name: FAMILY_LABEL.hot };
    if (a.neatPour) return { id: 'neat', name: FAMILY_LABEL.neat };
    /* 没有基酒（酒精 < 3ml）就是无酒精特调，不往酸酒/高球里塞。
       单一样材料仍是"不是酒"，但家族也先记无酒精；评分另有 singleSoft 挡着。 */
    if (!a.hasBase && a.nItems > 0) return { id: 'mocktail', name: FAMILY_LABEL.mocktail };
    if (a.eggMl > 0) return { id: 'flip', name: FAMILY_LABEL.flip };
    if (a.dairyFat) return { id: 'cream', name: FAMILY_LABEL.cream };
    /* 加了酸、也加了甜 → 酸酒骨架；有气泡就是菲士 / 柯林斯。
       注意看的是"有没有加"（sourMl / sweetMl），不是糖酸总分——
       自由古巴的甜来自可乐、没有另加酸，它是高球，不是酸酒。 */
    /* 酸酒骨架 = 加了酸，而且有甜味来源（糖浆，或者够分量的利口酒）。
       全部用比例判断，不用绝对毫升——不然把同一杯整体放大，家族会跳。 */
    var modShare = a.liquid > 0 ? a.modMl / a.liquid : 0;
    if (a.hasSourAdd && (a.hasSweetAdd || modShare >= 0.12))
      return a.hasFizzIng
        ? { id: 'fizz', name: FAMILY_LABEL.fizz }
        : { id: 'sour', name: FAMILY_LABEL.sour };
    /* 没加糖的酸 + 气泡：Rickey（苏打）和骡子（姜汁）是高球的两个有名字的子类。
       区分它们只看气泡是哪一种——这是配方里的固定角色，不用猜。 */
    if (a.hasFizzIng) {
      if (a.hasSourAdd && !a.hasSweetAdd && modShare < 0.12) {
        if (a.gingerMl > 0) return { id: 'mule', name: FAMILY_LABEL.mule };
        if (a.sodaMl > 0) return { id: 'rickey', name: FAMILY_LABEL.rickey };
      }
      return { id: 'highball', name: FAMILY_LABEL.highball };
    }
    /* 咖啡占两成以上：咖啡鸡尾酒（意式浓缩马天尼这类冷咖啡酒） */
    if (a.coffeeMl > 0 && a.liquid > 0 && a.coffeeMl / a.liquid >= 0.2)
      return { id: 'coffee', name: FAMILY_LABEL.coffee };
    if (a.liquid > 0 && a.juiceMl / a.liquid >= 0.35) return { id: 'long', name: FAMILY_LABEL.long };
    if (a.hasSweetAdd && a.fd.bitter > 0.5) return { id: 'old_fashioned', name: FAMILY_LABEL.old_fashioned };
    if (a.modMl > 0) return { id: 'duo', name: FAMILY_LABEL.duo };
    if (a.hasSweetAdd) return { id: 'old_fashioned', name: FAMILY_LABEL.old_fashioned };
    return { id: 'spirit', name: FAMILY_LABEL.spirit };
  }
  /* 高球的平衡不是"甜:酸"，是"酒体 : 稀释物"。
     1:1.7 ~ 1:5 之间满分；酒太多（马天尼只加一点苏打）或太淡都会掉。
     螺丝刀（酒 50 : 果汁 100）也是这把尺子——它是长饮，不是酸酒。 */
  var BALANCE_RANGE = { highball: [0.2, 0.6], sour: [0.68, 1.05], duo: [0.45, 8], estimate: [0.8, 1.9] };
  /* 评分、建议和分项说明共用一把尺子；估值不是实测。 */
  function balanceModel(a) {
    var fam = familyOf(a).id, mode = 'estimate', ratio;
    if (a.neatPour) mode = 'neat';
    else if (['highball', 'long', 'rickey', 'mule'].indexOf(fam) >= 0) mode = 'highball';
    else if (fam === 'duo') mode = 'duo';
    else if ((fam === 'sour' || fam === 'fizz' || (fam === 'mocktail' && a.hasSourAdd && a.hasSweetAdd))
        && a.ta > 1 && a.chemCoverage >= 0.85) mode = 'sour';
    if (mode === 'highball') ratio = (a.baseMl + a.modMl) / (a.mixerMl + a.juiceMl + a.sourMl + a.sweetMl);
    else if (mode === 'duo') ratio = a.baseMl / a.modMl;
    else if (mode === 'sour') ratio = a.brix / a.ta;
    else ratio = a.fd.sugar / (a.fd.acid + 0.4 * a.fd.bitter);
    var range = BALANCE_RANGE[mode];
    return { mode: mode, ratio: ratio, range: range,
      direction: range ? (ratio < range[0] ? 'low' : (ratio > range[1] ? 'high' : 'ok')) : 'ok' };
  }
  function highballBalance(a) {
    var sp = a.baseMl + a.modMl;
    var mix = a.mixerMl + a.juiceMl + a.sourMl + a.sweetMl;
    if (sp <= 0 || mix <= 0) return 70;
    var r = sp / mix;
    if (r >= BALANCE_RANGE.highball[0] && r <= BALANCE_RANGE.highball[1]) return 100;
    if (r < BALANCE_RANGE.highball[0]) return interp(r / BALANCE_RANGE.highball[0], [[0, 45], [0.5, 75], [0.8, 93], [1, 100]]);
    return interp((r - BALANCE_RANGE.highball[1]) / BALANCE_RANGE.highball[1], [[0, 100], [0.25, 82], [0.55, 64], [1, 48]]);
  }

  /* 酸类 / 菲士的平衡：用 Brix/TA（果汁行业的成熟判据），不再用 0-10 的主观刻度。
     窗口来自 80 杯经典酸类（191 份参考本 + 44 个预设，覆盖率 ≥85%）的实际分布：
     25% ~ 75% = 0.68 ~ 1.05，中位 0.86。窗口外平滑下降。
     数据覆盖不够时返回 null，调用方退回原来的估值判据。 */
  function sourBalance(a) {
    if (!(a.ta > 1 && a.chemCoverage >= 0.85)) return null;
    var r = a.brix / a.ta;
    if (r >= BALANCE_RANGE.sour[0] && r <= BALANCE_RANGE.sour[1]) return 100;
    if (r < BALANCE_RANGE.sour[0]) return interp(r / BALANCE_RANGE.sour[0], [[0, 35], [0.5, 70], [0.8, 90], [1, 100]]);
    return interp((r - BALANCE_RANGE.sour[1]) / 1.95, [[0, 100], [0.3, 85], [0.6, 70], [1, 55]]);
  }

  /* 双料的平衡：不是甜酸，是"酒 : 加强酒/利口酒"，外加稀释度。
     1:2.2 ~ 8:1 之间满分——覆盖 Negroni（1:2）、Manhattan（3:1）、
     Rob Roy（3.5:1）、Martini（6:1）。辅料比酒还多两倍以上、或只是洗杯量，才往下掉。 */
  function duoBalance(a) {
    var sp = a.baseMl, mod = a.modMl;
    if (sp <= 0 || mod <= 0) return 85;
    var r = sp / mod, s = 100;
    if (r < BALANCE_RANGE.duo[0]) s = interp(r / BALANCE_RANGE.duo[0], [[0, 40], [0.5, 72], [0.8, 90], [1, 100]]);
    else if (r > BALANCE_RANGE.duo[1]) s = interp((r - BALANCE_RANGE.duo[1]) / BALANCE_RANGE.duo[1], [[0, 100], [0.5, 82], [1, 58]]);
    /* 稀释度：水占最终体积超过 35% 开始扣，最多扣 18 分 */
    var waterShare = a.finalVol > 0 ? (a.finalVol - a.liquid) / a.finalVol : 0;
    if (waterShare > 0.35) s -= Math.min(18, (waterShare - 0.35) * 120);
    return clamp(s, 0, 100);
  }

  function scoreBalance(a) {
    var S = a.fd.sugar, A = a.fd.acid, B = a.fd.bitter;
    var cw = A + 0.4 * B;
    /* 纯饮单独判断。
       用"甜 : 酸"去量一杯纯威士忌是没意义的——雪莉桶天生就甜，
       却会因为"甜得没有酸来抵消"被扣分（所以早先版本里麦卡伦 12 年纯饮
       反而比占边白标低分）。纯饮该看的是香气层次和厚度。 */
    if (a.neatPour) return neatBalance(a);
    /* 高球 / 长饮换尺子：量的是"酒体 : 稀释物"，不是甜酸比 */
    var model = balanceModel(a);
    if (model.mode === 'highball') return highballBalance(a);
    if (model.mode === 'duo') return duoBalance(a);
    var load = S + A;
    var over = Math.max(0, load - 42);
    var cap = clamp(1 - over / 22, 0.35, 1);
    /* 酸类 / 菲士，以及有酸有甜的无酒精：数据够就按糖酸尺，否则退回估值。 */
    if (model.mode === 'sour') return sourBalance(a) * cap;
    /* 先算"比例"分，再乘一个"浓度"系数。
       比例对不代表能喝：一杯 45ml 波本 + 15ml 糖浆 + 65ml 浓缩柠檬汁，
       甜酸比恰好落进理想区间，但「糖+酸」总量 45 是全部经典配方的上限（41）之外——
       喝起来又浓又齁。光看比例的版本给这种配法打了满分。 */
    var ratio = balanceRatio(S, A, cw);
    return ratio * cap;
  }

  function neatBalance(a) {
    var n = 0;
    DIMS.forEach(function (d) { if (a.fd[d.k] > 2) n++; });
    var s = 82 + clamp((n - 4) * 5, 0, 15);        /* 风味层次 */
    if (a.fd.body > 8) s += 3;                      /* 有厚度 */
    if (a.fd.bitter < 1 && a.fd.sugar > 12) s -= 6; /* 只有甜、没有苦收尾 */
    return clamp(s, 60, 96);
  }

  /* 纯饮不评分，只描述味道——写成一句人话 */
  function neatDescribe(a) {
    var f = a.fd, bits = [];
    bits.push(f.sugar > 16 ? '甜度高' : (f.sugar > 8 ? '回甜明显' : '很干'));
    if (f.acid < 2) bits.push('几乎没有酸');
    else if (f.acid > 8) bits.push('酸度突出');
    if (f.bitter > 6) bits.push('苦尾明显');
    else if (f.bitter > 2) bits.push('收尾带一点苦');
    if (f.spice > 14) bits.push('香料或烟熏感很强');
    else if (f.spice > 8) bits.push('香料感明显');
    bits.push(f.body > 12 ? '口感厚' : (f.body < 6 ? '酒体轻' : '口感中等'));
    var tops = DIMS.map(function (d) { return { n: d.name, v: f[d.k] / d.ref }; })
      .sort(function (x, y) { return y.v - x.v; }).slice(0, 3)
      .map(function (x) { return x.n; }).join('、');
    return bits.join('、') + '。最突出的是「' + tops + '」这三条。';
  }

  function balanceRatio(S, A, cw) {
    /* 这把尺子有四段：干型 / 只有甜 / 只有酸 / 甜酸都有。
       原来段与段之间是 2.5 的硬切口——稀释把数值压到 2.5 以下就整段跳，
       "干马天尼加苏打水 57 → 82"就是这么来的（同一类悬崖，第三次遇到）。
       现在每段各算一个分，再按"甜/酸信号有多强"做加权平均；跨过 2.5 不会有台阶。 */
    var wS = clamp(S / 2.5, 0, 1);          /* 甜的存在程度 */
    var wA = clamp(A / 2.5, 0, 1);          /* 酸的存在程度 */
    var dry = 82;                            /* 都不明显：干型（马天尼、高球、纯饮） */
    var sweetOnly = clamp(92 - Math.max(0, S - 13) * 1.6, 32, 94);
    var acidOnly = clamp(90 - Math.max(0, A - 2.5) * 5, 28, 90);
    var r = cw > 0 ? S / cw : 99;
    var both = (r >= BALANCE_RANGE.estimate[0] && r <= BALANCE_RANGE.estimate[1]) ? 100
      : (r > BALANCE_RANGE.estimate[1] ? clamp(100 - (r - BALANCE_RANGE.estimate[1]) * 30, 30, 100)
                 : clamp(100 - (BALANCE_RANGE.estimate[0] - r) * 95, 30, 100));
    /* 四个权重从 (1-wS)(1-wA) 展开，和恒为 1 */
    var wDry = (1 - wS) * (1 - wA);
    var wSweet = wS * (1 - wA);
    var wAcid = (1 - wS) * wA;
    var wBoth = wS * wA;
    return clamp(wDry * dry + wSweet * sweetOnly + wAcid * acidOnly + wBoth * both, 0, 100);
  }

  /* 「该多浓」是口味问题，不是客观事实——所以由你选，不由我猜。

     ⚠️ 这里查过一个错：早先的版本用"总量"推算"理想浓度"，结果同样 5.9% 的酒，
     做成 230ml 和做成 305ml 会得到不同分数。浓度一样、喝起来一样，分数却不同，
     说明那个模型是错的。现在的判断只看酒精度本身，跟总量、杯子都没关系。 */
  function tasteBand(id) {
    for (var i = 0; i < TASTES.length; i++) if (TASTES[i].id === id) return TASTES[i];
    return TASTES[1];
  }

  /* 这杯多少度，就配哪一档口味

     点开一杯干马天尼，如果带着默认的「标准（7-26%）」，一进来就被判"太烈了"——
     不是这杯酒的问题，是口味选错了。所以点配方时按它实际的度数挑最贴的区间：
     马天尼（35%）→ 浓烈，金汤力（12%）→ 标准，养乐多烧酒（4.5%）→ 清淡。
     这样"冷冻基酒让酒更浓"才不会被"太烈"这条反过来罚。 */
  function tasteForAbv(abv) {
    var best = TASTES[1], bestD = Infinity;
    TASTES.forEach(function (t) {
      var d = abv < t.lo ? t.lo - abv : (abv > t.hi ? abv - t.hi : 0);
      if (d < bestD) { bestD = d; best = t; }
    });
    return best.id;
  }

  function glassOf(id) {
    for (var i = 0; i < GLASSES.length; i++) if (GLASSES[i].id === id) return GLASSES[i];
    return GLASSES[0];
  }

  function schemeOf(id) {
    for (var i = 0; i < SCORING_SCHEMES.length; i++) {
      if (SCORING_SCHEMES[i].id === id) return SCORING_SCHEMES[i];
    }
    return SCORING_SCHEMES[0];
  }

  function methodOf(id) {
    for (var i = 0; i < METHODS.length; i++) if (METHODS[i].id === id) return METHODS[i];
    return METHODS[0];
  }

  /* ---------------------------------------------------------
     温度：每样材料现在是多少度
     --------------------------------------------------------- */
  function tempInfo(id) {
    for (var i = 0; i < TEMPS.length; i++) if (TEMPS[i].id === id) return TEMPS[i];
    return TEMPS[2];
  }
  function tempIdOf(g) {
    if (g.cat === 'ice') return 'frozen';
    return state.temps[g.id] || TEMP[g.id] || TEMP_DEFAULT[g.cat] || 'room';
  }
  function tempOf(g) { return tempInfo(tempIdOf(g)); }
  function isHotIng(g) { return tempIdOf(g) === 'hot'; }
  /* 哪些材料才有"温度"这回事

     只有真会倒进杯子、而且一次至少 5ml 的液体才有：酒、气泡饮料、果汁、奶、糖浆、蛋清……
     两类东西没有：
       · 装饰（柠檬皮、薄荷叶、黄瓜片、迷迭香、樱桃）——它们不占体积，也谈不上"冷藏的薄荷叶"；
       · 按滴算的（苦精、盐水、辣椒仔、橙花水）——一次不到 1ml，对热量没有影响。
     以前这两类也带着"常温"标签，点了半天化水一动不动，看起来像坏了。 */
  function hasTemp(g) {
    return g.cat !== 'ice' && (g.mlu || 0) > 0 && (g.def || 0) * (g.mlu || 0) >= 5;
  }
  /* 「冷藏 3 样、常温 2 样」这种说法 */
  function tempMixText(mix) {
    var bits = [];
    ['frozen', 'cold', 'room', 'hot'].forEach(function (id) {
      if (mix[id]) bits.push(tempInfo(id).name + ' ' + mix[id] + ' 样');
    });
    return bits.join('、') || '没有材料';
  }

  /* 比热容：纯水 4.18，纯乙醇 2.44，按质量分数加权。
     40 度的酒算出来约 3.6 —— 酒比水"不耐冷"，同样多的热量能让它升温更多。 */
  function cpOf(abv) {
    var mEth = abv / 100 * 0.789;
    var mTot = 1 - abv / 100 * (1 - 0.789);
    var x = mTot > 0 ? mEth / mTot : 0;
    return 4.18 * (1 - x) + 2.44 * x;
  }

  /* 这只杯子里有多少克冰。冰填到杯口，中间还有空隙，按 THERMO.icePack 折算。 */
  function iceMassOf(g) {
    if (g.ice !== 'inglass') return 0;
    var lv = iceOnly(g);
    if (lv.id === 'none') return 0;
    return Math.round(g.cap * (1 - lv.roomRatio) * THERMO.icePack);
  }

  /* 化水：热量平衡

       材料降温到 0℃ 放出的热 = 冰从 -18℃ 捂到 0℃ 吸的热 + 化掉的水 × 334

     化 1 克冰要 334 焦耳。把 -18℃ 的冰捂到 0℃ 还要 2.05×18 ≈ 37 焦耳/克，
     这笔"过路费"先扣掉，剩下的才真正化冰——所以冷冻过的材料化出来的水很少，
     常温材料会把冰一路化开。 */
  function meltFrom(Q, iceMass) {
    if (iceMass <= 0) return 0;
    var m = (Q - iceMass * THERMO.iceCp * (-THERMO.iceTemp)) / THERMO.iceLatent;
    return clamp(Math.round(m), 0, Math.round(iceMass));
  }

  function iceLevelOf(id) {
    for (var i = 0; i < ICE_LEVELS.length; i++) if (ICE_LEVELS[i].id === id) return ICE_LEVELS[i];
    return ICE_LEVELS[0];
  }

  /* 用户选的冰量（跟杯子无关） */
  function iceOnly(g) { return iceLevelOf(state.iceLevel); }
  /* 这只杯子有多少冰（chilled 的杯子天然没有冰） */
  function iceNow(g) { return g.ice === 'inglass' ? iceOnly(g) : ICE_LEVELS[2]; }
  /* 冰占掉空间之后，还能倒多少液体 */
  function liquidMaxFor(g) {
    var lv = iceNow(g);
    if (g.ice !== 'inglass') return g.liquidMax;
    return Math.round(g.cap * lv.roomRatio / 10) * 10;
  }
  /* 放多久之后冰会化出多少水 */
  function meltFor(g) { return Math.round((g.melt || 0) * iceNow(g).meltRatio); }

  /* 化水容忍度：冰化开会一路稀释，这杯经得起吗？
     杯子决定两件事：冰留不留（inglass 会持续化）、化开大概加多少水（melt）。 */
  function dilutionInfo(a) {
    var g = glassOf(state.glass), band = tasteBand(a.taste);
    var melt = a.iceMass > 0 ? meltFor(g) : 0;
    var shaken = a.prepDil > 0
      ? '摇和 / 搅拌时，摇壶或调酒杯里的冰估计已化出约 ' + Math.round(a.prepDil) + 'ml 水。' : '';
    if (melt <= 0) {
      return { level: '', short: '杯中化水 0ml',
               msg: shaken + (a.isHot ? '热饮按杯中不留冰计算。' : '当前设置按杯中不留冰计算。') };
    }

    // 分开说明调制时化出的水和出杯后继续化出的水。
    var pre = a.meltIce > 0
      ? '按所选温度，估计倒进去那一刻会化出约 ' + a.meltIce + 'ml 水（' + tempMixText(a.tempMix) + '）。'
      : '';
    var msg = pre + shaken + '杯里按约 ' + Math.round(a.iceMass) + 'g 冰估算，在室温放十几分钟可能再化出约 '
      + melt + 'ml 水。实际化水量会随冰块大小和室温变化。';
    if (!a.hasBase) return { level: '', short: '预计再化水约 ' + melt + 'ml', msg: msg };

    var after = a.alcoholMl / (a.finalVol + melt) * 100;
    var short = '预估 ' + a.abv.toFixed(1) + '% → 十几分钟后约 ' + after.toFixed(1) + '%';
    var lowLimit = '你所选「' + band.name + '」的度数下限 ' + band.lo + '%。';
    if (after >= band.lo) {
      return { level: '高', short: short, msg: msg + '按这个估算，度数仍高于或等于' + lowLimit };
    }
    if (a.abv >= band.lo) {
      return { level: '中', short: short, msg: msg + '按这个估算，放置后的度数可能低于' + lowLimit };
    }
    return { level: '低', short: short, msg: msg + '当前估算度数已低于' + lowLimit };
  }

  function strengthCaption(a) {
    if (!a.hasBase) return '无酒精 · 不计浓度';
    var t = tasteBand(a.taste);
    var pos = a.abv < t.lo ? '比你的偏淡区间还低' : (a.abv > t.hi ? '比你的浓烈区间还高' : '落在你的合适区间里');
    return '你的口味：' + t.name + '（' + t.lo + '-' + t.hi + '%）· 你这杯 ' + a.abv.toFixed(1) + '%　' + pos;
  }

  /* 给结构那一栏用的一句话：材料到底够不够冰 */
  function coldLabel(a) {
    if (!a.hasBase) {
      if (a.cold >= 0.55) return '材料够冰（无酒精）';
      if (a.cold >= 0.2) return '材料偏凉（无酒精）';
      return '材料不够冰（无酒精）';
    }
    var t = a.baseTemp === 'frozen' ? '基酒冷冻'
      : (a.baseTemp === 'cold' ? '基酒冷藏' : '基酒常温');
    if (a.cold >= 0.55) return '材料够冰（' + t + '）';
    if (a.cold >= 0.2) return '材料偏凉（' + t + '）';
    return t + ' · 冰得不够';
  }

  function scoreStrength(a) {
    /* 无酒精不按酒精度扣分；总分里这一项权重也是 0（见 totalScore）。 */
    if (!a.hasBase) return 100;
    var t = tasteBand(a.taste), abv = a.abv;
    if (abv >= t.lo && abv <= t.hi) return 100;
    if (abv < t.lo) return interp(abv / t.lo, [[0, 15], [0.35, 45], [0.6, 72], [0.82, 90], [1, 100]]);
    /* 超出你选的区间，只轻轻扣——烈度本来就该是"浮动"，不该盖过平衡和工艺。
       原来最多扣到 45 分，一杯马天尼光这一项就能吃掉 4 分多；
       现在最多掉到 68。警告文字照常说，只是不再一棍子打死。
       （太淡那条曲线没动：喝起来像饮料是真的缺陷。） */
    return interp((abv - t.hi) / (t.out - t.hi), [[0, 100], [0.35, 90], [0.7, 80], [1, 68]]);
  }

  function scoreStructure(a) {
    var g = glassOf(state.glass);
    /* 34 基础 + 40 温度 + 26 气泡 = 100。
       容量（装不装得下）不参与打分——杯子容量只是个大概值，
       你手上那只可能比标称的大，所以只在建议栏提醒。 */
    var s = 34;
    /* ① 温度（40）：34 分打底（有冰就算数），剩下 6 分看"材料够不够冰"。

       为什么要管材料温度：马天尼、古典这类酒，酒吧会把基酒整瓶放冷冻室。
       同样搅二十秒，冷冻的基酒化出来的水少一大截，入口更利落、香气更收得住。
       这件事分值故意给得小（最多 6 分 × 结构权重 22% ≈ 总分 1.3 分）——
       平衡永远是最大权重，温度不该盖过它。真正让用户看懂的是化水那栏的数字和建议里那句话。 */
    if (a.isHot) s += 40;
    else if (a.hasIce || g.ice === 'chilled') s += 34 + 6 * (a.cold || 0);
    else s += 22;
    /* ② 气泡（26）：该不该有气泡，取决于**这杯是什么骨架**，不是"液体够不够长"。
       马天尼加苏打水是毁酒，螺丝刀加苏打水是变好喝——同一滴气泡水，方向相反。

       判据用"不算气泡那几样之后的酒体"，否则加了苏打水会让这杯换个家族、逃掉惩罚：
         coreAbv = 非气泡部分的酒精度（酒体里酒占多少）
         acidLed = 有没有真酸（柠檬青柠这类，≥6 才算）
       · 酒体为主 + 无酸（马天尼、曼哈顿、尼格罗尼、古典）→ 气泡是破坏结构，扣分
       · 有酸（sour / collins / fizz 家族）→ 加不加都正当，加了只算那一点清爽
       · 其余（无酸、低度的长饮：高球类）→ 气泡就是它的定义
       两个阈值（酸 ≥6、coreAbv ≥20%）是标定值，改这两个数就能调松紧。 */
    var coreAbv = a.shakableMl > 0 ? a.alcoholMl / a.shakableMl * 100 : 0;
    var acidLed = (a.f.acid || 0) >= 6;
    var spiritLed = coreAbv >= 20;
    var fizzPart;                       /* 0-26 分 */
    if (!acidLed && spiritLed) {
      /* 这类酒本来就不该有气泡：有气泡扣到最低 12，没有则满分 */
      fizzPart = 26 - 14 * Math.min(1, a.fd.fizz / 6);
    } else if (acidLed) {
      /* 酸酒：不加气泡完全正当（24），加了最多到 26 */
      fizzPart = 24 + 2 * Math.min(1, a.fd.fizz / 6);
    } else {
      /* 无酸的长饮：气泡撑起它的骨架 */
      fizzPart = 16 + 10 * Math.min(1, a.fd.fizz / 6);
    }
    s += clamp(fizzPart, 0, 26);
    /* ③ 杯型与浓度不再互相扣分（SCORING.md 第 4 节）。

       原来是"度数落在杯子区间外就扣 18 分"，两个毛病：
       · 它是悬崖——蜂之膝 14.9% / 14.3% 都超了高球杯上限 14，一刀扣 18；13.6% 刚好落进去，
         那 18 分全回来，于是加 5ml 苏打水分数在 92 / 88 / 92 之间跳。
       · 前提本身站不住——同一个高球杯能装 5% 的沙瓦，也能装 17% 的长岛冰茶，
         现实里没人按度数挑杯子；浓淡已经由用户选的"口味"在浓度那一项里管了。

       所以这条降级成提醒（写在建议栏，不参与打分）。
       唯一保留的是物理上说不通的那条：热酒倒进带冰的杯子，冰会瞬间化光。 */
    if (a.isHot && g.ice === 'inglass') s -= 18;
    return clamp(s, 0, 100);
  }

  function scoreComplexity(f) {
    /* 连续版（SCORING.md 第 4 节"连续化"）。
       原来是"每一维超过 2 分就算一个维度，每多一个 +8"——硬开关。
       于是稀释让某一维跌破 2，复杂度就整份跳掉（蜂之膝 91 → 78 就是这么来的）。
       现在每一维按强度给 0–1 的连续权重；气泡算半个维度（它是口感，不是风味层次）。 */
    var n = 0;
    DIMS.forEach(function (d) {
      var w = Math.min(1, Math.max(0, (f[d.k] || 0) / 3));
      n += w * (d.k === 'fizz' ? 0.5 : 1);
    });
    /* 上限标定：气泡只算半维，所以 n 最大是 7.5 而不是 8。
       不归一化的话满分只有 96，等级的天花板会被压低（连续化之后踩到的坑）。
       这里把 n 线性拉到 0–64 分，加上下面的苦/香料最多 16 分，满分仍是 100。 */
    var MAXN = 7.5;
    var s = 20 + (n / MAXN) * 64;
    /* 苦、香料原来也是"过线加 10 / 加 6"，同样改成按超出程度连续给 */
    s += Math.min(10, Math.max(0, (f.bitter - 1.5) * 5));
    s += Math.min(6, Math.max(0, (f.spice - 2) * 2));
    return clamp(s, 0, 100);
  }

  var BANDS = [
    [90, '配比完整', '按当前设置估算，这杯整体接近工具的参考范围。可以按原比例试做，尝一口再决定是否微调。'],
    [82, '配比较完整', '整体得分较高。想微调时，可以先看看分项和风味图。'],
    [72, '可按口味微调', '先看看风味图和分项。尝过后，再决定是否需要微调。'],
    [62, '可看看分项', '可以先看哪项离参考范围较远，再照自己的口味决定是否调整。'],
    [50, '与参考有差距', '可以挑一处和实际口感相符的地方微调。'],
    [-1, '与参考差距较大', '可以先核对材料用量和做法，再决定是否调整。']
  ];

  function bandOf(score) {
    for (var i = 0; i < BANDS.length; i++) if (score >= BANDS[i][0]) return BANDS[i];
    return BANDS[BANDS.length - 1];
  }

  /* ---------------------------------------------------------
     建议
     --------------------------------------------------------- */
  /* 按材料组成识别经典，不依赖会在编辑后清掉的配方名。
     比例可以按口味调整；添料/缺料后不再套用经典边界。
     只缓存材料集合，温度、比例、杯型都不影响这项判断。 */
  var classicCompositionCache;
  function hasClassicComposition() {
    var ids = Array.from(state.cup.keys()).filter(function (id) { return state.cup.get(id) > 0; }).sort();
    if (ids.length < 2) return false;
    if (!classicCompositionCache) classicCompositionCache = Object.create(null);
    var key = ids.join('|');
    if (Object.prototype.hasOwnProperty.call(classicCompositionCache, key)) return classicCompositionCache[key];
    var matched = PRESETS.some(function (p) {
      if (!Object.keys(REF_PRESET_MAP).some(function (name) { return REF_PRESET_MAP[name] === p.name; })) return false;
      var types = p.items.map(function (it) { return typeOf(it[0]); });
      return ids.length === p.items.length
        && ids.every(function (id) { return types.indexOf(typeOf(id)) >= 0; })
        && types.every(function (type) { return ids.some(function (id) { return typeOf(id) === type; }); });
    }) || REF_RECIPES.some(function (r) {
      var covered = {};
      var complete = r.needs.every(function (nd) {
        var hit = needStatusWith(nd.need, ids);
        hit.hits.forEach(function (id) { covered[id] = true; });
        return nd.need.optional || hit.ok;
      });
      return complete && ids.every(function (id) { return covered[id]; });
    });
    classicCompositionCache[key] = matched;
    return matched;
  }

  /* 只从杯里选材料，按实际贡献排序；用材料本身的单位给出小步试调。
     这是下一杯的试调起点，不承诺一次达到目标度数/口味。 */
  function ingredientAdjustment(weight, direction, improves) {
    var candidates = [];
    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g || g.ice || !(amt > 0) || (!(g.mlu > 0) && g.cat !== 'sweet')) return;
      var contribution = weight(g, amt);
      if (contribution > 0) candidates.push({ g: g, amt: amt, contribution: contribution });
    });
    candidates.sort(function (x, y) { return y.contribution - x.contribution || x.g.id.localeCompare(y.g.id); });
    if (!candidates.length) return '暂时无法确定该调整哪一种材料，先尝一口再决定。';
    for (var i = 0; i < candidates.length; i++) {
      var pick = candidates[i], g = pick.g;
      var delta = g.unit === 'ml' ? Math.min(g.step || 5, pick.amt * 0.1)
        : Math.min(g.step || 1, pick.amt / 2);
      delta = Math.floor(delta * 10) / 10;
      if (!(delta > 0)) continue;
      var target = Math.round((pick.amt + direction * delta) * 10) / 10;
      if (improves) {
        var useful;
        try { state.cup.set(g.id, target); useful = improves(analyze()); }
        finally { state.cup.set(g.id, pick.amt); }
        if (!useful) continue;
      }
      return '下次调制可先把「' + g.name + '」从 ' + fmtAmt(g, pick.amt)
        + ' 调到 ' + fmtAmt(g, target) + '，尝过再决定是否继续调整。';
    }
    return '暂时找不到合适的单一材料小步调整，先保持原配比，尝过再决定。';
  }

  function advise(a) {
    /* 一律用浓度（每 120ml）判断，而不是绝对量——
       不然把同一杯酒整体放大，建议也会跟着变。 */
    var f = a.fd, out = [];
    /* 只有一样非酒材料：不是调酒，别拿酸甜比去教训人 */
    if (a.singleSoft) return [{
      p: 100, tone: 'tip',
      text: '杯子里只有「' + a.singleName + '」。它本身是材料，不是调酒——加一份基酒（威士忌、朗姆、伏特加、金酒都行）、一点酸（柠檬或青柠），再加冰，就是一杯完整的酒。'
    }];
    var balance = balanceModel(a);
    // 分项在界面显示整数；接近满分的小偏差不写成失衡警告。
    var balanceNeedsAttention = Math.round(scoreBalance(a)) < 100;
    var longDrink = f.fizz > 3;
    var classic = hasClassicComposition();

    function add(p, tone, text) { out.push({ p: p, tone: tone, text: text }); }
    function volumeIf(test) { return function (g, amt) { return test(g) ? amt * g.mlu : 0; }; }
    function flavorWeight(key) {
      return function (g, amt) {
        if (balance.mode === 'sour' && (key === 'sugar' || key === 'acid'))
          return amt * g.mlu * ((key === 'sugar' ? BRIX[g.id] : TA[g.id]) || 0);
        return amt / g.def * (g.f[key] || 0) * (g.unit === '滴' ? DASH_WEIGHT : 1);
      };
    }
    var alcoholWeight = function (g, amt) { return amt * g.mlu * abvOf(g); };

    /* 换家族：加了东西之后这杯已经不是原来那杯了——换标签、换尺子，
       不奖励也不惩罚。不看这一条的话，"马天尼 + 苏打水"只会被当成
       "一杯更好/更差的马天尼"，而它其实已经进了高球家族。 */
    var famNow = familyOf(a);
    if (state.recipeName && state.recipeFamily && state.recipeFamily !== 'neat'
        && famNow.id !== state.recipeFamily && !a.neatPour) {
      add(99, 'tip', '这杯现在算「' + famNow.name + '」了，不再是「'
        + (FAMILY_LABEL[state.recipeFamily] || state.recipeFamily) + '」——平衡改按「'
        + famNow.name + '」的尺子量'
        + ((famNow.id === 'highball' || famNow.id === 'long') ? '（酒体 : 稀释物）' : '')
        + '。它已经不是一杯「' + state.recipeName + '」了。');
    }

    /* 气泡进了摇壶会喷——安全提醒，放第一条，不扣分（不是好不好喝的问题） */
    if (a.fizzNames.length && (state.method === 'shake' || state.method === 'stir')) {
      var bn = a.fizzNames.join('、');
      add(100, 'warn', '⚠️ ' + bn + '不能进摇壶：摇壶是密闭的，带气的材料一进去就会憋压喷出来。'
        + '把' + bn + '留到最后——先' + (state.method === 'shake' ? '摇' : '搅') + '其余材料、滤进杯子，'
        + '再按配方用量加' + bn + '。也可以按配方选用「兑和」。');
    }

    if (!a.hasBase && a.nItems > 0)
      add(100, 'tip', '这杯没有酒精，浓度项不参与总分；平衡、结构、风味图照样有效。');

    if (a.nNonIce === 1 && a.nBase === 1)
      add(98, 'tip', '现在是纯饮。可以先尝原酒，按自己的喜好决定要不要冰镇。');

    /* 结块看的是 pH 和蛋白酶，不是"酸味强不强" */
    if (a.dairyFat && a.enzymes.length)
      add(99, 'warn', '⚠️ ' + a.dairyName + ' 遇到' + a.enzymes.join('、') + '，可能结块或分层。'
        + '果汁的处理方式会影响结果。可以先取少量按原比例混合，观察质地再调整杯。');
    else if (a.dairyFat && a.ph < 5.0 && !a.isHot)
      add(97, 'warn', '⚠️ 这杯的 pH 估计约 ' + a.ph.toFixed(1) + '，' + a.dairyName
        + ' 可能结块或分层。可以先取少量按原比例混合，观察质地再调整杯。');

    /* 兑和且杯中无冰时，温度仍取决于材料。搅拌后滤冰是另一种情况。 */
    if (state.method === 'build' && !a.hasIce && !a.isHot && a.abv > 12)
      add(96, 'tip', '当前按兑和且杯中不留冰计算。出杯温度取决于材料温度，想喝凉一点可以先冷藏材料。');

    /* 冷饮倒进马克杯：当前模型按杯中不留冰计算。 */
    if (!a.isHot && glassOf(state.glass).hot && a.nItems > 0)
      add(72, 'tip', '选马克杯时按杯中不留冰计算。如果实际用了冰，可以换成相近容量的带冰杯型来估算。');

    /* 温度这条线：材料是冰的还是常温的，冰化掉多少完全不一样 */
    if (a.iceMass > 0 && a.meltIce >= 25)
      add(95, 'tip', '按所选温度（' + tempMixText(a.tempMix) + '）和冰量，倒入时预计化出约 '
        + a.meltIce + 'ml 水。想减少这部分稀释，可以试试预冷材料。');
    else if (a.iceMass > 0 && a.meltRoom - a.meltIce >= 25)
      add(74, 'tip', '按所选温度（' + tempMixText(a.tempMix) + '），倒入时预计化出约 '
        + a.meltIce + 'ml 水。若材料全按常温计算，估计约 ' + a.meltRoom + 'ml。');

    /* 烈酒向的配方，可以用温度标签对照两种化水估算。 */
    if (!a.isHot && !a.neatPour && a.hasBase && a.abv >= 20 && a.baseTemp === 'room'
        && (a.hasIce || glassOf(state.glass).ice === 'chilled'))
      add(90, 'tip', '「' + a.baseName + '」按常温计算。预冷材料可能减少调制时的化水量。'
        + '可以切换温度标签，对照不同设置下的估算。');
    else if (!a.neatPour && a.baseTemp === 'frozen' && a.abv >= 20 && Math.round(a.prepDilRoom) > Math.round(a.prepDil))
      add(60, 'tip', '按「' + a.baseName + '」冷冻的设置，摇和 / 搅拌时预计化出约 ' + Math.round(a.prepDil)
        + 'ml 水。若所有材料按常温计算，估计约 ' + Math.round(a.prepDilRoom) + 'ml。');

    /* 滤冰出杯常见于摇和或搅拌，提醒用户核对实际做法。 */
    if (state.method === 'build' && glassOf(state.glass).ice === 'chilled' && !a.isHot && a.nItems >= 2)
      add(93, 'warn', '「' + glassOf(state.glass).name + '」常用于滤冰后出杯'
        + '。当前选的是「兑和」，工具按杯中不留冰、没有调制化水计算。'
        + '如果配方需要先摇和或搅拌，请按实际做法切换设置。');

    /* 双料不看甜酸——它的尺子是"酒 : 辅料"，甜酸建议会把人带偏（曼哈顿减味美思反而降分） */
    if (!classic && balanceNeedsAttention && balance.mode === 'duo' && a.modMl > 0 && a.baseMl > 0) {
      var dr = a.baseMl / a.modMl;
      if (balance.direction === 'low')
        add(90, 'warn', '利口酒 / 味美思已经比酒还多（大约 1 : ' + (1 / dr).toFixed(1)
          + '）。辅料比例偏多。' + ingredientAdjustment(volumeIf(function (g) { return g.cat === 'wine' || g.cat === 'liqueur'; }), -1));
      else if (balance.direction === 'high')
        add(84, 'tip', '辅料只有一点点（酒 : 辅料 ≈ ' + dr.toFixed(0)
          + ' : 1）。' + ingredientAdjustment(volumeIf(function (g) { return g.cat === 'wine' || g.cat === 'liqueur'; }), 1));
    }

    if (!classic && balanceNeedsAttention && balance.mode === 'highball' && balance.direction !== 'ok')
      add(92, 'tip', balance.direction === 'high'
        ? '按高球 / 长饮的平衡参考，酒体比例偏多。' + ingredientAdjustment(volumeIf(function (g) { return isBase(g) || g.cat === 'wine' || g.cat === 'liqueur'; }), -1)
        : '按高球 / 长饮的平衡参考，稀释物比例偏多。' + ingredientAdjustment(volumeIf(function (g) { return ['mixer', 'juice', 'sour', 'sweet'].indexOf(g.cat) >= 0; }), -1));

    if (!classic && balanceNeedsAttention && (balance.mode === 'sour' || balance.mode === 'estimate')) {
      // 估值的低信号段按评分中的甜/酸单项判断，不硬套甜酸比。
      var sweetHigh = balance.mode === 'sour' ? balance.direction === 'high'
        : (f.acid >= 2.5 && f.sugar >= 2.5 ? balance.direction === 'high' : f.acid < 2.5 && f.sugar > 13);
      var acidHigh = balance.mode === 'sour' ? balance.direction === 'low'
        : (f.acid >= 2.5 && f.sugar >= 2.5 ? balance.direction === 'low' : f.sugar < 2.5 && f.acid > 2.5);
      var basis = balance.mode === 'sour' ? '按糖酸数据和酸类参考' : '按现有风味估值';
      if (sweetHigh) add(92, 'tip', basis + '，这杯可能偏甜。若尝起来也偏甜，' + ingredientAdjustment(flavorWeight('sugar'), -1)
        + (a.dairyFat ? '这杯含奶类，补酸可能结块，不建议直接补酸。' : ''));
      else if (acidHigh) add(92, 'tip', basis + '，这杯可能偏酸。若尝起来也偏酸，' + ingredientAdjustment(flavorWeight('acid'), -1));
    }

    var band = tasteBand(a.taste);
    if (a.hasBase && a.abv > band.hi) {
      add(90, 'warn', '这杯 ' + a.abv.toFixed(1) + '%，超过了你设的「' + band.name + '」区间（'
        + band.lo + '-' + band.hi + '%）。'
        + ingredientAdjustment(alcoholWeight, -1, function (next) { return next.abv < a.abv - 0.01; })
        + '或者把口味偏好调成「浓烈」，那就不是缺陷而是你想要的。');
    }

    if (a.hasBase && a.abv < band.lo)
      add(90, 'warn', '这杯只有 ' + a.abv.toFixed(1) + '%，低于你设的「' + band.name + '」区间（'
        + band.lo + '-' + band.hi + '%）。' + ingredientAdjustment(alcoholWeight, 1, function (next) { return next.abv > a.abv + 0.01; })
        + '如果喜欢现在的浓淡，也可以把口味改成「清淡」。');

    if (!classic && f.bitter < 2 && f.spice < 3 && a.nItems >= 2)
      add(84, 'tip', '按风味估值，这杯的苦味和香料感较轻。想试柑橘香，可以另取一小份，挤一点橙皮油对比。');

    /* 杯型和浓度明显不搭：不扣分了（见 SCORING.md），但该说一句。
       阈值故意放宽到 1.6 倍 / 0.5 倍——只在"真的离谱"时才提，
       因为长岛冰茶 17% 装高球杯、尼格罗利 24% 装古典杯都是正常事，不值得啰嗦。 */
    var gNow = glassOf(state.glass);
    if (!a.isHot && a.hasBase && a.abv > 0
      && (a.abv > gNow.hi * 1.6 || a.abv < gNow.lo * 0.5))
      add(70, 'tip', '「' + gNow.name + '」平时装的酒大概 ' + gNow.lo + '-' + gNow.hi
        + '%，你这杯预估 ' + a.abv.toFixed(1) + '%。选杯时也可以考虑容量、冰量和出杯方式。');

    if (!classic && f.body > 15 && f.acid < 3 && !a.hasFizzIng) {
      add(80, 'tip', '按风味估值，这杯酒体偏厚。若想轻一点，'
        + ingredientAdjustment(flavorWeight('body'), -1));
    }

    if (balance.mode === 'highball' && balance.direction === 'ok' && f.fizz >= 10 && a.abv >= 7 && a.abv <= 14)
      add(78, 'tip', '酒体和稀释物的比例在长饮参考范围内。喜欢气泡感的话，兑和时可以轻搅。');

    if (!classic && !a.dairyFat && a.juiceMl > 5 && f.acid < 3 && a.nItems >= 2)
      add(76, 'tip', '按风味估值，果汁的酸味较轻。想试更鲜明的酸味，可以另取一小份，加少量柠檬汁对比。');

    if (!classic && a.liquid > 0 && a.liquid < 70 && (longDrink || a.abv < 15) && a.nItems >= 2)
      add(74, 'tip', '当前材料的液体量约 ' + Math.round(a.liquid) + 'ml。想做大一点，可以按原比例增加用量，再确认杯子装得下。');

    var gsel = glassOf(state.glass);
    if (a.liquid > liquidMaxFor(gsel))
      add(88, 'warn', '按所选杯型和冰量估算，约 ' + Math.round(a.liquid) + 'ml 液体可能装不进「'
        + gsel.name + '」，建议液体上限约 ' + liquidMaxFor(gsel) + 'ml。'
        + '可以对照手上杯子的实际容量，必要时换大杯或按比例减量。');
    var dil = dilutionInfo(a);
    if (a.hasBase && !a.isHot && a.liquid > 0 && (dil.level === '中' || dil.level === '低'))
      add(84, 'tip', dil.msg);

    /* 糖和酸同时集中时，提示按实际口感调整。 */
    if ((balance.mode === 'sour' || balance.mode === 'estimate')
        && balanceNeedsAttention && a.fd.sugar + a.fd.acid > 42 && a.nItems >= 2)
      add(88, 'tip', '按风味估值，这杯的甜和酸整体比较集中。若尝起来也偏浓，'
        + ingredientAdjustment(function (g, amt) {
          return amt / g.def * ((g.f.sugar || 0) + (g.f.acid || 0)) * (g.unit === '滴' ? DASH_WEIGHT : 1);
        }, -1));

    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g || !g.concentrate || amt <= g.doseMax) return;
      add(89, 'warn', '「' + g.name + '」是浓缩液（' + g.concentrate + '），你倒了 ' + Math.round(amt)
        + 'ml，超过这份材料档案的建议量 ' + g.doseMax + 'ml，酸甜味可能偏重。'
        + '如果想调淡些，下次可以从约 ' + Math.round(g.doseMax * 0.6) + 'ml 试起，或参考瓶身的稀释说明。');
    });

    if (!classic && a.nItems === 2 && a.nNonIce === 2)
      add(70, 'tip', '两种材料也可以构成一杯酒。先尝一口，符合你的口味就无需为了数量再加料。');

    if (classic)
      add(85, 'tip', '这杯保留了经典配方的材料组成，无需为了增加层次补酸、补气泡或凑材料。先尝一口；如果符合你的口味，就无需调整；想微调时，只调整原有材料的比例。');

    if (a.abv >= 10 && a.abv <= 22 && a.hasIce && f.bitter > 2 && f.acid > 4)
      add(66, 'tip', '按风味估值，这杯酸味和苦味都比较明显。可以先按原比例试做。');

    if (a.abv >= 25 && a.hasIce && f.bitter > 2 && !a.hasDairy)
      add(64, 'tip', '想让杯中的冰化得慢一些，可以试试大冰块。实际稀释也取决于冰量、温度和放置时间。');

    if (!out.length) {
      var top = DIMS.map(function (d) { return { name: d.name, v: f[d.k] / d.ref }; })
        .sort(function (x, y) { return y.v - x.v; })[0];
      add(10, 'tip', '按风味估值，这杯比较突出的味道是「' + top.name +
        '」。如果符合你的口味，就无需调整。');
    }

    out.sort(function (x, y) { return y.p - x.p; });
    return out.slice(0, 4);
  }

  /* ---------------------------------------------------------
     渲染
     --------------------------------------------------------- */
  function renderCats() {
    var el = document.getElementById('cats');
    var keep = el.scrollLeft;
    el.innerHTML = CATS.map(function (c, i) {
      var on = c.id === state.cat ? ' on' : '';
      /* 六种基酒和后面的配料之间插一条分隔线，14 个标签太长会找不到 */
      var sep = (i > 0 && CATS[i - 1].id === 'otherbase') ? '<span class="cat-sep"></span>' : '';
      return sep + '<button type="button" class="cat' + on + '" data-cat="' + c.id + '">' + c.name + '</button>';
    }).join('');
    el.scrollLeft = keep;
    scrollCatIntoView(el);
  }

  /* 分类标签是横向滚动的。重新渲染后要把选中的那个滚回视野里，
     否则最后一个分类（冰）会被挤出屏幕，只在右边缘露出一小块琥珀色。 */
  function scrollCatIntoView(el) {
    if (!el.querySelector || !el.getBoundingClientRect) return;
    var on = el.querySelector('.cat.on');
    if (!on || !on.getBoundingClientRect) return;
    var box = el.getBoundingClientRect(), tab = on.getBoundingClientRect();
    if (tab.left < box.left) el.scrollLeft += tab.left - box.left - 8;
    else if (tab.right > box.right) el.scrollLeft += tab.right - box.right + 8;
  }

  function renderLib() {
    var q = libQuery.trim().toLowerCase();
    var searching = !!q;
    var list = INGREDIENTS.filter(function (g) {
      if (searching) {
        /* 搜索时跨分类找——找"柠檬"要能一次看到柠檬汁、柠檬皮、柠檬糖浆 */
        return (g.name + ' ' + g.id).toLowerCase().indexOf(q) >= 0
          && !(state.hideRisky && storeOf(g).risk >= 2);
      }
      if (g.cat !== state.cat) return false;
      if (state.hideRisky && storeOf(g).risk >= 2) return false;
      return true;
    });

    document.getElementById('lib').innerHTML =
      '<div class="libgroup">' + esc(searching ? '搜到 ' + list.length + ' 样' : catName(state.cat))
      + '<span>' + list.length + ' 种</span></div>'
      + (list.length
          ? list.map(function (g) {
              /* 跨分类的结果里标出它属于哪一类，不然一堆不同栏的材料混在一起会懵 */
              return libChip(g, 'data-add', state.cup.has(g.id), searching);
            }).join('')
          : '<p class="hint">没找到这个材料。</p>');
  }

  /* 材料库和"手边有什么"共用同一张卡片——两处样式必须一样，
     所以只有 data 属性和"选中"来源不同，其余都从这里出 */
  function libChip(g, attr, on, showCat) {
    var st = storeOf(g);
    var tp = tempOf(g);
    return '<button type="button" class="chip' + (on ? ' on' : '') + '" ' + attr + '="' + g.id +
      '" title="' + esc(g.note + ' —— ' + st.text + ' —— 建议' + tp.name + '（' + tp.c + '℃）：' + tp.note) + '">' +
      '<span class="cn">' + esc(g.name) + '</span>' +
      '<span class="tags">' +
        (showCat ? '<span class="src s-cat">' + esc(catName(g.cat)) + '</span>' : '') +
        '<span class="src s-' + g.src + '">' + SRC_NAME[g.src] + '</span>' +
        (hasTemp(g) ? '<span class="tagtemp t-' + tempIdOf(g) + '">' + esc(tp.name) + '</span>' : '') +
        '<span class="risk r' + st.risk + '">' + RISK_LABEL[st.risk] + '</span>' +
      '</span>' +
      '</button>';
  }

  function catName(id) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].name;
    return id;
  }

  function renderCup() {
    var box = document.getElementById('cupList');
    var empty = document.getElementById('cupEmpty');
    if (state.cup.size === 0) {
      box.innerHTML = '';
      empty.hidden = false;
      renderSwap(); renderGlass();     /* 空杯也要重画，不然会留着上一杯的图 */
      return;
    }
    empty.hidden = true;
    var html = '';
    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g) return;
      var st = storeOf(g);
      var tp = tempOf(g);
      var hint = fruitHint(g, amt);
      var open = state.open[id] ? ' open' : '';
      html += '<div class="cup-item' + open + '">' +
        '<div class="ci-ingredient">' +
          '<button type="button" class="ci-main" data-expand="' + id + '" aria-expanded="' + Boolean(state.open[id]) + '">' +
            '<span class="ci-dot" aria-hidden="true" style="--ingredient-color:' + (CAT_STYLE[g.cat] || CAT_STYLE.mixer) + '"></span>' +
            '<span class="ci-name">' + esc(g.name) + '</span>' +
            '<span class="ci-fold" aria-hidden="true">' + (state.open[id] ? '−' : '+') + '</span>' +
          '</button><div class="ci-meta">' +
            (hint ? '<span class="ci-eq">' + esc(hint) + '</span>' : '') +
            (st.risk > 0 ? ' <span class="risk r' + st.risk + '">' + RISK_LABEL[st.risk] + '</span>' : '') +
            (hasTemp(g) ?
              ' <button type="button" class="tempchip t-' + tempIdOf(g) + '" data-temp="' + id + '"' +
              ' title="' + esc(tp.name + ' ' + tp.c + '℃　' + tp.note + '　点一下换一个温度') + '">'
              + esc(tp.name) + '</button>' : '') +
            (g.abv ? '<button type="button" class="abvbtn" data-abv="' + id + '" title="改酒精度——以你手上那瓶为准">'
              + abvOf(g) + '%</button>' : '') +
          '</div></div>' +
        '<div class="ci-ctl" role="group" aria-label="' + esc(g.name + '用量') + '">' +
          '<button type="button" class="rnd" data-act="minus" data-id="' + id + '" aria-label="' + esc('减少' + g.name) + '">−</button>' +
          '<span class="ci-amt">' + fmtAmt(g, amt) + '</span>' +
          '<button type="button" class="rnd" data-act="plus" data-id="' + id + '" aria-label="' + esc('增加' + g.name) + '">+</button>' +
          '<button type="button" class="rnd del" data-act="del" data-id="' + id + '" aria-label="' + esc('拿掉' + g.name) + '">×</button>' +
        '</div>' + (state.open[id] ? '<p class="ci-note">' + esc(g.note) + '</p>' : '') + '</div>';
    });
    box.innerHTML = html;
    renderSwap();
    renderGlass();
  }

  /* ---------------------------------------------------------
     换基酒：配方写的是"标准基酒"，但谁手上的瓶子都不一样
     --------------------------------------------------------- */
  function currentBase() {
    var best = null;
    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g || !isBase(g)) return;
      var ml = amt * (g.mlu || 0);
      if (!best || ml > best.ml) best = { id: id, ml: ml, amt: amt };
    });
    return best;
  }

  function swapBase(newId) {
    var cur = currentBase();
    if (cur) {
      state.cup.delete(cur.id);
      state.cup.set(newId, cur.amt);
    } else {
      state.cup.set(newId, BY_ID[newId].def);
    }
  }

  function renderSwap() {
    var box = document.getElementById('swapPanel');
    var btn = document.getElementById('swapBtn');
    var cur = currentBase();
    btn.textContent = state.swapOpen ? '收起换基酒' : '换基酒';
    btn.classList.toggle('on', state.swapOpen);
    if (!state.swapOpen) { box.hidden = true; box.innerHTML = ''; return; }
    var list = INGREDIENTS.filter(isBase);
    box.hidden = false;
    box.innerHTML = '<div class="hint swap-hint">' +
      (cur ? '现在杯子里是「' + esc(shortName(BY_ID[cur.id])) + '」。换成：'
           : '杯子里还没有基酒，点一个加进去：') +
      '</div><div class="swap-grid">' +
      list.map(function (g) {
        return '<button type="button" class="schip' + (cur && cur.id === g.id ? ' on' : '') +
          '" data-swap="' + g.id + '">' + esc(shortName(g)) + '</button>';
      }).join('') + '</div>';
  }

  function drawRadar(vals) {
    var W = 316, H = 258, cx = W / 2, cy = 128, R = 89, n = 8;
    var out = '';
    for (var ring = 1; ring <= 4; ring++) {
      var rr = R * ring / 4, pts = [];
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / n;
        pts.push((cx + Math.cos(a) * rr).toFixed(1) + ',' + (cy + Math.sin(a) * rr).toFixed(1));
      }
      out += '<polygon class="ring" points="' + pts.join(' ') + '"/>';
    }
    for (var j = 0; j < n; j++) {
      var ang = -Math.PI / 2 + j * 2 * Math.PI / n;
      out += '<line class="spoke" x1="' + cx + '" y1="' + cy + '" x2="' +
        (cx + Math.cos(ang) * R).toFixed(1) + '" y2="' + (cy + Math.sin(ang) * R).toFixed(1) + '"/>';
      var lx = cx + Math.cos(ang) * (R + 21), ly = cy + Math.sin(ang) * (R + 21);
      var cosv = Math.cos(ang), anchor = Math.abs(cosv) < 0.25 ? 'middle' : (cosv > 0 ? 'start' : 'end');
      out += '<text class="axis" x="' + lx.toFixed(1) + '" y="' + (ly + 6).toFixed(1) +
        '" text-anchor="' + anchor + '">' + DIMS[j].name + '</text>';
    }
    var pp = [], nodes = '';
    for (var k = 0; k < n; k++) {
      var a2 = -Math.PI / 2 + k * 2 * Math.PI / n;
      var rad = R * clamp(vals[k], 0.03, 1);
      var px = cx + Math.cos(a2) * rad, py = cy + Math.sin(a2) * rad;
      pp.push(px.toFixed(1) + ',' + py.toFixed(1));
      nodes += '<circle class="node" cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="3"/>';
    }
    out += '<polygon class="shape" points="' + pp.join(' ') + '"/>' + nodes;

    var svg = document.getElementById('radar');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = '<title>风味雷达图</title>' + out;
  }

  function drawCupMark(cat, x, y, size, variant) {
    var color = CAT_STYLE[cat] || CAT_STYLE.mixer;
    var mark = variant || CUP_MARK[cat];
    var left = (x - size).toFixed(1), right = (x + size).toFixed(1);
    var top = (y - size).toFixed(1), bottom = (y + size).toFixed(1);
    var cx = x.toFixed(1), cy = y.toFixed(1);
    var stroke = ' stroke="' + color + '" stroke-width="' + Math.max(.55, size * .5).toFixed(2) + '"';
    if (mark === 'square')
      return '<rect x="' + left + '" y="' + top + '" width="' + (2 * size).toFixed(2) + '" height="' + (2 * size).toFixed(2) + '" fill="' + color + '"/>';
    if (mark === 'diamond')
      return '<path d="M' + cx + ',' + top + ' L' + right + ',' + cy + ' ' + cx + ',' + bottom + ' ' + left + ',' + cy + ' Z" fill="' + color + '"/>';
    if (mark === 'dash' || mark === 'slash')
      return '<path d="M' + left + ',' + (mark === 'slash' ? bottom : cy) + ' L' + right + ',' + (mark === 'slash' ? top : cy)
        + '" fill="none" stroke-linecap="round"' + stroke + '/>';
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + size.toFixed(2)
      + (mark === 'ring' ? '" fill="none"' + stroke : '" fill="' + color + '"') + '/>';
  }

  function bar(label, val, cap) {
    return '<div class="sub">' +
      '<div class="sbar"><span class="sb-l">' + label + '</span>' +
      '<span class="sb-track"><i style="width:' + val.toFixed(0) + '%"></i></span>' +
      '<span class="sb-v">' + val.toFixed(0) + '</span></div>' +
      (cap ? '<div class="sb-cap">' + esc(cap) + '</div>' : '') +
      '</div>';
  }

  /* 单列材料库里用缩略杯图提示当前液量，空杯时隐藏。 */
  function renderMiniCup(a, empty) {
    document.getElementById('miniCup').hidden = empty;
    document.getElementById('miniCupState').innerHTML = empty ? ''
      : '<b>' + Math.round(a.finalVol) + ' ml</b> · ' + a.nItems + ' 样 · 预估 ' + a.abv.toFixed(1) + '%';
  }

  function watchResultFit() {
    if (typeof ResizeObserver !== 'function') return;
    var panel = document.getElementById('resultPanel');
    var anchor = document.getElementById('resultAnchor');
    function updateFit() {
      var height = panel.getBoundingClientRect().height;
      var top = parseFloat(window.getComputedStyle(panel).top);
      var fits = height > 0 && height + top + 16 <= document.documentElement.clientHeight;
      panel.classList.toggle('is-dockable', fits);
      return fits;
    }
    new ResizeObserver(updateFit).observe(panel);
    window.addEventListener('resize', updateFit);
    panel.addEventListener('click', function (e) {
      var summary = e.target.closest('summary');
      if (!summary || summary.parentNode.open || !panel.classList.contains('is-dockable')
          || panel.getBoundingClientRect().top <= anchor.getBoundingClientRect().top) return;
      window.requestAnimationFrame(function () {
        // 从浮动位置点开长明细时，回到卡片在页面上的位置接着读。
        if (summary.parentNode.open && !updateFit()) anchor.scrollIntoView({ block: 'start' });
      });
    });
  }

  function watchPantryEntrance() {
    if (typeof IntersectionObserver !== 'function') return;
    var page = document.getElementById('page-bar');
    var pantry = document.getElementById('havePanel');
    var observer;
    function observe() {
      if (observer) observer.disconnect();
      // 高屏滚到底时，上一段可能还露在上方。第四部分进入视口上方时收起杯图。
      observer = new IntersectionObserver(function (entries) {
        var entry = entries[entries.length - 1];
        var rect = entry.boundingClientRect;
        page.classList.toggle('pantry-in-view', !!(rect.height && entry.rootBounds
          && (entry.isIntersecting || rect.top < entry.rootBounds.bottom)));
      }, { rootMargin: '0px 0px -' + Math.round(window.innerHeight * .7) + 'px 0px' });
      observer.observe(pantry);
    }
    observe();
    window.addEventListener('resize', observe);
  }

  /* 侧栏的当前杯子摘要：和主结果用同一份 analyze */
  function renderSideCup(a, empty) {
    document.getElementById('sideCup').hidden = empty;
    var meta = document.getElementById('sideMeta');
    var items = document.getElementById('sideItems');
    if (empty) {
      if (meta) meta.textContent = '杯子是空的 · 从材料库点几样';
      if (items) items.innerHTML = '';
      return;
    }
    if (meta) meta.textContent = a.nItems + ' 样 · ' + Math.round(a.finalVol) + 'ml · ' + a.abv.toFixed(1) + '%';
    if (!items) return;
    var rows = [], n = 0;
    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g || n >= 4) return;
      rows.push('<div><span>' + esc(shortName(g)) + '</span><b>' + esc(fmtAmt(g, amt)) + '</b></div>');
      n++;
    });
    if (state.cup.size > 4) rows.push('<div class="more">还有 ' + (state.cup.size - 4) + ' 样</div>');
    items.innerHTML = rows.join('');
  }
  function renderSideCounts() {
    var f = document.getElementById('sideFavN');
    if (f) f.textContent = favs.length;
    var m = document.getElementById('sideMineN');
    if (m) m.textContent = myRecipes.length;
  }
  var SIDE_TIPS = [
    '想让冰化得慢些，可以试试大冰块。实际化水还会随冰量和室温变化。',
    '预冷材料可能减少化水。切换温度标签，可以对比同一杯的估算。',
    '味美思开瓶要冷藏；没冰箱就买小瓶。',
    '酸和糖一起加，往往比只加糖更圆。',
    '想微调经典配方，可以先按原比例做，再依据口感小幅调整原有材料。'
  ];
  var sideTipIndex = -1;
  function renderSideTip(step) {
    var el = document.getElementById('sideTip');
    if (!el) return;
    if (sideTipIndex < 0) {
      var d = new Date();
      sideTipIndex = (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % SIDE_TIPS.length;
    }
    if (step) sideTipIndex = (sideTipIndex + step + SIDE_TIPS.length) % SIDE_TIPS.length;
    el.textContent = SIDE_TIPS[sideTipIndex];
  }
  function renderSideStart() {
    var el = document.getElementById('sideStartList');
    if (!el) return;
    var names = ['威士忌酸', '金汤力', '大都会'];
    el.innerHTML = names.map(function (n) {
      var i = PRESETS.findIndex(function (p) { return p.name === n; });
      return i >= 0 ? '<button type="button" data-side-preset="' + i + '">' + esc(n) + '</button>' : '';
    }).join('');
  }

  function renderResult() {
    var a = analyze();
    var v = DIMS.map(function (d) { return clamp(a.fd[d.k] / d.ref, 0, 1); });
    var empty = state.cup.size === 0;
    if (!empty) drawRadar(v);

    var sc = totalScore(a);
    var b = sc.balance, st = sc.strength, stru = sc.structure, cx = sc.complexity;
    var total = sc.total;

    var band = bandOf(total);
    var glass = glassOf(state.glass);
    var neat = !empty && a.neatPour;
    var single = !empty && a.singleSoft;
    var scored = !empty && !neat && !single;
    document.getElementById('resultEmpty').hidden = !empty;
    document.getElementById('resultContent').hidden = empty;
    document.getElementById('topResultBtn').hidden = empty;
    document.getElementById('resultScore').hidden = !scored;
    document.getElementById('verdictTitle').hidden = empty;
    document.getElementById('cupHeading').textContent = empty ? '杯子里' : '杯中配料';
    var iceLabel = a.hasIce ? iceNow(glass).name : '不加冰';
    var iceWeight = a.iceMass ? ' · 约 ' + a.iceMass + ' g' : '';
    document.getElementById('glassSummary').innerHTML = empty ? ''
      : '<b class="glass-type">' + esc(glass.name) + '</b><span>' + iceLabel + iceWeight + '</span>'
        + '<span class="glass-readings"><span><b>' + Math.round(a.finalVol) + ' <small>ml</small></b><span>预估液量</span></span>'
        + '<span><b>' + a.abv.toFixed(1) + '<small>%</small></b><span>预估度数</span></span></span>';
    document.getElementById('cupPanel').classList.toggle('is-empty', empty);
    ['cupAddBtn', 'saveBtn', 'shareCupBtn', 'swapBtn', 'clearBtn'].forEach(function (id) {
      document.getElementById(id).hidden = empty;
    });
    document.getElementById('codeBtn').textContent = empty ? '导入配方码' : '配方码';
    document.getElementById('cupSettingsSummary').textContent = [glass.name,
      (a.isHot ? '不加冰' : iceNow(glass).name), methodOf(state.method).name].join(' · ');
    document.getElementById('resultHeading').textContent = empty ? '这杯的风味'
      : (state.recipeName || (neat || single ? a.singleName : '我的配比'));

    /* 参数行 */
    document.getElementById('stats').innerHTML =
      statBox('预估酒精度', empty ? '--' : a.abv.toFixed(1) + '%') +
      statBox('总液量', empty ? '--' : Math.round(a.finalVol) + 'ml') +
      statBox('预估 pH', empty ? '--' : a.ph.toFixed(1)) +
      statBox('材料', empty ? '--' : a.nItems + ' 样');

    /* 评分区 */
    /* 纯饮：只描述味道，不给分数。
       没有配料的时候，"这杯酒好不好"不是这个工具能回答的问题——
       硬给一个分数等于装懂，而且早先版本会因为"雪莉桶甜得没有酸来抵消"
       把麦卡伦 12 年判得比占边白标低。 */
    document.getElementById('bigScore').textContent = scored ? Math.round(total) : '';
    document.getElementById('verdictTitle').textContent =
      empty ? '先把材料放进杯子'
        : (neat ? '纯饮 · 只描述味道'
          : (single ? '这只是材料，不是一杯酒' : band[1]));
    document.getElementById('verdictText').textContent = empty
      ? '从下面「材料库」随便点两样开始，风味图和评分会实时跟着变。'
      : (neat ? '按风味估值，' + neatDescribe(a)
        : (single
          ? '杯子里只有「' + a.singleName + '」。它本身是材料，不是调酒——给它加一份基酒（威士忌、朗姆、伏特加、金酒都行）和一点酸，它才变成一杯酒。'
          : band[2]));

    /* 光给一个分数看不出来为什么，所以每一项下面都标出它的依据。
       用户看不懂 Brix/TA，所以这里只说“甜 : 酸”和“参考区间”；
       Brix/TA 仍留在数据和文档里，不再端到用户面前。 */
    var balanceInfo = balanceModel(a);
    var balanceEdge = Math.round(sc.balance) === 100 && balanceInfo.direction !== 'ok';
    var cwd = a.fd.acid + 0.4 * a.fd.bitter;
    var ratio = cwd > 0.5 ? a.fd.sugar / cwd : 0;
    var load = a.fd.sugar + a.fd.acid;
    var ratioCap = '没有明显的酸甜';
    if (cwd > 0.5) {
      var rv = balanceInfo.direction === 'low' ? '偏酸' : (balanceInfo.direction === 'high' ? '偏甜' : '在参考区间');
      if (balanceEdge) rv = '接近参考边界';
      if (a.fd.sugar < 2.5 || a.fd.acid < 2.5) rv = '酸甜信号较弱，平衡综合估算';
      ratioCap = '甜 : 酸 ≈ ' + ratio.toFixed(1) + ' : 1（风味估值）· 参考 0.8–1.9 · ' + rv
        + (load > 42 ? ' · 糖酸总量偏高' : '');
    }
    if (a.neatPour) ratioCap = '纯饮：没有配料，按香气层次和厚度判断（不套"甜 : 酸"那套）';
    /* 高球 / 长饮换了一把尺子：这里也要跟着换说法，不然会拿甜酸比去解释一个
       按"酒体 : 稀释物"打的分。 */
    var famNow = familyOf(a);
    if (balanceInfo.mode === 'highball') {
      var hbSp = Math.round(a.baseMl + a.modMl);
      var hbMix = Math.round(a.mixerMl + a.juiceMl + a.sourMl + a.sweetMl);
      if (hbSp > 0 && hbMix > 0) {
        var hbV = balanceInfo.direction === 'low' ? '稀释物偏多，偏淡'
          : (balanceInfo.direction === 'high' ? '酒体偏多' : '在参考区间');
        if (balanceEdge) hbV = '接近参考边界';
        ratioCap = '酒体 ' + hbSp + 'ml : 稀释物 ' + hbMix + 'ml（约 1 : '
          + (hbMix / hbSp).toFixed(1) + '）· 参考 1 : 1.7–5 · ' + hbV;
      } else {
        ratioCap = '酒体 ' + hbSp + 'ml · 没有稀释物';
      }
    } else if (balanceInfo.mode === 'duo' && a.modMl > 0 && a.baseMl > 0) {
      var dr = a.baseMl / a.modMl;
      var dv = balanceInfo.direction === 'low' ? '辅料偏多' : (balanceInfo.direction === 'high' ? '辅料偏少' : '在参考区间');
      if (balanceEdge) dv = '接近参考边界';
      ratioCap = '酒体 ' + Math.round(a.baseMl) + 'ml : 辅料 '
        + Math.round(a.modMl) + 'ml（约 ' + dr.toFixed(1) + ' : 1）· 参考 1:2–8:1 · ' + dv;
    }
    /* 酸类 / 菲士的平衡用糖/酸克数算，但用“甜 : 酸”说人话；
       覆盖率不够就不写结论——宁可不显示，也不拿估值装实测。 */
    if (balanceInfo.mode === 'sour') {
      var bta = a.brix / a.ta;
      var bv = balanceInfo.direction === 'low' ? '偏酸' : (balanceInfo.direction === 'high' ? '偏甜' : '在参考区间');
      if (balanceEdge) bv = '接近参考边界';
      ratioCap = '甜 : 酸 ≈ ' + bta.toFixed(2) + ' : 1（按糖/酸克数）· '
        + (famNow.id === 'mocktail' ? '无酒精参考' : famNow.name + '参考')
        + ' 0.68–1.05（中位 0.86）· ' + bv;
    }
    var dimsOn = DIMS.filter(function (d) { return a.fd[d.k] > 2; }).length;
    /* 每一项都标出它现在的权重——换了评分方案，这些数字会一起变 */
    var w = sc.weight, pc = function (x) { return Math.round(x * 100) + '%'; };
    /* 纯饮模式一根评分条都不留——说了不评分就别再写着"权重 32%" */
    var scoreBars = '';
    if (!empty && !neat && !single) {
      scoreBars = bar('平衡', b, '占总分 ' + pc(w.balance) + '　' + ratioCap) +
        bar('复杂度', cx, '占总分 ' + pc(w.complexity) + '　激活了 ' + dimsOn + ' 种风味') +
        bar('结构', stru, '占总分 ' + pc(w.structure) + '　'
          + (a.hasIce ? iceLevelOf(state.iceLevel).name
             : (glassOf(state.glass).ice === 'chilled' ? '冰镇·滤掉冰' : '没放冰')) + ' · '
          + (a.hasFizzIng ? '有气泡' : '没有气泡') + ' · ' + glassOf(state.glass).name + ' 液体 '
          + Math.round(a.liquid) + '/' + liquidMaxFor(glassOf(state.glass)) + 'ml'
          + (a.isHot ? '' : ' · ' + coldLabel(a)));
      if (!a.hasBase)
        scoreBars += '<p class="hint">无酒精：浓度项不计入总分，权重已分给平衡/复杂度/结构。</p>';
      else
        scoreBars += bar('浓度', st, '占总分 ' + pc(w.strength) + '　' + strengthCaption(a));
    }
    document.getElementById('subScores').innerHTML = scoreBars;

    /* 主导风味 */
    var tops = DIMS.map(function (d, i) { return { name: d.name, val: v[i] }; })
      .filter(function (x) { return x.val > 0.15; })
      .sort(function (x, y) { return y.val - x.val; })
      .slice(0, 3);
    document.getElementById('resultFlavors').textContent = empty || neat || single ? '' : (tops.length
      ? '风味估算 · ' + tops.map(function (x) { return x.name; }).join(' · ')
      : '当前风味信号较弱');
    document.getElementById('topFlavor').textContent = tops.length
      ? '主导风味：' + tops.map(function (x) { return x.name + ' ' + Math.round(x.val * 100); }).join(' · ')
      : '还没有风味数据';

    /* 这杯属于哪个家族——自己配的酒也要说，不然用户不知道这把尺子是哪来的 */
    var famLine = document.getElementById('famLine');
    if (famLine) {
      var famTxt = '';
      if (!empty && !single && !neat) {
        var fam = familyOf(a);
        var ruler = (fam.id === 'highball' || fam.id === 'long'
          || fam.id === 'rickey' || fam.id === 'mule') ? '酒体 : 稀释物'
          : ((fam.id === 'sour' || fam.id === 'fizz') ? '甜 : 酸（糖度与酸度）'
          : (fam.id === 'duo' ? '酒 : 辅料'
          : (fam.id === 'mocktail' ? '甜 : 酸 + 稀释/气泡'
          : (fam.id === 'hot' ? (a.hasBase ? '温度与浓度' : '温度与甜酸') : '甜酸与浓度'))));
        famTxt = '这杯属于「' + fam.name + '」 · 平衡看 ' + ruler;
        if (state.recipeName && state.recipeFamily && fam.id !== state.recipeFamily) {
          famTxt += '　（原来是「' + (FAMILY_LABEL[state.recipeFamily] || state.recipeFamily) + '」）';
        }
      } else if (neat) {
        famTxt = '这杯属于「纯饮」——不评分，只看味道';
      }
      famLine.textContent = famTxt;
    }

    /* 操作警告始终可见，其余先展示一条，避免挤掉这杯的结论。 */
    var list = empty ? [] : advise(a);
    var lead = list.find(function (x) { return x.tone !== 'warn'; });
    var mainAdvice = list.filter(function (x) { return x.tone === 'warn'; });
    if (lead) mainAdvice.push(lead);
    var extraAdvice = list.filter(function (x) { return x.tone !== 'warn' && x !== lead; });
    var adviceItem = function (x) {
      return '<li class="adv ' + x.tone + '">' + (x === lead ? '<b class="adv-label">调整建议</b>' : '')
        + esc(x.text) + '</li>';
    };
    document.getElementById('advice').innerHTML = mainAdvice.map(adviceItem).join('');
    document.getElementById('adviceExtra').innerHTML = extraAdvice.map(adviceItem).join('');
    document.getElementById('adviceMore').hidden = !extraAdvice.length;

    /* 化水容忍度：不参与打分，只告诉你会怎么变，加不加冰由你判断 */
    var dil = dilutionInfo(a);
    document.getElementById('diluteBox').innerHTML = empty ? '' :
      '<div class="dil-title">预计化水　' + (dil.level ? '<b class="dil-'
        + (dil.level === '高' ? 'hi' : dil.level === '中' ? 'mid' : 'lo') + '">容忍度 ' + dil.level + '</b>　' : '')
      + '<span class="dil-num">' + esc(dil.short) + '</span>'
      + (a.meltIce > 0 ? '<span class="dil-melt">倒入约 +' + a.meltIce + 'ml</span>' : '')
      + '</div>'
      + '<p class="dil-msg">' + esc(dil.msg) + '</p>';

    /* 保存提醒：这杯里有哪些材料在住处里不好伺候 */
    var risky = [];
    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g) return;
      var st = storeOf(g);
      if (st.risk > 0) risky.push({ g: g, st: st });
    });
    risky.sort(function (x, y) { return y.st.risk - x.st.risk; });
    var top = risky.slice(0, 5), rest = risky.length - top.length;
    document.getElementById('storeBox').innerHTML = risky.length
      ? '<div class="store-title">放得住吗（没冰箱的话先看这里）</div><ul>' +
        top.map(function (r) {
          return '<li class="sto r' + r.st.risk + '"><b>' + esc(r.g.name) + '</b>' + esc(r.st.text) + '</li>';
        }).join('') +
        (rest > 0 ? '<li class="sto r1">还有 ' + rest + ' 样材料在材料库里能查到保存方式。</li>' : '') +
        '</ul>'
      : '';

    /* 这杯酒最后是什么构成的 */
    renderMixBar(a);
    /* 材料库顶部的迷你摘要（和上面这些数同一份） */
    renderMiniCup(a, empty);
    /* 侧栏的当前杯子摘要与收藏/特调数 */
    renderSideCup(a, empty);
    renderSideCounts();

    /* 这杯是哪条配方、这条配方的备注——原来备注挤在配方卡片里，
       现在卡片只留名字用料，备注挪到杯子下面（用户要求的） */
    var noteBox = document.getElementById('recipeNote');
    if (noteBox) {
      if (!state.recipeName) noteBox.innerHTML = '';
      else {
        noteBox.innerHTML =
          '<div class="rn-head"><b>' + esc(state.recipeName) + '</b>'
          + (state.recipeSub ? '<span>' + esc(state.recipeSub) + '</span>' : '') + '</div>'
          + (state.recipeTip ? '<p class="rn-tip">' + esc(state.recipeTip) + '</p>' : '')
          + (state.refMiss.length
              ? '<p class="rn-miss">还缺：<b>' + state.refMiss.map(esc).join('、')
                + '</b>　杯子里的量按标准配方装好了，缺的那几样记得补。</p>'
              : '')
          + (state.refNotStocked.length
              ? '<p class="rn-miss">参考本写的是 <b>' + state.refNotStocked.map(esc).join('、')
                + '</b>，本库没有一样的，杯子里装的是替代品（上面材料表里能看到实际放的量）。'
                + '想原样复刻，这几样得自己买。</p>'
              : '');
      }
    }
  }

  function statBox(label, val) {
    return '<div class="stat"><span class="st-l">' + label + '</span><span class="st-v">' + val + '</span></div>';
  }

  /* ---------------------------------------------------------
     这杯酒最后是什么构成的

     一条带子：倒进去的酒液 + 摇和/搅拌在摇壶里加的水 + 杯里的冰化出来的水。
     这三笔加起来就是「总液量」，跟上面那个数字是同一笔账；
     冰还会被室温慢慢化开，那部分单独写在后面（十几分钟的量，见化水那一栏）。
     --------------------------------------------------------- */
  function renderMixBar(a) {
    var box = document.getElementById('mixBar');
    if (!box) return;
    if (!a.liquid) { box.innerHTML = ''; return; }

    var later = a.iceMass > 0 ? meltFor(glassOf(state.glass)) : 0;
    var total = a.finalVol;
    var den = total > 0 ? total : 1;
    var segs = [
      { n: '倒进去的酒液', ml: a.liquid, cls: 'mb-liquid' },
      { n: '摇和 / 搅拌加的水', ml: a.prepDil, cls: 'mb-prep' },
      { n: '冰化出来的水', ml: a.meltIce, cls: 'mb-melt' }
    ];
    var label = segs.map(function (s) { return s.n + ' ' + Math.round(s.ml) + ' 毫升'; })
      .join('，') + '，合计 ' + Math.round(total) + ' 毫升';

    box.innerHTML =
      '<div class="mb-track" role="img" aria-label="' + esc(label) + '">' +
        segs.map(function (s) {
          var pct = s.ml / den * 100;
          if (pct <= 0) return '';
          return '<i class="mb-seg ' + s.cls + '" style="width:' + pct.toFixed(2) + '%" title="'
            + esc(s.n + ' ' + Math.round(s.ml) + 'ml') + '">'
            + (pct >= 16 ? '<b>' + Math.round(s.ml) + '</b>' : '') + '</i>';
        }).join('') +
      '</div>' +
      '<div class="mb-legend">' +
        segs.map(function (s) {
          return '<span class="mb-key"><i class="mb-dot ' + s.cls + '"></i>' + esc(s.n)
            + '<b>' + Math.round(s.ml) + 'ml</b></span>';
        }).join('') +
        '<span class="mb-key mb-total">合计<b>' + Math.round(total) + 'ml</b></span>' +
        (later > 0
          ? '<span class="mb-key mb-later">室温十几分钟预计再增<b>约 ' + later + 'ml</b>（→ 约 '
            + Math.round(total + later) + 'ml）</span>'
          : '') +
      '</div>';
  }

  /* 把「添加利金酒 Tanqueray」压成「添加利金酒」，卡片和按钮上才放得下 */
  function shortName(g) {
    var s = g.name.replace(/[（(][^）)]*[）)]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/[\u4e00-\u9fff]/.test(s) && /[A-Za-z]/.test(s)) {
      var parts = s.split(' ').filter(function (w) { return /[\u4e00-\u9fff]/.test(w) || /^[0-9.]+$/.test(w); });
      if (parts.length) s = parts.join('');
    }
    return s || g.name;
  }

  /* 卡片上的用料一行：波本威士忌 45ml · 苏打水 120ml · 冰 */
  function compLine(p) {
    return p.items.map(function (it) {
      var g = BY_ID[it[0]];
      if (!g) return '';
      if (g.cat === 'ice') return '冰';
      /* "可省"的材料标出来——比如威士忌酸里的盐水，
         不然用户会以为少了它就做不成（清单在 data.js 的 OPTIONAL_ING） */
      return shortName(g) + ' ' + fmtAmt(g, it[1]) + (OPTIONAL_ING[g.id] ? '（可省）' : '');
    }).filter(Boolean).join(' · ');
  }

  /* 预设卡片。原来挂在调酒台的「经典配方」面板上，
     现在面板搬去了酒单的「住处特调」栏，这里只负责把卡片画出来。 */
  function presetCardHtml(i) {
    var p = PRESETS[i];
    if (!p) return '';
    var photo = p.photo || (typeof HOUSE_PHOTOS !== 'undefined' && HOUSE_PHOTOS[p.name]) || '';
    return '<button type="button" class="preset" data-preset="' + i + '">' +
      (photo ? '<span class="p-photo"><img src="' + esc(photo) + '" alt="'
        + esc(p.name + ' AI 示意图') + '" loading="lazy" decoding="async">'
        + '<i class="p-ai" title="AI 示意图">AI</i></span>' : '') +
      '<span class="p-name">' + esc(p.name) + '</span>' +
      '<span class="p-sub">' + esc(p.sub) + '</span>' +
      '<span class="p-comp">' + esc(compLine(p)) + '</span>' +
      '</button>';
  }
  /* 按名字找预设的下标（酒单要用我们的调法时） */
  function presetIndexByName(name) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].name === name) return i;
    return -1;
  }

  /* =========================================================
     ④ 手边有什么 → 现在能做什么

     反向查：勾上你手上有的酒和材料，算出 191 份参考配方里
     哪些现在就能做、哪些还差一两样。
     材料名到本库的对照表在 tools/build-ref-index.js，生成 ref-recipes.js。
     ========================================================= */
  var HAVE_KEY = 'barmix.have.v1';
  var haveQuery = '';
  var HAVE_BASE_KEY = 'barmix.haveBaseMode';
  var haveBaseMode = 'priority';
  try {
    var savedBaseMode = localStorage.getItem(HAVE_BASE_KEY);
    if (savedBaseMode === 'only' || savedBaseMode === 'priority') {
      haveBaseMode = savedBaseMode;
    } else {
      /* 兼容上一版布尔开关：旧版勾上=硬过滤，取消=不过滤 */
      var oldBaseOnly = localStorage.getItem('barmix.haveBaseOnly');
      if (oldBaseOnly !== null) haveBaseMode = oldBaseOnly === '0' ? 'priority' : 'only';
    }
  } catch (e) {}
  var libQuery = '';          /* ③ 材料库的搜索词 */
  var haveOpen = {};          /* 哪一组展开了（默认每组只画前 8 条） */
  var HAVE_SHOW = 8;

  /* 参考数据里写的杯型 → 本库的杯子 */
  var REF_GLASS = [
    [/香槟杯|笛形|flute/i, 'flute'],
    [/马天尼杯|coupe|玛格丽特杯|尼克诺拉|红酒杯|葡萄酒杯/i, 'coupe'],
    [/^(酒杯)$/, 'coupe'],           /* 参考本写"酒杯"的（基尔）就是葡萄酒杯 */
    [/古典杯|rock|白兰地杯|铜杯|朱丽普/i, 'rocks'],
    [/柯林杯|高球杯|莫吉托杯/i, 'highball'],
    [/TIKI|飓风/i, 'hurricane'],
    [/利口酒杯|一口杯|子弹/i, 'shot'],
    [/马克杯|爱尔兰咖啡|陶杯/i, 'mug'],
    [/冰杯/i, 'icecup']
  ];
  function glassFromRef(r) {
    var s = String(r.glass || '');
    for (var i = 0; i < REF_GLASS.length; i++) if (REF_GLASS[i][0].test(s)) return REF_GLASS[i][1];
    /* 没写杯型就按"要不要滤冰"猜一个 */
    if (/无冰/.test(r.ice || '') && (r.method === 'stir' || r.method === 'shake')) return 'coupe';
    return 'highball';
  }
  function methodFromRef(m) {
    if (m === 'shake' || m === 'blended') return 'shake';
    if (m === 'stir' || m === 'rolling') return 'stir';
    return 'build';        /* build / smash / 没写 */
  }
  /* 技法的中文名。酒单的筛选和卡片上的小标签都用它，只此一处，别各写各的。 */
  var TECH_NAME = { shake: '摇和', stir: '搅拌', build: '兑和' };
  /* 两个不同的阈值，别混：
     FIZZ_MIN —— 风味上算不算"有气泡"（气泡那一维、"带气泡"筛选用它）。可乐 5 分，算不太冲。
     GAS_MIN  —— 材料本身带不带气，用来判断"能不能进摇壶"。可乐 5、芬达 5 也是带气的，
                 进了摇壶照样喷。安全上的判断一律用这个更低的门槛。 */
  var FIZZ_MIN = 6;
  var GAS_MIN = 5;

  /* 同一杯酒在两处叫法不一样：参考本写「盘尼西林」「罗布罗伊」，我们写「青霉素」「罗伯罗伊」。
     两边都要能搜到——用户凭什么知道参考本管它叫什么。
     前六对自动从 REF_PRESET_MAP 生成（名字不一样才算），下面再补几个口头叫法。 */
  var NAME_ALIAS = {};
  (function () {
    function add(a, b) {
      if (!a || !b || a === b) return;
      (NAME_ALIAS[a] = NAME_ALIAS[a] || []).push(b);
    }
    Object.keys(REF_PRESET_MAP).forEach(function (refName) {
      var myName = REF_PRESET_MAP[refName];
      if (!myName || myName === refName) return;
      add(refName, myName);       /* 搜青霉素 → 找到盘尼西林 */
      add(myName, refName);       /* 搜盘尼西林 → 找到它 */
    });
    /* 参考本里查不到、但大家嘴上常那么叫的 */
    ['老式', '老式鸡尾酒'].forEach(function (n) { add('古典鸡尾酒', n); });
    ['玛格丽塔'].forEach(function (n) { add('玛格丽特', n); });
  })();
  function aliasText(name) { return (NAME_ALIAS[name] || []).join(' '); }
  /* "45ml / 2dash / 3片 / 一个 / 15g" → 数字。单位对不上就用材料的默认量 */
  function parseAmount(txt, g) {
    var s = String(txt || '');
    var m = s.match(/(\d+(?:\.\d+)?)/);
    var n = m ? parseFloat(m[1]) : NaN;
    var u = g.unit;
    if (u === 'ml') {
      if (n && /cl\b/.test(s)) return n * 10;
      if (n && /(oz|盎司)/.test(s)) return n * 30;
      if (n && /(ml|毫升)/.test(s)) return n;
      return g.def;
    }
    if (u === '滴') return (n && /(dash|滴)/i.test(s)) ? n : g.def;
    if (u === '片') return (n && /(片|条)/.test(s)) ? n : g.def;
    if (u === '颗') return (n && /(颗|粒|个)/.test(s)) ? n : g.def;
    if (u === 'g') return (n && /(g|克)/.test(s)) ? n : g.def;
    return g.def;
  }
  /* ---------------------------------------------------------
     类型：谁跟谁能替（表在 data.js，规则见那里的注释）
     --------------------------------------------------------- */
  function typeOf(id) { return DRINK_TYPE[id] || id; }      /* 没登记的：自己是自己一类 */
  /* 能替这条类型的全部类型（含自己）：威士忌七类互相能替，其余只认自己 */
  var SWAP_CACHE = {};
  function swapTypesOf(t) {
    if (SWAP_CACHE[t]) return SWAP_CACHE[t];
    var out = [t];
    var g = TYPE_SWAP[t];
    if (g) Object.keys(TYPE_SWAP).forEach(function (k) { if (TYPE_SWAP[k] === g) out.push(k); });
    SWAP_CACHE[t] = out;
    return out;
  }
  /* 这条类型属于哪个"家族"（用来给买酒建议去重、写"你不在这类"） */
  function familyOfType(t) {
    var hit = '';
    Object.keys(FAMILY_TYPES).forEach(function (f) {
      if (FAMILY_TYPES[f].indexOf(t) >= 0) hit = f;
    });
    return hit || t;
  }
  function typeName(t) {
    if (TYPE_NAME[t]) return TYPE_NAME[t];
    if (BY_ID[t]) return BY_ID[t].name.replace(/（.*?）/g, '');
    return t;
  }
  /* 这个类型属于哪个材料分类（用来判断"你手上有同大类、但不能替的那瓶"） */
  function catOfType(t) {
    if (BY_ID[t]) return BY_ID[t].cat;
    for (var i = 0; i < INGREDIENTS.length; i++) {
      if (typeOf(INGREDIENTS[i].id) === t) return INGREDIENTS[i].cat;
    }
    return '';
  }
  function isSpiritCat(c) {
    return c === 'gin' || c === 'whisky' || c === 'rum' || c === 'vodka'
      || c === 'tequila' || c === 'brandy' || c === 'otherbase';
  }

  /* 材料级的替代：只收明确的近似替代，不放进酒的类型表。
     一个需求可以有多条替代（例如糖浆：莫林或方糖），按顺序取用户有的。
     scale 是"等甜度"的 ml→ml 比例；convert 用于单位不同的替代（方糖↔糖浆）。 */
  var ING_SUB = {
    lemon: { alts: [{ id: 'lemon_bottle', note: '香气和酸度会差一点，先按原量，尝了不够酸再补 5ml' }] },
    lime: { alts: [{ id: 'lemon_bottle', note: '青柠的香气会少一截，酸度也略低；先按原量，尝了不够酸再补 5ml' }] },
    syrup: {
      alts: [
        {
          id: 'monin', scale: 0.8,
          note: '莫林比 1:1 单糖浆甜，先按 80% 的量用（15ml 单糖浆 → 12ml 莫林），不够甜再补'
        },
        {
          id: 'sugar_cube',
          /* 1 块方糖 ≈ 10ml 1:1 糖浆；15ml 糖浆 → 1.5 块（半块为最小步进） */
          convert: function (ml) { return Math.max(0.5, Math.round(ml / 5) / 2); },
          note: '1 块方糖 ≈ 10ml 1:1 糖浆；15ml 糖浆 ≈ 1.5 块。方糖不带水，体积会少约 10ml，甜度接近'
        }
      ]
    },
    honey_syrup_31: {
      alts: [{
        id: 'honey_syrup', scale: 1.5,
        note: '1:1 蜂蜜糖浆比 3:1 稀，按 150% 的量用（15ml 3:1 → 22.5ml 1:1），风味会淡一点'
      }]
    },
    sugar_cube: {
      alts: [{
        id: 'syrup',
        convert: function (n) { return Math.round(n * 10 * 10) / 10; },
        note: '1 块方糖 ≈ 10ml 1:1 糖浆；糖浆自带水，体积会多一点'
      }]
    },
    demerara: {
      alts: [{
        id: 'syrup', scale: 1,
        note: '1:1 白糖浆可以顶，按同样 ml 量用；少了焦糖/糖蜜味，颜色也会浅一点'
      }]
    }
  };
  function subAlts(needId) {
    var s = ING_SUB[needId];
    if (!s) return [];
    if (s.alts) return s.alts;
    return (s.ids || []).map(function (id) {
      return { id: id, scale: s.scale || 1, note: s.note };
    });
  }
  function subAlt(needId, id) {
    var alts = subAlts(needId);
    for (var i = 0; i < alts.length; i++) if (alts[i].id === id) return alts[i];
    return null;
  }
  function subAmount(needId, id, origAmt) {
    var alt = subAlt(needId, id);
    if (!alt) return origAmt;
    if (alt.convert) return alt.convert(origAmt);
    return origAmt * (alt.scale || 1);
  }

  /* 这条需求，勾了的材料能不能满足；是"完全一样"还是"同组能替" */
  function needStatus(need, mine) {
    return needStatusWith(need, mine || Object.keys(state.have));
  }
  function needStatusWith(need, mine) {
    var hits = [];
    if (need.pantry) return { ok: true, exact: true, hits: [] };
    if (need.id) {
      hits = mine.filter(function (id) { return id === need.id; });
      if (hits.length) return { ok: true, exact: true, hits: hits };
      var alts = subAlts(need.id);
      for (var ai = 0; ai < alts.length; ai++) {
        var alt = alts[ai];
        if (mine.indexOf(alt.id) >= 0 && BY_ID[alt.id]) {
          return { ok: true, exact: false, hits: [alt.id], subFor: need.id, subNote: alt.note };
        }
      }
      return { ok: false, exact: false, hits: [] };
    }
    if (need.ids) {
      hits = mine.filter(function (id) { return need.ids.indexOf(id) >= 0; });
      return { ok: hits.length > 0, exact: hits.length > 0, hits: hits };
    }
    if (need.cat) {
      hits = mine.filter(function (id) { return BY_ID[id] && BY_ID[id].cat === need.cat; });
      return { ok: hits.length > 0, exact: hits.length > 0, hits: hits };
    }
    if (need.type) {
      hits = mine.filter(function (id) { return typeOf(id) === need.type; });
      if (hits.length) return { ok: true, exact: true, hits: hits };
      var allow = swapTypesOf(need.type);
      hits = mine.filter(function (id) { return allow.indexOf(typeOf(id)) >= 0; });
      if (hits.length) return { ok: true, exact: false, hits: hits, wantType: need.type };
      return { ok: false, exact: false, hits: [] };
    }
    if (need.family) {
      var fam = FAMILY_TYPES[need.family] || [];
      hits = mine.filter(function (id) { return fam.indexOf(typeOf(id)) >= 0; });
      return { ok: hits.length > 0, exact: hits.length > 0, hits: hits };
    }
    return { ok: false, exact: false, hits: [] };
  }

  /* 这条需求是不是"基酒"；只有基酒才参与"用手头基酒优先"的筛选。 */
  function isBaseNeed(n) {
    if (!n) return false;
    if (n.type) return isSpiritCat(catOfType(n.type));
    if (n.family) return !!FAMILY_TYPES[n.family];
    if (n.ids) return n.ids.some(function (id) { return BY_ID[id] && isBase(BY_ID[id]); });
    if (n.id) return !!(BY_ID[n.id] && isBase(BY_ID[n.id]));
    if (n.cat) return isBase({ cat: n.cat });
    return false;
  }
  /* 一杯酒必须"用上至少一瓶你勾的基酒"，而且不能缺别的必需基酒。
     像加里波利（金巴利 + 橙汁，没有基酒）这种，勾了朗姆时也不该混进来。 */
  function baseNeedsOk(r, mine) {
    var has = false, ok = true;
    (r.needs || []).forEach(function (nd) {
      if (nd.need.optional || !isBaseNeed(nd.need)) return;
      has = true;
      if (!needStatus(nd.need, mine).ok) ok = false;
    });
    return has && ok;
  }

  /* 缺的那一样，界面上叫什么 */
  function needLabel(nd) {
    var n = nd.need;
    if (n.type) return typeName(n.type);
    if (n.family) return FAMILY_NAME[n.family] || n.n;
    if (n.id && BY_ID[n.id]) return BY_ID[n.id].name.replace(/（.*?）/g, '');
    if (n.ids && BY_ID[n.ids[0]]) return BY_ID[n.ids[0]].name.replace(/（.*?）/g, '');
    if (n.cat) return catName(n.cat);
    return n.n;
  }
  /* 勾的东西里，哪几瓶满足这条需求（用来写"用上你的：……"） */
  function needHits(nd) { return needStatus(nd.need).hits; }

  /* 勾选状态存在本地，下次打开还在 */
  function loadHave() {
    try {
      var s = window.localStorage && window.localStorage.getItem(HAVE_KEY);
      if (s) JSON.parse(s).forEach(function (id) { if (BY_ID[id]) state.have[id] = 1; });
    } catch (e) { /* 无痕模式 / 本地文件用不了存储，不勾也一样能玩 */ }
  }
  function saveHave() {
    try {
      if (window.localStorage) window.localStorage.setItem(HAVE_KEY, JSON.stringify(Object.keys(state.have)));
    } catch (e) {}
  }

  /* 酒单详情里两张来源卡片的展开状态：全局一份，跟主题一样存本地 */
  var SRC_KEY = 'barmix.srcOpen';
  function loadSrcOpen() {
    try {
      var s = localStorage.getItem(SRC_KEY);
      if (!s) return;
      var o = JSON.parse(s) || {};
      if (typeof o.ref === 'boolean') state.srcOpen.ref = o.ref;
      if (typeof o.iba === 'boolean') state.srcOpen.iba = o.iba;
    } catch (e) { /* 无痕 / 本地文件存不了，默认收起也能用 */ }
  }
  function saveSrcOpen() {
    try { localStorage.setItem(SRC_KEY, JSON.stringify(state.srcOpen)); } catch (e) {}
  }

  function needOk(need, mine) { return needStatus(need, mine).ok; }

  /* 硬缺口：真缺的东西（点缀和"可选"不算） */
  function missingOf(r, mine) {
    return (r.needs || []).filter(function (nd) {
      return !nd.need.optional && !needOk(nd.need, mine);
    });
  }
  /* 用上了你几样（只数非"可选"的） */
  function usedOf(r, mine) {
    return (r.needs || []).filter(function (nd) {
      return !nd.need.optional && needOk(nd.need, mine);
    });
  }
  /* 替用提醒：同组不同类型 → "配方一般是 X，你的 Y 也能做，风味会不一样" */
  function swapNotes(r, mine) {
    var out = [];
    (r.needs || []).forEach(function (nd) {
      if (nd.need.optional) return;
      var st = needStatus(nd.need, mine);
      if (!st.ok || st.exact || !st.hits.length) return;
      if (st.wantType) {
        out.push('配方一般是' + typeName(st.wantType) + '，你的'
          + BY_ID[st.hits[0]].name.replace(/（.*?）/g, '') + '也能做，风味会不一样');
      } else if (st.subFor) {
        out.push('配方要' + needLabel(nd) + '，你用'
          + BY_ID[st.hits[0]].name.replace(/（.*?）/g, '') + '替；' + st.subNote);
      }
    });
    return out;
  }
  /* 缺的是酒、而你手上有同大类但不能替的那瓶 → 说明一句，免得你困惑 */
  function familyNote(r, mine) {
    mine = mine || Object.keys(state.have);
    var out = [];
    missingOf(r, mine).forEach(function (nd) {
      var n = nd.need, allow = [], cat = '';
      if (n.type) { allow = swapTypesOf(n.type); cat = catOfType(n.type); }
      else if (n.family) { allow = FAMILY_TYPES[n.family] || []; cat = FAMILY_CAT[n.family] || ''; }
      else return;
      if (!isSpiritCat(cat)) return;
      var sameCat = mine.filter(function (id) {
        return BY_ID[id] && BY_ID[id].cat === cat && allow.indexOf(typeOf(id)) < 0;
      });
      if (sameCat.length) out.push(BY_ID[sameCat[0]].name.replace(/（.*?）/g, '') + '不在这一类');
    });
    return out;
  }

  function renderHaveList() {
    var box = document.getElementById('haveList');
    if (!box) return;
    var q = haveQuery.trim().toLowerCase();
    var list, head;
    if (q) {
      /* 搜索的时候跨分类找，省得一个个翻 */
      list = INGREDIENTS.filter(function (g) {
        return (g.name + ' ' + g.id).toLowerCase().indexOf(q) >= 0;
      });
      head = '搜到 ' + list.length + ' 样';
    } else {
      list = INGREDIENTS.filter(function (g) { return g.cat === state.haveCat; });
      head = catName(state.haveCat);
    }
    box.innerHTML =
      '<div class="libgroup">' + esc(head) + '<span>' + list.length + ' 样</span></div>'
      + (list.length ? list.map(function (g) {
          return libChip(g, 'data-have', !!state.have[g.id]);
        }).join('') : '<p class="hint">没找到这个材料。</p>');
    var n = Object.keys(state.have).length;
    document.getElementById('haveCount').textContent = n
      ? '勾了 ' + n + ' 样' : '一样都没勾——点卡片就是"我有这个"';
  }

  /* ④ 的分类标签：跟材料库同一套样式，只是换成"我有哪一类" */
  function renderHaveCats() {
    var box = document.getElementById('haveCats');
    if (!box) return;
    var keep = box.scrollLeft;
    box.innerHTML = CATS.map(function (c, i) {
      var on = c.id === state.haveCat ? ' on' : '';
      var sep = (i > 0 && CATS[i - 1].id === 'otherbase') ? '<span class="cat-sep"></span>' : '';
      return sep + '<button type="button" class="cat' + on + '" data-havecat="' + c.id + '">'
        + c.name + '</button>';
    }).join('');
    box.scrollLeft = keep;
    scrollCatIntoView(box);
  }

  function refCard(x) {
    var miss = x.miss;
    var missText = miss.length
      ? '还缺 ' + miss.length + ' 种：' + miss.map(function (nd) {
          var lab = needLabel(nd);
          /* 库里只有近似物时才说明，而且写"配方写的是……"——写"用XX代替XX"是废话 */
          var raw = String(nd.n).replace(/（.*?）/g, '').trim();
          return esc(lab) + (nd.need.approx && raw && raw !== lab ? '（配方写的是' + esc(raw) + '）' : '');
        }).join('、')
      : '材料齐了，现在就能做 ✓';
    /* 用上你哪些东西：写类型名或瓶子名，让人一眼看出"这杯跟我的材料有关系" */
    var usedNames = [];
    x.used.forEach(function (nd) {
      needHits(nd).forEach(function (id) {
        var nm = BY_ID[id].name.replace(/（.*?）/g, '');
        if (usedNames.indexOf(nm) < 0) usedNames.push(nm);
      });
    });
    var usedText = usedNames.length
      ? '用上你的：' + usedNames.slice(0, 3).join('、') + (usedNames.length > 3 ? ' 等 ' + usedNames.length + ' 样' : '')
      : '';
    /* 排版照材料库那张卡片来（用户说别自己发明） */
    return '<button type="button" class="refcard' + (miss.length ? '' : ' done') + '" data-ref="' + x.i + '">'
      + '<span class="rc-head"><b>' + esc(x.r.zh) + '</b>'
        + (x.pick ? '<i class="rc-pick">推荐</i>' : '')
        + '<i class="rc-en">' + esc(x.r.en || '') + '</i></span>'
      + (usedText ? '<span class="rc-used">' + esc(usedText) + '</span>' : '')
      + '<span class="rc-miss">' + missText + '</span>'
      + (x.swap.length ? '<span class="rc-swap">' + esc(x.swap.join('；')) + '</span>' : '')
      + (x.fam.length ? '<span class="rc-swap">' + esc(x.fam.join('；')) + '</span>' : '')
      + (x.opt.length ? '<span class="rc-opt">可选：' + x.opt.map(esc).join('、') + '</span>' : '')
      + '</button>';
  }

  function renderHaveResult() {
    var out = document.getElementById('haveOut');
    if (!out) return;
    var n = Object.keys(state.have).length;
    if (!n) {
      out.innerHTML = '<p class="hint haveempty">左边勾上你手边有的酒和材料，这里就会按顺序列出：'
        + '<b>现在就能做</b>的、<b>还缺 1 种</b>的、<b>还缺 2 种</b>的，缺的那几样会直接写在名字下面。<br>'
        + '手上只有一瓶基酒也先勾上——至少能告诉你差什么。</p>';
      return;
    }
    var rows = [];
    /* 勾了哪些只取一次，别在每次判断需求时都重建一遍数组（191 份配方 × 5 条需求） */
    var mine = Object.keys(state.have);
    var baseChecked = mine.filter(function (id) { return BY_ID[id] && isBase(BY_ID[id]); });
    var useBaseOnly = haveBaseMode === 'only' && baseChecked.length > 0;
    var useBasePriority = haveBaseMode === 'priority' && baseChecked.length > 0;
    REF_RECIPES.forEach(function (r, i) {
      /* 只看：缺基酒的直接不画；优先：都画，但把用得上基酒的排前面。 */
      var baseOk = baseNeedsOk(r, mine);
      if (useBaseOnly && !baseOk) return;
      /* 每条需求只判断一次：以前是 miss、used、替用提醒、大类提醒各算一遍，
         191 份配方 × 5 条需求被反复判断三四次——这才是那 47ms 的来源。 */
      var miss = [], used = [], opt = [], swap = [], fam = [];
      (r.needs || []).forEach(function (nd) {
        var st = needStatus(nd.need, mine);
        if (nd.need.optional) {
          if (!st.ok) opt.push(String(nd.n).replace(/[（(]可选[)）]/g, '').trim());
          return;
        }
        if (st.ok) {
          used.push(nd);
          /* 同组不同类型 → 记一句"风味会不一样"；材料近似替代 → 标"替" */
          if (!st.exact && st.wantType && st.hits.length) {
            swap.push('配方一般是' + typeName(st.wantType) + '，你的'
              + BY_ID[st.hits[0]].name.replace(/（.*?）/g, '') + '也能做，风味会不一样');
          } else if (!st.exact && st.subFor && st.hits.length) {
            swap.push('配方要' + needLabel(nd) + '，你用'
              + BY_ID[st.hits[0]].name.replace(/（.*?）/g, '') + '替；' + st.subNote);
          }
          return;
        }
        miss.push(nd);
        /* 缺的是酒、而你手上有同大类但不能替的那瓶 → 说明一句 */
        var allow = [], cat = '';
        if (nd.need.type) { allow = swapTypesOf(nd.need.type); cat = catOfType(nd.need.type); }
        else if (nd.need.family) { allow = FAMILY_TYPES[nd.need.family] || []; cat = FAMILY_CAT[nd.need.family] || ''; }
        if (isSpiritCat(cat)) {
          var sameCat = mine.filter(function (id) {
            return BY_ID[id] && BY_ID[id].cat === cat && allow.indexOf(typeOf(id)) < 0;
          });
          if (sameCat.length) fam.push(BY_ID[sameCat[0]].name.replace(/（.*?）/g, '') + '不在这一类');
        }
      });
      if (miss.length > 2) return;
      /* 核心：这杯必须用得上你勾的东西，否则勾了等于白勾（原来会推荐教父这种毫无关系的） */
      if (!used.length) return;
      rows.push({
        r: r, i: i, miss: miss, opt: opt, used: used,
        swap: swap, fam: fam, baseOk: baseOk,
        pick: !!r.pick, n: r.needs.length
      });
    });
    /* 排序：优先模式先用得上基酒的 → 用上你最多的 → 缺得最少的 → 材料少的 → 推荐款 */
    rows.sort(function (a, b) {
      if (useBasePriority && a.baseOk !== b.baseOk) return a.baseOk ? -1 : 1;
      if (a.used.length !== b.used.length) return b.used.length - a.used.length;
      if (a.miss.length !== b.miss.length) return a.miss.length - b.miss.length;
      if (a.n !== b.n) return a.n - b.n;
      if (a.pick !== b.pick) return a.pick ? -1 : 1;
      return 0;
    });

    /* 手上有没有"酒"（abv≥15 的算酒）——没有的话要专门指一条路 */
    var noBooze = !mine.some(function (id) { return BY_ID[id] && BY_ID[id].abv >= 15; });

    var groups = [
      { k: 0, title: '现在就能做', note: '材料都齐了' },
      { k: 1, title: '还缺 1 种', note: '多半是饮料或柠檬' },
      { k: 2, title: '还缺 2 种', note: noBooze ? '含一瓶酒，顺手一起买' : '顺手一起买' }
    ];
    var html = '';
    /* 没有酒、或者一条都凑不出 → 把"先买哪类酒最划算"放最上面 */
    if (noBooze || !rows.length) html += buyBox(noBooze);
    groups.forEach(function (g) {
      var list = rows.filter(function (x) { return x.miss.length === g.k; });
      if (!list.length) return;
      var open = !!haveOpen[g.k];
      var show = open ? list : list.slice(0, HAVE_SHOW);
      html += '<div class="refgroup"><b>' + g.title + '</b><span>' + list.length + ' 款　'
        + esc(g.note) + '</span></div>';
      html += '<div class="refgrid">' + show.map(refCard).join('') + '</div>';
      /* 展开之后要能收回去（用户提的） */
      if (!open && list.length > HAVE_SHOW)
        html += '<button type="button" class="ghost refmore" data-havemore="' + g.k + '">'
          + '展开剩下的 ' + (list.length - HAVE_SHOW) + ' 款</button>';
      else if (open && list.length > HAVE_SHOW)
        html += '<button type="button" class="ghost refmore" data-havemore="' + g.k + '">收起</button>';
    });
    out.innerHTML = html || '<p class="hint haveempty">勾了的材料还凑不出经典配方——再勾几样试试。</p>';
    var baseNames = baseChecked.map(function (id) { return shortName(BY_ID[id]); }).join('、');
    var baseHint = '';
    if (baseChecked.length) {
      baseHint = haveBaseMode === 'only'
        ? '<p class="hint havebasehint">只推用得上你的基酒：' + esc(baseNames)
          + '。无基酒/无酒精配方也会被过滤；取消勾选可看全部。</p>'
        : '<p class="hint havebasehint">优先推用得上你的基酒：' + esc(baseNames)
          + '；同一档里排前面，其他配方仍保留。</p>';
    } else {
      baseHint = '<p class="hint havebasehint">勾一瓶基酒后，这里会自动优先/只推用得上它的配方。</p>';
    }
    out.innerHTML = baseHint + out.innerHTML;
  }

  function renderHave() { renderHaveCats(); renderHaveList(); renderHaveResult(); }
  function applyBaseMode(v) {
    haveBaseMode = v === 'only' ? 'only' : 'priority';
    var radios = document.querySelectorAll('input[name="haveBaseMode"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === haveBaseMode;
    try { localStorage.setItem(HAVE_BASE_KEY, haveBaseMode); } catch (e) {}
    renderHave();
  }
  /* 连点材料时，结果列表等手停下来再算（90ms）——省掉中间那几次重算 */
  var haveTimer = 0;
  function scheduleHaveResult() {
    if (haveTimer) return;
    haveTimer = setTimeout(function () {
      haveTimer = 0;
      renderHaveResult();
    }, 90);
  }

  /* 图例和杯图使用同一套符号与颜色。 */
  function renderGlassLegend() {
    var box = document.getElementById('glassLegend');
    if (!box) return;
    box.innerHTML = CATS.map(function (cat) {
      return '<span class="lg-item"><svg class="lg-mark" viewBox="0 0 12 12" aria-hidden="true">'
        + drawCupMark(cat.id, 6, 6, 3) + '</svg>' + esc(cat.name) + '</span>';
    }).join('') + '<span class="lg-item"><i class="lg-ice" aria-hidden="true"></i>冰</span>';
  }

  /* ---------------------------------------------------------
     先买哪一类酒最划算

     用户的要求：只报类型（金酒、伏特加、白朗姆），不报牌子——
     有人不喜欢蓝宝石、有人不喜欢添加利，出现牌子只会添乱。
     排序按"最简单解锁"：先看买了立刻能做的款数，再看"再补一样能做几款"。
     --------------------------------------------------------- */
  var TYPE_REP = {};
  /* 每一类挑一个代表瓶，优先"超市/便利店买得到"的（只用来算数，不显示给人看） */
  function typeRep(t) {
    if (TYPE_REP[t] !== undefined) return TYPE_REP[t];
    var best = '', score = -1;
    INGREDIENTS.forEach(function (g) {
      if (typeOf(g.id) !== t) return;
      var s = g.src === 'rt' ? 3 : (g.src === 'near' ? 2 : 1);
      if (s > score) { score = s; best = g.id; }
    });
    TYPE_REP[t] = best;
    return best;
  }
  /* 手上再加这一类的酒，能多做几款 */
  function buyGain(t) {
    var rep = typeRep(t);
    if (!rep) return null;
    var mine = Object.keys(state.have).concat([rep]);
    var m0 = [], m1 = 0;
    REF_RECIPES.forEach(function (r) {
      var miss = 0, used = 0;
      (r.needs || []).forEach(function (nd) {
        if (nd.need.optional) return;
        if (needStatusWith(nd.need, mine).ok) used++;
        else miss++;
      });
      if (!used) return;
      if (!miss) m0.push(r);
      else if (miss === 1) m1++;
    });
    return { type: t, m0: m0, m1: m1 };
  }
  /* 同一组只报一次（金酒报一条，不要伦敦干金、现代干金各来一条） */
  function buySuggest(limit) {
    var best = {};
    Object.keys(TYPE_NAME).forEach(function (t) {
      var g = buyGain(t);
      if (!g || (!g.m0.length && !g.m1)) return;
      var grp = familyOfType(t), score = g.m0.length * 100 + g.m1;
      if (!best[grp] || best[grp].score < score) best[grp] = { score: score, g: g };
    });
    var out = Object.keys(best).map(function (k) { return best[k].g; });
    out.sort(function (a, b) {
      if (b.m0.length !== a.m0.length) return b.m0.length - a.m0.length;
      return b.m1 - a.m1;
    });
    return out.slice(0, limit || 3);
  }
  function buyBox(noBooze) {
    var list = buySuggest(3);
    if (!list.length) return '';
    var lines = list.map(function (g) {
      if (g.m0.length) {
        var names = g.m0.slice(0, 2).map(function (r) { return '「' + r.zh + '」'; }).join('');
        return '<b>' + esc(typeName(g.type)) + '</b>：买了立刻能做' + esc(names)
          + (g.m1 ? '；再补一样还能做 ' + g.m1 + ' 款' : '');
      }
      return '<b>' + esc(typeName(g.type)) + '</b>：再补一样就能做 ' + g.m1 + ' 款';
    });
    return '<div class="buybox">'
      + '<div class="buy-title">先买哪一类酒最划算</div>'
      + '<p class="buy-lead">' + (noBooze
          ? '你勾的都是饮料——经典鸡尾酒至少要有一样酒。按"买哪一类最简单解锁"排：'
          : '你勾的这些，经典配方里还没凑成一杯。试试先加一样：')
      + '</p><ul>' + lines.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ul></div>';
  }

  /* 需求 → 具体用哪一瓶：优先用你勾了的那瓶 */
  function resolveNeedId(need) {
    if (need.id) {
      if (!BY_ID[need.id]) return '';
      if (!state.have[need.id]) {
        var alts = subAlts(need.id);
        for (var ai = 0; ai < alts.length; ai++) {
          if (state.have[alts[ai].id] && BY_ID[alts[ai].id]) return alts[ai].id;
        }
      }
      return need.id;
    }
    if (need.ids) {
      var mine = need.ids.filter(function (id) { return state.have[id]; })[0];
      return mine || (BY_ID[need.ids[0]] ? need.ids[0] : '');
    }
    if (need.cat) {
      var ticked = Object.keys(state.have).filter(function (id) {
        return BY_ID[id] && BY_ID[id].cat === need.cat;
      })[0];
      if (ticked) return ticked;
      var def = INGREDIENTS.filter(function (g) { return g.cat === need.cat; })[0];
      return def ? def.id : '';
    }
    /* 按类型要的：优先用你勾了的那瓶（同类型最好，同组也行），否则拿代表瓶 */
    if (need.type) {
      var exact = Object.keys(state.have).filter(function (id) { return typeOf(id) === need.type; })[0];
      if (exact) return exact;
      var allowT = swapTypesOf(need.type);
      var same = Object.keys(state.have).filter(function (id) {
        return allowT.indexOf(typeOf(id)) >= 0;
      })[0];
      if (same) return same;
      return typeRep(need.type);
    }
    if (need.family) {
      var famT = FAMILY_TYPES[need.family] || [];
      var ing = Object.keys(state.have).filter(function (id) {
        return famT.indexOf(typeOf(id)) >= 0;
      })[0];
      if (ing) return ing;
      var first = INGREDIENTS.filter(function (g) {
        return famT.indexOf(typeOf(g.id)) >= 0;
      })[0];
      return first ? first.id : '';
    }
    return '';
  }

  /* 点一条配方：按标准配方整杯装好（缺的那几样也装，好让你看到差什么） */
  function loadRefRecipe(i, useHave) {
    var r = REF_RECIPES[i];
    if (!r) return;
    beginCupReplacement();
    /* 酒单里点「装进杯子」= 原配方；手边有什么点进来才用你的材料/替代。
       临时清空 have 让 resolveNeedId 选标准代表瓶和原配方材料。 */
    var savedHave = state.have;
    if (!useHave) state.have = {};
    r.needs.forEach(function (nd) {
      var id = resolveNeedId(nd.need);
      if (!id || !BY_ID[id]) return;
      var g = BY_ID[id];
      var orig = nd.need.id && BY_ID[nd.need.id] ? BY_ID[nd.need.id] : g;
      var base = parseAmount(nd.a, orig) || orig.def;
      var amt = (nd.need.id && id !== nd.need.id) ? subAmount(nd.need.id, id, base) : base;
      state.cup.set(id, Math.round(amt * 10) / 10);
    });
    state.have = savedHave;
    var gid = glassFromRef(r);
    if (gid) state.glass = gid;
    state.iceLevel = glassOf(state.glass).ice === 'inglass'
      ? (/无冰/.test(r.ice || '') ? 'none' : 'full') : 'none';
    state.method = methodFromRef(r.method);
    var ra0 = analyze();
    state.taste = tasteForAbv(ra0.abv);
    /* 记下这杯原本属于哪个家族——用户加了苏打水之后要能说"换家族了" */
    state.recipeFamily = familyOf(ra0).id;
    state.recipeName = recipeName(r);
    state.recipeSub = r.zh ? (r.en || '') : '';
    state.recipeTip = r.note || '';
    state.refMiss = missingOf(r).map(needLabel);
    /* 参考本里本库确实没有的那几样——杯子下面要说清楚，装进去的是替代品 */
    state.refNotStocked = r.needs.map(notStockedName).filter(function (x) { return !!x; });
    renderCup(); renderResult(); renderLib(); renderGlassPick(); renderIcePick();
    renderMethodPick(); renderTastePick();
    showLoadedCup();
  }

  /* =========================================================
     酒单：经典 191 / 我的收藏 / 我的特调

     三个栏目共用一套卡片，只有数据来源不同：
       · 经典 —— ref-recipes.js 里的 191 款
       · 我的收藏 —— 你在酒单或"今晚喝什么"点过 ★ 的（存本地）
       · 我的特调 —— 你在调酒台保存过的整杯（存本地）
     ========================================================= */
  var FAV_KEY = 'barmix.favs', MINE_KEY = 'barmix.mine';
  var favs = storeGet(FAV_KEY), myRecipes = storeGet(MINE_KEY);
  var menuTab = 'classic', menuFam = '', menuTaste = '', menuStr = '', menuQuery = '', menuTech = '';
  /* 家族筛选（酸类 / 高球 / 双料…）——跟 menuFam（基酒）是两回事 */
  var menuFamily = '';
  var MENU_PAGE = 12, menuShow = MENU_PAGE;
  var openRecipe = -1;                 /* 详情面板里正在看的那一杯 */

  function storeGet(key) {
    try { var s = localStorage.getItem(key); return s ? JSON.parse(s) : []; } catch (e) { return []; }
  }
  function storeSet(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 无痕模式存不了 */ }
  }
  function isFav(name) { return favs.indexOf(name) >= 0; }
  function toggleFav(name) {
    var i = favs.indexOf(name);
    if (i < 0) favs.push(name); else favs.splice(i, 1);
    storeSet(FAV_KEY, favs);
    renderMenu();
    if (currentPage() === 'tonight') renderTonight();   /* 「今晚喝什么」上的星星也要跟着变 */
    return i < 0;
  }

  /* 每条参考配方算一遍浓度和风味（用来筛选），算完缓存 */
  var REF_STAT = {};

  /* 「清爽」不是风味图上的一个维度，而是一个看法：不厚重 + 有酸或有香气（果香/香料）。
     气泡单独看——有人明确不喜欢气泡，所以要能只看"清爽但不冒气"的。 */
  function isFresh(st) {
    /* 数定成"醇厚 ≤7、糖 ≤12、度数 ≤22"：再往上就是厚重或甜腻的酒
       （僵尸、长岛冰茶那类），把它们叫清爽就是骗人。 */
    return st.body <= 7 && st.sugar <= 12 && st.abv <= 22
      && (st.acid >= 2 || st.fruit >= 4 || st.spice >= 4);
  }

  /* 酒单卡片/筛选用的是"标准配方"的统计，不该受你当前改过的
     瓶子度数、材料温度、手边勾选影响；算的时候临时清空这三样。 */
  function withDefaultBottles(fn) {
    var have = state.have, abv = state.abv, temps = state.temps;
    state.have = {}; state.abv = {}; state.temps = {};
    try { return fn(); }
    finally { state.have = have; state.abv = abv; state.temps = temps; }
  }

  function refStat(i) {
    if (REF_STAT[i]) return REF_STAT[i];
    var r = REF_RECIPES[i];
    var keep = { cup: state.cup, glass: state.glass, ice: state.iceLevel, method: state.method };
    var a = withDefaultBottles(function () {
      var cup = new Map();
      r.needs.forEach(function (nd) {
        /* 可选材料一般不计入统计（比如可省的柠檬皮）；
           但蛋清/蛋黄是可选的"结构材料"——跳过蛋黄，波特菲利普就不算 Flip 了。 */
        if (nd.need.optional && nd.need.id !== 'egg_yolk' && nd.need.id !== 'egg_white') return;
        var id = resolveNeedId(nd.need);
        if (!id || !BY_ID[id]) return;
        var g = BY_ID[id];
        cup.set(id, Math.round((parseAmount(nd.a, g) || g.def) * 10) / 10);
      });
      state.cup = cup;
      state.glass = glassFromRef(r);
      state.iceLevel = glassOf(state.glass).ice === 'inglass'
        ? (/无冰/.test(r.ice || '') ? 'none' : 'full') : 'none';
      state.method = methodFromRef(r.method);
      return analyze();
    });
    state.cup = keep.cup; state.glass = keep.glass;
    state.iceLevel = keep.ice; state.method = keep.method;
    var fams = {};
    r.needs.forEach(function (nd) {
      var cat = nd.need.type ? catOfType(nd.need.type)
        : (nd.need.family ? FAMILY_CAT[nd.need.family] : '');
      if (cat) fams[cat] = 1;
    });
    REF_STAT[i] = {
      /* 家族：按材料角色自动判（见 familyOf）。筛选和详情里都用这份缓存。 */
      family: familyOf(a).id,
      familyName: familyOf(a).name,
      abv: a.abv, sugar: a.fd.sugar, acid: a.fd.acid, fizz: a.fd.fizz, bitter: a.fd.bitter,
      body: a.fd.body, fruit: a.fd.fruit, spice: a.fd.spice,
      bubbly: a.hasFizzIng,        /* 杯里到底有没有带气的材料（跟气泡分是两回事） */
      dims: a.fd,                  /* 风味八维的原始值（分享卡要画雷达图） */
      fams: Object.keys(fams)
    };
    return REF_STAT[i];
  }

  /* 本站预设的家族 + 酒精度（酒单详情里如果摆的是本站配比，这两个数都要跟它走，
     不能拿参考本的数去套——莫吉托：参考本没苏打 24%，本站加了苏打 14.9%） */
  var PRESET_STAT = {};
  function presetStat(p) {
    if (PRESET_STAT[p.name]) return PRESET_STAT[p.name];
    var keep = { cup: state.cup, glass: state.glass, ice: state.iceLevel, method: state.method };
    var a = withDefaultBottles(function () {
      var cup = new Map();
      p.items.forEach(function (it) { cup.set(it[0], it[1]); });
      state.cup = cup;
      if (p.glass) state.glass = p.glass;
      state.iceLevel = glassOf(state.glass).ice === 'inglass' ? 'full' : 'none';
      state.method = PRESET_METHOD[p.name] || 'build';
      return analyze();
    });
    state.cup = keep.cup; state.glass = keep.glass;
    state.iceLevel = keep.ice; state.method = keep.method;
    return (PRESET_STAT[p.name] = { family: familyOf(a), abv: a.abv, dims: a.fd });
  }

  /* 每个家族在酒单里有多少杯（跟筛选口径一致：有本站配比就按本站配比算）。
     只用来决定筛选条上显示哪些家族，算一次缓存住。 */
  var FAMILY_COUNTS = null;
  function familyCounts() {
    if (FAMILY_COUNTS) return FAMILY_COUNTS;
    var c = {};
    REF_RECIPES.forEach(function (r, i) {
      var pd = presetDiffOf(r);
      var fid = pd ? presetStat(pd.pre).family.id : refStat(i).family;
      c[fid] = (c[fid] || 0) + 1;
    });
    return (FAMILY_COUNTS = c);
  }

  /* 酒单的一杯：只写名字、用到什么、怎么做——点开才看细节 */
  /* 参考数据里有两条没有中文名（B&B、XYZ），退回用英文名——不然卡片是空标题，
     而且收藏会互相顶掉（两条都叫空字符串） */
  function recipeName(r) { return (r && (r.zh || r.en)) || '（未命名）'; }

  function photoFor(i) {
    if (typeof COCKTAIL_PHOTOS === 'undefined' || !COCKTAIL_PHOTOS) return null;
    return COCKTAIL_PHOTOS[String(i)] || null;
  }

  function menuCard(i) {
    var r = REF_RECIPES[i], st = refStat(i);
    var ph = photoFor(i);
    var d = presetDiffOf(r);
    var use = d
      ? d.pre.items.filter(function (it) { return BY_ID[it[0]]; })
          .map(function (it) { return shortName(BY_ID[it[0]]); })
      : r.needs.filter(function (nd) { return !nd.need.optional; })
          .map(function (nd) { return needLabel(nd); });
    var on = isFav(recipeName(r));
    /* 卡片上的技法也要跟"摆出来的那份配方"走：有本站配比就用本站配比的做法，
       不然会出现卡片写"搅拌"、点开详情写"兑和"（教父、马颈那几款）。 */
    var tech = methodFromRef(d ? (PRESET_METHOD[d.pre.name] || r.method) : r.method);
    var fizzNow = d ? presetFizzNames(d.pre) : refFizz(r);
    return '<button type="button" class="menucard" data-menu="' + i + '">'
      + (ph ? '<span class="mc-photo"><img src="' + esc(ph.thumb) + '" alt="'
        + esc(recipeName(r) + ' AI 示意图') + '" loading="lazy" decoding="async">'
        + '<i class="mc-ai" title="AI 示意图">AI</i></span>' : '')
      + '<span class="mc-top"><b>' + esc(recipeName(r)) + '</b><i>' + esc(r.zh ? (r.en || '') : '') + '</i>'
        + '<span class="mc-star' + (on ? ' on' : '') + '" data-fav="' + i + '" role="button" tabindex="0"'
        + ' title="' + (on ? '取消收藏' : '收藏') + '">' + (on ? '★' : '☆') + '</span></span>'
      + '<span class="mc-line">' + esc(use.slice(0, 4).join(' · ')) + (use.length > 4 ? ' 等' : '') + '</span>'
      /* 带气又要摇的：标签上直接写「气泡后加」，扫一眼就知道汤力水不能进摇壶 */
      + '<span class="mc-meta"><i class="mc-tech t-' + tech
        + (fizzNow.length && tech !== 'build' ? ' mc-tech-bub' : '') + '">'
        + (TECH_NAME[tech] || '兑和')
        + (fizzNow.length && tech !== 'build' ? ' · 气泡后加' : '') + '</i>'
        /* 卡片上的材料行用的是本站配比（有的话），酒精度和样数也得跟它一致 */
        + Math.round(d ? presetStat(d.pre).abv : st.abv) + '% · '
        + (d ? d.pre.items.length : r.needs.length) + ' 样'
        + (d && d.hasDiff ? ' · <i class="mc-pick">本站配比</i>' : '')
        + (r.pick ? ' · <i class="mc-pick">推荐</i>' : '') + '</span>'
      + '</button>';
  }

  function renderMenuTabs() {
    var box = document.getElementById('menuTabs');
    if (!box) return;
    var tabs = [
      { id: 'classic', name: '经典 191', n: REF_RECIPES.length },
      { id: 'mocktail', name: '无酒精', n: MOCKTAIL_PRESETS.length },
      { id: 'house', name: '住处特调', n: HOUSE_PRESETS.length },
      { id: 'favs', name: '我的收藏', n: favs.length },
      { id: 'mine', name: '我的特调', n: myRecipes.length }
    ];
    box.innerHTML = tabs.map(function (t) {
      return '<button type="button" class="gchip' + (t.id === menuTab ? ' on' : '')
        + '" data-menu-tab="' + t.id + '">' + t.name + '　' + t.n + '</button>';
    }).join('');
  }

  function renderMenuFilters() {
    var box = document.getElementById('menuFilters');
    if (!box) return;
    /* 住处特调 / 无酒精 / 我的特调不走这套筛选 */
    if (menuTab === 'mine' || menuTab === 'house' || menuTab === 'mocktail') { box.innerHTML = ''; return; }
    var fams = [
      ['', '全部基酒'], ['gin', '金酒'], ['whisky', '威士忌'], ['rum', '朗姆'],
      ['vodka', '伏特加'], ['tequila', '龙舌兰'], ['brandy', '白兰地']
    ];
    var tastes = [['', '全部味道'], ['sweet', '甜'], ['sour', '酸'],
      ['fresh', '清爽'], ['fizz', '带气泡'], ['bitter', '苦']];
    var strs = [['', '全部浓淡'], ['light', '清淡'], ['mid', '标准'], ['strong', '浓烈']];
    /* 技法单独一行、放最前面：这是"我有什么器材"的问题，比口味更先决定你能做哪几杯。
       「不用摇壶」= 兑和 + 搅拌——捣压和直接兑都不需要摇壶，搅拌有把勺子就行。 */
    var techs = [
      ['', '全部技法'],
      ['build', '兑和 ' + METHODS[0].en],
      ['stir', '搅拌 ' + METHODS[1].en],
      ['shake', '摇和 ' + METHODS[2].en],
      ['noshaker', '不用摇壶', '没有摇壶？只剩兑和和搅拌这两种做法']
    ];
    /* 家族：跟"基酒"不同——它说的是这杯的骨架（酸酒 / 高球 / 双料…），
       直接决定平衡分拿什么尺子量。 */
    /* 只列出真有酒的家族——空分类摆出来很难看（2026-10-17 用户提） */
    var counts = familyCounts();
    var families = [['', '全部家族']].concat([
      ['sour', '酸类'], ['fizz', '菲士/柯林斯'], ['highball', '高球'], ['long', '长饮'],
      ['rickey', 'Rickey'], ['mule', '骡子'],
      ['coffee', '咖啡'], ['mocktail', '无酒精'],
      ['old_fashioned', '古典型'], ['duo', '双料'], ['flip', '蛋类'], ['cream', '奶类'],
      ['spirit', '烈酒向']
    ].filter(function (x) { return counts[x[0]] > 0; }));
    function row(list, cur, attr) {
      return list.map(function (x) {
        return '<button type="button" class="ghost' + (x[0] === cur ? ' on' : '') + '" '
          + attr + '="' + x[0] + '"' + (x[2] ? ' title="' + x[2] + '"' : '')
          + '>' + x[1] + '</button>';
      }).join('');
    }
    box.innerHTML = '<span class="mf-row">' + row(techs, menuTech, 'data-menu-tech') + '</span>'
      + '<span class="mf-row">' + row(families, menuFamily, 'data-menu-family') + '</span>'
      + '<span class="mf-row">' + row(fams, menuFam, 'data-menu-fam') + '</span>'
      + '<span class="mf-row">' + row(tastes, menuTaste, 'data-menu-taste') + '</span>'
      + '<span class="mf-row">' + row(strs, menuStr, 'data-menu-str') + '</span>';
  }

  function menuList() {
    var q = menuQuery.trim().toLowerCase();
    var out = [];
    /* "住处特调"和"无酒精"栏用的是预设数据，不走这里 */
    if (menuTab === 'house' || menuTab === 'mocktail') return out;
    if (menuTab === 'mine') {
      out = myRecipes.map(function (m, i) { return { mine: i, m: m }; });
      if (q) out = out.filter(function (x) { return x.m.name.toLowerCase().indexOf(q) >= 0; });
      return out;
    }
    REF_RECIPES.forEach(function (r, i) {
      if (menuTab === 'favs' && !isFav(recipeName(r))) return;
      if (q) {
        /* 别名一起搜：搜"青霉素"要能找到"盘尼西林"（同一杯酒的两个叫法） */
        var hay = (r.zh + ' ' + (r.en || '') + ' ' + aliasText(r.zh) + ' '
          + r.needs.map(function (nd) { return nd.n; }).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return;
      }
      var st = refStat(i);
      /* 技法筛选：按"这杯实际要用什么家伙"分。
         摇和（含电动搅拌）要摇壶；搅拌（含 rolling）要搅拌杯或一只杯子加勺子；
         兑和、捣压、没写做法的，倒进杯子就行。 */
      if (menuTech) {
        var tech = methodFromRef(r.method);
        if (menuTech === 'noshaker') { if (tech === 'shake') return; }
        else if (tech !== menuTech) return;
      }
      /* 卡片上摆的是本站配比时，家族筛选也得按本站配比判（莫吉托：参考本酸类、本站菲士） */
      var pd = presetDiffOf(r);
      var famId = pd ? presetStat(pd.pre).family.id : st.family;
      if (menuFamily && famId !== menuFamily) return;
      if (menuFam && st.fams.indexOf(menuFam) < 0) return;
      if (menuTaste === 'sweet' && st.sugar < 8) return;
      if (menuTaste === 'sour' && st.acid < 5) return;
      if (menuTaste === 'fresh' && !isFresh(st)) return;
      if (menuTaste === 'fizz' && !st.bubbly) return;
      if (menuTaste === 'bitter' && st.bitter < 4) return;
      if (menuStr === 'light' && st.abv >= 10) return;
      if (menuStr === 'mid' && (st.abv < 10 || st.abv > 22)) return;
      if (menuStr === 'strong' && st.abv <= 22) return;
      out.push({ i: i, r: r, st: st });
    });
    /* 推荐排前面，然后材料少的在前（好做） */
    out.sort(function (a, b) {
      if (!!b.r.pick !== !!a.r.pick) return b.r.pick ? 1 : -1;
      return a.r.needs.length - b.r.needs.length;
    });
    return out;
  }

  function renderMenuList() {
    var box = document.getElementById('menuList');
    var cnt = document.getElementById('menuCount');
    var more = document.getElementById('menuMore');
    if (!box) return;
    var list = menuList();
    if (cnt) {
      cnt.textContent = menuTab === 'mine'
        ? (myRecipes.length ? '你保存了 ' + myRecipes.length + ' 杯' : '')
        : '共 ' + list.length + ' 款' + (menuTab === 'favs' ? '（收藏）' : '');
    }
    /* 住处特调 / 无酒精：用预设卡片的样式画。无酒精只放书里筛出来的 5 杯。 */
    var nameList = menuTab === 'house' ? HOUSE_PRESETS
      : (menuTab === 'mocktail' ? MOCKTAIL_PRESETS : null);
    if (nameList) {
      var q2 = menuQuery.trim().toLowerCase();
      var hits = [];
      nameList.forEach(function (name) {
        var i = presetIndexByName(name);
        if (i < 0) return;
        /* 这两栏也一样：别名一起搜（青霉素 ↔ 盘尼西林 这种） */
        if (q2 && (name + ' ' + aliasText(name) + ' ' + compLine(PRESETS[i])).toLowerCase().indexOf(q2) < 0) return;
        hits.push(i);
      });
      box.className = 'presets';
      box.innerHTML = hits.length
        ? hits.map(presetCardHtml).join('')
        : '<p class="hint">没找到。换个词试试。</p>';
      if (cnt) cnt.textContent = menuTab === 'mocktail'
        ? '共 ' + hits.length + ' 款　改编自《The Mocktail Club》，材料在超市/网购能买到'
        : '共 ' + hits.length + ' 款　这些是便利店/住处能做的；经典 191 款在「经典」那一栏';
      if (more) more.hidden = true;
      return;
    }
    if (menuTab === 'mine') {
      box.className = 'grid';
      box.innerHTML = list.length ? list.map(function (x) {
        var m = x.m;
        var names = m.items.map(function (it) {
          var g = BY_ID[it[0]];
          return g ? shortName(g) + ' ' + fmtAmt(g, it[1]) : '';
        }).filter(Boolean).join(' · ');
        return '<div class="minecard">'
          + '<div class="mc-top"><b>' + esc(m.name) + '</b></div>'
          + '<span class="mc-line">' + esc(names) + '</span>'
          + '<div class="mineacts">'
          + '<button type="button" class="ghost" data-mine-load="' + x.mine + '">装进杯子</button>'
          + '<button type="button" class="ghost" data-mine-del="' + x.mine + '">删除</button>'
          + '</div></div>';
      }).join('') : '<p class="hint">还没有保存过配方。在「调酒台」调好一杯，点右上角<b>「保存这杯」</b>，它就出现在这里。</p>';
    } else {
      box.className = 'menugrid';
      box.innerHTML = list.length ? list.slice(0, menuShow).map(function (x) { return menuCard(x.i); }).join('')
        : '<p class="hint">' + (menuTab === 'favs' && !favs.length
            ? '还没有收藏。在酒单里点卡片右上角的 <b>☆</b> 收藏，或在「今晚喝什么」里点收藏。'
            : '没有符合条件的酒，换个筛选试试。') + '</p>';
    }
    if (more) {
      var left = menuTab === 'mine' ? 0 : list.length - menuShow;
      more.hidden = left <= 0;
      more.textContent = left > 0 ? '再看 ' + Math.min(left, MENU_PAGE) + ' 款（还有 ' + left + ' 款）' : '';
    }
  }

  /* 详情：材料表 + 做法 + 备注，以及"装进杯子 / 收藏" */
  function renderMenuDetail() {
    var box = document.getElementById('menuDetail');
    if (!box) return;
    var page = document.getElementById('page-menu');
    if (openRecipe < 0 || !REF_RECIPES[openRecipe]) {
      box.hidden = true; box.innerHTML = '';
      if (page) page.classList.remove('hasdetail');   /* 没打开详情时别空着一整列 */
      return;
    }
    if (page) page.classList.add('hasdetail');
    var i = openRecipe, r = REF_RECIPES[i], st = refStat(i);
    var ph = photoFor(i);
    /* 有我们调好的版本就用我们的：材料表、备注都换成那份 */
    var d = presetDiffOf(r);
    var pre = d ? d.pre : null;
    var rows = pre
      ? pre.items.filter(function (it) { return BY_ID[it[0]] && BY_ID[it[0]].cat !== 'ice'; })
          .map(function (it) {
            var g = BY_ID[it[0]];
            return '<li><span>' + esc(shortName(g))
              + (OPTIONAL_ING[g.id] ? ' <i class="opt">可省</i>' : '') + '</span>'
              + '<b>' + esc(fmtAmt(g, it[1])) + '</b></li>';
          }).join('')
      : r.needs.map(function (nd) {
          /* 材料表是"你要买、要用的东西"：换过的就直接写换之后的名字 + 一个「替」字，
             参考原文放到下面的「原方」里——两边内容不一样，才各自有意义。
             只是叫法不同的（园林干味美思 / 干味美思）不挂「替」，不然后面那句
             "和参考本一致"就跟「替」字打架了 */
          var swapped = nd.need.approx && !justSpelling(nd);
          return '<li><span>' + esc(swapped ? needLabel(nd) : nd.n)
            + (swapped ? ' <i class="opt swap">替</i>' : '')
            + (nd.need.optional ? ' <i class="opt">可省</i>' : '') + '</span>'
            + '<b>' + esc(String(nd.a || '')) + '</b></li>';
        }).join('');
    box.hidden = false;
    box.innerHTML = '<div class="panel-head"><h2>' + esc(recipeName(r)) + '　'
      + '<span class="hint">' + esc(r.en || '') + '</span></h2>'
      + '<button type="button" class="ghost" data-menu-close="1">关闭</button></div>'
      + (ph ? '<div class="md-photo"><img src="' + esc(ph.full) + '" alt="'
        + esc(recipeName(r) + ' AI 示意图') + '" loading="lazy" decoding="async">'
        + '<span class="md-ai">AI 示意图 · 实际杯具/材料可能不同</span></div>' : '')
      + '<div class="detail-body">'
      + '<p class="hint">' + esc(pre ? (PRESET_METHOD[pre.name] ? methodName({ method: PRESET_METHOD[pre.name] }) : methodName(r)) : methodName(r))
        + ' · ' + esc(pre ? glassOf(pre.glass).name : glassOf(glassFromRef(r)).name)
        + ' · ' + Math.round(pre ? presetStat(pre).abv : st.abv) + '% · '
        + (pre ? pre.items.length : r.needs.length) + ' 样材料'
        + (d && d.hasDiff ? '　<b class="mc-pick">本站配比</b>' : '') + '</p>'
      /* 家族：这杯的骨架决定平衡拿什么量。摆的是本站配比就跟本站配比走，
         摆的是参考本就跟参考本走——两边可能不同（莫吉托：酸类 vs 菲士）。 */
      + (function () {
          var fam = pre ? presetStat(pre).family : { id: st.family, name: st.familyName };
          return '<p class="hint">家族：<b>' + esc(fam.name) + '</b>'
            + (fam.id === 'highball' || fam.id === 'long'
                || fam.id === 'rickey' || fam.id === 'mule'
                ? '　平衡看「酒体 : 稀释物」'
                : (fam.id === 'duo' ? '　平衡看「酒 : 辅料」'
                : (fam.id === 'sour' || fam.id === 'fizz' ? '　平衡看「甜 : 酸」'
                : (fam.id === 'mocktail' ? '　平衡看「甜 : 酸 + 稀释/气泡」' : ''))))
            + (pre ? '（按本站这一份）' : '（按参考本）') + '</p>';
        })()
      /* 一句话定位：只有推荐的 51 款有（data.js 的 PICK_LINE） */
      + (PICK_LINE[recipeName(r)] ? '<p class="hint pickline">' + esc(PICK_LINE[recipeName(r)]) + '</p>' : '')
      /* 两个叫法都告诉用户：搜过"青霉素"找不到"盘尼西林"的人，打开就明白了 */
      + (aliasText(recipeName(r)) ? '<p class="hint">也叫：'
          + esc((NAME_ALIAS[recipeName(r)] || []).join('、')) + '</p>' : '')
      /* 带气的配方要把"气泡不能进摇壶"写在最显眼的地方——新手照着说明做，
         把汤力水倒进摇壶是会喷的。参考本写 shake 没错，错的是不说清楚这件事。 */
      + (function () {
          var bub = refFizz(r);
          var m = pre && PRESET_METHOD[pre.name] ? methodFromRef(PRESET_METHOD[pre.name]) : methodFromRef(r.method);
          if (!bub.length || m === 'build') return '';
          return '<p class="bubwarn"><b>⚠️ ' + esc(bub.join('、')) + '别进摇壶</b>：'
            + '先把其余材料加冰' + (m === 'shake' ? '摇 15 秒' : '搅 20 秒') + '、滤进杯子，'
            + '最后再把' + esc(bub.join('、')) + '加满。带气的材料一进摇壶就会憋压喷出来。</p>';
        })()
      + '<ul class="menulist">' + rows + '</ul>'
      /* 参考数据里写了装饰（92 条有），一起显示出来——以前漏了这一栏 */
      + (r.garnish ? '<p class="hint">装饰：' + esc(r.garnish) + (r.ice ? '　冰：' + esc(r.ice) : '') + '</p>'
          : (r.ice ? '<p class="hint">冰：' + esc(r.ice) + '</p>' : ''))
      + swapBox(r)
      /* 第二个版本：BoyanSHI 参考本（和 IBA 同款卡片，可折叠） */
      + refSourceCard(r)
      /* 第三个版本：IBA 官方规格（能对上就并列，对不上就明说不在官方名单里） */
      + ibaBox(r)
      + ((pre && pre.tip) ? '<p class="hint">' + esc(pre.tip) + '</p>'
          : (r.note ? '<p class="hint">' + esc(r.note) + '</p>' : ''))
      + originLine(r)
      + '</div>'
      /* 主操作做成 sticky 底栏：读到一半想装杯，不用再拉到最下面 */
      + '<div class="mineacts detail-acts">'
      + '<button type="button" class="ghost on detail-primary" data-menu-load="' + i + '">装进杯子</button>'
      + '<div class="detail-secondary">'
      /* 跟参考本不一样的（16 款）：多给一个"照书上来"的按钮。
         库里确实没有的那几样没法凭空装进去，杯子里会写清楚哪几样是替代品 */
      + (d && d.hasDiff
          ? '<button type="button" class="ghost" data-menu-loadref="' + i
            + '" title="按参考配方本的量装杯；本库没有的材料会用替代品，杯子下面会写出来">按参考本装杯</button>'
          : '')
      + '<button type="button" class="ghost" data-menu-favbtn="' + i + '">'
        + (isFav(recipeName(r)) ? '★ 已收藏' : '☆ 收藏') + '</button>'
      + '<button type="button" class="ghost" data-share="' + i + '"'
        + ' title="做成一张竖版图片，手机上长按保存">分享卡</button>'
      + '</div>'
      + '</div>';
  }
  function methodName(r) {
    return ({ shake: '摇和', stir: '搅拌', build: '兑和' }[methodFromRef(r.method)] || '兑和')
      + (methodFromRef(r.method) === 'shake' ? '后滤出' : (methodFromRef(r.method) === 'stir' ? '后滤出' : ''));
  }

  /* 来历：只在 data.js 的 ORIGIN 里查证过推荐的 51 款。
     没查证过的就照实说"暂缺 / 查不到"——用户的要求是"不确定就说不确定"。 */
  function originLine(r) {
    var t = ORIGIN[recipeName(r)];
    if (t) return '<p class="hint">来历：' + esc(t) + '</p>';
    return '<p class="hint">来历：' + (r.pick
      ? '查不到能核实的出处，不编。'
      : '暂缺（只查证了推荐的 51 款）。') + '</p>';
  }

  /* 原方 + 替换说明

     用户说得很清楚："用户有权知道原本的配方是什么样子"。
     分两种情况写：
     · 没有本站配比的（158 款）：材料表写的就是"库里怎么替"，这里列参考原文 + 换的理由
       （理由在 data.js 的 SWAP_NOTE 里）。
     · 有本站配比的（33 款）：材料表是我们调好的那一份，这时候不能再念库里那套通用理由，
       要拿预设的材料跟参考本比一遍，按这杯实际放了什么写。否则会出现
       "蔓越莓糖浆 → 白糖浆"和这杯备注里"不用再加糖浆"同时显示这种自相矛盾。 */
  function swapBox(r) {
    if (presetDiffOf(r)) return presetSwapBox(r);
    var notes = [], notStocked = [], real = [], nameOnly = [];
    r.needs.forEach(function (nd) {
      if (!nd.need.approx) return;
      /* 名字只是写法不同（园林干味美思 / 干味美思）不算"和参考本不一样"，
         不然每杯都要挂一句"不一样"，用户会麻木 */
      if (justSpelling(nd)) { nameOnly.push(nd.n); return; }
      real.push(nd);
      /* 库里"没有这一样"的：直接告诉用户装杯装的是替换版，想按原方做要自己买 */
      var miss = notStockedName(nd);
      if (miss) notStocked.push(miss);
      var why = SWAP_NOTE[nd.n];
      if (why) notes.push('<li>' + esc(nd.n) + ' → <b>' + esc(needLabel(nd)) + '</b>：' + esc(why) + '</li>');
    });
    /* 没换材料、也不是本站配比——那材料表本身就是参考原文 */
    if (!real.length) {
      if (nameOnly.length) {
        return '<p class="hint origbox-plain">这份和参考配方本一致：材料、用量、做法都照它，'
          + '只是个别叫法按本库的写法来（' + esc(nameOnly.join('、')) + '）。</p>';
      }
      return '<p class="hint origbox-plain">这份和参考配方本一致：材料、用量、做法都照它，没改动。</p>';
    }
    /* 换了东西这件事必须一眼看到，不能藏在折叠里——用户说过"按人家的酒单挑出来的
       一定比咱们配的好喝"，那就得让人知道我们哪儿没照人家的来 */
    return '<p class="hint warnline">⚠️ 这杯和参考本不一样。参考本写的是 '
      + real.map(function (nd) { return esc(nd.n); }).join('、')
      + '；这杯用的是材料表里带「替」的那几样。原文在下面「BoyanSHI 参考本」卡片里。</p>'
      + (notStocked.length
          ? '<p class="hint">本库没有收录：<b>' + esc(notStocked.join('、'))
            + '</b>。点「装进杯子」装的是下面的替换版；想按原方做，这几样要另外买。' + '</p>'
          : '')
      + (notes.length ? '<p class="hint"><b>我改过的地方：</b></p><ul class="menulist swapnote">'
        + notes.join('') + '</ul>' : '');
  }

  /* 参考本写了这个名字，本库到底有没有这样东西？
     有就返回空字符串；确实没有就返回它的名字（"柠檬酸溶液"），用来提示用户。 */
  function notStockedName(nd) {
    var raw = String(nd.n).replace(/[（(].*?[）)]/g, '').trim();
    if (!raw) return '';
    var inLib = INGREDIENTS.some(function (g) {
      var gn = g.name.replace(/[（(].*?[）)]/g, '').trim();
      return gn.indexOf(raw) >= 0 || raw.indexOf(gn) >= 0;
    });
    return inLib ? '' : raw;
  }

  /* 参考本里"45ml"这种能直接读成数字的写法；"up / 加满 / 3 把勺"读不出来就返回 null */
  function refMl(txt) {
    var m = String(txt || '').replace(/[（(].*?[）)]/g, '')
      .match(/^\s*(\d+(?:\.\d+)?)\s*(ml|毫升|cl|oz)\s*$/i);
    if (!m) return null;
    var n = parseFloat(m[1]);
    if (/cl/i.test(m[2])) return n * 10;
    if (/oz/i.test(m[2])) return n * 30;
    return n;
  }
  /* "生姜片"跟库里的"生姜"、"水妈妈椰浆"跟"椰浆"——只是叫法不同，不算换东西 */
  function justSpelling(nd) {
    if (SWAP_REAL[nd.n]) return false;   /* 名字像，东西不一样（见 data.js 的 SWAP_REAL） */
    var a = String(nd.n).replace(/[（(].*?[）)]/g, '').trim();
    var b = needLabel(nd).replace(/[（(].*?[）)]/g, '').trim();
    if (!a || !b) return false;
    /* 一个名字整段被另一个包住（生姜片 / 生姜、园林干味美思 / 干味美思、
       水妈妈椰浆 / 椰浆）才算"就是它，只是写法不同"。
       只对前两个字相同不算——"桃子利口酒 / 桃子果泥""西柚汁 / 西柚气泡水"是两样东西。 */
    return a.indexOf(b) >= 0 || b.indexOf(a) >= 0;
  }

  /* 有本站配比的这 33 款：拿预设的材料和参考本比一遍，看这杯到底差在哪。
     菜单卡片角标、详情角标、差别栏三处都要用，算一次就缓存住。
     凡是写出来的材料名，都必须是这份预设真有的东西——自检会盯着这一条。 */
  /* 参考本里的大类写法：它没指定哪一种，本库从这一类里挑一瓶，不算改配方。
     只列真出现过的（见 tools/reference-recipes.json）；金酒 / 朗姆酒 / 威士忌
     在数据里是 need.family，走的是另一个分支。 */
  var GENERIC_REF = { '白兰地': 1, '金酒': 1, '朗姆酒': 1, '威士忌': 1 };

  var PRESET_DIFF_CACHE = {};
  function presetDiffOf(r) {
    var key = recipeName(r);
    if (key in PRESET_DIFF_CACHE) return PRESET_DIFF_CACHE[key];
    var pi = presetIndexByName(REF_PRESET_MAP[key] || '');
    if (pi < 0) return (PRESET_DIFF_CACHE[key] = null);
    var pre = PRESETS[pi];
    var items = pre.items.filter(function (it) {
      return BY_ID[it[0]] && BY_ID[it[0]].cat !== 'ice';
    });
    var ids = items.map(function (it) { return it[0]; });
    var swapped = [], loose = [], missing = [], matched = {}, hitCount = {}, stat = [];
    /* 参考本只写大类、本库落成一瓶的（白兰地 → 干邑）单独放：
       它不算"和参考本不一样"，只是一句话说明"本库用的是哪一瓶"。 */
    var specific = [];
    r.needs.forEach(function (nd) {
      var st = needStatusWith(nd.need, ids);
      stat.push(st);
      if (!st.ok) { missing.push(nd); return; }
      st.hits.forEach(function (id) {
        matched[id] = 1; hitCount[id] = (hitCount[id] || 0) + 1;
      });
      var lab = needLabel(nd);
      if (!st.exact) {
        /* 参考本要的是泥煤威士忌 / 爱尔兰威士忌这种，杯里是同一大类的另一瓶 */
        loose.push(nd.n + (nd.a ? ' ' + nd.a : '') + '｜'
          + st.hits.map(function (id) { return shortName(BY_ID[id]); }).join(' / '));
      } else if (nd.need.family) {
        /* 参考本写"金酒 / 朗姆酒 / 威士忌"这种大类时，本库拿该大类里的一瓶来用，
           正是它要的东西——跟"换了一瓶酒做同一杯"不是一回事。 */
      } else if (nd.need.approx && SWAP_NOTE[nd.n] && lab !== nd.n && !justSpelling(nd)) {
        /* 换过、而且换来的东西真在这杯里——这条理由才站得住 */
        if (GENERIC_REF[nd.n]) specific.push(nd);
        else swapped.push(nd);
      }
    });
    var added = items.filter(function (it) { return !matched[it[0]]; });
    /* 材料都一样时还得看量：量也一样，就不能再挂"本站配比"的牌子 */
    var amountDiff = false;
    r.needs.forEach(function (nd, k) {
      var st = stat[k];
      if (!st.ok || st.hits.length !== 1) return;
      var id = st.hits[0];
      if (hitCount[id] !== 1 || BY_ID[id].unit !== 'ml') return;
      var want = refMl(nd.a);
      if (want === null) return;
      var mine = items.filter(function (it) { return it[0] === id; })[0];
      if (mine && Math.abs(mine[1] - want) >= 0.5) amountDiff = true;
    });
    return (PRESET_DIFF_CACHE[key] = {
      pre: pre, swapped: swapped, loose: loose, missing: missing, added: added, specific: specific,
      amountDiff: amountDiff,
      hasDiff: !!(swapped.length || loose.length || missing.length || added.length || amountDiff)
    });
  }

  function presetSwapBox(r) {
    var d = presetDiffOf(r);
    /* "参考本只写大类、本库落成一瓶"的那几句（白兰地 → 干邑） */
    var specLine = d.specific.map(function (nd) {
      return '参考本只写「' + esc(nd.n) + '」，本库用的是「' + esc(needLabel(nd)) + '」';
    }).join('；');
    /* 跟参考本一模一样（材料、用量都照它）：那就别把同样的内容再抄一遍 */
    if (!d.hasDiff) {
      return '<p class="hint origbox-plain">这份和参考配方本一致：材料、用量都照它（名字按本库的叫法写）。'
        + (specLine ? ' ' + specLine + '——同一类，只是落成一瓶，不算改配方。' : '') + '</p>';
    }
    var lines = '';
    d.swapped.forEach(function (nd) {
      lines += '<li>' + esc(nd.n) + ' → <b>' + esc(needLabel(nd)) + '</b>：'
        + esc(SWAP_NOTE[nd.n]) + '</li>';
    });
    d.loose.forEach(function (s) {
      var parts = s.split('｜');
      lines += '<li>参考本写的是 ' + esc(parts[0]) + '，这杯用的是同类，'
        + '也就是材料表里那瓶（' + esc(parts[1]) + '）。</li>';
    });
    if (d.missing.length) {
      lines += '<li>参考本写了、这杯没放：' + d.missing.map(function (nd) {
        return esc(nd.n) + (nd.a ? ' ' + esc(String(nd.a)) : '');
      }).join('、') + '</li>';
    }
    if (d.added.length) {
      lines += '<li>这杯另外加了：' + d.added.map(function (it) {
        var g = BY_ID[it[0]];
        return '<b>' + esc(shortName(g)) + ' ' + esc(fmtAmt(g, it[1])) + '</b>';
      }).join('、') + '</li>';
    }
    /* 差别常驻显示；参考原文在下面「BoyanSHI 参考本」卡片里（可折叠，但那条警告不折） */
    /* 用户 2026-10-17 定的规矩：本站配比默认必须等于参考本；
       保留不一样的地方，就得在数据里写一句"为什么"。 */
    return (d.pre && d.pre.why ? '<p class="hint whyline">为什么这样改：' + esc(d.pre.why) + '</p>' : '')
      + (lines
        ? '<p class="hint warnline">⚠️ 这杯和参考本不一样：</p><ul class="menulist swapnote">' + lines + '</ul>'
          + (d.amountDiff ? '<p class="hint">量也不一样：上面是本站的量，这里是参考本的量。</p>' : '')
        : '<p class="hint warnline">⚠️ 材料跟参考本一样，但量不一样（上面是本站的，这里是参考本的量）。</p>');
  }

  /* ---------------------------------------------------------
     第三个版本：IBA 官方规格

     数据来自 tools/fetch-iba.js 抓的 iba-world.com 官方页面（78 杯），
     内联在 iba-recipes.js 里。和我们 191 条按英文名对，有三种情况要写明白：

       · 75 条英文名完全一样（归一化大小写、撇号、重音之后）
       · 2 条是我们这边的拼写少了一个字母（IBA 官方写作 Iced / Cobbler）
       · 1 条是 IBA 官网自己把同一杯放在两个地址下（/new-york/ 和 /new-york-sour/
         内容一模一样，都是 New York Sour）

     这三条特例必须显式登记，不许靠"猜名字"糊过去——数据集哪天变了，
     自检会直接把漏掉的列出来（见 self-check.js 的「IBA 官方规格」一节）。
     --------------------------------------------------------- */
  /* 我们的英文名 → IBA 的英文名（我们这边拼错的那两条） */
  var IBA_ALIAS = {
    'Long Island Ice Tea': 'Long Island Iced Tea',
    'Sherry Cobble': 'Sherry Cobbler'
  };
  /* IBA 自己的重复页：slug → 保留哪一条（key 是被丢掉的那个） */
  var IBA_DUPE_SLUGS = { 'new-york': 'new-york-sour' };

  /* 英文名归一：大小写、撇号、重音、连字符都不算差别
     （Piña Colada / Pina Colada、Bee's Knees / Bees Knees 要能对上） */
  function normEn(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[’'`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  var IBA_INDEX = null;
  function ibaIndex() {
    if (IBA_INDEX) return IBA_INDEX;
    IBA_INDEX = {};
    var all = (typeof IBA_RECIPES !== 'undefined' && IBA_RECIPES) || [];
    all.forEach(function (x) {
      if (IBA_DUPE_SLUGS[x.slug]) return;            /* 重复页丢掉 */
      var k = normEn(x.en);
      if (!(k in IBA_INDEX)) IBA_INDEX[k] = x;
    });
    return IBA_INDEX;
  }
  /* 给酒单里那一条（REF_RECIPES[i]）找它的 IBA 官方规格 */
  function ibaOf(r) {
    if (!r) return null;
    return ibaIndex()[normEn(IBA_ALIAS[r.en] || r.en)] || null;
  }

  /* 官方说明是英文整句。这里只做"关键词 → 中文技法"的机械映射，
     而且把命中的英文原文一起显示出来——不替官方补话，也不翻译整句。
     顺序有讲究：Pour…shake… 这种句子里 shake 才算数，所以 shake 排在 pour 前面。 */
  var IBA_TECH = [
    ['shake', '摇和'],
    ['stir', '搅拌'],
    ['blend', '打成冰沙'],
    ['muddle', '捣压'],
    ['layer', '分层'],
    ['pour', '兑和'],
    ['build', '兑和']
  ];
  function ibaTech(method) {
    var s = String(method || '').toLowerCase();
    for (var i = 0; i < IBA_TECH.length; i++) {
      if (s.indexOf(IBA_TECH[i][0]) >= 0)
        return '官方原文用了 ' + IBA_TECH[i][0] + ' → ' + IBA_TECH[i][1];
    }
    return '';
  }
  /* 官方用量：ml 就写 30ml，其余按原文单位写（dash / drops / bar spoon）。
     官方有少数几行压根没写量（"Few Drops of Egg White (Optional)"），
     那行的 am 是 null —— 那就只显示原文，不许替它编一个数字。 */
  function ibaAmt(it) {
    if (it.am === null || it.am === undefined) return '';
    if (it.unit === 'ml') return it.am + 'ml';
    return it.am + ' ' + (it.unit || '');
  }

  /* 三份来源里的"另一份配方"卡片：BoyanSHI 参考本和 IBA 官方同款、都能折叠、默认收起。
     折叠状态全局记一份（state.srcOpen），不跟某一杯走——
     看马颈时展开了，看别的酒也一样展开，不用每杯重新点。 */
  function srcCard(kind, title, sub, body) {
    return '<details class="srccard"' + (state.srcOpen[kind] ? ' open' : '')
      + ' data-src="' + kind + '">'
      + '<summary><span class="srct">' + esc(title) + '</span>'
      + '<span class="hint">' + esc(sub) + '</span><b class="fold"></b></summary>'
      + '<div class="srcbody">' + body + '</div>'
      + '</details>';
  }

  /* 参考本原方：材料/用量逐行写（跟 IBA 卡片一样的材料表），不是挤成一行字。
     名字别叫 refCard —— 「手边有什么」页已经有一个同名函数，会互相盖掉。 */
  function refSourceCard(r) {
    var rows = (r.needs || []).map(function (nd) {
      return '<li><span>' + esc(nd.n) + '</span><b>' + esc(String(nd.a || '')) + '</b></li>';
    }).join('');
    var meta = methodName(r) + (r.ice ? ' · 冰：' + r.ice : '')
      + (r.garnish ? ' · 装饰：' + r.garnish : '');
    return srcCard('ref', 'BoyanSHI 参考本',
      (r.needs || []).length + ' 样 · ' + methodName(r),
      '<ul class="menulist ibalist">' + rows + '</ul>'
      + '<p class="hint">' + esc(meta) + '</p>'
      + (r.note ? '<p class="hint">' + esc(r.note) + '</p>' : ''));
  }

  function ibaBox(r) {
    var x = ibaOf(r);
    if (!x) {
      /* 没有官方规格也要说清楚——这是"这一杯不在 IBA 名单里"，
         不是"我们没做这一块"。它是一句事实，不折起来。 */
      return '<div class="ibabox"><p class="ibah">IBA 官方规格</p>'
        + '<p class="hint">IBA 官方只公布 78 杯（The Unforgettables / Contemporary Classics / '
        + 'New Era 三批），这一杯不在名单里。所以它没有可以并列的官方规格——'
        + '上面那份是本站的调校版和参考配方本，来源不同。</p></div>';
    }
    var list = x.ingredients.map(function (it) {
      return '<li><span>' + esc(it.name) + '</span><b>' + esc(ibaAmt(it)) + '</b></li>';
    }).join('');
    var tech = ibaTech(x.method);
    var gar = (!x.garnish || /^n\/?a$/i.test(x.garnish.trim())) ? '官方没写' : x.garnish;
    return srcCard('iba', 'IBA 官方规格', x.cat + '｜英文原文',
      '<ul class="menulist ibalist">' + list + '</ul>'
      + '<p class="hint">官方做法：' + esc(x.method)
      + (tech ? '　<b class="ibatech">' + esc(tech) + '</b>' : '') + '</p>'
      + '<p class="hint">官方装饰：' + esc(gar) + '</p>'
      + '<p class="hint">出处：<a href="' + esc(x.url) + '" target="_blank" rel="noopener">'
      + 'iba-world.com／' + esc(x.slug) + '</a>（抓取日期 2026-10-16）</p>');
  }

  function renderMenu() {
    renderMenuTabs(); renderMenuFilters(); renderMenuList(); renderMenuDetail();
    renderSideCounts();
  }

  function showLoadedCup(focusHeading) {
    var narrow = window.matchMedia && window.matchMedia('(max-width: 959px)').matches;
    var showResult = narrow && state.cup.size > 0;
    if (focusHeading) {
      var heading = document.getElementById(showResult ? 'resultHeading' : 'cupHeading');
      if (heading.focus) heading.focus({ preventScroll: true });
    }
    var anchor = document.getElementById(showResult ? 'resultAnchor' : 'cupPanel');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (anchor.scrollIntoView) anchor.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', block: 'start' });
  }

  /* 把酒单里的配方装进杯子，并跳到调酒台 */
  function loadRefFromMenu(i) {
    var r = REF_RECIPES[i];
    /* 有我们调好的版本就装那一份（量、杯型、冰量、做法、口味、备注一起） */
    var p = r ? presetIndexByName(REF_PRESET_MAP[r.zh] || '') : -1;
    if (p >= 0) presetLoad(p);
    else loadRefRecipe(i);
    setPage('bar', true);
    showLoadedCup();
  }
  /* 和用户点预设卡片走同一条路（BarMix.preset 就是它） */
  function presetLoad(i) {
    var p = PRESETS[i];
    if (!p) return;
    beginCupReplacement();
    p.items.forEach(function (it) { state.cup.set(it[0], it[1]); });
    if (p.glass) state.glass = p.glass;
    state.iceLevel = glassOf(state.glass).ice === 'inglass' ? 'full' : 'none';
    state.method = PRESET_METHOD[p.name] || 'build';
    var a = analyze();
    state.taste = tasteForAbv(a.abv);
    state.recipeFamily = familyOf(a).id;
    state.recipeName = p.name; state.recipeSub = p.sub; state.recipeTip = p.tip || '';
    renderCup(); renderResult(); renderLib(); renderGlassPick(); renderIcePick();
    renderMethodPick(); renderTastePick();
  }

  /* 「我的特调」：把这杯重新装进杯子 */
  function loadMyRecipe(i) {
    var m = myRecipes[i];
    if (!m) return;
    beginCupReplacement();
    (m.items || []).forEach(function (it) {
      if (BY_ID[it[0]]) state.cup.set(it[0], it[1]);
    });
    if (m.glass) state.glass = m.glass;
    if (m.ice) state.iceLevel = m.ice;
    if (m.method) state.method = m.method;
    if (m.taste) state.taste = m.taste;
    state.recipeName = m.name; state.recipeSub = '我的特调';
    renderCup(); renderResult(); renderLib(); renderGlassPick(); renderIcePick();
    renderMethodPick(); renderTastePick();
    setPage('bar', true);
    showLoadedCup();
  }

  /* 调酒台右上角：把当前这杯存进「我的特调」 */
  function openSaveDialog() {
    var wrap = document.getElementById('saveWrap');
    var input = document.getElementById('saveName');
    if (!wrap) return;
    if (input) input.value = state.recipeName || ('我的特调 ' + (myRecipes.length + 1));
    wrap.hidden = false;
    setTimeout(function () {
      if (input && input.focus) { input.focus(); if (input.select) input.select(); }
    }, 30);
  }
  function closeSaveDialog() {
    var wrap = document.getElementById('saveWrap');
    if (wrap) wrap.hidden = true;
  }
  /* name 只在自检/二次开发时直接传；界面上不传，走页内弹窗 */
  function saveCurrent(name) {
    if (!state.cup.size) {
      showToast('杯子还是空的——先往里放点东西，再存。');
      return;
    }
    if (typeof name !== 'string') { openSaveDialog(); return; }
    var guess = state.recipeName || ('我的特调 ' + (myRecipes.length + 1));
    name = String(name).trim() || guess;
    myRecipes.push({
      name: name,
      items: Array.from(state.cup),
      glass: state.glass, ice: state.iceLevel, method: state.method, taste: state.taste
    });
    storeSet(MINE_KEY, myRecipes);
    closeSaveDialog();
    var btn = document.getElementById('saveBtn');
    if (btn) {
      var old = btn.textContent;
      btn.textContent = '已保存 ✓';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }
    showToast('已保存到「我的特调」');
    renderMenu();
  }
  function confirmSave() {
    var input = document.getElementById('saveName');
    saveCurrent(input ? input.value : '');
  }

  function renderAll() {
    renderCats(); renderLib(); renderCup(); renderResult();
    renderGlassPick(); renderTastePick(); renderIcePick(); renderSchemePick();
    renderMethodPick(); renderGlass(); renderHave(); renderGlassLegend();
    renderSideTip(); renderSideStart();
  }

  /* ---------------------------------------------------------
     杯子：预览图 + 选择
     --------------------------------------------------------- */
  function renderGlassPick() {
    document.getElementById('glassPick').innerHTML = GLASSES.map(function (g) {
      return '<button type="button" class="gchip' + (g.id === state.glass ? ' on' : '') +
        '" data-glass="' + g.id + '">' + esc(g.name) + '</button>';
    }).join('');
  }

  function renderTastePick() {
    document.getElementById('tastePick').innerHTML = TASTES.map(function (t) {
      return '<button type="button" class="gchip' + (t.id === state.taste ? ' on' : '') +
        '" data-taste="' + t.id + '" title="' + esc(t.lo + '-' + t.hi + '%　' + t.note) + '">'
        + esc(t.name) + '</button>';
    }).join('');
  }

  function renderSchemePick() {
    document.getElementById('schemePick').innerHTML = SCORING_SCHEMES.map(function (s) {
      var w = s.w;
      var detail = '平衡 ' + Math.round(w.balance * 100) + '% · 复杂度 ' + Math.round(w.complexity * 100)
        + '% · 结构 ' + Math.round(w.structure * 100) + '% · 浓度 ' + Math.round(w.strength * 100) + '%';
      return '<button type="button" class="gchip' + (s.id === state.scheme ? ' on' : '') +
        '" data-scheme="' + s.id + '" title="' + esc(detail + '　' + s.note) + '">'
        + esc(s.name) + '</button>';
    }).join('');
  }

  function renderMethodPick() {
    document.getElementById('methodPick').innerHTML = METHODS.map(function (m) {
      return '<button type="button" class="gchip' + (m.id === state.method ? ' on' : '') +
        '" data-method="' + m.id + '" title="' + esc(m.note) + '">'
        + esc(m.name + ' ' + m.en) + '</button>';
    }).join('');
  }

  function renderIcePick() {
    var g = glassOf(state.glass);
    document.getElementById('icePick').innerHTML = ICE_LEVELS.map(function (lv) {
      return '<button type="button" class="gchip' + (lv.id === state.iceLevel ? ' on' : '') +
        '" data-ice="' + lv.id + '" title="' + esc(lv.note) + '">' + esc(lv.name) + '</button>';
    }).join('') + (g.ice === 'inglass' ? '' : '<span class="hint">　这只杯子一般不放冰</span>');
  }

  function fitsGlassBox(inner, left, top, right, bottom) {
    return insidePoly(inner, left, top) && insidePoly(inner, right, top)
      && insidePoly(inner, left, bottom) && insidePoly(inner, right, bottom);
  }

  function drawCupRow(art, cat, y, size, step, stagger, variant) {
    var marks = '';
    for (var column = 0; ; column++) {
      var offset = Math.round((column + stagger) * step * 10) / 10;
      var edge = offset + size + .35;
      if (!fitsGlassBox(art.inner, 50 - edge, y - size, 50 + edge, y + size)) break;
      marks += drawCupMark(cat, 50 - offset, y, size, variant);
      if (offset) marks += drawCupMark(cat, 50 + offset, y, size, variant);
    }
    return marks;
  }

  function drawRocksBands(art, bands, bottom, span, step) {
    return bands.map(function (band) {
      var thickness = (band.hi - band.lo) * span;
      // 符号在各自的配料层内均匀排开。过薄的一层让出一条空隙，避免挤进相邻纹样。
      if (thickness < 1.3) return '';
      var cat = band.g.cat;
      var square = CUP_MARK[cat] === 'square';
      var variant = cat === 'fresh' ? 'ring' : CUP_MARK[cat];
      var gap = Math.min(1.45, thickness * .28);
      var rows = Math.max(1, Math.round((thickness - gap) / (step * (square ? .82 : .92))));
      var spacing = (thickness - gap) / rows;
      var size = Math.min(spacing * .32, step * (square ? .23 : .27));
      var marks = '';
      for (var row = 0; row < rows; row++) {
        var lift = band.lo * span + gap / 2 + (row + .5) * spacing;
        var columns = step * (.91 + .41 * lift / span);
        marks += drawCupRow(art, cat, bottom - lift, size, columns, square && row % 2 ? .5 : 0, variant);
      }
      return marks;
    }).join('');
  }

  function drawGlassIce(art, level) {
    var size = art.ice.size, gap = 5;
    var rows = [];
    var height = art.bottom - art.top - 4;
    var rowCount = Math.floor((height + gap) / (size + gap));
    var firstY = (art.top + art.bottom - rowCount * (size + gap) + gap) / 2;
    for (var row = 0; row < rowCount; row++) {
      var y = firstY + row * (size + gap);
      // 收窄的杯身可以少一列，保留的方块仍在同一条水平线上。
      var count = art.ice.columns;
      var left;
      for (; count > 0; count--) {
        left = (100 - count * (size + gap) + gap) / 2;
        if (fitsGlassBox(art.inner, left - .5, y - .5, 100 - left + .5, y + size + .5)) break;
      }
      if (count === 0) continue;
      var ice = '';
      for (var i = 0; i < count; i++) {
        ice += '<rect class="g-cube" x="' + (left + i * (size + gap)).toFixed(1)
          + '" y="' + y.toFixed(1) + '" width="' + size.toFixed(1) + '" height="' + size.toFixed(1) + '" rx="1.8"/>';
      }
      rows.push(ice);
    }
    return (level === 'half' ? rows.slice(-Math.max(1, Math.floor(rows.length / 2))) : rows).join('');
  }

  function renderGlass() {
    var empty = state.cup.size === 0;
    var slot = document.getElementById(empty ? 'emptyGlassSlot' : 'filledGlassSlot');
    var plate = document.getElementById('glassPlate');
    if (plate.parentNode !== slot) slot.appendChild(plate);
    document.getElementById('cupStage').hidden = empty;
    var g = glassOf(state.glass);
    var art = GLASS_ART[g.id] || GLASS_ART.icecup;
    var a = analyze();
    var lv = iceNow(g);
    var ice = !empty && a.hasIce && art.ice ? drawGlassIce(art, lv.id) : '';

    /* 这杯是什么组成的：每样材料占的高度比例（从下往上，先倒的在下面） */
    var items = [];
    state.cup.forEach(function (amt, id) {
      var gg = BY_ID[id];
      if (!gg || id === 'ice') return;
      var ml = amt * (gg.mlu || 0);
      /* 苦精、柠檬皮这类体积接近 0 的也要看得见，给一个下限 */
      items.push({ g: gg, w: Math.max(ml, a.liquid * 0.012, 1) });
    });
    var totalW = items.reduce(function (s, it) { return s + it.w; }, 0);
    var acc = 0;
    var bands = items.map(function (it) {
      var lo = acc / totalW;
      acc += it.w;
      return { g: it.g, lo: lo, hi: acc / totalW };
    });

    /* 点阵间距按杯子大小自动算：小杯子（马天尼杯）用更细的间距 */
    var area = 0;
    for (var pi = 0, pj = art.inner.length - 1; pi < art.inner.length; pj = pi++) {
      area += art.inner[pj][0] * art.inner[pi][1] - art.inner[pi][0] * art.inner[pj][1];
    }
    area = Math.abs(area / 2);
    var step = clamp(Math.sqrt(area / 210), 2.6, 4.4);
    var markSize = step * .26;

    /* 纹样以杯身中轴对称铺开，占满杯内区域。冰量不影响配料层高。 */
    var fillBottom = art.bottom - 2;
    var fillTop = art.top + 2;
    var span = fillBottom - fillTop;
    var rowCount = Math.max(1, Math.floor(span / step));
    var marks = '';
    if (art === GLASS_ART.rocks) {
      marks = drawRocksBands(art, bands, fillBottom, span, step);
    }
    if (!marks) {
      for (var row = 0; bands.length && row < rowCount; row++) {
        var t = (row + .5) / rowCount;
        var y = fillBottom - t * span;
        var band = bands.find(function (b) { return t <= b.hi + 1e-9; }) || bands[bands.length - 1];
        marks += drawCupRow(art, band.g.cat, y, markSize, step, 0);
      }
    }

    var outline = '<path class="g-line" d="' + art.outer + '"/>' +
      (art.rim ? '<path class="g-line" d="' + art.rim + '"/>' : '') +
      (art.base ? '<path class="g-line g-base" d="' + art.base + '"/>' : '') +
      (art.stem ? '<path class="g-line" d="' + art.stem + '"/>' : '') +
      (art.foot ? '<path class="g-line" d="' + art.foot + '"/>' : '') +
      (art.handle ? '<path class="g-line" d="' + art.handle + '"/>' : '');
    var clipPath = polyPath(art.inner);
    var body = '<path class="g-body" d="' + art.outer + '"/>';
    function glassMarkup(clipId) {
      var layers = (ice ? '<g class="g-ice-outline">' + ice + '</g>' : '') + '<g class="g-materials">' + marks + '</g>';
      return '<defs><clipPath id="' + clipId + '"><path d="' + clipPath + '"/></clipPath></defs>' +
        body + '<g clip-path="url(#' + clipId + ')">' + layers + '</g>' + outline;
    }
    var shortGlass = art === GLASS_ART.rocks || art === GLASS_ART.shot;
    var preview = document.getElementById('glassPreview');
    // 矮杯只调整取景，把轮廓和颗粒放在画面中间。
    preview.setAttribute('viewBox', !empty && shortGlass ? '0 54 100 100' : '0 0 100 150');
    preview.innerHTML = glassMarkup('gclip');
    var miniature = document.getElementById('miniGlass');
    miniature.setAttribute('viewBox', shortGlass ? '0 64 100 86' : '0 0 100 150');
    miniature.innerHTML = empty ? '' : glassMarkup('mini-gclip');

    /* 上限要按"这只杯子现在的冰量"算：不加冰能倒的比满冰多得多。
       以前这里用的是 g.liquidMax（满冰的固定值），跟上面那行显示的上限对不上。 */
    var maxNow = liquidMaxFor(g);
    var over = a.liquid > maxNow;
    /* 冰按克数写出来——它直接决定化掉多少水，比"占多少体积"有用，
       而且跟下面化水那栏算的是同一个数。 */
    var iceGram = a.iceMass > 0 ? '（约 ' + a.iceMass + 'g 冰）' : '';
    document.getElementById('glassNote').innerHTML =
      '<b>' + esc(g.name) + '</b>　' + esc(g.note) + '<br>液体 ' + Math.round(a.liquid)
      + ' / 上限 ' + maxNow + 'ml　' + esc(lv.name) + iceGram
      + (over ? '　<span class="over">已经超了 ' + Math.round(a.liquid - maxNow) + 'ml</span>' : '');
  }

  /* ---------------------------------------------------------
     交互
     --------------------------------------------------------- */
  function addToCup(id) {
    var g = BY_ID[id];
    if (!g) return;
    forgetRecipe();                             /* 自己动手加了东西，就不再是那条配方的了 */
    if (state.cup.has(id)) state.cup.set(id, state.cup.get(id) + g.step);
    else state.cup.set(id, g.def);
  }

  /* 忘掉"这杯是哪条配方"——用户自己动过杯子之后就不该再挂着某条配方的备注 */
  function forgetRecipe() {
    state.recipeName = ''; state.recipeSub = ''; state.recipeTip = '';
    state.refMiss = []; state.refNotStocked = [];
    state.recipeFamily = '';
  }

  /* 整杯替换时，上一杯的配方、展开项和撤销操作一起失效。 */
  function beginCupReplacement() {
    state.cup.clear();
    forgetRecipe();
    state.open = {};
    state.swapOpen = false;
    document.getElementById('cupMenu').open = false;
    document.getElementById('glassDetails').open = false;
    document.getElementById('adviceMore').open = false;
    document.getElementById('resultDetails').open = false;
    hideToast();
  }

  /* 加料反馈：底部一条，告诉用户刚加了多少；带撤销，撤销时连配方备注一起还原 */
  var toastTimer = 0, toastUndo = null;
  function hideToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = 0; }
    var box = document.getElementById('toast');
    if (box) { box.hidden = true; box.innerHTML = ''; }
    toastUndo = null;
  }
  function showToast(html, undo) {
    var box = document.getElementById('toast');
    if (!box) return;
    if (toastTimer) clearTimeout(toastTimer);
    toastUndo = undo || null;
    box.innerHTML = '<span class="toast-msg">' + html + '</span>'
      + (undo ? '<button type="button" class="ghost toast-undo" data-toast-undo="1">撤销</button>' : '');
    box.hidden = false;
    toastTimer = setTimeout(hideToast, 3200);
    if (toastTimer && toastTimer.unref) toastTimer.unref();
  }
  function addToCupWithFeedback(id) {
    var g = BY_ID[id];
    if (!g) return;
    var before = state.cup.has(id) ? state.cup.get(id) : 0;
    /* addToCup 会清掉"这杯是哪条配方"，撤销时要把这段一起还回来 */
    var snap = {
      name: state.recipeName, sub: state.recipeSub, tip: state.recipeTip,
      miss: state.refMiss.slice(), notStocked: state.refNotStocked.slice(),
      family: state.recipeFamily
    };
    addToCup(id);
    var after = state.cup.get(id);
    renderCup(); renderResult(); renderLib();
    var added = after - before;
    var msg = '已加入 <b>' + esc(g.name) + '</b> ' + esc(fmtAmt(g, added));
    if (before > 0) msg += '（杯里现在共 ' + esc(fmtAmt(g, after)) + '）';
    showToast(msg, function () {
      if (before > 0) state.cup.set(id, before); else state.cup.delete(id);
      state.recipeName = snap.name; state.recipeSub = snap.sub; state.recipeTip = snap.tip;
      state.refMiss = snap.miss; state.refNotStocked = snap.notStocked;
      state.recipeFamily = snap.family;
      renderCup(); renderResult(); renderLib();
      hideToast();
    });
  }

  document.addEventListener('click', function (e) {
    /* 之前这里只写 closest('button')，于是所有挂在 <div> 上的点击
       （比如"看全部"那一行）都被这一行挡掉了——点了没反应。
       现在把带自定义属性的元素也算进来。
       材料库的温度标签仍是 <span>，需要直接识别 [data-temp]。 */
    var t = e.target.closest ? e.target.closest('button, [data-expand], [data-temp], [data-fav]') : null;
    var cupMenu = document.getElementById('cupMenu');
    if (cupMenu.open && e.target.closest && (!e.target.closest('#cupMenu') || e.target.closest('#cupMenu button')))
      cupMenu.open = false;
    if (!t) return;

    if (t.dataset.saveClose !== undefined) {
      closeSaveDialog();
      return;
    }
    if (t.dataset.sideTab !== undefined) {
      menuTab = t.dataset.sideTab; menuShow = MENU_PAGE;
      setPage('menu', true); renderMenu();
      return;
    }
    if (t.dataset.tipNext !== undefined) {
      renderSideTip(1);
      return;
    }
    if (t.dataset.toggleGuide !== undefined) {
      var guide = document.getElementById('barGuide');
      guide.hidden = !guide.hidden;
      t.setAttribute('aria-expanded', String(!guide.hidden));
      return;
    }
    if (t.dataset.sidePreset !== undefined || t.dataset.startSour !== undefined) {
      var fromStarter = t.dataset.startSour !== undefined;
      presetLoad(fromStarter ? presetIndexByName('威士忌酸') : +t.dataset.sidePreset);
      setPage('bar', true);
      showLoadedCup(fromStarter);
      return;
    }
    /* 空杯两个入口 / 小杯子摘要 / toast 撤销 */
    if (t.dataset.gotoLib !== undefined) {
      setPage('bar', true);
      var libPanel = document.getElementById('libPanel');
      if (libPanel && libPanel.scrollIntoView) libPanel.scrollIntoView({ block: 'start' });
      return;
    }
    if (t.dataset.gotoHave !== undefined) {
      setPage('bar', true);
      var havePanel = document.getElementById('havePanel');
      if (havePanel) {
        havePanel.open = true;
        setTimeout(function () {
          if (havePanel.scrollIntoView) havePanel.scrollIntoView({ block: 'start' });
        }, 20);
      }
      return;
    }
    if (t.dataset.gotoCup !== undefined) {
      setPage('bar', true);
      var cupPanel = document.getElementById('cupPanel');
      if (cupPanel && cupPanel.scrollIntoView) cupPanel.scrollIntoView({ block: 'start' });
      return;
    }
    if (t.dataset.gotoResult !== undefined) {
      if (currentPage() !== 'bar') setPage('bar', true);
      document.getElementById('resultAnchor').scrollIntoView({ block: 'start' });
      return;
    }
    if (t.dataset.toastUndo !== undefined) {
      var undo = toastUndo;
      hideToast();
      if (undo) undo();
      return;
    }

    /* 侧栏导航 */
    if (t.dataset.page) { setPage(t.dataset.page, true); return; }
    /* 酒单：切栏目 / 筛选 / 翻更多 / 开关详情 / 收藏 */
    if (t.dataset.menuTab) { menuTab = t.dataset.menuTab; menuShow = MENU_PAGE; renderMenu(); return; }
    if (t.dataset.menuFam !== undefined) { menuFam = t.dataset.menuFam; menuShow = MENU_PAGE; renderMenu(); return; }
    if (t.dataset.menuTech !== undefined) { menuTech = t.dataset.menuTech; menuShow = MENU_PAGE; renderMenu(); return; }
    if (t.dataset.menuFamily !== undefined) { menuFamily = t.dataset.menuFamily; menuShow = MENU_PAGE; renderMenu(); return; }
    if (t.dataset.menuTaste !== undefined) { menuTaste = t.dataset.menuTaste; menuShow = MENU_PAGE; renderMenu(); return; }
    if (t.dataset.menuStr !== undefined) { menuStr = t.dataset.menuStr; menuShow = MENU_PAGE; renderMenu(); return; }
    if (t.dataset.menuMore) { menuShow += MENU_PAGE; renderMenuList(); return; }
    if (t.dataset.menuClose) { openRecipe = -1; renderMenuDetail(); return; }
    if (t.dataset.menu !== undefined && t.dataset.menu !== null && t.dataset.menu !== '') {
      openRecipe = +t.dataset.menu; renderMenuDetail();
      var d = document.getElementById('menuDetail');
      if (d && d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (t.dataset.fav !== undefined && t.dataset.fav !== null && t.dataset.fav !== '') {
      /* 星星在卡片里，别让它顺带打开详情 */
      var fr = REF_RECIPES[+t.dataset.fav];
      if (fr) toggleFav(recipeName(fr));
      return;
    }
    if (t.dataset.menuLoad !== undefined) { loadRefFromMenu(+t.dataset.menuLoad); return; }
    if (t.dataset.mood) {
      if (tonightMood !== t.dataset.mood) {
        tonightNonce = 0; tonightSeen = [];   /* 换心情就回到"今天这一档"的默认抽签 */
      }
      tonightMood = t.dataset.mood;
      renderTonight();
      return;
    }
    if (t.dataset.tonightAgain) {
      var againMood = moodById(tonightMood);
      tonightSeen = tonightSeen.concat(tonightCurrent);   /* 刚端上来的这三杯，下一批不再出现 */
      /* 池子快抽干了就重开一轮，免得越换越没得选 */
      if (againMood && tonightSeen.length >= tonightPool(againMood).length - 2) tonightSeen = [];
      tonightNonce++;
      renderTonight();
      return;
    }
    if (t.dataset.share !== undefined) { openShareCard(shareSpecFromRef(+t.dataset.share)); return; }
    if (t.dataset.shareClose !== undefined) { closeShareCard(); return; }
    if (t.dataset.codeClose !== undefined) { closeCodeBox(); return; }
    if (t.dataset.tonightGo !== undefined) { loadRefFromMenu(+t.dataset.tonightGo); return; }
    if (t.dataset.menuLoadref !== undefined) {
      /* 照参考本是量装，不用"本站配比"那份 */
      loadRefRecipe(+t.dataset.menuLoadref);
      setPage('bar', true);
      return;
    }
    if (t.dataset.menuFavbtn !== undefined) {
      var fr2 = REF_RECIPES[+t.dataset.menuFavbtn];
      if (fr2) toggleFav(recipeName(fr2));
      renderMenuDetail();
      return;
    }
    if (t.dataset.mineLoad !== undefined) {
      loadMyRecipe(+t.dataset.mineLoad);
      return;
    }
    if (t.dataset.mineDel !== undefined) {
      myRecipes.splice(+t.dataset.mineDel, 1);
      storeSet(MINE_KEY, myRecipes);
      renderMenu();
      return;
    }

    if (t.dataset.cat) {
      state.cat = t.dataset.cat;
      /* 点分类标签 = 想按分类看，把搜索词清掉 */
      libQuery = '';
      var libBox = document.getElementById('libSearch');
      if (libBox) libBox.value = '';
      renderCats(); renderLib();
      return;
    }

    /* ④ 手边有什么：切分类标签 */
    if (t.dataset.havecat) {
      state.haveCat = t.dataset.havecat;
      haveQuery = '';
      var hq = document.getElementById('haveSearch');
      if (hq) hq.value = '';
      renderHaveCats(); renderHaveList();
      return;
    }
    /* ④ 手边有什么：勾 / 取消一样材料 */
    if (t.dataset.have) {
      var hid = t.dataset.have;
      if (state.have[hid]) delete state.have[hid];
      else state.have[hid] = 1;
      saveHave();
      /* 卡片立刻亮起来，结果列表稍后再算——连点好几样时不用每点一次都重算 191 份配方 */
      renderHaveCats(); renderHaveList();
      scheduleHaveResult();
      return;
    }
    /* 结果里"展开剩下的 N 款" */
    if (t.dataset.havemore !== undefined && t.dataset.havemore !== null && t.dataset.havemore !== '') {
      haveOpen[t.dataset.havemore] = haveOpen[t.dataset.havemore] ? 0 : 1;
      renderHaveResult();
      return;
    }
    /* 点一条参考配方：装进杯子 */
    if (t.dataset.ref !== undefined && t.dataset.ref !== null && t.dataset.ref !== '') {
      /* 从「手边有什么」点进来：允许用你的瓶子和替代材料 */
      loadRefRecipe(+t.dataset.ref, true);
      return;
    }

    if (t.dataset.add) {
      addToCupWithFeedback(t.dataset.add);
      return;
    }

    /* 点材料上的温度标签 → 冷冻 / 冷藏 / 常温 轮换。
       同一瓶可乐，从冰箱拿和从货架拿，化出来的水能差好几倍，所以这个由你说了算。 */
    if (t.dataset.temp) {
      var tg = BY_ID[t.dataset.temp];
      if (tg && hasTemp(tg)) {
        /* 默认是"热"的材料（现冲咖啡）走四档循环：热 → 常温 → 冷藏 → 冷冻。
           热水除外，它只在水温和常温之间换。 */
        var cyc = TEMP_FIXED[tg.id] ? ['hot', 'room']
          : (TEMP[tg.id] === 'hot' ? ['hot', 'room', 'cold', 'frozen'] : TEMP_CYCLE);
        var now = tempIdOf(tg), at = cyc.indexOf(now);
        var next = cyc[(at + 1) % cyc.length];
        var fallback = TEMP[tg.id] || TEMP_DEFAULT[tg.cat] || 'room';
        if (next === fallback) delete state.temps[tg.id];
        else state.temps[tg.id] = next;
        renderCup(); renderResult();
      }
      return;
    }

    /* 点度数改度数。注意按钮上的属性是 data-abv（不是 data-act），
       之前判断写成了 data-act，所以这个分支永远进不来——点了没反应。 */
    /* 点杯子里的那一行 → 展开/收起完整说明 */
    if (t.dataset.expand) {
      var eid = t.dataset.expand;
      var expandFocused = document.activeElement === t;
      if (state.open[eid]) delete state.open[eid];
      else state.open[eid] = 1;
      renderCup();
      if (expandFocused) {
        var expander = document.querySelector('[data-expand="' + eid + '"]');
        if (expander) expander.focus({ preventScroll: true });
      }
      return;
    }

    if (t.dataset.abv) {
      var ga = BY_ID[t.dataset.abv];
      if (ga) {
        var curAbv = abvOf(ga);
        var input = window.prompt('「' + ga.name + '」的酒精度是多少？\n\n'
          + '看瓶身写的那行字，例如 47.3 或 50.5。\n'
          + '留空、填 0，或者填一个不像度数的数字 → 恢复默认的 ' + ga.abv + '%。', curAbv);
        if (input !== null) {
          var num = parseFloat(input);
          if (isFinite(num) && num > 0 && num <= 80) {
            if (Math.abs(num - ga.abv) < 0.05) delete state.abv[ga.id];
            else state.abv[ga.id] = num;
          } else {
            delete state.abv[ga.id];      /* 输错了就恢复默认，别把页面卡在一个坏值上 */
          }
          renderCup(); renderResult();
        }
      }
      return;
    }

    if (t.dataset.act) {
      var gid = t.dataset.id, g = BY_ID[gid];
      if (!g) return;
      var cur = state.cup.get(gid) || 0;
      var wasFocused = document.activeElement === t;
      forgetRecipe();
      if (t.dataset.act === 'plus') state.cup.set(gid, cur + g.step);
      else if (t.dataset.act === 'minus') {
        var next = cur - g.step;
        if (next <= 0) state.cup.delete(gid); else state.cup.set(gid, next);
      } else if (t.dataset.act === 'del') state.cup.delete(gid);
      renderCup(); renderResult(); renderLib();
      if (wasFocused && state.cup.has(gid)) {
        var control = document.querySelector('[data-act="' + t.dataset.act + '"][data-id="' + gid + '"]');
        if (control) control.focus({ preventScroll: true });
      }
      return;
    }

    if (t.dataset.preset) {
      presetLoad(+t.dataset.preset);
      setPage('bar', true);
      showLoadedCup();
      return;
    }

    if (t.dataset.swap) {
      swapBase(t.dataset.swap);
      state.swapOpen = false;
      renderCup(); renderResult(); renderLib();
      return;
    }

    if (t.dataset.glass) {
      state.glass = t.dataset.glass;
      /* 换杯型时冰量回到这只杯子的默认：马天尼杯/一口杯默认不加冰 */
      state.iceLevel = glassOf(state.glass).ice === 'inglass' ? 'full' : 'none';
      renderGlassPick(); renderIcePick(); renderGlass(); renderResult();
      return;
    }

    if (t.dataset.ice) {
      state.iceLevel = t.dataset.ice;
      renderIcePick(); renderGlass(); renderResult();
      return;
    }

    if (t.dataset.taste) {
      state.taste = t.dataset.taste;
      renderTastePick(); renderResult();
      return;
    }

    if (t.dataset.scheme) {
      state.scheme = t.dataset.scheme;
      renderSchemePick(); renderResult();
      return;
    }

    if (t.dataset.method) {
      state.method = t.dataset.method;
      renderMethodPick(); renderResult();
      return;
    }
  });

  /* 清空也能后悔：把整杯（含杯型/做法/备注）先拍个快照，撤销时还原 */
  function clearCupWithUndo() {
    if (!state.cup.size) return;
    var snap = {
      cup: Array.from(state.cup),
      glass: state.glass, ice: state.iceLevel, method: state.method, taste: state.taste,
      open: Object.assign({}, state.open),
      recipeName: state.recipeName, recipeSub: state.recipeSub, recipeTip: state.recipeTip,
      refMiss: state.refMiss.slice(), refNotStocked: state.refNotStocked.slice(),
      recipeFamily: state.recipeFamily
    };
    state.cup.clear();
    state.open = {};
    forgetRecipe();
    renderCup(); renderResult(); renderLib();
    showToast('杯子已清空', function () {
      state.cup.clear();
      snap.cup.forEach(function (it) { state.cup.set(it[0], it[1]); });
      state.glass = snap.glass; state.iceLevel = snap.ice; state.method = snap.method;
      state.taste = snap.taste; state.open = snap.open;
      state.recipeName = snap.recipeName; state.recipeSub = snap.recipeSub; state.recipeTip = snap.recipeTip;
      state.refMiss = snap.refMiss; state.refNotStocked = snap.refNotStocked;
      state.recipeFamily = snap.recipeFamily;
      renderCup(); renderResult(); renderLib();
      renderGlassPick(); renderIcePick(); renderMethodPick(); renderTastePick();
      hideToast();
    });
  }

  document.getElementById('clearBtn').addEventListener('click', clearCupWithUndo);

  /* ④ 手边有什么：搜索框 + 清空 */
  (function () {
    var box = document.getElementById('haveSearch');
    if (box) box.addEventListener('input', function () { haveQuery = this.value; renderHaveList(); });
    var clr = document.getElementById('haveClear');
    if (clr) clr.addEventListener('click', function () { state.have = {}; saveHave(); renderHave(); });
    var modeRadios = document.querySelectorAll('input[name="haveBaseMode"]');
    for (var mi = 0; mi < modeRadios.length; mi++) {
      (function (radio) {
        radio.checked = radio.value === haveBaseMode;
        radio.addEventListener('change', function () {
          if (radio.checked) applyBaseMode(radio.value);
        });
      })(modeRadios[mi]);
    }
  })();

  /* ---------------------------------------------------------
     页面：今晚喝什么 / 调酒台 / 酒单 / Tips

     四页在同一个 HTML 里，靠 .page.on 切显示——不跳转、不重新加载，
     所以切页是瞬间的。选过哪一页记在本地，下次打开还在那儿。
     手机用底部导航切页，侧栏抽屉也能访问快捷入口。
     --------------------------------------------------------- */
  var PAGE_KEY = 'barmix.page';
  var PAGES = ['tonight', 'bar', 'menu', 'tips'];
  var menuRendered = false;
  var PAGE_SUB = {
    tonight: '挑一个心情，来三杯',
    bar: '挑材料 → 实时风味图 → 评分与调整建议',
    menu: '191 款经典 · 5 款无酒精 · 我的收藏 · 我的特调',
    tips: '没冰箱也能调：保存、替换、避坑'
  };
  function currentPage() {
    for (var i = 0; i < PAGES.length; i++) {
      var el = document.getElementById('page-' + PAGES[i]);
      if (el && el.classList.contains('on')) return PAGES[i];
    }
    return 'bar';
  }
  function setPage(p, save) {
    if (PAGES.indexOf(p) < 0) p = 'bar';
    /* 酒单第一次露面时才画（191 张卡片，没必要开屏就建） */
    if (p === 'menu' && !menuRendered) { renderMenu(); menuRendered = true; }
    if (p === 'tonight') renderTonight();
    PAGES.forEach(function (id) {
      var el = document.getElementById('page-' + id);
      if (el) el.classList.toggle('on', id === p);
    });
    var items = document.querySelectorAll('.navitem, .tabbar-item');
    for (var i = 0; i < items.length; i++) {
      var active = items[i].dataset.page === p;
      items[i].classList.toggle('on', active);
      items[i].setAttribute('aria-current', active ? 'page' : 'false');
    }
    var sub = document.getElementById('topSub');
    if (sub && PAGE_SUB[p]) sub.textContent = PAGE_SUB[p];
    closeNav();
    if (save) { try { localStorage.setItem(PAGE_KEY, p); } catch (e) {} }
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  function mobileNav() {
    return window.matchMedia && window.matchMedia('(max-width: 979px)').matches;
  }
  function syncNavButton() {
    var shell = document.querySelector('.shell');
    var expanded = mobileNav() ? document.body.classList.contains('navopen') : !!shell && !shell.classList.contains('folded');
    document.getElementById('navBtn').setAttribute('aria-expanded', String(expanded));
  }
  function closeNav() {
    document.body.classList.remove('navopen');
    syncNavButton();
  }

  /* =========================================================
     今晚喝什么：给"随手想喝一杯"的人

     界面上的约定（用户定的）：一屏只问一个问题、按钮不超过 6 个；
     点了给三杯，每杯只说三件事——叫什么、要买什么、怎么倒。
     想细看风味和评分，点「拿去细调」跳到调酒台。
     ========================================================= */
  var MOODS = [
    /* val = 这一档拿什么排序（"想喝酸的"就得把最酸的那几杯排前面，
       不然按"材料少"排会跳出螺丝刀这种只有橙汁带一点酸的酒） */
    { id: 'sweet', label: '想喝甜的', hit: function (st) { return st.sugar >= 8; },
      val: function (st) { return st.sugar; }, desc: true },
    { id: 'fizz', label: '清爽带气泡', hit: function (st) { return st.bubbly; },
      val: function (st) { return st.fizz; }, desc: true },
    { id: 'sour', label: '想喝酸的', hit: function (st) { return st.acid >= 6; },
      val: function (st) { return st.acid; }, desc: true },
    /* 有人明确不喝带气的，所以"清爽"和"带气泡"分开两档 */
    /* "别冒气"就是杯里一样带气的材料都没有——不是"气泡分低就不算" */
    { id: 'still', label: '清爽，别冒气', hit: function (st) { return isFresh(st) && !st.bubbly; },
      val: function (st) { return st.body === 0 ? 0 : 1 / st.body; }, desc: true },
    { id: 'strong', label: '来点浓的', hit: function (st) { return st.abv > 22; },
      val: function (st) { return st.abv; }, desc: true },
    { id: 'light', label: '不想醉', hit: function (st) { return st.abv <= 12; },
      val: function (st) { return st.abv; } },
    { id: 'any', label: '没主意，随便来三杯', hit: function () { return true; }, random: true }
  ];
  var tonightMood = '';
  var tonightNonce = 0;          /* 点一次「换一批」再加一，同一天里也能再抽一注 */
  var tonightSeen = [];          /* 这一档已经端给用户看过的（换一批时先排掉，别马上又给同一杯） */
  var tonightCurrent = [];       /* 屏幕上现在这三杯 */

  function moodById(id) {
    for (var i = 0; i < MOODS.length; i++) if (MOODS[i].id === id) return MOODS[i];
    return null;
  }

  /* 每天换一批，但同一天里刷新多少次都一样：
     用"日期 + 这一档"当种子，用户不会每天都看到同样三杯，也不会点一下就跳。
     nonce 是「换一批」按钮加上去的；dateStr 只给自检塞假日期用。 */
  function daySeed(extra, dateStr) {
    var s;
    if (dateStr) s = dateStr + '|' + extra;
    else {
      var d = new Date();
      s = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() + '|' + extra;
    }
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function seededShuffle(list, seed) {
    var pool = list.slice();
    var st = seed >>> 0;
    for (var i = pool.length - 1; i > 0; i--) {
      st = (st * 1664525 + 1013904223) >>> 0;
      var j = st % (i + 1);
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool;
  }

  /* 这一档的候选（先推荐款、再按这档的强度、最后好做的在前）。
     取前 POOL 个当"今天从这里面挑"，保证每天有得换、又不会挑到太离谱的。 */
  var TONIGHT_POOL = 12;
  function tonightPool(m) {
    var out = [];
    REF_RECIPES.forEach(function (r, i) {
      var st = refStat(i);
      if (!m.hit(st, r)) return;
      out.push({ i: i, v: m.val ? m.val(st) : 0 });
    });
    out.sort(function (a, b) {
      var ra = REF_RECIPES[a.i], rb = REF_RECIPES[b.i];
      if (!!rb.pick !== !!ra.pick) return rb.pick ? 1 : -1;      /* 先推荐的 */
      if (a.v !== b.v) return m.desc ? b.v - a.v : a.v - b.v;    /* 再按这一档的强度 */
      return ra.needs.length - rb.needs.length;                  /* 最后好做的在前 */
    });
    var pickNames = out.filter(function (x) { return REF_RECIPES[x.i].pick; });
    var pool = (m.random ? pickNames : out).map(function (x) { return x.i; });
    var k = Math.max(6, Math.min(TONIGHT_POOL, pool.length));
    return pool.slice(0, k);
  }

  /* 这一档要拿出来哪三杯：从候选池里按"今天"的种子挑三个 */
  function tonightPicks(m) {
    return tonightPicksFresh(m, daySeed(m.id + '#' + tonightNonce));
  }
  function tonightPicksWith(m, seed) {
    var pool = tonightPool(m);
    if (!pool.length) return [];
    return seededShuffle(pool, seed).slice(0, 3);
  }
  /* 「换一批」时把刚看过的排掉；池子被抽得只剩不到三杯就整池重来 */
  function tonightPicksFresh(m, seed) {
    var pool = tonightPool(m);
    if (!pool.length) return [];
    var seen = {};
    tonightSeen.forEach(function (i) { seen[i] = 1; });
    var rest = pool.filter(function (i) { return !seen[i]; });
    if (rest.length < 3) rest = pool;
    return seededShuffle(rest, seed).slice(0, 3);
  }

  /* 这杯要买什么：有本站配比的按配比，否则按参考配方；勾过「手边有什么」的标"有了" */
  function tonightItems(r) {
    var d = presetDiffOf(r);
    if (d) {
      return d.pre.items.filter(function (it) {
        return BY_ID[it[0]] && BY_ID[it[0]].cat !== 'ice';
      }).map(function (it) {
        return { id: it[0], name: shortName(BY_ID[it[0]]), amt: fmtAmt(BY_ID[it[0]], it[1]), have: !!state.have[it[0]] };
      });
    }
    var mine = Object.keys(state.have);
    return r.needs.filter(function (nd) { return !nd.need.optional; }).map(function (nd) {
      var id = resolveNeedId(nd.need);
      var g = BY_ID[id];
      var amt = String(nd.a || '');
      var name = needLabel(nd);
      if (nd.need.id && id !== nd.need.id && g) {
        var orig = BY_ID[nd.need.id] || g;
        var base = parseAmount(nd.a, orig) || orig.def;
        amt = fmtAmt(g, subAmount(nd.need.id, id, base));
        name = shortName(g);
      }
      return { id: id, name: name, amt: amt,
        have: needStatusWith(nd.need, mine).ok };
    });
  }

  /* 这杯里最"娇气"的那一样，怎么放（分享卡底部那句） */
  function keepHintOf(ids) {
    var mid = '';
    for (var i = 0; i < (ids || []).length; i++) {
      var g = BY_ID[ids[i]];
      if (!g) continue;
      var s = (typeof STORE !== 'undefined' && STORE[g.id]) || STORE_DEFAULT[g.cat];
      if (!s) continue;
      if (s.lv === 'bad') return shortName(g) + '：' + s.text;
      if (!mid && s.lv === 'mid') mid = shortName(g) + '：' + s.text;
    }
    return mid;
  }

  /* 怎么倒：一句话，够用就行（细节去调酒台看） */
  /* 做法说成人话（分享卡也用它） */
  /* 怎么倒。fizzNames 是这杯里带气的材料（汤力水、苏打水、香槟…）——
     它们绝对不能进摇壶：摇壶是密闭的，气一憋就喷，这是新手最容易炸的一步。 */
  /* 参考配方里哪些材料带气。写 shake 不代表参考本错了——长岛冰茶、金菲士、
     法兰西 75 都是"其余材料先摇、气泡最后加"；要改的是我们的说明文字。 */
  function refFizz(r) {
    var out = [];
    (r.needs || []).forEach(function (nd) {
      if (nd.need.optional) return;
      var id = resolveNeedId(nd.need);
      var g = id && BY_ID[id];
      if (g && (g.f.fizz || 0) >= GAS_MIN && out.indexOf(g.name) < 0) out.push(g.name);
    });
    return out;
  }
  /* 本站配比里带气的材料（莫吉托的苏打水就是参考本没写的） */
  function presetFizzNames(p) {
    var out = [];
    (p.items || []).forEach(function (it) {
      var g = BY_ID[it[0]];
      if (g && (g.f.fizz || 0) >= GAS_MIN && out.indexOf(g.name) < 0) out.push(g.name);
    });
    return out;
  }
  /* 调酒台那杯里的气泡材料 */
  function cupFizz() {
    var out = [];
    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (g && amt > 0 && (g.f.fizz || 0) >= GAS_MIN && out.indexOf(g.name) < 0) out.push(g.name);
    });
    return out;
  }
  function howText(m, gl, refMethod, fizzNames) {
    var glass = gl.name;
    /* 只有"冰留在杯里"那种杯型才提加冰；马天尼杯/香槟杯是冰镇后滤进去的 */
    var ice = gl.ice === 'inglass' ? '（杯里先放冰）' : '';
    var bub = (fizzNames && fizzNames.length) ? fizzNames.join('、') : '';
    var last = bub ? '，最后把' + bub + '加满' : '';
    if (refMethod === 'blended' || refMethod === 'blend') return '连冰一起打成冰沙，倒进' + glass;
    /* 捣压（莫吉托、凯匹林纳这一类）不能写成"直接倒进搅两下"——那样薄荷出不来味 */
    if (refMethod === 'smash') return '青柠和糖先在' + glass + '里捣两下出汁，再加冰、倒酒，搅两下';
    if (m === 'shake') return '材料' + (bub ? '（' + bub + '除外，别进摇壶）' : '')
      + '加冰摇 15 秒，滤进' + glass + ice + last;
    if (m === 'stir') return '材料' + (bub ? '（' + bub + '除外）' : '')
      + '加冰搅 20 秒，滤进' + glass + ice + last;
    return '材料直接倒进' + glass + '搅两下' + ice + last;
  }
  function tonightHow(r) {
    var d = presetDiffOf(r);
    var m = d ? (PRESET_METHOD[d.pre.name] || r.method) : r.method;
    var gl = glassOf(d ? d.pre.glass : glassFromRef(r));
    var fizz = d ? presetFizzNames(d.pre) : refFizz(r);
    return howText(methodFromRef(m), gl, m, fizz);
  }

  function tonightCard(i) {
    var r = REF_RECIPES[i];
    var nm = recipeName(r);
    var ph = photoFor(i);
    var items = tonightItems(r);
    var need = items.filter(function (x) { return !x.have; });
    var line = items.map(function (x) {
      return '<span class="' + (x.have ? 'ti-have' : '') + '">' + esc(x.name)
        + ' ' + esc(x.amt) + (x.have ? ' ✓' : '') + '</span>';
    }).join(' · ');
    var miss = need.length
      ? '要买：' + need.map(function (x) { return esc(x.name); }).join('、')
      : '材料你都有 ✓';
    /* 什么都没勾的时候，"要买什么"那行已经把东西列全了，不用再重复一遍 */
    var missLine = items.some(function (x) { return x.have; })
      ? '<p class="tc-miss">' + miss + '</p>' : '';
    return '<article class="tcard">'
      + (ph ? '<div class="tc-photo"><img src="' + esc(ph.thumb) + '" alt="'
        + esc(nm + ' AI 示意图') + '" loading="lazy" decoding="async">'
        + '<i class="tc-ai" title="AI 示意图">AI</i></div>' : '')
      + '<div class="tc-head"><b>' + esc(nm) + '</b><i>' + esc(r.en || '') + '</i>'
        + '<span class="tc-star' + (isFav(nm) ? ' on' : '') + '" data-fav="' + i + '" role="button" tabindex="0"'
        + ' title="' + (isFav(nm) ? '取消收藏' : '收藏') + '">' + (isFav(nm) ? '★' : '☆') + '</span></div>'
      + (PICK_LINE[nm] ? '<p class="hint pickline">' + esc(PICK_LINE[nm]) + '</p>' : '')
      + '<p class="tc-line"><b>要买什么</b>：' + line + '</p>'
      + '<p class="tc-line"><b>怎么倒</b>：' + esc(tonightHow(r)) + '</p>'
      + missLine
      + '<div class="tc-acts"><button type="button" class="ghost on" data-tonight-go="' + i
        + '">拿去细调</button></div>'
      + '</article>';
  }

  function renderTonight() {
    var row = document.getElementById('moodRow');
    if (!row) return;
    row.innerHTML = MOODS.map(function (m) {
      return '<button type="button" class="moodbtn' + (m.id === tonightMood ? ' on' : '')
        + '" data-mood="' + m.id + '">' + m.label + '</button>';
    }).join('');
    var out = document.getElementById('tonightOut');
    if (!out) return;
    var m = moodById(tonightMood);
    if (!m) {
      out.innerHTML = '<p class="hint">上面点一个，下面出三杯。</p>';
      return;
    }
    var picks = tonightPicks(m);
    tonightCurrent = picks;
    if (!picks.length) {
      out.innerHTML = '<p class="hint">这一档暂时没挑出合适的，换个心情试试。</p>';
      return;
    }
    out.innerHTML = '<div class="tcards">' + picks.map(tonightCard).join('') + '</div>'
      + '<div class="tonightfoot"><button type="button" class="ghost" data-tonight-again="1">换一批</button>'
      + '<span class="hint">这三杯是今天这一档的抽签结果，明天自动换；不满意就再抽一次。</span></div>';
  }

  (function () {
    var btn = document.getElementById('navBtn');
    if (btn) btn.addEventListener('click', function () {
      /* 手机上抽屉开合；桌面上把收起的侧栏放出来 */
      if (mobileNav()) {
        document.body.classList.toggle('navopen');
      } else {
        var shell = document.querySelector('.shell');
        if (shell) shell.classList.toggle('folded');
      }
      syncNavButton();
    });
    var back = document.getElementById('navBack');
    if (back) back.addEventListener('click', closeNav);
    if (window.matchMedia) {
      var narrow = window.matchMedia('(max-width: 979px)');
      if (narrow.addEventListener) narrow.addEventListener('change', closeNav);
      else if (narrow.addListener) narrow.addListener(closeNav);
    }
    /* 打开时恢复上次那一页（存不了就默认"调酒台"） */
    var saved = 'bar';
    try { saved = localStorage.getItem(PAGE_KEY) || 'bar'; } catch (e) {}
    setPage(saved, false);
  })();

  /* ---------------------------------------------------------
     主题：深色 / 浅色

     只做一件事——在 <html> 上挂 data-theme="light"，
     颜色全在 CSS 变量里（见 app.css 的两套值）。
     选择存在本地，下次打开还是它。
     --------------------------------------------------------- */
  var THEME_KEY = 'barmix.theme';
  function currentTheme() {
    var root = document.documentElement;
    return root && root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }
  function applyTheme(t, save) {
    var root = document.documentElement;
    if (root) {
      if (t === 'light') root.setAttribute('data-theme', 'light');
      else root.removeAttribute('data-theme');
    }
    var btn = document.getElementById('themeBtn');
    if (btn) {
      /* 按钮上写的是"点了会变成什么" */
      btn.textContent = t === 'light' ? '深色' : '浅色';
      btn.setAttribute('aria-pressed', t === 'light' ? 'true' : 'false');
    }
    var meta = document.querySelector ? document.querySelector('meta[name="theme-color"]') : null;
    if (meta) meta.setAttribute('content', t === 'light' ? '#f3f2f0' : '#121315');
    if (save) {
      try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* 无痕模式存不了，不影响用 */ }
    }
  }

  (function () {
    var btn = document.getElementById('themeBtn');
    applyTheme(currentTheme(), false);
    if (btn) btn.addEventListener('click', function () {
      applyTheme(currentTheme() === 'light' ? 'dark' : 'light', true);
    });
  })();

  /* 酒单：搜索框、清空、翻更多、保存这杯 */
  (function () {
    var box = document.getElementById('menuSearch');
    if (box) box.addEventListener('input', function () { menuQuery = this.value; menuShow = MENU_PAGE; renderMenuList(); });
    var clr = document.getElementById('menuClear');
    if (clr) clr.addEventListener('click', function () {
      menuQuery = ''; menuShow = MENU_PAGE;
      var b = document.getElementById('menuSearch');
      if (b) b.value = '';
      renderMenuList();
    });
    var more = document.getElementById('menuMore');
    if (more) more.addEventListener('click', function () { menuShow += MENU_PAGE; renderMenuList(); });
    var save = document.getElementById('saveBtn');
    if (save) save.addEventListener('click', saveCurrent);
  })();

  /* 保存这杯：页内小弹窗 */
  (function () {
    var confirmBtn = document.getElementById('saveConfirm');
    if (confirmBtn) confirmBtn.addEventListener('click', confirmSave);
    var nameInput = document.getElementById('saveName');
    if (nameInput) nameInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); confirmSave(); }
      if (e.key === 'Escape') { e.preventDefault(); closeSaveDialog(); }
    });
    var saveWrap = document.getElementById('saveWrap');
    if (saveWrap) saveWrap.addEventListener('click', function (e) {
      if (e.target === saveWrap) closeSaveDialog();   /* 点黑幕关掉 */
    });
  })();

  /* ③ 材料库：搜索框 + 清空 */
  (function () {
    var box = document.getElementById('libSearch');
    if (box) box.addEventListener('input', function () { libQuery = this.value; renderLib(); });
    var clr = document.getElementById('libClear');
    if (clr) clr.addEventListener('click', function () {
      libQuery = '';
      var b = document.getElementById('libSearch');
      if (b) b.value = '';
      renderLib();
    });
  })();

  document.getElementById('riskyBtn').addEventListener('click', function () {
    state.hideRisky = !state.hideRisky;
    this.setAttribute('aria-pressed', state.hideRisky ? 'true' : 'false');
    this.textContent = state.hideRisky ? '显示全部材料' : '隐藏高风险';
    this.classList.toggle('on', state.hideRisky);
    renderLib();
  });

  document.getElementById('swapBtn').addEventListener('click', function () {
    state.swapOpen = !state.swapOpen;
    renderSwap();
  });

  /* 分享卡：调酒台那杯、弹层关闭、点黑幕关闭、Esc 关闭 */
  var shareCupBtn = document.getElementById('shareCupBtn');
  if (shareCupBtn) shareCupBtn.addEventListener('click', function () {
    var spec = shareSpecFromCup();
    if (!spec) {
      if (typeof alert === 'function') alert('杯子是空的。先放点东西进去，再来做分享卡。');
      return;
    }
    openShareCard(spec);
  });
  var shareWrap = document.getElementById('shareWrap');
  if (shareWrap) shareWrap.addEventListener('click', function (e) {
    if (e.target === shareWrap) closeShareCard();      /* 点黑幕关掉 */
  });

  /* 配方码：点一下就复制好；收到码的人粘进来就能装杯 */
  var codeBtn = document.getElementById('codeBtn');
  if (codeBtn) codeBtn.addEventListener('click', function () { openCodeBox(); });
  var codeWrap = document.getElementById('codeWrap');
  if (codeWrap) codeWrap.addEventListener('click', function (e) {
    if (e.target === codeWrap) closeCodeBox();         /* 点黑幕关掉 */
  });
  var codeCopy = document.getElementById('codeCopy');
  if (codeCopy) codeCopy.addEventListener('click', function () {
    var out = document.getElementById('codeOut');
    var msg = document.getElementById('codeMsg');
    if (out && out.value && msg) msg.textContent = copyText(out.value)
      ? '已复制 ✓' : '没能自动复制——长按上面那串字手动复制。';
  });
  var codeLink = document.getElementById('codeLink');
  if (codeLink) codeLink.addEventListener('click', function () {
    var out = document.getElementById('codeOut');
    var msg = document.getElementById('codeMsg');
    if (!out || !out.value) {
      if (msg) msg.textContent = '杯子是空的，先装一杯再复制链接。';
      return;
    }
    var link = shareLinkOf(out.value);
    if (msg) msg.textContent = copyText(link)
      ? '链接已复制 ✓　发这个，对方点开就是这一杯。'
      : '没能自动复制——长按这里手动复制：' + link;
  });
  function loadFromCodeInput() {
    var inBox = document.getElementById('codeIn');
    var msg = document.getElementById('codeMsg');
    if (!inBox) return;
    var p = applyRecipeCode(inBox.value);
    if (!p.ok) { if (msg) msg.textContent = '❌ ' + p.why; return; }
    if (p.missing && p.missing.length) {
      if (msg) msg.textContent = '装进杯子了 ✓　有 ' + p.missing.length + ' 样本库没有，已经跳过。';
      return;
    }
    closeCodeBox();
  }
  var codeLoad = document.getElementById('codeLoad');
  if (codeLoad) codeLoad.addEventListener('click', loadFromCodeInput);
  var codeIn = document.getElementById('codeIn');
  if (codeIn) codeIn.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); loadFromCodeInput(); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (document.body.classList.contains('navopen')) {
        closeNav();
        document.getElementById('navBtn').focus();
        return;
      }
      closeShareCard(); closeCodeBox(); closeSaveDialog();
      var menu = document.getElementById('cupMenu');
      if (menu.open) {
        menu.open = false;
        var summary = menu.querySelector('summary');
        if (summary) summary.focus();
      }
    }
    /* 收藏星标是 span[role=button]：键盘 Enter / Space 也要能切换 */
    if (e.key === 'Enter' || e.key === ' ') {
      var fav = e.target && e.target.closest ? e.target.closest('[data-fav]') : null;
      if (fav) {
        e.preventDefault();
        var fr = REF_RECIPES[+fav.dataset.fav];
        if (fr) toggleFav(recipeName(fr));
      }
    }
  });

  /* ---------------------------------------------------------
     配方码：一串文字带走一整杯

     BM1-<杯子>-<冰量>-<做法>-<材料>.<量>-<材料>.<量>…
     例：BM1-icecup-full-shake-tanqueray.45-tonic.150-lime.10

     只带"这杯是什么"：材料、分量、杯型、冰量、做法。
     口味、评分方案、材料温度、酒精度都不带——那是你自己的设置，和你瓶子上印的数。
     材料名（id）里只有小写字母、数字和下划线，所以用「.」隔开 id 和用量、
     用「-」隔开每一样材料，整串都是网址里能直接用的字符，粘到哪都不会坏。
     --------------------------------------------------------- */
  var CODE_VER = 'BM1';
  /* 先取出聊天或链接里的整个候选码，再校验各段。保留 /、+ 等字符以便拒绝坏用量。 */
  var CODE_RE = /BM1-(?:[^\s&?#<>"'()[\]{},:;!，。！？、；：“”‘’（）【】《》「」『』]|,(?=\d))*/;

  function makeRecipeCode() {
    var items = [];
    state.cup.forEach(function (amt, id) {
      if (BY_ID[id] && amt > 0) items.push([id, amt]);
    });
    return buildRecipeCode(items, state.glass, state.iceLevel, state.method);
  }
  function buildRecipeCode(items, glass, ice, method) {
    var parts = [];
    (items || []).forEach(function (it) {
      var id = it[0], amt = it[1];
      if (!BY_ID[id] || !(amt > 0)) return;
      parts.push(id + '.' + (Math.round(amt * 100) / 100));
    });
    if (!parts.length) return '';
    return [CODE_VER, glass, ice, method].concat(parts).join('-');
  }
  /* 酒单里的一杯 → 配方码：分享卡二维码用它，扫码直接打开同一杯。
     有本站配比就用本站配比的量；没有就按参考本换算。 */
  function recipeCodeFromRef(i) {
    return withDefaultBottles(function () {
      var r = REF_RECIPES[i];
      if (!r) return '';
      var d = presetDiffOf(r);
      var items = [], glass, ice, method;
      if (d) {
        items = d.pre.items.slice();
        glass = d.pre.glass || 'icecup';
        ice = glassOf(glass).ice === 'inglass' ? 'full' : 'none';
        method = PRESET_METHOD[d.pre.name] || methodFromRef(r.method);
      } else {
        r.needs.forEach(function (nd) {
          var id = resolveNeedId(nd.need);
          if (!id || !BY_ID[id]) return;
          var g = BY_ID[id];
          items.push([id, parseAmount(nd.a, g) || g.def]);
        });
        glass = glassFromRef(r);
        ice = glassOf(glass).ice === 'inglass' ? (/无冰/.test(r.ice || '') ? 'none' : 'full') : 'none';
        method = methodFromRef(r.method);
      }
      return buildRecipeCode(items, glass, ice, method);
    });
  }
  /* 能手点开的链接：线上地址 + ?r=配方码。打不开线上的人，粘配方码也一样。 */
  function shareLinkOf(code) {
    if (!code) return SHARE_URL;
    return SHARE_URL + (SHARE_URL.indexOf('?') >= 0 ? '&' : '?') + 'r=' + encodeURIComponent(code);
  }

  /* 不认识的杯子/冰量/做法一律拒绝——宁可报错，也不要装出一杯似是而非的酒。
     材料不认识就跳过，但会在 missing 里报出来，让用户知道少了什么。 */
  function parseRecipeCode(txt, exact) {
    var input = String(txt || '').trim();
    var m = exact ? /^BM1-\S*$/.exec(input) : input.match(CODE_RE);
    if (!m) return { ok: false, why: '这看着不是配方码' };
    var f = m[0].split('-');
    if (f.length < 5) return { ok: false, why: '配方码不完整' };
    var glass = f[1], ice = f[2], method = f[3];
    if (!GLASSES.some(function (g) { return g.id === glass; }))
      return { ok: false, why: '杯子认不出来：' + glass };
    if (!ICE_LEVELS.some(function (x) { return x.id === ice; }))
      return { ok: false, why: '冰量认不出来：' + ice };
    if (!METHODS.some(function (x) { return x.id === method; }))
      return { ok: false, why: '做法认不出来：' + method };
    var cup = [], missing = [];
    for (var i = 4; i < f.length; i++) {
      var dot = f[i].indexOf('.');
      var id = f[i].slice(0, dot), amountText = f[i].slice(dot + 1);
      if (dot <= 0 || !/^[A-Za-z0-9_]+$/.test(id)) return { ok: false, why: '材料写坏了：' + f[i] };
      var amt = Number(amountText);
      if (!/^\d+(?:\.\d+)?$/.test(amountText) || !(amt > 0 && amt <= 2000))
        return { ok: false, why: '用量不像话：' + f[i] };
      if (!Object.prototype.hasOwnProperty.call(BY_ID, id)) { missing.push(id); continue; }
      cup.push([id, amt]);
    }
    if (!cup.length) return { ok: false, why: '这个码里没有本库认识的材料' };
    return { ok: true, cup: cup, glass: glass, ice: ice, method: method, missing: missing };
  }

  /* 装进杯子：整杯替换，并把页面切到调酒台 */
  function applyRecipeCode(txt, exact) {
    var p = parseRecipeCode(txt, exact);
    if (!p.ok) return p;
    beginCupReplacement();
    p.cup.forEach(function (it) { state.cup.set(it[0], it[1]); });
    state.glass = p.glass;
    state.iceLevel = p.ice;
    state.method = p.method;
    renderAll();
    setPage('bar', true);
    return p;
  }

  /* 复制：先试剪贴板 API；本地双击打开（file://）常常不给用，退回老办法 */
  function copyText(t) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t);
        return true;
      }
    } catch (e) { /* 继续试下一种 */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = t;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = !!(document.execCommand && document.execCommand('copy'));
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* 配方码弹层：上面是这杯的码，下面是粘贴别人的码 */
  function closeCodeBox() {
    var w = document.getElementById('codeWrap');
    if (w) w.hidden = true;
  }
  function openCodeBox() {
    var wrap = document.getElementById('codeWrap');
    if (!wrap) return;
    var out = document.getElementById('codeOut');
    var inBox = document.getElementById('codeIn');
    var msg = document.getElementById('codeMsg');
    var code = makeRecipeCode();
    wrap.hidden = false;
    if (msg) msg.textContent = '';
    if (inBox) inBox.value = '';
    if (out) out.value = code;
    if (code) {
      /* 点一下按钮就把码复制好——这一步是用户要的"点一下就发得出去" */
      var ok = copyText(code);
      if (msg) msg.textContent = ok
        ? '已复制 ✓　发给朋友，他打开这一页、把码粘到下面那格就能装出同一杯。'
        : '没能自动复制——长按上面这串字手动复制。';
    } else {
      if (msg) msg.textContent = '杯子是空的。把朋友的配方码粘到下面，就能装出他那一杯。';
      if (inBox && inBox.focus) inBox.focus();
    }
  }

  /* ---------------------------------------------------------
     启动
     --------------------------------------------------------- */
  /* 不预置任何基酒——谁来用都从自己手上的那瓶开始 */
  loadHave();       /* 上次勾的"手边有什么"还在 */
  loadSrcOpen();    /* 上次是展开还是收起两张来源卡片 */
  /* toggle 事件不冒泡，所以在捕获阶段听；记的是一张卡片的开合，不是某一杯 */
  document.addEventListener('toggle', function (e) {
    var t = e.target;
    if (!t || !t.dataset || !t.dataset.src) return;
    state.srcOpen[t.dataset.src] = !!t.open;
    saveSrcOpen();
  }, true);
  renderAll();
  watchResultFit();
  watchPantryEntrance();

  /* 带 ?r=配方码 或 #r=配方码 打开，就直接把这杯装好（分享卡上的二维码扫出来就是它）。
     本地双击打开时没有 location，这几句自然跳过。 */
  (function () {
    if (typeof location === 'undefined') return;
    var m = String(location.search || '').match(/[?&]r=([^&]+)/)
      || String(location.hash || '').match(/[#&]r=([^&]+)/);
    if (!m) return;
    var code = m[1];
    try { code = decodeURIComponent(code); } catch (e) { /* 已经解码过就算了 */ }
    applyRecipeCode(code, true);
  })();

  /* 调试 / 二次开发用：在浏览器控制台可以访问 window.BarMix */

  /* =========================================================
     分享卡：把一杯酒画成一张竖版图片（1080×1440，3:4）

     手机上是长按图片保存，电脑上是下载。全程离线，用 canvas 现画，
     没有外部依赖、也不上传任何东西。
     ========================================================= */
  var SHARE_W = 1080, SHARE_H = 1440;
  var SHARE_FONT = '"Segoe UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif';
  var SHARE_URL = 'https://saobo-shu.github.io/bar-mix/';
  var SHARE_C = {
    bg: '#12100f', panel: '#1c1817', line: 'rgba(255,255,255,.12)',
    text: '#f3ebe3', muted: '#a3978c', amber: '#e0a35c', prose: '#ddd3c9'
  };

  /* 按宽度把一句话拆成多行（中文没有空格，只能量一个字一个字加） */
  function wrapCanvas(g, text, maxW) {
    var out = [], cur = '';
    var s = String(text || '');
    for (var i = 0; i < s.length; i++) {
      var t = cur + s[i];
      if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = s[i]; }
      else cur = t;
    }
    if (cur) out.push(cur);
    /* 末尾只剩一个标点就别单独占一行 */
    if (out.length > 1 && /^[。，、！？；：,.!?;:]+$/.test(out[out.length - 1])) {
      out[out.length - 2] += out.pop();
    }
    return out;
  }
  /* 太长的名字就截断，别让它顶着边 */
  function clipCanvas(g, text, maxW) {
    var s = String(text || '');
    if (g.measureText(s).width <= maxW) return s;
    while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  /* 二维码：内容就是网址，扫一下直接进站。
     用内嵌的 qrcode-generator（MIT）现画——不是去调在线接口，
     这样别人把「调酒台.html」存到手机里、断网打开，卡片照样能出二维码。 */
  function qrMatrixOf(text) {
    if (typeof qrcode !== 'function') return null;
    var qr;
    try {
      qr = qrcode(0, 'M');       /* 0 = 让库自己挑版本，M = 中等纠错 */
      qr.addData(text);
      qr.make();
    } catch (e) { return null; }
    var n = qr.getModuleCount(), dark = 0;
    var rows = [];
    for (var r = 0; r < n; r++) {
      var line = [];
      for (var c = 0; c < n; c++) {
        var d = qr.isDark(r, c) ? 1 : 0;
        dark += d;
        line.push(d);
      }
      rows.push(line);
    }
    return { count: n, rows: rows, ratio: dark / (n * n) };
  }
  function drawShareQr(g, x, y, size, text) {
    var m = qrMatrixOf(text);
    if (!m) return false;
    /* 深色卡上必须垫白底 + 白边，不然扫不出来 */
    var quiet = Math.round(size * 0.07);
    g.fillStyle = '#ffffff';
    g.fillRect(x, y, size, size);
    var inner = size - quiet * 2;
    var cell = inner / m.count;
    g.fillStyle = '#12100f';
    for (var r = 0; r < m.count; r++) {
      for (var c = 0; c < m.count; c++) {
        if (!m.rows[r][c]) continue;
        g.fillRect(x + quiet + c * cell, y + quiet + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
    return true;
  }

  /* 风味八维画在 canvas 上（跟页面里那张用同一套归一化） */
  function drawShareRadar(g, cx, cy, R, vals) {
    var n = 8, i, a;
    g.lineWidth = 2;
    for (var ring = 1; ring <= 4; ring++) {
      g.beginPath();
      for (i = 0; i < n; i++) {
        a = -Math.PI / 2 + i * 2 * Math.PI / n;
        var rr = R * ring / 4;
        var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.closePath();
      g.strokeStyle = 'rgba(255,255,255,.10)';
      g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,.10)';
    for (i = 0; i < n; i++) {
      a = -Math.PI / 2 + i * 2 * Math.PI / n;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      g.stroke();
      /* 轴标签 */
      var lx = cx + Math.cos(a) * (R + 36), ly = cy + Math.sin(a) * (R + 36);
      var cosv = Math.cos(a);
      g.fillStyle = SHARE_C.muted;
      g.font = '400 24px ' + SHARE_FONT;
      g.textAlign = Math.abs(cosv) < 0.25 ? 'center' : (cosv > 0 ? 'left' : 'right');
      g.textBaseline = 'middle';
      g.fillText(DIMS[i].name, lx, ly);
    }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    /* 形状 */
    g.beginPath();
    for (i = 0; i < n; i++) {
      a = -Math.PI / 2 + i * 2 * Math.PI / n;
      var rad = R * clamp(vals[i] || 0, 0.03, 1);
      var px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.closePath();
    g.fillStyle = 'rgba(224,163,92,.30)';
    g.fill();
    g.strokeStyle = SHARE_C.amber;
    g.lineWidth = 3;
    g.stroke();
    for (i = 0; i < n; i++) {
      a = -Math.PI / 2 + i * 2 * Math.PI / n;
      var r2 = R * clamp(vals[i] || 0, 0.03, 1);
      g.beginPath();
      g.arc(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, 5, 0, Math.PI * 2);
      g.fillStyle = SHARE_C.amber;
      g.fill();
    }
  }

  function drawShareCard(cv, s) {
    if (!cv || !cv.getContext) return false;
    cv.width = SHARE_W; cv.height = SHARE_H;
    var g = cv.getContext('2d');
    if (!g) return false;
    var pad = 76;
    g.fillStyle = SHARE_C.bg; g.fillRect(0, 0, SHARE_W, SHARE_H);
    g.fillStyle = SHARE_C.amber; g.fillRect(0, 0, SHARE_W, 12);

    var y = 160;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = SHARE_C.text;
    g.font = '700 74px ' + SHARE_FONT;
    g.fillText(clipCanvas(g, s.name, SHARE_W - pad * 2), pad, y);
    if (s.en) {
      y += 52;
      g.fillStyle = SHARE_C.muted; g.font = '400 32px ' + SHARE_FONT;
      g.fillText(clipCanvas(g, s.en, SHARE_W - pad * 2), pad, y);
    }
    if (s.line) {
      g.font = '400 36px ' + SHARE_FONT;
      var lines = wrapCanvas(g, s.line, SHARE_W - pad * 2).slice(0, 2);
      g.fillStyle = SHARE_C.amber;
      lines.forEach(function (ln, i) { g.fillText(ln, pad, y + 62 + i * 48); });
      y += 62 + (lines.length - 1) * 48;
    }
    y += 52;
    g.strokeStyle = SHARE_C.line; g.lineWidth = 2;
    g.beginPath(); g.moveTo(pad, y); g.lineTo(SHARE_W - pad, y); g.stroke();

    /* 左栏：材料表（右栏留给风味图，两边留出足够间隔，别让轴标签压到用量上） */
    var leftW = 444;
    var ly = y + 66;
    g.fillStyle = SHARE_C.muted; g.font = '400 28px ' + SHARE_FONT;
    g.fillText('材料', pad, ly);
    ly += 56;
    var items = (s.items || []).slice(0, 12);
    items.forEach(function (it) {
      g.fillStyle = it.have ? SHARE_C.amber : SHARE_C.text;
      g.font = '400 38px ' + SHARE_FONT;
      g.fillText(clipCanvas(g, it.name, leftW - 150), pad, ly);
      g.fillStyle = SHARE_C.amber;
      g.textAlign = 'right';
      g.fillText(String(it.amt || ''), pad + leftW, ly);
      g.textAlign = 'left';
      ly += 54;
    });
    if ((s.items || []).length > items.length) {
      g.fillStyle = SHARE_C.muted; g.font = '400 28px ' + SHARE_FONT;
      g.fillText('…还有 ' + ((s.items || []).length - items.length) + ' 样', pad, ly + 10);
    }

    /* 右栏：风味图 + 杯型/度数 */
    var rcx = 780, rcy = y + 250;
    drawShareRadar(g, rcx, rcy, 130, s.dims || []);
    g.fillStyle = SHARE_C.muted; g.font = '400 30px ' + SHARE_FONT;
    g.textAlign = 'center';
    g.fillText(s.glass || '', rcx, rcy + 232);
    g.fillText('预估 ' + Math.round(s.abv || 0) + '% vol', rcx, rcy + 274);
    g.textAlign = 'left';

    /* 做法：整宽放在两栏下面 */
    var hy = Math.max(ly + 54, rcy + 316);
    g.fillStyle = SHARE_C.muted; g.font = '400 28px ' + SHARE_FONT;
    g.fillText('怎么做', pad, hy);
    g.fillStyle = SHARE_C.prose; g.font = '400 36px ' + SHARE_FONT;
    var howLines = wrapCanvas(g, s.how || '', SHARE_W - pad * 2).slice(0, 3);
    howLines.forEach(function (ln, i) { g.fillText(ln, pad, hy + 52 + i * 46); });
    var afterHow = hy + 52 + (howLines.length - 1) * 46;

    /* 底部区块（站名 + 二维码）的位置先算出来，小提示别压到它 */
    var footY = SHARE_H - 300;
    /* 小提示：这杯的备注 + 最容易坏的那样材料怎么放（都是页面上本来就有的内容） */
    var ty = Math.max(afterHow + 96, rcy + 366);
    if (ty < footY - 130) {
      g.fillStyle = SHARE_C.muted; g.font = '400 28px ' + SHARE_FONT;
      g.fillText('小提示', pad, ty);
      var ty2 = ty + 50;
      if (s.note) {
        g.fillStyle = SHARE_C.prose; g.font = '400 34px ' + SHARE_FONT;
        wrapCanvas(g, s.note, SHARE_W - pad * 2).slice(0, 3).forEach(function (ln, i) {
          g.fillText(ln, pad, ty2 + i * 44);
        });
        ty2 += 44 * Math.min(3, wrapCanvas(g, s.note, SHARE_W - pad * 2).length);
      }
      if (s.keep) {
        g.fillStyle = SHARE_C.amber; g.font = '400 32px ' + SHARE_FONT;
        wrapCanvas(g, s.keep, SHARE_W - pad * 2).slice(0, 2).forEach(function (ln, i) {
          g.fillText(ln, pad, ty2 + 16 + i * 42);
        });
      }
    }

    /* 底部：站名 + 网址 + 二维码（扫码直接跳转，不用手输） */
    g.strokeStyle = SHARE_C.line; g.lineWidth = 2;
    g.beginPath(); g.moveTo(pad, footY); g.lineTo(SHARE_W - pad, footY); g.stroke();
    var qrSize = 196;
    var qrText = s.code ? shareLinkOf(s.code) : SHARE_URL;
    drawShareQr(g, SHARE_W - pad - qrSize, footY + 42, qrSize, qrText);
    g.fillStyle = SHARE_C.amber; g.font = '700 38px ' + SHARE_FONT;
    g.fillText('调酒台', pad, footY + 96);
    g.fillStyle = SHARE_C.prose; g.font = '400 30px ' + SHARE_FONT;
    g.fillText(s.code ? '扫码打开这一杯' : '扫码打开，自己也能调一杯', pad, footY + 152);
    g.fillStyle = SHARE_C.muted; g.font = '400 26px ' + SHARE_FONT;
    g.fillText('saobo-shu.github.io/bar-mix', pad, footY + 202);
    return true;
  }

  var lastShareSpec = null;
  function openShareCard(spec) {
    var wrap = document.getElementById('shareWrap');
    var img = document.getElementById('shareImg');
    if (!wrap || !img || !spec) return false;
    var cv = document.createElement ? document.createElement('canvas') : null;
    if (!drawShareCard(cv, spec)) {
      /* 环境不支持 canvas（比如某些老浏览器）：别装作成功了 */
      if (typeof alert === 'function') alert('这个浏览器不支持生成图片，换一个浏览器再试。');
      return false;
    }
    lastShareSpec = spec;
    var url = cv.toDataURL('image/png');
    img.src = url;
    var dl = document.getElementById('shareDl');
    if (dl) {
      dl.setAttribute('href', url);
      dl.setAttribute('download', '调酒台-' + String(spec.name || '这一杯').replace(/[\\/:*?"<>|]/g, '') + '.png');
    }
    wrap.hidden = false;
    return true;
  }
  function closeShareCard() {
    var wrap = document.getElementById('shareWrap');
    if (wrap) wrap.hidden = true;
  }

  /* 从「酒单」的一杯里取出分享卡要用的东西 */
  function shareSpecFromRef(i) {
    var r = REF_RECIPES[i];
    if (!r) return null;
    var d = presetDiffOf(r);
    var pre = d ? d.pre : null;
    var nm = recipeName(r);
    var its = tonightItems(r);
    /* 有本站配比就用本站配比的 ABV / 雷达；不能拿参考本的数去套——
       莫吉托页面 15%，分享卡却写 24%，是用户一眼能看出的自相矛盾。 */
    var stat = pre ? presetStat(pre) : refStat(i);
    return {
      name: nm,
      en: r.en || '',
      line: PICK_LINE[nm] || '',
      items: its,
      how: tonightHow(r),
      note: (pre && pre.tip) || r.note || '',
      keep: keepHintOf(its.map(function (x) { return x.id; })),
      glass: glassOf(pre ? pre.glass : glassFromRef(r)).name,
      abv: stat.abv,
      dims: DIMS.map(function (x) { return clamp(stat.dims[x.k] / x.ref, 0, 1); }),
      code: recipeCodeFromRef(i)
    };
  }

  /* 从「调酒台」杯子里那一杯取（自己的特调也能做成卡） */
  /* 杯子里这杯的一句话定位：预设名和酒单里的名字不一定一样（生锈钉 ↔ 锈钉），反查一下 */
  function pickLineForCup() {
    var nm = state.recipeName;
    if (!nm) return '';
    if (PICK_LINE[nm]) return PICK_LINE[nm];
    for (var i = 0; i < REF_RECIPES.length; i++) {
      var rn = recipeName(REF_RECIPES[i]);
      if (REF_PRESET_MAP[rn] === nm) return PICK_LINE[rn] || '';
    }
    return '';
  }

  function shareSpecFromCup() {
    var a = analyze();
    var items = [];
    state.cup.forEach(function (amt, id) {
      var g = BY_ID[id];
      if (!g) return;
      items.push({ id: id, name: shortName(g), amt: fmtAmt(g, amt), have: false });
    });
    if (!items.length) return null;
    return {
      name: state.recipeName || '我的特调',
      en: state.recipeSub || '',
      /* 定位只认"推荐款那句"；提示（recipeTip）放到下面的"小提示"，别重复两遍 */
      line: pickLineForCup(),
      items: items,
      how: howText(state.method, glassOf(state.glass), '', cupFizz()),
      note: state.recipeTip || '',
      keep: keepHintOf(items.map(function (x) { return x.id; })),
      glass: glassOf(state.glass).name,
      abv: a.abv,
      dims: DIMS.map(function (x) { return clamp(a.fd[x.k] / x.ref, 0, 1); }),
      code: makeRecipeCode()
    };
  }

  window.BarMix = {
    state: state, analyze: analyze, advise: advise, BY_ID: BY_ID,
    dims: DIMS,                       /* 风味图的八个维度（调试/自检用） */
    familyOf: familyOf,               /* 家族判断：给自检和调试用 */
    FAMILY_LABEL: FAMILY_LABEL,
    chem: { BRIX: BRIX, TA: TA },     /* 糖度 / 可滴定酸数据表：给自检用 */
    /* 「今晚喝什么」：给自检和调试用 */
    tonight: {
      moods: MOODS,
      pool: function (id) { var m = moodById(id); return m ? tonightPool(m) : []; },
      picks: function (id) { var m = moodById(id); return m ? tonightPicks(m) : []; },
      /* 自检用：塞一个指定的种子/日期，看换一天、换一批会不会变 */
      picksWith: function (id, seed) { var m = moodById(id); return m ? tonightPicksWith(m, seed) : []; },
      picksOnDate: function (id, dateStr) {
        var m = moodById(id);
        return m ? tonightPicksWith(m, daySeed(m.id + '#' + tonightNonce, dateStr)) : [];
      },
      nonce: function () { return tonightNonce; },
      render: renderTonight,
      seed: daySeed,
      fresh: isFresh
    },
    /* 分享卡：给自检和调试用 */
    /* 配方码：给自检和调试用 */
    code: {
      make: makeRecipeCode,
      parse: parseRecipeCode,
      load: applyRecipeCode,
      open: openCodeBox,
      copy: copyText
    },
    share: {
      specFromRef: shareSpecFromRef,
      specFromCup: shareSpecFromCup,
      draw: drawShareCard,
      qrMatrix: qrMatrixOf,
      qrText: function () { return SHARE_URL; },
      qrTextFor: function (spec) { return (spec && spec.code) ? shareLinkOf(spec.code) : SHARE_URL; },
      link: shareLinkOf,
      codeFromRef: recipeCodeFromRef,
      open: openShareCard,
      close: closeShareCard,
      last: function () { return lastShareSpec; }
    },
    /* IBA 官方规格：给自检和调试用 */
    iba: {
      all: function () { return (typeof IBA_RECIPES !== 'undefined' && IBA_RECIPES) || []; },
      index: ibaIndex,
      of: ibaOf,
      box: ibaBox,
      alias: IBA_ALIAS,
      dupes: IBA_DUPE_SLUGS,
      tech: ibaTech,
      norm: normEn
    },
    tempIdOf: tempIdOf, tempOf: tempOf,
    hasTemp: hasTemp,
    /* ④ 手边有什么：给自检和调试用 */
    have: {
      recipes: REF_RECIPES,
      reset: function () { state.have = {}; renderHave(); },
      setBaseMode: function (v) { applyBaseMode(v); },
      setBaseOnly: function (v) { applyBaseMode(v ? 'only' : 'priority'); },
      toggle: function (id) {
        if (state.have[id]) delete state.have[id]; else state.have[id] = 1;
        renderHave();
      },
      count: function () { return Object.keys(state.have).length; },
      render: renderHave,
      setCat: function (id) { state.haveCat = id; haveQuery = ''; renderHave(); },
      missing: function (i) {
        return missingOf(REF_RECIPES[i]).map(function (nd) { return nd.n; });
      },
      missingLabel: function (i) { return missingOf(REF_RECIPES[i]).map(needLabel); },
      used: function (i) { return usedOf(REF_RECIPES[i]).length; },
      buy: buySuggest,
      load: function (i) { loadRefRecipe(i, true); },
      parse: parseAmount
    },
    /* ③ 材料库的搜索：给自检和调试用 */
    lib: {
      search: function (q) {
        libQuery = q || '';
        var b = document.getElementById('libSearch');
        if (b) b.value = libQuery;
        renderLib();
      },
      query: function () { return libQuery; }
    },
    /* 主题：给自检和调试用 */
    theme: {
      current: currentTheme,
      set: function (t) { applyTheme(t, true); return currentTheme(); }
    },
    /* 页面切换：给自检和调试用 */
    page: {
      current: currentPage,
      set: function (p) { setPage(p, true); return currentPage(); }
    },
    /* 酒单：给自检和调试用 */
    menu: {
      render: renderMenu,
      /* 自检/调试：清掉酒单统计缓存 */
      resetStats: function () { REF_STAT = {}; PRESET_STAT = {}; FAMILY_COUNTS = null; },
      list: function () { return menuList().length; },
      /* 筛完之后剩哪些配方（自检要逐条核对技法过滤得准不准） */
      listRefs: function () { return menuList().map(function (x) { return x.r; }); },
      setTab: function (t) { menuTab = t; menuShow = MENU_PAGE; renderMenu(); },
      setFam: function (f) { menuFam = f; menuShow = MENU_PAGE; renderMenu(); },
      setTaste: function (t) { menuTaste = t; menuShow = MENU_PAGE; renderMenu(); },
      setStr: function (s) { menuStr = s; menuShow = MENU_PAGE; renderMenu(); },
      setTech: function (t) { menuTech = t; menuShow = MENU_PAGE; renderMenu(); },
      setFamily: function (f) { menuFamily = f; menuShow = MENU_PAGE; renderMenu(); },
      stat: function (i) { return refStat(i); },
      setQuery: function (q) { menuQuery = String(q || ''); menuShow = MENU_PAGE; renderMenu(); },
      alias: function (name) { return (NAME_ALIAS[name] || []).slice(); },
      reset: function () {
        /* 搜索词也要清——之前 reset 不清它，自检里搜过一次之后，后面的用例全被它卡住 */
        menuTab = 'classic'; menuFam = ''; menuTaste = ''; menuStr = ''; menuTech = ''; menuQuery = '';
        menuFamily = '';
        openRecipe = -1; renderMenu();
      },
      open: function (i) { openRecipe = i; renderMenuDetail(); },
      /* 给自检用：看某杯的"跟参考本差在哪"是怎么判的 */
      diff: function (i) { return presetDiffOf(REF_RECIPES[i]); },
      fav: function (name) { return toggleFav(name); },
      favs: function () { return favs.slice(); },
      save: saveCurrent,
      mine: function () { return myRecipes.map(function (m) { return m.name; }); },
      del: function (i) { myRecipes.splice(i, 1); storeSet(MINE_KEY, myRecipes); renderMenu(); }
    },
    scores: function () {
      var a = analyze(), sc = totalScore(a);
      return { balance: +sc.balance.toFixed(1), strength: +sc.strength.toFixed(1),
               structure: +sc.structure.toFixed(1), complexity: +sc.complexity.toFixed(1),
               total: +sc.total.toFixed(1),
               abv: +a.abv.toFixed(1), liquid: Math.round(a.liquid) };
    },
    load: function (items) {
      beginCupReplacement();
      (items || []).forEach(function (it) { state.cup.set(it[0], it[1]); });
      renderCup(); renderResult(); renderLib();
      return this.scores();
    },
    clear: clearCupWithUndo,
    /* 跟界面上点一张经典配方卡片走同一条路：杯型、冰量、做法一起设定。
       自检和审计都该用它，不然测出来的不是用户真正看到的那杯。 */
    preset: function (i) {
      if (!PRESETS[i]) return null;
      presetLoad(i);                 /* 和界面上点卡片走同一条路 */
      return this.scores();
    },
    /* 温度 / 化水这条线的调试点：在控制台就能看到每一步怎么算的 */
    melt: function () {
      var a = analyze();
      return { 杯里的冰: a.iceMass + 'g', 倒入即化: a.meltIce + 'ml',
               全常温会化: a.meltRoom + 'ml', 材料温度: tempMixText(a.tempMix) };
    }
  };
})();
