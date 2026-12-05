import type { Metadata } from "next";

/** Pages of the signed-in user: never indexed (robots.ts also disallows them). */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: LayoutProps<"/">) {
  return <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>;
}
