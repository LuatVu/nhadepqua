import { ExternalLink, House } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ShareButton } from "@/components/share-button";
import { getDesignOptions, getReportReasons, type DesignDetail } from "@/lib/api/public";
import { formatPrice } from "@/lib/format/price";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { DesignFavoriteButton } from "./design-favorite-button";
import { formatBytes, formatCost, formatLot, goHref } from "./design-format";
import { DownloadDrawings } from "./download-drawings";
import { RenderGallery } from "./render-gallery";
import { ReportLink } from "./report-link";

export async function designBreadcrumbs(design: DesignDetail) {
  const options = await getDesignOptions();
  const type = options.houseTypes.find((t) => t.code === design.houseType.code);
  return [
    { name: "Mẫu nhà", path: "/mau-nha" },
    ...(type ? [{ name: type.label, path: `/mau-${type.slug}` }] : []),
    { name: design.title, path: design.path },
  ];
}

/** Design detail (UC-DESIGN-02): renders with furniture points, facts, drawings, products. */
export async function DesignView({ design }: { design: DesignDetail }) {
  const [crumbs, reasons] = await Promise.all([designBreadcrumbs(design), getReportReasons()]);
  const cost = formatCost(design.estCostMin, design.estCostMax);
  const facts: [string, string | null][] = [
    ["Kích thước đất", formatLot(design.lotWidthM, design.lotLengthM)],
    ["Diện tích sàn", design.floorAreaM2 ? `${design.floorAreaM2.toLocaleString("vi-VN")} m²` : null],
    ["Số tầng", `${design.floors} tầng`],
    [
      "Phòng ngủ / WC",
      design.bedrooms || design.bathrooms ? `${design.bedrooms ?? "–"} / ${design.bathrooms ?? "–"}` : null,
    ],
  ];
  const pageCount = design.drawings.reduce((sum, d) => sum + (d.pageCount ?? 1), 0);
  const downloadHint = [
    design.drawingFileCount > 1 ? `${design.drawingFileCount} tệp` : null,
    pageCount > 0 ? `${pageCount} trang` : null,
    design.drawingTotalBytes > 0 ? formatBytes(design.drawingTotalBytes) : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(crumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CreativeWork",
          name: design.title,
          url: absoluteUrl(design.path),
          image: design.renders.map((r) => r.url),
          description: (design.summary ?? design.description).slice(0, 500),
          datePublished: design.publishedAt,
          dateModified: design.updatedAt,
          genre: [design.houseType.label, design.style?.label].filter(Boolean).join(", "),
          author: { "@type": "Organization", name: design.designer.displayName, url: absoluteUrl(design.designer.path) },
        }}
      />
      <Breadcrumbs items={crumbs} />

      <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <section aria-label="Ảnh phối cảnh">
          {design.renders.length > 0 ? (
            <RenderGallery renders={design.renders} title={design.title} />
          ) : (
            <div className="flex aspect-[16/10] items-center justify-center rounded-md bg-action-soft text-brand">
              <House size={96} strokeWidth={1.25} aria-hidden="true" />
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
          <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-5">
            <h1 className="text-h1-sm font-bold">{design.title}</h1>
            <p className="text-sm text-text-secondary">
              {[design.style?.label, design.houseType.label, `Mã MD${design.publicId}`].filter(Boolean).join(" · ")}
            </p>
            {cost ? (
              <p className="tabular-nums">
                <span className="text-h4 font-bold text-price">{cost}</span>{" "}
                <span className="text-sm text-text-muted">chi phí xây ước tính</span>
              </p>
            ) : null}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
              {facts
                .filter((fact): fact is [string, string] => fact[1] !== null)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-text-muted">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
            </dl>
            {design.drawingFileCount > 0 ? (
              <DownloadDrawings publicId={design.publicId} hint={downloadHint ? `${downloadHint}.` : ""} />
            ) : null}
            <div className="flex gap-2">
              <DesignFavoriteButton publicId={design.publicId} />
              <ShareButton title={design.title} path={design.path} className="flex-1" />
            </div>
          </div>
          <Link
            href={design.designer.path}
            className="flex items-center gap-3 rounded-md border border-border bg-surface p-4 hover:border-action"
          >
            <Avatar name={design.designer.displayName} url={design.designer.avatarUrl} />
            <span className="flex flex-col">
              <span className="font-medium">{design.designer.displayName}</span>
              <span className="text-sm text-text-muted">Nhà thiết kế · Xem hồ sơ</span>
            </span>
          </Link>
        </aside>
      </div>

      <section aria-labelledby="about-heading" className="mt-8 rounded-md border border-border bg-surface p-6">
        <h2 id="about-heading" className="text-h2-sm font-bold">
          Giới thiệu mẫu
        </h2>
        {design.summary ? <p className="mt-2 font-medium">{design.summary}</p> : null}
        <p className="mt-2 whitespace-pre-line leading-relaxed">{design.description}</p>
      </section>

      {design.drawings.length > 0 ? (
        <section aria-labelledby="drawings-heading" className="mt-6 rounded-md border border-border bg-surface p-6">
          <h2 id="drawings-heading" className="text-h2-sm font-bold">
            Bản vẽ xem trước
          </h2>
          <p className="mb-4 mt-1 text-text-secondary">
            Bản vẽ mang tính tham khảo, không thay thế hồ sơ thiết kế xin phép xây dựng.
          </p>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {design.drawings.flatMap((drawing) =>
              drawing.previewUrls.map((url, page) => (
                <li key={url}>
                  <figure className="flex flex-col gap-2">
                    <div className="relative aspect-[3/4] overflow-hidden rounded-sm border border-border bg-surface">
                      <Image src={url} alt={`${drawing.title ?? "Bản vẽ"}, trang ${page + 1}`} fill sizes="240px" className="object-contain" />
                    </div>
                    <figcaption className="text-sm text-text-secondary">
                      {drawing.title ?? "Bản vẽ"}
                      {drawing.previewUrls.length > 1 ? `, trang ${page + 1}` : ""}
                    </figcaption>
                  </figure>
                </li>
              )),
            )}
          </ul>
        </section>
      ) : null}

      {design.products.length > 0 ? (
        <section aria-labelledby="products-heading" className="mt-6 rounded-md border border-border bg-surface p-6">
          <h2 id="products-heading" className="mb-4 text-h2-sm font-bold">
            Nội thất trong mẫu
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {design.products.map((product) => {
              const link = product.links.find((l) => l.isPrimary) ?? product.links[0];
              return (
                <li key={product.id} className="flex items-center gap-3 rounded-sm border border-border p-3">
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-sm bg-surface-muted">
                    {product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="56px" className="object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{product.name}</p>
                    <p className="text-sm text-text-muted">
                      {[product.brand, product.category.label].filter(Boolean).join(" · ")}
                      {product.refPrice ? (
                        <>
                          {" · "}
                          <span className="font-medium text-price">{formatPrice(product.refPrice)}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  {link ? (
                    <a
                      href={goHref(link.id)}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      aria-label={`Xem ${product.name} trên ${link.merchantLabel}`}
                      className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap px-2 text-sm font-medium text-action-hover hover:underline"
                    >
                      Xem
                      <ExternalLink size={16} aria-hidden="true" />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-caption text-text-muted">
            Liên kết tiếp thị: Nhà Đẹp Quá có thể nhận hoa hồng khi bạn mua qua các liên kết này.
          </p>
        </section>
      ) : null}

      <div className="mt-4">
        <ReportLink publicId={design.publicId} reasons={reasons} />
      </div>
    </main>
  );
}

export function Avatar({ name, url, size = 48 }: { name: string; url: string | null; size?: number }) {
  if (url) {
    return <Image src={url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-brand font-bold text-surface"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
