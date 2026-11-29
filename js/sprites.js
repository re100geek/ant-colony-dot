import { palette } from './config.js';

const inks = '0123456789abcdefghijklmn';
const art = {
  sky: ['nnnnnnnn', 'nnnlnnnn', 'nnnnnnnn', 'nnnnnnln'],
  topsoil: ['55554555', '45555565', '55555455', '55555555', '54555655', '55555545', '55545555', '65555554'],
  clayEarth: ['77776777', '67777777', '77777677', '77777777', '76777787', '77777777', '77767777', '77777776'],
  ochre: ['99998999', '89999799', '99999999', '99899999', '99999998', '99989979', '99999999', '7999999a'],
  stone: ['eeeeeeed', 'edeeeeee', 'eeeeefee', 'eeeeeeee', 'eefeeeed', 'eeeeeeee', 'deeeeeef', 'eeeeeeed'],
  tunnel: ['22223222', '22322222', '22222222', '22222232', '23222222', '22222222', '22232222', '22222222'],
  edge: ['33333333'],
  grass: ['..k..j.k', '.kji.jki', 'kjjikkji', 'ijjiijji'],
  reed: ['..k.....', '..kj....', '.kji..k.', 'ikji.kji', 'ijjiijii'],
  flower: ['..m.....', '.mama...', '..m...b.', '..j..jaj', '.kjk..j.', 'ijjiiiji'],
  clover: ['....k...', '..kiki..', '...j.k..', '.k.j....', 'kijk.j..', 'ijjjijii'],
  cloud: ['.......b........', '.....bbabb......', '..bbbbaaaab.....', '.baaaaaaaaaabb..', 'baaaaaaaaaaaaabb', '.aaaaaaaaaaaaaa.'],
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
  mossTile:['55n55n55','5d555555','555l5555','55n55d55','5555n555','555555l5','d5555555','55l55555'],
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

function rasterize(rows, flip) {
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const [y, row] of rows.entries()) {
    for (const [x, ink] of Array.from(row).entries()) {
      if (ink === '.') continue;
      ctx.fillStyle = palette[inks.indexOf(ink)];
      ctx.fillRect(flip ? canvas.width - 1 - x : x, y, 1, 1);
    }
  }
  return canvas;
}

const cache = new Map();

export function sprite(name, flip = false) {
  const key = flip ? name + ':left' : name;
  if (!cache.has(key)) cache.set(key, rasterize(art[name], flip));
  return cache.get(key);
}

export function drawSprite(ctx, name, x, y, flip = false, scale = 1) {
  const img = sprite(name, flip);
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
