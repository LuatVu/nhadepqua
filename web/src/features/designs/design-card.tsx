import { House } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { DesignSummary } from "@/lib/api/public";
import { DesignFavoriteButton } from "./design-favorite-button";
import { designSpecs, formatCost } from "./design-format";

/** Card of one design in listings, the designer page and saved designs (Main mockup). */
export function DesignCard({ design, priority = false }: { design: DesignSummary; priority?: boolean }) {
  const cost = formatCost(design.estCostMin, design.estCostMax);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-md border border-border bg-surface shadow-card hover:shadow-pop">
      <div className="relative aspect-[4/3] bg-action-soft">
        {design.coverUrl ? (
          <Image
            src={design.coverUrl}
            alt={design.title}
            fill
            priority={priority}
            sizes="(min-width: 1240px) 300px, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-brand">
            <House size={64} strokeWidth={1.5} aria-hidden="true" />
          </div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-surface px-2.5 py-1 text-caption font-bold text-text-secondary">
          {design.floors} tầng
        </span>
        <div className="absolute right-3 top-3 z-10">
          <DesignFavoriteButton publicId={design.publicId} variant="icon" />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 px-4 pb-4 pt-3.5">
        <h3 className="font-medium leading-snug">
          {/* The title link covers the card (one link per card for crawlers and screen readers). */}
          <Link href={design.path} className="after:absolute after:inset-0 group-hover:text-action-hover">
            {design.title}
          </Link>
        </h3>
        <p className="text-sm text-text-secondary">{designSpecs(design)}</p>
        {cost ? (
          <p className="tabular-nums">
            <span className="text-h4 font-bold text-price">{cost}</span>{" "}
            <span className="text-sm text-text-muted">chi phí xây ước tính</span>
          </p>
        ) : null}
        <p className="text-sm text-text-muted">
          {[design.style?.label, design.designer.displayName].filter(Boolean).join(" · ")}
        </p>
      </div>
    </article>
  );
}

export function DesignGrid({ designs }: { designs: DesignSummary[] }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {designs.map((design, index) => (
        <li key={design.publicId} className="flex">
          <div className="flex-1 [&>article]:h-full">
            <DesignCard design={design} priority={index < 2} />
          </div>
        </li>
      ))}
    </ul>
  );
}
