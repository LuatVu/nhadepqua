import { connection } from "next/server";
import { Suspense } from "react";
import { getHeroSlides, getPropertyTypes, getProvinces } from "@/lib/api/public";
import { HeroSlideshow } from "./hero-slideshow";
import { SearchForm } from "./search-form";

/** Home hero (ui.md "Khối hero"): admin-managed photo slideshow behind the heading and search. */
export function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-brand text-surface">
      <Suspense fallback={null}>
        <HeroBackground />
      </Suspense>
      <div className="mx-auto max-w-page px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
        <h1 className="max-w-3xl text-display-sm font-bold sm:text-display">
          Mua bán, cho thuê nhà đất trên toàn quốc
        </h1>
        <p className="mt-3 max-w-2xl text-lg">
          Tin đăng chính chủ và môi giới, cập nhật mỗi ngày tại 34 tỉnh thành.
        </p>
        <div className="mt-8 max-w-5xl">
          <Suspense fallback={<div className="h-[29rem] rounded-md bg-surface shadow-pop md:h-60 lg:h-40" />}>
            <HeroSearch />
          </Suspense>
        </div>
      </div>
    </section>
  );
}

async function HeroBackground() {
  await connection();
  const slides = await getHeroSlides().catch((error: unknown) => {
    console.error("hero slides unavailable", error);
    return []; // brand colour background
  });
  // Only what the slideshow shows: the credit stays out of the page (credits live in the README).
  return <HeroSlideshow slides={slides.map(({ id, imageUrl, alt }) => ({ id, imageUrl, alt }))} />;
}

async function HeroSearch() {
  await connection();
  const [provinces, propertyTypes] = await Promise.all([getProvinces(), getPropertyTypes()]);
  return <SearchForm provinces={provinces} propertyTypes={propertyTypes} />;
}
