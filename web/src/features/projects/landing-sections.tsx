import {
  Bus,
  Car,
  CircleCheck,
  Dumbbell,
  GraduationCap,
  Hospital,
  ShieldCheck,
  ShoppingBag,
  Smile,
  Trees,
  UtensilsCrossed,
  Waves,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import type { LandingPage } from "@/lib/api/public";
import { LimitedMarkdown } from "@/lib/markdown/limited-markdown";

type Section = LandingPage["sections"][number];

const AMENITY_ICONS: Record<string, LucideIcon> = {
  POOL: Waves,
  PARK: Trees,
  SCHOOL: GraduationCap,
  HOSPITAL: Hospital,
  MALL: ShoppingBag,
  SECURITY: ShieldCheck,
  GYM: Dumbbell,
  PARKING: Car,
  PLAYGROUND: Smile,
  TRANSPORT: Bus,
  RESTAURANT: UtensilsCrossed,
  OTHER: CircleCheck,
};

/** The three backgrounds of L3: no free colours. */
const BACKGROUNDS: Record<string, string> = {
  WHITE: "bg-surface",
  SOFT: "bg-action-soft",
  BRAND: "bg-brand text-surface",
};

/**
 * The blocks of a landing page (L3), in the owner's order. MAP blocks are drawn by the page
 * (`map`), since the point comes from the page's general information.
 */
export function LandingSections({ sections, pageTitle, map }: { sections: Section[]; pageTitle: string; map: ReactNode }) {
  return (
    <>
      {sections.map((section, index) => {
        const content = sectionContent(section, pageTitle, map);
        if (!content) return null;
        const brand = section.background === "BRAND";
        return (
          <section key={index} className={`rounded-md p-5 sm:p-6 ${BACKGROUNDS[section.background] ?? BACKGROUNDS.WHITE} ${section.background === "WHITE" ? "border border-border" : ""}`}>
            {section.title ? <h2 className={`mb-3 text-h2-sm font-bold ${brand ? "" : "text-text"}`}>{section.title}</h2> : null}
            {/* Text on the brand background is light; markdown defaults to the secondary text colour. */}
            <div className={brand ? "[&_*]:text-surface!" : ""}>{content}</div>
          </section>
        );
      })}
    </>
  );
}

function Body({ source }: { source: string | null }) {
  return source ? <LimitedMarkdown source={source} /> : null;
}

function Photo({ image, alt, sizes }: { image: NonNullable<Section["image"]>; alt: string; sizes: string }) {
  return (
    <figure className="flex flex-col gap-1.5">
      <div className="relative aspect-[4/3] overflow-hidden rounded-sm bg-surface-muted">
        <Image src={image.url} alt={image.caption ?? alt} fill sizes={sizes} className="object-cover" />
      </div>
      {image.caption ? <figcaption className="text-sm opacity-80">{image.caption}</figcaption> : null}
    </figure>
  );
}

function sectionContent(section: Section, pageTitle: string, map: ReactNode): ReactNode {
  const alt = section.title ?? pageTitle;
  switch (section.type) {
    case "TEXT":
      return <Body source={section.body} />;
    case "IMAGE":
      return section.image ? <Photo image={section.image} alt={alt} sizes="(min-width: 1024px) 800px, 100vw" /> : null;
    case "TEXT_IMAGE":
      return (
        <div className="grid items-center gap-5 md:grid-cols-2">
          <div className={section.imageRight ? "" : "md:order-2"}>
            <Body source={section.body} />
          </div>
          {section.image ? <Photo image={section.image} alt={alt} sizes="(min-width: 768px) 400px, 100vw" /> : null}
        </div>
      );
    case "GALLERY":
      return (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {section.images.map((image, i) => (
            <li key={i}>
              <Photo image={image} alt={`${alt} ${i + 1}`} sizes="(min-width: 640px) 260px, 50vw" />
            </li>
          ))}
        </ul>
      );
    case "AMENITIES":
      return (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {section.items.map((item, i) => {
            const Icon = AMENITY_ICONS[item.icon] ?? CircleCheck;
            return (
              <li key={i} className="flex items-center gap-2">
                <Icon size={22} aria-hidden="true" className="shrink-0" />
                {item.label}
              </li>
            );
          })}
        </ul>
      );
    case "PRICE_TABLE":
      return (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse bg-surface text-left text-text">
            <thead>
              <tr>
                {section.columns.map((column, i) => (
                  <th key={i} scope="col" className="border border-border bg-surface-muted px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} className="border border-border px-3 py-2 tabular-nums">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "VIDEO":
      return section.videoId ? (
        <div className="flex flex-col gap-3">
          <div className="relative aspect-video overflow-hidden rounded-md bg-surface-muted">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${section.videoId}`}
              title={alt}
              loading="lazy"
              allow="encrypted-media; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 size-full border-0"
            />
          </div>
          <Body source={section.body} />
        </div>
      ) : null;
    case "MAP":
      return map ? (
        <div className="flex flex-col gap-3">
          <Body source={section.body} />
          {map}
        </div>
      ) : null;
    default:
      return null;
  }
}
