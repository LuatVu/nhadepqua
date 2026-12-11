import type { Metadata } from "next";
import type { Schemas } from "@/lib/api/client";
import { getLandingPage, type LandingKind, type LandingPage } from "@/lib/api/public";

/** The landing page a resolved URL points to; null when it is no longer shown. */
export function loadLanding(resolved: Schemas["ResolvedLandingDto"]): Promise<LandingPage | null> {
  return getLandingPage(resolved.kind as LandingKind, resolved.publicId);
}

/** Metadata of a landing page or its post list; expired pages are noindex (L8). */
export function landingMetadata(page: LandingPage, canonical: string, titleSuffix = ""): Metadata {
  const title = `${page.title}${titleSuffix}`;
  const place = page.province ? ` tại ${page.province.name}` : "";
  return {
    title,
    description: (page.summary ?? `${page.kind.label} ${page.title}${place}.`).replace(/\s+/g, " ").slice(0, 160),
    alternates: { canonical },
    robots: page.status === "PUBLISHED" ? undefined : { index: false, follow: true },
    openGraph: { type: "website", url: canonical, title, images: page.coverUrl ? [page.coverUrl] : undefined },
  };
}
