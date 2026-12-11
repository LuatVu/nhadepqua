import { LANDING_LISTING, landingListingPath } from "@/lib/seo/listing-url";

/** The designer listing (one page, no province variants). */
export const DESIGNER_LISTING_PATH = "/nha-thiet-ke";

export interface NavItem {
  href: string;
  label: string;
  /** Paths starting with this mark the item as the current section */
  prefix: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Main navigation, grouped as in the mobile menu; the desktop header shows the items in one row. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Nhà đất",
    items: [
      { href: "/mua-ban-nha-dat", label: "Mua bán", prefix: "/mua-ban-" },
      { href: "/cho-thue-nha-dat", label: "Cho thuê", prefix: "/cho-thue-" },
    ],
  },
  {
    label: "Dự án & môi giới",
    items: (["PROJECT", "AGENT_PAGE", "BUSINESS_PAGE"] as const).map((kind) => ({
      href: landingListingPath(kind),
      label: LANDING_LISTING[kind].label,
      prefix: landingListingPath(kind),
    })),
  },
  {
    label: "Thiết kế",
    items: [
      { href: "/mau-nha", label: "Mẫu nhà", prefix: "/mau-" },
      { href: DESIGNER_LISTING_PATH, label: "Nhà thiết kế", prefix: DESIGNER_LISTING_PATH },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** Whether a path belongs to a nav item's section (/moi-gioi-ha-noi is under /moi-gioi). */
export function isCurrentSection(pathname: string, item: NavItem): boolean {
  return pathname === item.prefix || pathname.startsWith(item.prefix.endsWith("-") ? item.prefix : `${item.prefix}-`);
}

/** Footer links for signed-in features (the pages ask to sign in when needed). */
export const ACCOUNT_LINKS = [
  { href: "/dang-tin", label: "Đăng tin" },
  { href: "/landing-page", label: "Landing page của tôi" },
  { href: "/khach-dang-ky", label: "Khách đăng ký" },
];
