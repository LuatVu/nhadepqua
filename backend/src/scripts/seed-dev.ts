/**
 * Demo data for local development: one demo user, ~150 posts across 6 provinces,
 * and the sample hero slides (web/public/hero-samples, see docs/brand/hero-credits.md).
 *
 *   pnpm seed:dev
 *
 * Re-running replaces the demo user's posts. Hero slides are only inserted when the table
 * is empty, so slides edited by an admin are kept. Refuses to run in production.
 */
import { DataSource } from 'typeorm';
import { v7 as uuidv7 } from 'uuid';
import { slugify } from '../common/slug.js';
import { buildDataSourceOptions, type DatabaseEnv } from '../database/data-source-options.js';

const DEMO_USER_ID = '01900000-0000-7000-8000-000000000001';
const PROVINCES = ['01', '79', '48', '31', '56', '22']; // HN, HCM, ĐN, HP, KH, QN
const WARDS_PER_PROVINCE = 5;
const POST_COUNT = 150;
const DAY_MS = 86_400_000;

const HERO_SLIDES = [
  ['/hero-samples/skyline-night.jpg', 'Toà nhà cao tầng thành phố về đêm', 'Tron Le'],
  ['/hero-samples/ha-long-bay.jpg', 'Thuyền trên vịnh Hạ Long giữa các đảo đá vôi', 'Marina Lobato'],
  ['/hero-samples/rice-terraces.jpg', 'Ruộng bậc thang Mù Cang Chải lúc bình minh', 'Hoach Le Dinh'],
  ['/hero-samples/pagoda-lake.jpg', 'Ngôi chùa bên hồ, phía sau là núi', 'Rowan Heuvel'],
  ['/hero-samples/boats-hill.jpg', 'Thuyền trên sông dưới chân núi đá', 'Ammie Ngo'],
] as const;

interface TypeProfile {
  label: string;
  area: [number, number];
  sell: [number, number]; // VND
  rent: [number, number]; // VND / month
  rooms: boolean;
  weight: number;
}

const TYPES: Record<string, TypeProfile> = {
  CHCC: { label: 'căn hộ', area: [45, 130], sell: [2e9, 9e9], rent: [7e6, 30e6], rooms: true, weight: 6 },
  NHA_RIENG: { label: 'nhà riêng', area: [35, 120], sell: [3e9, 15e9], rent: [8e6, 35e6], rooms: true, weight: 5 },
  NHA_PHO: { label: 'nhà phố', area: [50, 150], sell: [8e9, 35e9], rent: [20e6, 80e6], rooms: true, weight: 3 },
  BIET_THU: { label: 'biệt thự', area: [150, 400], sell: [15e9, 60e9], rent: [40e6, 150e6], rooms: true, weight: 2 },
  DAT_NEN: { label: 'đất nền', area: [60, 300], sell: [1e9, 12e9], rent: [5e6, 20e6], rooms: false, weight: 4 },
  KHO_NHA_XUONG: { label: 'kho xưởng', area: [200, 2000], sell: [5e9, 40e9], rent: [20e6, 200e6], rooms: false, weight: 1 },
  CONDOTEL: { label: 'condotel', area: [35, 80], sell: [1.5e9, 5e9], rent: [8e6, 25e6], rooms: true, weight: 1 },
};

const HIGHLIGHTS = [
  'view thoáng',
  'sổ hồng chính chủ',
  'gần chợ, trường học',
  'nội thất đẹp',
  'giá tốt',
  'ô tô đỗ cửa',
  'ngõ rộng',
  'vào ở ngay',
];
const STREETS = ['Nguyễn Trãi', 'Lê Lợi', 'Trần Hưng Đạo', 'Hai Bà Trưng', 'Lý Thường Kiệt', 'Phan Chu Trinh'];
const CONTACTS = ['Anh Minh', 'Chị Lan', 'Anh Hùng', 'Chị Hoa', 'Anh Tuấn'];

/** Deterministic PRNG so the demo data is the same on every machine. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile();
  } catch {
    // variables provided by the environment
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seed:dev refuses to run with NODE_ENV=production');
  }
  const ds = new DataSource(buildDataSourceOptions(process.env as unknown as DatabaseEnv));
  await ds.initialize();
  try {
    await ds.transaction(async (db) => {
      await seedHeroSlides(db.query.bind(db));
      await seedPosts(db.query.bind(db));
    });
  } finally {
    await ds.destroy();
  }
}

type Query = (sql: string, params?: unknown[]) => Promise<unknown>;

async function seedHeroSlides(query: Query): Promise<void> {
  const [{ count }] = (await query('SELECT count(*)::int AS count FROM hero_slides')) as {
    count: number;
  }[];
  if (count > 0) {
    console.log(`hero_slides: ${count} rows already, left unchanged`);
    return;
  }
  for (const [index, [url, alt, author]] of HERO_SLIDES.entries()) {
    await query(
      `INSERT INTO hero_slides (id, image_url, alt_text, credit, sort_order) VALUES ($1, $2, $3, $4, $5)`,
      [uuidv7(), url, alt, `Ảnh: ${author} / Unsplash`, (index + 1) * 10],
    );
  }
  console.log(`hero_slides: inserted ${HERO_SLIDES.length} sample slides`);
}

async function seedPosts(query: Query): Promise<void> {
  const random = mulberry32(20261205);
  const between = (min: number, max: number) => min + random() * (max - min);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const weightedType = (): string => {
    const entries = Object.entries(TYPES);
    let roll = random() * entries.reduce((sum, [, t]) => sum + t.weight, 0);
    for (const [code, t] of entries) {
      roll -= t.weight;
      if (roll <= 0) return code;
    }
    return entries[0][0];
  };

  await query(
    `INSERT INTO users (id, display_name, email, email_verified, phone)
     VALUES ($1, 'Người dùng demo', 'demo@nhadepqua.local', true, '0900000001')
     ON CONFLICT (id) DO NOTHING`,
    [DEMO_USER_ID],
  );
  await query('DELETE FROM posts WHERE user_id = $1', [DEMO_USER_ID]);

  const wards = (await query(
    `SELECT w.code, w.province_code, w.full_name, p.name AS province_name
     FROM provinces p
     CROSS JOIN LATERAL (
       SELECT code, province_code, full_name FROM wards
       WHERE province_code = p.code AND full_name LIKE 'Phường %'
       ORDER BY code LIMIT ${WARDS_PER_PROVINCE}
     ) w
     WHERE p.code = ANY($1)`,
    [PROVINCES],
  )) as { code: string; province_code: string; full_name: string; province_name: string }[];

  const now = Date.now();
  for (let i = 0; i < POST_COUNT; i++) {
    // Hà Nội and HCM get more posts so several listing pages pass the index threshold.
    const ward = random() < 0.55 ? pick(wards.filter((w) => ['01', '79'].includes(w.province_code))) : pick(wards);
    const typeCode = weightedType();
    const type = TYPES[typeCode];
    const tx: 'SELL' | 'RENT' = random() < 0.72 ? 'SELL' : 'RENT';
    const area = Math.round(between(...type.area));
    const [pMin, pMax] = tx === 'SELL' ? type.sell : type.rent;
    const step = tx === 'SELL' ? 1e8 : 5e5;
    const price = random() < 0.08 ? null : Math.round(between(pMin, pMax) / step) * step;
    const bedrooms = type.rooms ? Math.max(1, Math.round(between(1, typeCode === 'BIET_THU' ? 6 : 4))) : null;
    const highlight = pick(HIGHLIGHTS);
    const rooms = bedrooms ? ` ${bedrooms}PN` : '';
    const title = `${tx === 'SELL' ? 'Bán' : 'Cho thuê'} ${type.label}${rooms} ${area}m² ${ward.full_name}, ${ward.province_name}, ${highlight}`;
    const publishedAt = new Date(now - Math.floor(between(0, 25)) * DAY_MS - Math.floor(between(0, DAY_MS)));
    const bumpedAt = random() < 0.3 ? new Date(Math.min(now, publishedAt.getTime() + between(0, 5) * DAY_MS)) : publishedAt;
    const roll = random();
    const vip = roll < 0.06 ? 'DIAMOND' : roll < 0.16 ? 'GOLD' : roll < 0.3 ? 'SILVER' : 'NORMAL';
    // A few expired posts to test the expired page; one draft that must stay hidden.
    const status = i % 50 === 7 ? 'EXPIRED' : i % 75 === 11 ? 'DRAFT' : 'PUBLISHED';
    const expiresAt =
      status === 'EXPIRED' ? new Date(now - 2 * DAY_MS) : new Date(publishedAt.getTime() + 30 * DAY_MS);
    const street = pick(STREETS);
    const description = [
      `${title.split(',')[0]}, vị trí tại đường ${street}, ${ward.full_name}, ${ward.province_name}.`,
      `Diện tích ${area}m²${bedrooms ? `, ${bedrooms} phòng ngủ, ${Math.max(1, bedrooms - 1)} phòng tắm` : ''}.`,
      `Điểm nổi bật: ${highlight}. Khu dân cư an ninh, tiện ích đầy đủ xung quanh.`,
      'Đây là tin demo cho môi trường phát triển.',
    ].join('\n\n');

    await query(
      `INSERT INTO posts (
         id, user_id, transaction_type, property_type, title, slug, description, price, area_m2,
         bedrooms, bathrooms, floors, direction, furniture, legal_status, province_code, ward_code,
         address, contact_name, contact_phone, vip_level, status, published_at, expires_at, bumped_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)`,
      [
        uuidv7(),
        DEMO_USER_ID,
        tx,
        typeCode,
        title,
        slugify(title),
        description,
        price,
        area,
        bedrooms,
        bedrooms ? Math.max(1, bedrooms - 1) : null,
        ['NHA_RIENG', 'NHA_PHO', 'BIET_THU'].includes(typeCode) ? Math.round(between(2, 5)) : null,
        pick(['DONG', 'TAY', 'NAM', 'BAC', 'DONG_NAM', 'TAY_BAC', null]),
        type.rooms ? pick(['DAY_DU', 'CO_BAN', 'KHONG_NOI_THAT']) : null,
        tx === 'SELL' ? pick(['SO_DO_SO_HONG', 'SO_DO_SO_HONG', 'HOP_DONG_MUA_BAN', 'DANG_CHO_SO']) : null,
        ward.province_code,
        ward.code,
        `Số ${Math.floor(between(1, 200))} ${street}`,
        pick(CONTACTS),
        `09${String(Math.floor(between(10_000_000, 99_999_999)))}`,
        vip,
        status,
        status === 'DRAFT' ? null : publishedAt,
        status === 'DRAFT' ? null : expiresAt,
        status === 'DRAFT' ? null : bumpedAt,
      ],
    );
  }
  console.log(`posts: inserted ${POST_COUNT} demo posts for ${wards.length} wards`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
