import "server-only";
import { api, unwrap, type Schemas } from "./client";
import type { operations } from "./schema";

/*
 * Reads for signed-in pages, on the server, with the user's access token. Never cached:
 * every answer belongs to one user.
 */
export type Me = Schemas["MeDto"];
export type Identity = Schemas["IdentityDto"];
export type MyPostSummary = Schemas["MyPostSummaryDto"];
export type MyPostDetail = Schemas["MyPostDetailDto"];
export type QuotaBalance = Schemas["QuotaBalanceDto"];
export type MyPostsParams = NonNullable<operations["MyPostsController_list"]["parameters"]["query"]>;

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function getMe(token: string): Promise<Me> {
  return unwrap(await api.GET("/api/v1/me", { headers: auth(token) })).data;
}

export async function getIdentities(token: string): Promise<Identity[]> {
  return unwrap(await api.GET("/api/v1/me/identities", { headers: auth(token) })).data;
}

export async function getQuota(token: string): Promise<QuotaBalance[]> {
  return unwrap(await api.GET("/api/v1/me/quota", { headers: auth(token) })).data;
}

export async function getMyPosts(token: string, query: MyPostsParams) {
  return unwrap(await api.GET("/api/v1/me/posts", { headers: auth(token), params: { query } }));
}

/** null when the post is not the user's (or does not exist). */
export async function getMyPost(token: string, id: string): Promise<MyPostDetail | null> {
  const result = await api.GET("/api/v1/me/posts/{id}", { headers: auth(token), params: { path: { id } } });
  if (result.response.status === 404 || result.response.status === 400) return null;
  return unwrap(result).data;
}

export async function getFavorites(token: string, page: number) {
  return unwrap(await api.GET("/api/v1/me/favorites", { headers: auth(token), params: { query: { page, pageSize: 20 } } }));
}

export type Wallet = Schemas["WalletDto"];
export type WalletEntry = Schemas["WalletEntryDto"];
export type Topup = Schemas["TopupDto"];
export type MyPackages = Schemas["MyPackagesResponseDto"];

export async function getWallet(token: string): Promise<Wallet> {
  return unwrap(await api.GET("/api/v1/me/wallet", { headers: auth(token) })).data;
}

export async function getWalletEntries(token: string, page: number, pageSize = 20) {
  return unwrap(await api.GET("/api/v1/me/wallet/entries", { headers: auth(token), params: { query: { page, pageSize } } }));
}

export async function getTopups(token: string): Promise<Topup[]> {
  return unwrap(await api.GET("/api/v1/me/wallet/topups", { headers: auth(token) })).data;
}

export async function getMyPackages(token: string): Promise<MyPackages> {
  return unwrap(await api.GET("/api/v1/me/packages", { headers: auth(token) }));
}
