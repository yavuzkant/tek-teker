// Şehirler: yol karakteri, renkler, kovalayan hava ve kırılacak eşya.
export type MapId = 'kapadokya' | 'istanbul' | 'surmene' | 'ankara' | 'paris';

export interface TerrainStyle {
  /** Rampa ve düzlük olasılıkları; kalanı tepe */
  kick: number; flat: number;
  hill: [number, number]; hillLen: [number, number];
  kickH: [number, number]; pots: number;
}

export type RGB = [number, number, number];
const KEYS = ['skyTop', 'skyBot', 'sun', 'far', 'mid', 'near', 'ground', 'strata', 'top', 'dust', 'water'] as const;
export type Pal = Record<(typeof KEYS)[number], RGB> & { night: number };
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const pal = (night: number, list: string) => {
  const h = list.split(' ');
  return Object.assign(Object.fromEntries(KEYS.map((k, i) => [k, hex(h[i])])), { night }) as unknown as Pal;
};

export interface City {
  id: MapId; name: string; sub: string;
  /** Kovalayan hava olayı */
  chaser: string; caught: string;
  /** Tek tekerle kırılan eşya */
  smash: string; shards: [string, string];
  terrain: TerrainStyle;
  /** Kumaş ve tezgâh renkleri */
  fabric: [string, string, string, string];
  pals: Pal[];
}

export const CITIES: City[] = [
  {
    id: 'istanbul', name: 'İstanbul', sub: 'Yedi tepe, bir Boğaz',
    chaser: 'Lodos', caught: 'Lodosa kapıldın', smash: 'Vazo', shards: ['#F4F7FB', '#1F5FBF'],
    terrain: { kick: 0.32, flat: 0.2, hill: [60, 120], hillLen: [280, 400], kickH: [75, 115], pots: 0.7 },
    fabric: ['#F7F2EA', '#D8283F', '#1C6FB8', '#1E9A8A'],
    pals: [
      pal(0, '#6FB1DE #FCE3C8 #FFF6DC #A9B9CF #8FA3BE #6E7FA0 #38405F #465073 #F2C08A #DCE4EA #5FA3C4'),
      pal(0, '#3C9BDC #D6EEF2 #FFFFFF #A8C3D2 #86A5BC #64809E #34476B #42577E #F6D58E #E2ECEF #3A93BE'),
      pal(0.3, '#5B3A86 #FF9A6B #FFD98A #A7628C #7F4B80 #573668 #2B1D44 #3A2857 #FF8A5E #EFA98F #B5607F'),
      pal(1, '#0C1740 #35528F #F4F5FF #2D4478 #22356A #192852 #0F1736 #182247 #E0A860 #8492B8 #1C3A72'),
    ],
  },
  {
    id: 'surmene', name: 'Sürmene', sub: 'Trabzon’un çay yamaçları',
    chaser: 'Sis', caught: 'Siste kayboldun', smash: 'Hamsi kasası', shards: ['#C98B4E', '#BFD0DA'],
    terrain: { kick: 0.34, flat: 0.14, hill: [80, 150], hillLen: [330, 460], kickH: [80, 125], pots: 0.65 },
    fabric: ['#F3EDE0', '#A81E32', '#22303C', '#3E8E4B'],
    pals: [
      pal(0, '#8FC3CF #EAF1DF #FFF9E0 #9DBDB5 #6FA287 #4C8562 #3B3A2C #4D4A37 #86C04F #EDF2EC #7FB3BC'),
      pal(0, '#59AED2 #DDF1E8 #FFFFFF #8DB8AC #5B9A72 #3C7B50 #40392A #544A35 #94CF4C #EEF4F0 #4B9FB4'),
      pal(0.3, '#46508C #F7B08C #FFE3A0 #75718F #4C6472 #33504F #26262C #35343B #C9B052 #D9C3BD #8B7494'),
      pal(1, '#0B1E33 #2F5B72 #EFF6FF #24485A #1B3947 #132B35 #0E1A20 #17262D #5BA58A #93A9B2 #1B4256'),
    ],
  },
  {
    id: 'ankara', name: 'Ankara', sub: 'Bozkır, kale ve ayaz',
    chaser: 'Ayaz', caught: 'Ayaz dondurdu', smash: 'Simit', shards: ['#C77A2E', '#F2D9A6'],
    terrain: { kick: 0.3, flat: 0.42, hill: [35, 80], hillLen: [380, 560], kickH: [80, 120], pots: 0.85 },
    fabric: ['#F5EFE6', '#C2512B', '#6E3B72', '#E0A526'],
    pals: [
      pal(0, '#8DB4DC #F9E3C9 #FFF4D8 #C8BBB4 #B39C8C #8F7768 #4E3A38 #604946 #E5C27B #E9EEF4 #9DB4C8'),
      pal(0, '#57A3DB #E4EFF0 #FFFFFF #C9C3B4 #BBA486 #9A8063 #553F33 #684E3F #EDCB78 #EDF2F6 #8FB2CB'),
      pal(0.3, '#4A3F83 #FFA873 #FFDF96 #A9748A #865A6F #614157 #33222F #44303D #F29A5B #D9C6CF #8B6A92'),
      pal(1, '#101B3F #45598A #F6F7FF #39476F #2C3859 #212A47 #141A2F #1D2540 #A9B7D9 #C3CEE4 #2E3F6A'),
    ],
  },
  {
    id: 'paris', name: 'Paris', sub: 'Çatılar, ıhlamurlar, kule',
    chaser: 'Sağanak', caught: 'Sağanağa tutuldun', smash: 'Baget', shards: ['#DDA04E', '#F6E3BC'],
    terrain: { kick: 0.42, flat: 0.3, hill: [40, 90], hillLen: [300, 440], kickH: [80, 120], pots: 0.75 },
    fabric: ['#FBF4F1', '#E46A8B', '#2D4B8E', '#7FA36B'],
    pals: [
      pal(0, '#A9B8E2 #FBD9DC #FFF5E4 #C0B4CF #A79DBB #857E9F #433F5C #535071 #F3D3C0 #D5DAE6 #A9B2D2'),
      pal(0, '#6DAFE2 #E9F0EE #FFFFFF #BFC6D2 #A6AEBF #828BA1 #454A63 #575D78 #F0E2C4 #DCE3EA #8DB3CF'),
      pal(0.3, '#54458F #FF9DA0 #FFE3A8 #A5739F #7D5A8A #594271 #2E2347 #3F3159 #FFB48E #C9A9BB #A8759F'),
      pal(1, '#141A44 #4B5A9A #FFF6DC #39427A #2B3363 #20274F #131833 #1C2245 #E9C98B #8E99C0 #2B386F'),
    ],
  },
  {
    id: 'kapadokya', name: 'Kapadokya', sub: 'Peribacaları ve balonlar',
    chaser: 'Toz fırtınası', caught: 'Fırtına yuttu', smash: 'Çömlek', shards: ['#D65A3A', '#0B8C93'],
    terrain: { kick: 0.36, flat: 0.26, hill: [45, 95], hillLen: [300, 430], kickH: [75, 115], pots: 0.75 },
    fabric: ['#FBEFD9', '#C8362F', '#176C74', '#E7A21B'],
    pals: [
      pal(0, '#7FA6E0 #FFD2B8 #FFF3D6 #C9A9C6 #A97FA8 #7E5688 #4B2C5E #5D3A70 #FFB59E #F0C4AE #A9B4D8'),
      pal(0, '#2F9FD8 #C9EEE6 #FFFFFF #BFC9C4 #D0A48F #A86F72 #6B3D58 #7E4C66 #FFD27A #F0D3A4 #7FC0D4'),
      pal(0.25, '#40307F #FF8666 #FFE08A #9C5388 #74397A #4F2766 #2C1746 #3B2158 #FF6F83 #E88F8A #A05A8C'),
      pal(1, '#0E1A4A #4468AE #F2F5FF #334C90 #263A78 #1B295E #11173E #1B2352 #6FA0EE #8C9CCB #28407E'),
    ],
  },
];

export const city = (id: string): City => CITIES.find((c) => c.id === id) ?? CITIES[0];

export const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;
export const rgb = hex;

const SPAN = 550; // her vakit kaç metre sürer
export function paletteAt(c: City, m: number): Pal {
  const p = m / SPAN, i = Math.floor(p), f = p - i;
  const t = f < 0.65 ? 0 : (f - 0.65) / 0.35, a = c.pals[i % 4], b = c.pals[(i + 1) % 4];
  const o = { night: a.night + (b.night - a.night) * t } as Pal;
  for (const k of KEYS) o[k] = mix(a[k], b[k], t);
  return o;
}
export const dayPart = (m: number) => (m % SPAN) / SPAN;
