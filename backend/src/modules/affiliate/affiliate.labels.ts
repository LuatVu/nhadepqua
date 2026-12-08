export const MERCHANTS = ['SHOPEE', 'LAZADA', 'TIKI', 'TIKTOK_SHOP', 'BRAND', 'OTHER'] as const;
export type Merchant = (typeof MERCHANTS)[number];

export const MERCHANT_LABELS: Record<Merchant, string> = {
  SHOPEE: 'Shopee',
  LAZADA: 'Lazada',
  TIKI: 'Tiki',
  TIKTOK_SHOP: 'TikTok Shop',
  BRAND: 'Website hãng',
  OTHER: 'Cửa hàng khác',
};

export type ProductStatus = 'ACTIVE' | 'DISCONTINUED';
export type LinkStatus = 'OK' | 'BROKEN' | 'OUT_OF_STOCK';
