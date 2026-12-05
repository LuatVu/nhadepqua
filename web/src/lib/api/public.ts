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
