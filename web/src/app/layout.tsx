import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { FavoritesProvider } from "@/features/favorites/favorites-provider";
import "./globals.css";

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "700"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nhadepqua.com.vn";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Nhà Đẹp Quá - Mua bán, cho thuê nhà đất",
    template: "%s | Nhà Đẹp Quá",
  },
  description:
    "Tin đăng mua bán, cho thuê nhà đất, dự án và mẫu thiết kế nhà trên toàn quốc.",
  openGraph: { type: "website", locale: "vi_VN", siteName: "Nhà Đẹp Quá" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${roboto.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <FavoritesProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
        </FavoritesProvider>
      </body>
    </html>
  );
}
