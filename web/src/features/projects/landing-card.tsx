import { Building2, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { LandingCard as Card } from "@/lib/api/public";
import { formatPrice } from "@/lib/format/price";

/** A project, agent or business page on lists. */
export function LandingCard({ card, priority = false }: { card: Card; priority?: boolean }) {
  const place = [card.ward?.name, card.province?.name].filter(Boolean).join(", ");
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-md border border-border bg-surface shadow-card">
      <Link href={card.path} className="relative block aspect-[16/9] bg-action-soft">
        {card.coverUrl ? (
          <Image src={card.coverUrl} alt={card.title} fill priority={priority} sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center text-brand">
            <Building2 size={48} strokeWidth={1.25} aria-hidden="true" />
          </span>
        )}
        {card.project?.status ? (
          <span className="absolute left-2 top-2 rounded-full bg-surface px-2.5 py-0.5 text-caption font-bold text-action-hover">
            {card.project.status.label}
          </span>
        ) : null}
      </Link>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="font-bold leading-snug">
          <Link href={card.path} className="hover:text-action-hover">
            {card.title}
          </Link>
        </h3>
        {card.project?.investor ? <p className="text-sm text-text-secondary">{card.project.investor}</p> : null}
        {card.project?.priceFrom ? <p className="font-bold text-price">Từ {formatPrice(card.project.priceFrom)}</p> : null}
        {!card.project && card.summary ? <p className="line-clamp-2 text-sm text-text-secondary">{card.summary}</p> : null}
        {place ? (
          <p className="mt-auto flex items-center gap-1 pt-1 text-sm text-text-muted">
            <MapPin size={14} aria-hidden="true" />
            {place}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function LandingCardGrid({ cards }: { cards: Card[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card, i) => (
        <li key={card.publicId}>
          <LandingCard card={card} priority={i < 3} />
        </li>
      ))}
    </ul>
  );
}
