import { palette } from './config.js';

const inks = '0123456789abcdefghijklmn';
const art = {
  sky: ['nnnnnnnn', 'nnnnnnnn', 'nnnnnnnn', 'nnnnnnnn'],
  topsoil: ['55555555', '55555555', '55555555', '55555555', '55555555', '55555555', '55555555', '55555555'],
  clayEarth: ['77777777', '77777777', '77777777', '77777777', '77777777', '77777777', '77777777', '77777777'],
  ochre: ['99999999', '99999999', '99999999', '99999999', '99999999', '99999999', '99999999', '99999999'],
  stone: ['eeeeeeee', 'eeeeeeee', 'eeeeeeee', 'eeeeeeee', 'eeeeeeee', 'eeeeeeee', 'eeeeeeee', 'eeeeeeee'],
  tunnel: ['22223222', '22322222', '22222222', '22222232', '23222222', '22222222', '22232222', '22222222'],
  edge: ['33333333'],
  grass: ['..k..j.k', '.kji.jki', 'kjjikkji', 'ijjiijji'],
  reed: ['..k.....', '..kj....', '.kji..k.', 'ikji.kji', 'ijjiijii'],
  flower: ['..m.....', '.mama...', '..m...b.', '..j..jaj', '.kjk..j.', 'ijjiiiji'],
  clover: ['....k...', '..kiki..', '...j.k..', '.k.j....', 'kijk.j..', 'ijjjijii'],
  cloud: ['.......b........', '.....bbabb......', '..bbbbaaaab.....', '.baaaaaaaaaabb..', 'baaaaaaaaaaaaab.',
    '.9aaaaaaaaaaaa9.', '..9.9..9.9.9....'],
  ridge: ['.......k........', '......kkk.......', '.....kkkkll.....', '...kkkkkkklkk...', '..kkkkkkkkkkkk..', 'kkkkkkkkkkkkkkkk'],
  hill: ['......j.........', '.....jjj........', '...jjjjjkj......', '..jjjjjjjjjj....', '.jjjjjjjjjjjjj..', 'jjjjjjjjjjjjjjjj'],
  mound: ['......77......', '....788887....', '..6778898876..', '.677865568776.', '67765000056776'],
  root: ['.8......', '.87.....', '..77....', '..7.7...', '...7.7..', '...7....', '....7...', '........'],
  pebble: ['........', '..dda...', '.deeed..', '.dfeed..', '..ddd...', '........'],
  fossil: ['...g....', '..g.g...', '.ggggg..', '..gge...', '...g....', '..g.g...', '........'],
  worker: ['......1.1', '...11..1.', '.18911171', '189741951', '.1771161.', '..11.1.1.', '.........'],
  soldier: ['.......1.1', '....11..1.', '..1891111.', '.17a741971', '.17981791.', '..171111..', '...1.1.1..', '..........'],
  queen: ['........1...1', '.........1.1.', '....11....1..', '..1122111121.', '.12456212531.', '136a964218621',
    '136986421741.', '.1245631121..', '..112211.1.1.', '...1.1.1.....', '.............'],
  larva: ['..bb...', '.baaab.', 'baabaaa', '.aa99a.'],
  egg: ['.ab.', 'abbb', 'abba', 'abaa', '.aa.'],
  seed: ['.....', '..a7.', '.9a7.', '796..', '.....'],
  sugar: ['..b..', '.bba.', 'bbaa9', '.aa9.', '..9..'],
  leaf: ['..l..', '.lkk.', '.kji.', '.iji.', '.j...'],
  bug: ['..i...i..', '...i.i...', '.ijjkjji.', 'ijjljljji', '.ijjkjji.', '..i...i..'],
  queenMark: ['.9.9.9.', '.99999.', '..aaa..', '..999..', '.......'],
  broodMark: ['.......', '.b..a..', 'abaaba.', '.a..a..', '.......'],
  pantryMark: ['.......', '.88888.', '.8a8a8.', '.88888.', '.......'],
  fungusMark: ['..m.m..', '.mmmm..', 'mmmmmm.', '..aa...', '..aa...'],
  restMark: ['.......', '.l.....', '.lllll.', '.jlllj.', '.......'],
  guardMark: ['..mmm..', '.mm2mm.', '.mm2mm.', '..mmm..', '...m...'],
  dust: ['.6', '67'],
  hatch: ['.a', 'ab'],
  rain: ['n', 'n'],
  lamp: ['a', '9'],
  flag: ['..b..', '.bbb.', '..b..', '..a..', '..a..'],
  dig: ['7.7.7.7.','........','.......7','........','.......7','........','.......7','.7.7.7.7'],
  reject: ['mmmmmmmm','m......m','m......m','m......m','m......m','m......m','m......m','mmmmmmmm'],
  panel: ['.5555.', '566665', '566665', '566665', '566665', '.5555.'],
};

Object.assign(art, {
  clay:['.....','.686.','67776','.666.','.....'],wood:['...7.','..76.','.765.','765..','55...'],
  nectar:['..a..','.aba.','abbaa','.aaa.','..9..'],resin:['..l..','.lkl.','lkjkl','.lkl.','..j..'],
  hops:['..j..','.klk.','kljlk','.klk.','..j..'],bread:['.....','.aaa.','a9a9a','99889','.777.'],
  timber:['.....','88888','96969','88888','55555'],brick:['.....','88888','76767','88888','66666'],
  tools:['.e.e.','.ff..','..e..','.ehe.','..e..'],mead:['.lll.','.898.','.aba.','.a9a.','.888.'],
  burrowMark:['..888..','.8aaa8.','8a333a8','8a333a8','88aaa88'],
  foragerMark:['...m...','..mmm..','.m2m2m.','m22222m','mmmmmmm'],
  artisanMark:['a...a..','.a.a.a.','..aaa..','.ababa.','.aaaaa.'],
  nurseryMark:['.......','.b..a..','abaaba.','.a..a..','.......'],
  storeMark:['.aaaaa.','.85558.','aaa8aaa','.85a58.','.aaaaa.'],
  mushroomMark:['.l...m.','lll.mmm','.a...a.','.a...a.','aaaaaaa'],
  claypitMark:['.......','.88888.','88a8a88','.77777.','..777..'],
  woodpileMark:['..777..','.98589.','..777..','.98589.','7777777'],
  flowerbedMark:['.m...b.','mkm.bkb','.j...j.','.j.j.j.','jjjjjjj'],
  bakeryMark:['...a...','.99a99.','9a9a9a9','9888889','.77777.'],
  sawmillMark:['..fff..','.fefef.','feaa9ef','.fefef.','..fff..'],
  kilnMark:['..mmm..','..898..','.8m9m8.','.8aaa8.','8888888'],
  breweryMark:['..l.l..','..aaa..','.88988.','.8aba8.','..888..'],
  workshopMark:['.fffff.','...f...','.88f88.','.88f88.','.7...7.'],
  resinMark:['..k.k..','..ljl..','.jlklj.','.j.l.j.','...l...'],
  hopfieldMark:['..j.j..','.kljlk.','kljjjlk','.kljlk.','..jjj..'],
  silo:['..aaaa..','.a8888a.','a89a98aa','a89a98aa','.a8888a.','..a88a..','...aa...','...88...'],
  paperIcon:['.99999.','9bbbbb9','9b333b9','9bbbbb9','9b3b3b9','9bbbbb9','.99999.'],
  mossTile:['55555555','55555555','55555555','55555555','55555555','55555555','55555555','55555555'],
  pavement:['........','........','........','........','........','86868686','...8...8','68686868'],
  tinyFlag:['88.','88.','5..'],
});

const legPositions = {
  worker: [[1, 4, 7], [2, 5, 8], [3, 5, 7], [2, 4, 6]],
  soldier: [[2, 5, 8], [3, 6, 9], [4, 6, 8], [3, 5, 7]],
};

function frame(name, step) {
  const rows = [...art[name]];
  const legs = Array(rows[0].length).fill('.');
  for (const x of legPositions[name][step]) legs[x] = '1';
  rows[rows.length - 1] = legs.join('');
  if (step % 2) rows[0] = rows[0].replace('1', '.').replace(/\.$/, '1');
  return rows;
}

for (const name of ['worker', 'soldier']) {
  for (let step = 0; step < 4; step++) art[name + step] = frame(name, step);
}

const INK_MAP = { a:'6', b:'8', '9':'5', '8':'4', '7':'3', k:'18', l:'18', m:'22', n:'13', j:'18' };
function rasterize(rows, flip, dark = false) {
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const [y, row] of rows.entries()) {
    for (const [x, ink] of Array.from(row).entries()) {
      if (ink === '.') continue;
      const key = dark ? (INK_MAP[ink] ?? ink) : ink;
      ctx.fillStyle = palette[inks.indexOf(key)];
      ctx.fillRect(flip ? canvas.width - 1 - x : x, y, 1, 1);
    }
  }
  return canvas;
}

const cache = new Map();
const warned = new Set();
const blank = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1; canvas.height = 1;
  return canvas;
};

export function sprite(name, flip = false, dark = false) {
  const key = (flip ? name + ':left' : name) + (dark ? ':ink' : '');
  if (!cache.has(key)) {
    const rows = art[name];
    // 없는 스프라이트 이름 하나가 렌더 예외로 번져 화면 전체를 멈추지 않도록 투명 1px을 돌려준다
    if (!Array.isArray(rows)) {
      if (!warned.has(name)) { warned.add(name); console.warn('sprite?', name); }
      cache.set(key, blank());
    } else {
      cache.set(key, rasterize(rows, flip, dark));
    }
  }
  return cache.get(key);
}

export function drawSprite(ctx, name, x, y, flip = false, scale = 1, dark = false) {
  const img = sprite(name, flip, dark);
  ctx.drawImage(img, Math.round(x), Math.round(y), img.width * scale, img.height * scale);
}

export function drawPanel(ctx, width, height) {
  const image = sprite('panel');
  const x = [0, 2, width - 2, width];
  const y = [0, 2, height - 2, height];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.drawImage(image, col * 2, row * 2, 2, 2,
        x[col], y[row], x[col + 1] - x[col], y[row + 1] - y[row]);
    }
  }
}

Object.assign(art,{
  spring:['...m...','..mbm..','...m...','...j...','..jj...','....j..','.......'],
  summer:['...a...','.a.a.a.','..aaa..','aaaaaaa','..aaa..','.a.a.a.','...a...'],
  autumn:['....9..','...999.','..9899.','.9899..','.999...','..7....','.7.....'],
  winter:['...b...','.b.b.b.','..bbb..','bbbbbbb','..bbb..','.b.b.b.','...b...'],
  snowDot:['b'],fallLeaf:['.9','8.'],fallLeaf2:['m.','.7'],
  water0:['.......','.lnnn..','lnllnn.','nlnnnnl','.lnnll.','.......'],
  water1:['.......','.nnln..','lnnnll.','nlennnn','.nnlln.','.......'],
  amber0:['..a....','.a99...','a9999..','aa999..','.99a...','..a....'],
  amber1:['..b....','.a99...','a9b99..','aa999..','.99a...','..a....'],
  centipede0:['.......','.m.m.m.','..777..','.78787.','..777..','.m.m.m.'],
  centipede1:['.......','..m.m..','.m777m.','.78787.','.m777m.','..m.m..'],
  deepOutline:['.......','..ddd..','.d...d.','.d...d.','..ddd..'],
  uiBuild:['.....','..88.','..8a.','.7...','7....'],uiStats:['.....','....a','..k.a','m.k.a','m.k.a'],
  uiPaper:['.bbb.','.b3b.','.bbb.','.b3b.','.bbb.'],uiExped:['...a.','..a9.','.a9..','.9...','.....'],
  uiSector:['.....','.k.k.','.kkk.','.kak.','.....'],uiManage:['.999.','9a9a9','9a9a9','9a9a9','.999.'],
  uiTools:['a...a','.a.a.','..m..','.a.a.','a...a'],uiMenu:['.....','aaaaa','.....','aaaaa','.....'],
  uiClose:['a...a','.a.a.','..a..','.a.a.','a...a'],uiPause:['.....','.a.a.','.a.a.','.a.a.','.....'],
  uiPlay:['.....','.a...','.aaa.','.a...','.....'],uiSound:['...a.','..aa.','aaa.a','..aa.','...a.'],
  uiMute:['...a.','a.aa.','aaa..','..aaa','...a.'],uiUndo:['..a..','.aaaa','aaaa.','..a.a','...aa'],
  uiSpeed:['..a..','.aa..','aaaa.','.aa..','..a..'],uiAction:['.....','..a..','.aaa.','..a..','.....'],
  uiCheck:['....k','...k.','k.k..','.k...','.....'],uiLock:['.999.','9...9','99999','99a99','99999'],
  uiResearch:['.k.k.','..a..','..a..','.k.k.','k...k'],uiTimeline:['.aaa.','a...a','a.aaa','a...a','.aaa.'],
  uiAward:['.aaa.','aabaa','.aaa.','..a..','.aaa.'],uiTrail:['k....','..k..','k...m','..m..','....m'],
  uiTrade:['.aaa.','a...a','.aaa.','..a..','.aaa.'],
});
// 방 실내 집기 — 폭 4~11px, 방 바닥선(위에서 10px)에 앉는 높이
Object.assign(art, {
  decoShelfMush:[ '555555555', '566666665', '.m..m..m.', '.9..9..9.', '555555555', '.m..m..m.', '.9..9..9.', '555555555' ],
  decoOven:[ '..6666..', '.677776.', '67888876', '67999976', '67900096', '679mm976', '67888776', '.677776.', '..6666..' ],
  decoKiln:[ '...444...', '..45554..', '.4555554.', '456666654', '456666654', '456666654', '456000654', '456666654', '.4444444.' ],
  decoCrates:[ '.........', '7777777..', '7aaaaa7..', '7a5a5a7..', '7777777..', '.7777777.', '.7aaaaa7.', '.7a5a5a7.', '.7777777.' ],
  decoSacks:[ '.8888..', '889998.', '89aa98.', '8999988', '8999988', '.88888.' ],
  decoBarrel:[ '.7777.', '788887', '7aaaa7', '7a55a7', '7a55a7', '7aaaa7', '788887', '.7777.' ],
  decoJar:[ '.999.', '9aaa9', '9aba9', '9aba9', '9aaa9', '.999.' ],
  decoSawTable:[ '.....ff....', '....fef....', '77777777777', '7aaaaaaaaa7', '....7..7...', '....7..7...', '....7..7...', '...777777..' ],
  decoLogs:[ '..777777..', '.78888887.', '7777777777', '.74444447.', '7777777777', '..777777..' ],
  decoBricks:[ '88888888', '89999998', '88888888', '.8999998', '.8888888' ],
  decoPots:[ '.........', '..m...b..', '.m9...9b.', '.999..999', '.9a9..9a9', '..9....9.', '.999..999' ],
  decoLadder:[ '.00.', '0550', '0770', '0000', '0550', '0770', '0000', '0550', '.00.' ],
  decoBedLeaf:[ '....jj.....', '...jkj.....', '..jklkj....', '.jkkkkkj...', 'jjjjjjjjjj.', '.444444444.' ],
  decoBunk:[ '..........', '7777777777', '7aaaaaaa87', '7777777777', '....7.....', '7777777777', '7aaaaaaa87', '7777777777' ],
  decoCradle:[ '.........', '.7777777.', '7aaaaaaa7', '.7abaa97.', '.7aaaaa7.', '..77777..', '..4...4..' ],
  decoWeaponRack:[ '..7...7..', '..7..e7..', '..7.ef7..', '..7ef.7..', '..7f..7..', '777777777', '..7...7..', '..7...7..' ],
  decoWorkbench:[ '7777777777', '7aaaaaaaa7', '7........7', '7........7', '7.4....4.7', '7.4....4.7', '7777777777' ],
  decoAnvil:[ '.000000.', '01111110', '0e1111e0', '.0eeee0.', '..0ee0..', '.00..00.' ],
  decoPoles:[ '..j.j....', '.jk.jk...', 'jkj.jkj..', 'jjk.jjk..', '.j...j...', '.j...j...', '.j...j...', 'jj...jj..', '.j...j...' ],
  decoResinTap:[ '.777777.', '7aaaaaa7', '7a5656a7', '7aaaaaa7', '.777777.', '..99....', '...9....' ],
  decoEggPile:[ '..b..b..', '.bba.bb.', '.aaaaaa.', '..aaaa..' ],
  decoPillow:[ '.bbb.', 'baaab', '.bbb.' ],
  decoLamp:[ '..4..', '.a9a.', '.999.', '.aaa.', '..4..' ],
  decoFungus:[ '.mm.mm.', 'mbbmbbm', '.9..9..', '.9..9..', '..9..9.' ],
  decoThrone:[ '5555555555', '5aaaaaaaa5', '5a555555a5', '5a500005a5', '5a555555a5', '5a999999a5', '5555555555', '5777777775', '7777777777' ],
});

Object.assign(art,{
  raidAphid:['..i...i..','...i.i...','.ijjkjji.','ijjljljji','.ijjkjji.','..i...i..'],
  raidCentipede:['..m.m.m.m..','...77777...','m778787877m','..7787877..','...77777...','..m.m.m.m..'],
  raidWhiteAphid:['..b...b..','...b.b...','.bbbbbbb.','bbbbbbbbb','.bbbbbbb.','..b...b..'],
  raidWhiteCentipede:['..b.b.b.b..','...bbbbb...','bbbbbbbbbbb','..bbbbbbb..','...bbbbb...','..b.b.b.b..'],
  // 8×8 UI 아이콘: 실루엣 + 1px 외곽선으로 20px에서도 읽히게
  resDrops:['....1...','...1a1..','..1aa1..','..1ab1..','.1abba1.','.1abba1.','..1ba1..','...11...'],
  resSeed:['........','....11..','...1jk1.','..1k11..','.1a91...','1ab991..','1a991...','.111....'],
  resBread:['........','..1111..','.1baaa1.','1a9a9a91','1a9a9a91','1a999991','.188881.','..1111..'],
  resTimber:['........','.11111..','1aaaa11.','1a88a1a1','1a8ba1a1','1aaaa191','.111111.','........'],
  resBrick:['........','..1111..','.1mm881.','1mmm8811','11111181','1m8mm181','.111111.','........'],
  resAnt:['........','.1...1..','.1a1a1..','..1a1...','.1a1a1..','1a1.1a1.','.1...1..','........'],
  uiStats:['.....11.','...111a1','...1a1a1','.111a1b1','.1k1a1b1','.1k1a1b1','.1k1a1b1','.1111111'],
  uiPaper:['.111111.','1bbbbbb1','1b1111b1','1bbbbbb1','1b1111b1','1bbbbbb1','1b1111b1','.111111.'],
  uiExped:['...1....','..1a1...','.1aaa1..','1aaaaa1.','.1aa1...','..1m1...','..1m1...','..111...'],
  uiSector:['........','...11...','..1nn1..','.1nnnn1.','1nn11nn1','1n1..1n1','111..111','........'],
  uiTrade:['...111..','..1aaa1.','111aaa111','1a1.1.1a','1a1.1.1a','111.1.11','...1a1..','..11111.'],
  uiCamera:['........','...111..','.1111111','1a111111','1a1bb1a1','1a1111a1','.111111.','........'],
  uiStamp:['...11...','..1aa1..','..1aa1..','...11...','..1111..','.1a99a1.','1aaaaaa1','11111111'],
  uiResearch:['..111...','..1b1...','..1b1...','.1bbb1..','1bbbbb1.','1bkkkb1.','1bbbbb1.','.11111..'],
  uiTimeline:['1111111.','1a1a1a11','1111111.','1a1a1a11','1111111.','1a1a1a11','1111111.','........'],
  uiAward:['..111...','.1aaa1..','1a9a9a1.','1a9a9a1.','.1aaa1..','..1m1...','.1m1m1..','..1m1...'],
  uiBuild:['.....11.','....1aa1','...1a991','..1a991.','.1a991..','1a991...','1911....','11......'],
  uiManage:['1111111.','1aaaaa1.','1a111a1.','1aaaaa1.','1a111a1.','1aaaaa1.','1111111.','........'],
  uiTools:['......11','.....1a1','....1a1.','...1a1..','..1a1...','.1a1....','1a1.....','11......'],
  uiClose:['a.....a.','.a...a..','..a.a...','...a....','..a.a...','.a...a..','a.....a.','........'],
  uiPause:['.aa..aa.','.aa..aa.','.aa..aa.','.aa..aa.','.aa..aa.','.aa..aa.','........','........'],
  uiPlay:['a.......','aa......','aaa.....','aaaa....','aaa.....','aa......','a.......','........'],
  uiSound:['...aa...','..aaaa..','.aaaaaa.','aaaaaaa.','.aaaaaa.','..aaaa..','...aa...','.......a'],
  uiMute:['...aa...','..aaaa..','.a.aa.a.','a..aa..a','.a.aa.a.','..aaaa..','...aa...','........'],
  uiUndo:['........','..a.....','.aa.....','aaaaaaa.','.aa.....','..a.....','........','........'],
  uiSpeed:['...aa...','..aaaa..','.aaaaaa.','...aa...','...aa...','...aa...','........','........'],
  uiCheck:['......k.','.....k..','k...k...','.k.k....','..k.....','........','........','........'],
  uiLock:['..1111..','.1aaaa1.','.1a11a1.','11111111','1a9999a1','1a9aa9a1','1a9999a1','11111111'],
  uiSilo:['..1111..','.1aaaa1.','1a9aa9a1','1a9aa9a1','.1aaaa1.','..1aa1..','..1aa1..','..1111..'],
  uiTrail:['..k...k.','........','k...k...','........','..k...k.','........','k...k...','........'],
  uiPave:['........','1111111.','1a9a9a1.','1111111.','1a9a9a1.','1111111.','........','........'],
  uiHome:['...11...','..1aa1..','.1aaaa1.','1aaaaaa1','1a1aa1a1','1a1aa1a1','11111111','........'],
  uiMenu:['........','aaaaaaaa','........','aaaaaaaa','........','aaaaaaaa','........','........'],
  uiQuest:['..1111..','.1aaaa1.','1aa11aa1','1aa11aa1','1aa11aa1','1aaaaaa1','1aaa11a1','.1aaaa1.'],
  quickPaper:['.bbbbbb.','babbbbba','bb3333ba','bbbbbbba','bb33bbba','bbbbbbba','.aaaaaa.','........'],
  quickTrade:['...a....','..aaa...','...a....','aaaaaaa.','a.a.a.a.','aa..aaa.','..aaa...','.aaaaa..'],
  quickCamera:['........','...aaa..','.aaaaaa.','aa333aaa','aa3n3aaa','aa333aaa','.aaaaaa.','........'],
  quickStamp:['...aa...','..abba..','..abba..','...aa...','..aaaa..','.aa99aa.','aaaaaaaa','99999999'],
  quickStats:['.......a','.......a','...k...a','...k...a','m..k...a','m..k...a','m..k...a','aaaaaaaa'],
});
