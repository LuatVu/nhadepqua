import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { getProvinces } from "@/lib/api/public";
import { listingPath } from "@/lib/seo/listing-url";

const FEATURED = 8;

/** Province pictures (first 8) plus plain links to every province: internal links for SEO. */
export async function ProvinceLinks() {
  await connection();
  const provinces = await getProvinces();
  const featured = provinces.filter((p) => p.imageUrl).slice(0, FEATURED);
  return (
    <section aria-labelledby="province-heading" className="mx-auto max-w-page px-4 pt-12 sm:px-6">
      <h2 id="province-heading" className="mb-5 text-h2-sm font-bold sm:text-h2">
        Bất động sản theo tỉnh thành
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {featured.map((province) => (
          <li key={province.code}>
            <Link
              href={listingPath({ tx: "SELL", provinceSlug: province.slug })}
              className="group relative block aspect-[4/3] overflow-hidden rounded-md bg-brand"
            >
              <Image
                src={province.imageUrl!}
                alt={`Nhà đất ${province.name}`}
                fill
                sizes="(min-width: 640px) 25vw, 50vw"
                className="object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-hero-overlay px-3 py-2 font-medium text-surface">
                {province.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4 lg:grid-cols-6">
        {provinces.map((province) => (
          <li key={province.code}>
            <Link
              href={listingPath({ tx: "SELL", provinceSlug: province.slug })}
              className="text-text-secondary hover:text-action-hover hover:underline"
            >
              Nhà đất {province.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
