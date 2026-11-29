const good = (ko, en, kind) => ({ ko, en, kind, cap: 999 });
export const GOODS = {
  seed: good('씨앗', 'Seeds', 'raw'), clay: good('점토', 'Clay', 'raw'),
  wood: good('나무조각', 'Wood', 'raw'), nectar: good('꽃꿀', 'Nectar', 'raw'),
  resin: good('송진', 'Resin', 'sector'), hops: good('홉', 'Hops', 'sector'),
  bread: good('버섯빵', 'Mushroom bread', 'consumer'), timber: good('목재', 'Timber', 'building'),
  brick: good('흙벽돌', 'Mud brick', 'building'), tools: good('작업장구', 'Tools', 'consumer'),
  mead: good('꿀주', 'Honey mead', 'consumer'),
};
export const TIERS = {
  1: { home: 'burrow', tax: 0.5, required: { bread: 0.6 }, bonus: { nectar: 0.3 } },
  2: { home: 'forager', tax: 0.9, required: { bread: 0.6, tools: 0.12 }, bonus: { mead: 0.3 } },
  3: { home: 'artisan', tax: 1.4, required: { mead: 0.5, tools: 0.2 }, bonus: { nectar: 0.2 } },
};
export const ERAS = [0, 0, 18, 42, 70];
const room = (era, cost, upkeep, info = {}) => ({ era, cost, upkeep, ...info });
const recipe = (input, output, seconds) => ({ input, output, seconds });
export const ROOMS = {
  queen: room(1, {}, 0),
  burrow: room(1, { timber: 3, drops: 10 }, 0.1, { tier: 1, beds: 4 }),
  forager: room(2, { timber: 4, brick: 2, drops: 25 }, 0.2, { tier: 2, beds: 3 }),
  artisan: room(3, { timber: 4, brick: 4, tools: 1, drops: 45 }, 0.35, { tier: 3, beds: 3 }),
  nursery: room(1, { timber: 2, drops: 12 }, 0.15),
  store: room(1, { timber: 2, drops: 12 }, 0),
  rest: room(1, { timber: 3, drops: 18 }, 0.1),
  mushroom: room(1, { timber: 2, drops: 10 }, 0.1, { recipe: recipe({}, { seed: 1 }, 30) }),
  claypit: room(1, { timber: 2, drops: 12 }, 0.1, { recipe: recipe({}, { clay: 1 }, 40) }),
  woodpile: room(1, { timber: 2, drops: 12 }, 0.1, { recipe: recipe({}, { wood: 1 }, 40) }),
  flowerbed: room(2, { timber: 3, brick: 1, drops: 18 }, 0.12, { recipe: recipe({}, { nectar: 1 }, 50) }),
  bakery: room(1, { timber: 3, drops: 20 }, 0.2, { recipe: recipe({ seed: 1 }, { bread: 1 }, 10) }),
  sawmill: room(2, { timber: 3, brick: 2, drops: 28 }, 0.25, { recipe: recipe({ wood: 1 }, { timber: 1 }, 10) }),
  kiln: room(1, { timber: 2, drops: 22 }, 0.25, { recipe: recipe({ clay: 1 }, { brick: 1 }, 10) }),
  brewery: room(3, { timber: 4, brick: 3, drops: 40 }, 0.3, { recipe: recipe({ nectar: 2, hops: 1 }, { mead: 2 }, 24) }),
  workshop: room(3, { timber: 4, brick: 3, drops: 40 }, 0.35, { recipe: recipe({ timber: 2, resin: 1 }, { tools: 1 }, 30) }),
  resin: room(2, { timber: 2, drops: 15 }, 0.1, { sector: true, recipe: recipe({}, { resin: 1 }, 50) }),
  hopfield: room(2, { timber: 2, drops: 15 }, 0.1, { sector: true, recipe: recipe({}, { hops: 1 }, 50) }),
};
