/* 杯具图版。所有坐标使用同一 100 × 150 画布，杯脚落在 y=137 附近。
   profile 每站给出 [高度, 半宽, 半宽随高度的斜率]，杯壁、裁剪和排纹共用同一条曲线。 */
var Glassware = (function () {
  'use strict';

  const shapes = {
    icecup: {
      profile: [[24,34,-.1],[121,24,-.1],[132,20,-.85]],
      detail: 'M15,24 Q14,20 18,20 H82 Q86,20 85,24 M24,114 Q50,117 76,114',
      bottom: 128, pitch: 7.2, rhythm: 'basket', bend: 1.1,
      ice: [[37,46,20,18],[63,46,20,18],[38,74,19,20],[62,74,19,20],[50,105,23,20]]
    },
    highball: {
      profile: [[20,23,0],[125,23,0],[135,21,-.7]],
      detail: 'M28,128 Q50,130 72,128', bottom: 127, pitch: 7.8, rhythm: 'column', bend: .6,
      ice: [[50,43,23,26],[50,75,22,26],[50,108,23,25]]
    },
    rocks: {
      profile: [[66,37,-.045],[121,34,-.06],[134,29,-.95]],
      detail: 'M17,125 Q50,129 83,125', bottom: 124, pitch: 5.8, rhythm: 'weave', bend: 1,
      ice: [[50,82,29,25],[34,109,24,21],[66,109,24,21]]
    },
    coupe: {
      profile: [[43,43,-.03],[54,40,-.55],[65,28,-1.7],[72,4,-4]],
      stem: 'M50,72 V128', foot: 21,
      bottom: 71, pitch: 6.6, rhythm: 'arc', bend: 3
    },
    martini: {
      profile: [[35,43,-.94],[77,3.5,-.94]],
      stem: 'M50,77 V128', foot: 22,
      bottom: 76, pitch: 7.5, rhythm: 'fan', bend: .65
    },
    flute: {
      profile: [[13,13,.07],[47,15,0],[78,12,-.23],[98,2.5,-.8]],
      stem: 'M50,99 V130', foot: 14,
      bottom: 97, pitch: 6.6, rhythm: 'column', bend: 1.05
    },
    hurricane: {
      profile: [[20,25,-.6],[48,17,0],[76,24,.27],[89,26,0],[105,21,-.72],[117,4,-1.6]],
      stem: 'M50,117 V129', foot: 18,
      bottom: 115, pitch: 6.8, rhythm: 'arc', bend: 2.8,
      ice: [[50,43,20,19],[50,69,22,20],[36.5,94,19,17],[63.5,94,19,17]]
    },
    shot: {
      profile: [[87,19,-.15],[121,14,-.12],[135,12,-.3]],
      detail: 'M36,122 Q50,125 64,122', bottom: 121, pitch: 5.4, rhythm: 'weave', bend: .7
    },
    mug: {
      profile: [[56,30,0],[113,30,0],[127,26,-.65],[133,18,-1.7]],
      handle: 'M80,67 C105,60 102,102 80,108 M80,74 C94,70 93,92 80,100',
      detail: 'M29,129 Q50,132 71,129', bottom: 128, pitch: 7.4, rhythm: 'basket', bend: 2
    }
  };
  const palette = {
    whisky:'#bd8d63', gin:'#b9ae79', rum:'#c28869', vodka:'#b6ad9f', tequila:'#a1af81',
    brandy:'#ba826c', otherbase:'#a59a8d', liqueur:'#c18471', wine:'#b78393', sour:'#d3b66d',
    sweet:'#e3cda0', juice:'#d69a67', mixer:'#b1bcc0', teacoffee:'#b79a76', dairy:'#d9cfc0',
    bitter:'#c47b75', fresh:'#99ae86', garnish:'#a5b684'
  };
  const symbols = {
    whisky:'lozenge', brandy:'lozenge', gin:'dash', vodka:'dash', rum:'ring', tequila:'diamond',
    liqueur:'lozenge', wine:'diamond', sour:'slash', juice:'chevron', mixer:'bar', teacoffee:'dash',
    dairy:'ring', bitter:'slash', fresh:'ring', garnish:'diamond'
  };
  const n = v => Number(v.toFixed(2));
  const pt = (x,y) => n(x) + ',' + n(y);

  function mark(cat,x,y,r) {
    const color = palette[cat] || palette.mixer;
    const symbol = symbols[cat];
    if (symbol === 'ring' || !symbol)
      return '<circle cx="' + n(x) + '" cy="' + n(y) + '" r="' + n(r) + '" '
        + (symbol ? 'fill="none" stroke="' + color + '" stroke-width=".8"' : 'fill="' + color + '"') + '/>';
    if (symbol === 'diamond' || symbol === 'lozenge') {
      const w = r * (symbol === 'diamond' ? 1 : 1.42);
      return '<path fill="' + color + '" d="M' + pt(x-w,y) + ' l' + pt(w,-r*.83)
        + ' ' + pt(w,r*.83) + ' ' + pt(-w,r*.83) + ' Z"/>';
    }
    if (symbol === 'bar')
      return '<rect x="'+n(x-r*.52)+'" y="'+n(y-r)+'" width="'+n(r*1.04)
        +'" height="'+n(r*2)+'" rx="'+n(r*.4)+'" fill="'+color+'"/>';
    if (symbol === 'chevron')
      return '<path d="M'+pt(x-r,y-r*.35)+' L'+pt(x,y+r*.45)+' '+pt(x+r,y-r*.35)
        +'" fill="none" stroke="'+color+'" stroke-linecap="round" stroke-linejoin="round"/>';
    const tilt = symbol === 'slash' ? r*.95 : 0;
    return '<path fill="none" stroke="' + color + '" stroke-width="1.05" stroke-linecap="round" d="M'
      + pt(x-r*1.3,y+tilt) + ' L' + pt(x+r*1.3,y-tilt) + '"/>';
  }

  function wall(profile) {
    let d = 'M' + pt(50+profile[0][1],profile[0][0]);
    function side(a,b,sign) {
      const dy = (b[0]-a[0])/3;
      d += ' C' + pt(50+sign*(a[1]+dy*a[2]),a[0]+dy) + ' '
        + pt(50+sign*(b[1]-dy*b[2]),b[0]-dy) + ' ' + pt(50+sign*b[1],b[0]);
    }
    for (let i=1;i<profile.length;i++) side(profile[i-1],profile[i],1);
    d += ' H' + n(50-profile[profile.length-1][1]);
    for (let i=profile.length-1;i>0;i--) side(profile[i],profile[i-1],-1);
    const [rimY] = profile[0];
    return d + ' Q50,' + n(rimY+1.5) + ' ' + pt(50+profile[0][1],rimY) + ' Z';
  }
  function halfWidth(profile,y) {
    for (let i=1;i<profile.length;i++) {
      const [ay,aw,as] = profile[i-1], [by,bw,bs] = profile[i];
      if (y > by) continue;
      const h = by-ay, t = Math.max(0,(y-ay)/h), u = 1-t;
      return u*u*(1+2*t)*aw + t*t*(3-2*t)*bw + h*t*u*(u*as-t*bs);
    }
    return profile[profile.length-1][1];
  }
  // 积分旋转截面积，让 V 形杯的小半杯酒也能达到合理的液面高度。
  Object.values(shapes).forEach(shape => {
    shape.wall = wall(shape.profile);
    shape.levels = [0];
    for (let y=shape.bottom; y>shape.profile[0][0]+3; y--) {
      shape.levels.push(shape.levels[shape.levels.length-1] + halfWidth(shape.profile,y-.5)**2);
    }
  });
  function surfaceY(shape,ratio) {
    const volumes = shape.levels;
    const target = Math.min(1,Math.max(0,ratio))*volumes[volumes.length-1];
    for (let i=1;i<volumes.length;i++) {
      if (volumes[i]>=target) return shape.bottom-i+1-(target-volumes[i-1])/(volumes[i]-volumes[i-1]);
    }
    return shape.bottom-volumes.length+1;
  }

  function materialRows(shape,items,top,compact) {
    const total = items.reduce((s,it)=>s+it.ml,0);
    const span = shape.bottom-top;
    const accents = compact ? items.slice().sort((a,b)=>b.ml-a.ml).slice(0,2) : items;
    let sum=0, marks='';
    for (const it of items) {
      const band=span*it.ml/total, base=shape.bottom-span*sum/total;
      sum+=it.ml;
      if (band < (compact ? 5 : 1.9) || !accents.includes(it)) continue;
      const step=shape.pitch*1.32, count=compact ? 1 : Math.max(1,Math.round(band/step));
      const gap=band/count;
      for (let row=0;row<count;row++) {
        const y=base-(row+.5)*gap;
        const width=halfWidth(shape.profile,y)-3;
        const radius=compact ? Math.min(3.9,gap*.38) : Math.min(1.7,gap*.26);
        if (compact) {
          if (width > radius*4) {
            marks+=mark(it.cat,50-width*.46,y,radius)+mark(it.cat,50+width*.46,y,radius);
          } else if (width>radius) marks+=mark(it.cat,50,y,radius);
          continue;
        }
        let dx=step;
        if (shape.rhythm==='fan') dx=step*(.66+.65*width/43);
        if (shape.rhythm==='basket') dx*=row%3===0 ? 1.33 : 1;
        const offset=shape.rhythm==='column' ? 0 : row%2*.5;
        for (let col=offset;col*dx+radius*1.5<width;col++) {
          const x=col*dx;
          const bow=Math.min(shape.bend,gap*.24)*(1-(x/width)**2);
          marks+=mark(it.cat,50-x,y+bow,radius);
          if (x) marks+=mark(it.cat,50+x,y+bow,radius);
        }
      }
    }
    return marks;
  }

  function ingredientMarks(shape,items,top,compact) {
    const depth=shape.bottom-top;
    const total=items.reduce((sum,it)=>sum+it.ml,0);
    const minBand=compact ? 5 : 3;
    const traces=[], bands=[];
    for (const it of items) {
      ((it.unit==='滴' && it.ml<1) || depth*it.ml/total<minBand ? traces : bands).push(it);
    }
    if (!traces.length) return materialRows(shape,bands,top,compact);

    // 微量材料用同色符号标出存在感，液面和底色仍沿用实际体积。
    const shown=compact ? traces.sort((a,b)=>Number(b.unit==='滴')-Number(a.unit==='滴')).slice(0,3) : traces;
    const rowHeight=compact ? 9 : 6;
    const y=Math.min(top+rowHeight/2,shape.bottom-rowHeight/2);
    const width=Math.min(halfWidth(shape.profile,y)-2,shown.length*(compact ? 5.5 : 4));
    const gap=2*width/shown.length;
    const radius=Math.min(compact ? 3.6 : 2.4,gap*.35);
    const symbols=shown.map((it,i)=>'<g data-trace="'+it.id+'">'
      +mark(it.cat,50-width+(i+.5)*gap,y,radius)+'</g>').join('');
    return materialRows(shape,bands,Math.min(top+rowHeight,shape.bottom),compact)
      +'<g class="g-traces">'+symbols+'</g>';
  }

  function iceBlocks(shape,level) {
    if (!shape.ice || level==='none') return [];
    // 半杯冰保留下半组，切角各异的冰块仍按水平行排齐。
    const halfStart = Math.ceil(shape.ice.length/2);
    // 保留完整一排，不把最后一对冰块从中间截开。
    const cutoff = shape.ice[Math.min(halfStart,shape.ice.length-1)][1];
    const blocks=level==='half' ? shape.ice.filter(block=>block[1]>=cutoff) : shape.ice;
    return blocks.map(([cx,cy,width,height],i)=>{
      const w=width*.88, h=height*.88;
      const left=cx-w/2, top=cy-h/2, bevel=i%2 ? .24 : .15;
      const vertex=(x,y)=>pt(left+x*w,top+y*h);
      return 'M'+vertex(.13,.02)+' L'+vertex(.83,0)+' '+vertex(1,bevel)
        +' '+vertex(.94,.85)+' '+vertex(.77,1)+' '+vertex(.1,.95)+' '+vertex(0,.76)+' '+vertex(.025,.16)+' Z';
    });
  }
  const details = {
    lemon_peel:'M-7,2 Q-3,-8 5,-8 Q3,-1 -5,4 Z M-3,0 L2,-5',
    orange_peel:'M-8,3 C-8,-2 -1,-8 7,-7 Q4,-1 -4,3 Q-7,4 -8,3 Z',
    cherry:'M-3,0 C-9,-3 -10,7 -4,8 C2,9 4,0 -1,0 Z M-2,1 Q-1,-7 6,-9',
    mint:'M-4,5 Q-9,-4 -9,-7 Q-1,-5 -2,1 Q-1,-8 6,-10 Q7,-3 -3,4 Z',
    rosemary:'M-4,5 L5,-10 M-2,1 L-5,-5 M0,-2 L5,-4 M2,-5 L0,-10',
    cucumber:'M-7,2 A7,7 0 1 1 6,1 M-4,-1 A4,4 0 0 1 3,-4',
    cinnamon_stick:'M-4,5 L2,-10 L5,-9 L-1,6 Z M2,-7 L-2,3'
  };
  function garnish(shape,items) {
    const selected=items.filter(it=>details[it.id]);
    const [y,w]=shape.profile[0];
    return selected.map((it,i)=>{
      const position = selected.length===1 ? 1 : 1-2*i/(selected.length-1);
      return '<path class="g-garnish" transform="translate('+pt(50+position*(w-5),y)+')" d="'+details[it.id]+'"/>';
    }).join('');
  }
  // 不占液体体积的糖块、香料及捣碎的鲜果，用一小簇配料符号示意。
  function solids(shape,items,top) {
    const ingredients=items.filter(it=>!it.ml && !details[it.id]);
    if (!ingredients.length) return '';
    const y=Math.max(shape.profile[0][0]+3, Math.min(shape.bottom-4,top+2.5));
    const width=Math.min(halfWidth(shape.profile,y)-2,ingredients.length*3.5);
    return ingredients.map((it,i)=>mark(it.cat,50-width+width*(2*i+1)/ingredients.length,y,1.55)).join('');
  }
  function bubbles(shape,top,compact) {
    const depth=shape.bottom-top;
    if (depth<8) return '';
    let dots='';
    for (const side of [-1,1]) {
      const rows=compact ? 2 : Math.min(5,Math.max(2,Math.floor(depth/12)));
      for (let i=0;i<rows;i++) {
        const y=top+(i+(side<0?.3:.65))*depth/rows;
        const x=50+side*(halfWidth(shape.profile,y)-3.2);
        const radius=(compact ? 2.35 : 1.7)-i/rows*.75;
        dots+='<circle cx="'+n(x)+'" cy="'+n(y)+'" r="'+n(radius)+'"/>';
      }
    }
    return '<g class="g-bubbles">'+dots+'</g>';
  }
  function outline(shape) {
    const path=(cls,d)=>'<path class="'+cls+'" d="'+d+'"/>';
    let art=shape.handle ? path('g-line',shape.handle) : '';
    art+=path('g-line',shape.wall);
    if (shape.detail) art+=path('g-line g-base',shape.detail);
    if (shape.stem) {
      const w=shape.foot;
      art+=path('g-line g-stem',shape.stem)+path('g-line','M'+pt(50-w,135)
        +' Q49,131 50,127 Q51,131 '+pt(50+w,135)+' Q50,138 '+pt(50-w,135)+' Z');
    }
    return art;
  }
  // 颗粒沿用配料表的分类色。酒液底色单独调配，同属利口酒的咖啡、奶油、橙酒也有明暗区别。
  const liquidInks = {
    kahlua:'#8a5e48', baileys:'#e3cdab', grand_marnier:'#c79053',
    coffee_hot:'#90644e', cold_brew:'#90644e', sparkling_wine:'#ddcb93', coke:'#976b52'
  };
  function ink(it) { return liquidInks[it.id] || palette[it.cat] || palette.mixer; }
  const b52 = ['kahlua','baileys','grand_marnier'];

  function drawLiquid(shape,liquids,top,line,layered) {
    if (!liquids.length) return '';
    const total = liquids.reduce((sum,it)=>sum+it.ml,0);
    const rgb = [0,0,0];
    for (const it of liquids) {
      const hex = ink(it);
      rgb.forEach((v,channel)=>{
        rgb[channel] += parseInt(hex.slice(1+2*channel,3+2*channel),16)*it.ml/total;
      });
    }
    const volume = line+' H100 V'+shape.bottom+' H0 V'+n(top)+' Z';
    const wash = '<path class="g-liquid" fill="rgb('+rgb.map(Math.round).join(',')+')" d="'+volume+'"/>';
    if (!layered) return wash;
    let y=shape.bottom;
    return wash+liquids.map(it=>{
      const floor=y;
      y-=(shape.bottom-top)*it.ml/total;
      const edge='M0,'+n(y)+' Q50,'+n(y+1.2)+' 100,'+n(y);
      return '<path class="g-stratum" fill="'+ink(it)+'" d="'+edge+' V'+n(floor)+' Q50,'
        +n(floor+1.2)+' 0,'+n(floor)+' Z"/>';
    }).join('');
  }
  function render({id,method,items,fill,ice,fizz},clipId,compact=false) {
    const shape=shapes[id==='coupe' && method==='stir' ? 'martini' : id];
    const liquids=items.filter(it=>it.ml>0);
    const top=surfaceY(shape,fill);
    const w=halfWidth(shape.profile,top);
    const line='M'+pt(50-w,top)+' Q50,'+n(top+shape.bend*1.8)+' '+pt(50+w,top);
    const layered=id==='shot' && method==='build' && items.length===b52.length
      && b52.every((id,i)=>liquids[i]?.id===id);
    const liquid=drawLiquid(shape,liquids,top,line,layered);
    const blocks=items.length ? iceBlocks(shape,ice) : [];
    const cubes=blocks.length ? '<g class="g-ice-outline">'+blocks.map(edge=>
      '<path class="g-cube" d="'+edge+'"/>').join('')+'</g>' : '';
    const marks=layered ? '' : ingredientMarks(shape,liquids,top,compact);
    // 杯壁只裁剪超出杯身的内容。配料层完整叠在半透明冰块上方。
    return '<defs><clipPath id="'+clipId+'"><path d="'+shape.wall+'"/></clipPath></defs>'
      +'<path class="g-body" d="'+shape.wall+'"/><g clip-path="url(#'+clipId+')">'+liquid
      +(liquid ? '<path class="g-surface" d="'+line+'"/>' : '')
      +cubes+'<g class="g-materials">'
      +marks+(compact ? '' : solids(shape,items,top))+'</g>'
      +(fizz && liquid ? bubbles(shape,top,compact) : '')
      +'</g>'+outline(shape)+garnish(shape,items);
  }
  return {render,mark,palette};
})();
