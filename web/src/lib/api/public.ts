import { cacheLife, cacheTag } from "next/cache";
import { ApiError, api, unwrap, type Schemas } from "./client";
import type { operations } from "./schema";

/*
 * Public, cacheable reads. Each function is a "use cache" entry so pages can render
 * the same data many times without calling the backend again (Next 16 Cache Components).
 * Call them below a <Suspense> boundary (or after connection()) so `next build` does
 * not need a running backend.
 */

export type PostSummary = Schemas["PostSummaryDto"];
export type PostDetail = Schemas["PostDetailDto"];
export type Province = Schemas["ProvinceDto"];
export type PropertyType = Schemas["PropertyTypeDto"];
export type HeroSlide = Schemas["HeroSlideDto"];
export type ResolveResult = Schemas["ResolveResultDto"];
export type PostSearchParams = NonNullable<operations["PostsController_search"]["parameters"]["query"]>;
export type Ward = Schemas["WardDto"];
export type WardCount = Schemas["WardCountDto"];
export type WardCountsParams = operations["PostsController_wardCounts"]["parameters"]["query"];

export async function getProvinces(): Promise<Province[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return unwrap(await api.GET("/api/v1/catalog/provinces")).data;
}

export async function getPropertyTypes(): Promise<PropertyType[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return unwrap(await api.GET("/api/v1/catalog/property-types")).data;
}

/** Wards of a province sorted by name; null when the province does not exist. */
export async function getWards(provinceCode: string): Promise<Ward[] | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  try {
    return unwrap(
      await api.GET("/api/v1/catalog/provinces/{code}/wards", { params: { path: { code: provinceCode } } }),
    ).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Visible posts per ward of a province, most posts first. */
export async function getWardCounts(query: WardCountsParams): Promise<WardCount[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts");
  return unwrap(await api.GET("/api/v1/posts/ward-counts", { params: { query } })).data;
}

export async function getHeroSlides(): Promise<HeroSlide[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("hero-slides");
  return unwrap(await api.GET("/api/v1/hero-slides")).data;
}

export async function getFeaturedPosts(limit = 8): Promise<PostSummary[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts");
  return unwrap(await api.GET("/api/v1/posts/featured", { params: { query: { limit } } })).data;
}

export async function searchPosts(query: PostSearchParams) {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts");
  return unwrap(await api.GET("/api/v1/posts", { params: { query } }));
}

export async function getPost(publicId: number): Promise<PostDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts", `post-${publicId}`);
  try {
    return unwrap(
      await api.GET("/api/v1/posts/{publicId}", { params: { path: { publicId } } }),
    ).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function resolvePath(path: string): Promise<ResolveResult> {
  "use cache";
  cacheLife("minutes");
  cacheTag("seo-resolve");
  return unwrap(await api.GET("/api/v1/seo/resolve", { params: { query: { path } } })).data;
}

export type PostOptions = Schemas["PostOptionsDto"];
export type AuthProviders = Schemas["AuthProvidersDto"];

/** Fixed choices of the post form (direction, furniture, legal papers). */
export async function getPostOptions(): Promise<PostOptions> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return unwrap(await api.GET("/api/v1/catalog/post-options")).data;
}

/** Sign-in methods switched on in the API, with their public client IDs. */
export async function getAuthProviders(): Promise<AuthProviders> {
  "use cache";
  cacheLife("minutes");
  cacheTag("auth-providers");
  return unwrap(await api.GET("/api/v1/auth/providers")).data;
}

export type PackageInfo = Schemas["PackageDto"];
export type PostFee = Schemas["FeeDto"];

/** Packages with monthly quotas and the price of each term (UC-PACKAGE-01). */
export async function getPackages(): Promise<PackageInfo[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("pricing");
  return unwrap(await api.GET("/api/v1/packages")).data;
}

/** Fees of publish, renew, bump and VIP upgrade per VIP level. */
export async function getPostFees(): Promise<PostFee[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("pricing");
  return unwrap(await api.GET("/api/v1/fees/posts")).data;
}

export type DesignOptions = Schemas["DesignOptionsDto"];
export type DesignSummary = Schemas["DesignSummaryDto"];
export type DesignDetail = Schemas["DesignDetailDto"];
export type DesignerProfile = Schemas["DesignerProfileDto"];
export type DesignSearchParams = NonNullable<operations["DesignsController_search"]["parameters"]["query"]>;
export type ReportReason = Schemas["CodeLabelDto"];

/** House types, styles and filter choices of design pages (UC-DESIGN-01). */
export async function getDesignOptions(): Promise<DesignOptions> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return unwrap(await api.GET("/api/v1/catalog/design-options")).data;
}

export async function searchDesigns(query: DesignSearchParams) {
  "use cache";
  cacheLife("minutes");
  cacheTag("designs");
  return unwrap(await api.GET("/api/v1/designs", { params: { query } }));
}

/** null when the design is not public (never approved, hidden, taken down). */
export async function getDesign(publicId: number): Promise<DesignDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("designs", `design-${publicId}`);
  try {
    return unwrap(await api.GET("/api/v1/designs/{publicId}", { params: { path: { publicId } } })).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function getDesigner(publicId: number): Promise<DesignerProfile | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("designs", `designer-${publicId}`);
  try {
    return unwrap(await api.GET("/api/v1/designers/{publicId}", { params: { path: { publicId } } })).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function getReportReasons(): Promise<ReportReason[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return unwrap(await api.GET("/api/v1/reports/reasons")).data;
}
