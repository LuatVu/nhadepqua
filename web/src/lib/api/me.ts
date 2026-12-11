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

export type MyDesignSummary = Schemas["MyDesignSummaryDto"];
export type MyDesignDetail = Schemas["MyDesignDetailDto"];
export type MyDesignsParams = NonNullable<operations["MyDesignsController_list"]["parameters"]["query"]>;
export type MyDesignerProfile = Schemas["DesignerProfileDto"];
export type ReviewItem = Schemas["ReviewItemDto"];
export type ReviewQueueParams = NonNullable<operations["AdminDesignsController_queue"]["parameters"]["query"]>;
export type AdminProduct = Schemas["AdminProductDto"];
export type AdminProductsParams = NonNullable<operations["AdminProductsController_list"]["parameters"]["query"]>;
export type AdminReport = Schemas["AdminReportDto"];
export type AdminReportsParams = NonNullable<operations["ReportsController_list"]["parameters"]["query"]>;

/** 404 (not the user's, or no such row) and 400 (malformed id) both mean "not found". */
async function orNull<T>(call: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T | null> {
  const result = await call;
  if (result.response.status === 404 || result.response.status === 400) return null;
  return unwrap(result);
}

export async function getDesignFavorites(token: string, page: number) {
  return unwrap(
    await api.GET("/api/v1/me/design-favorites", { headers: auth(token), params: { query: { page, pageSize: 24 } } }),
  );
}

export async function getMyDesigns(token: string, query: MyDesignsParams) {
  return unwrap(await api.GET("/api/v1/me/designs", { headers: auth(token), params: { query } }));
}

export async function getMyDesign(token: string, id: string): Promise<MyDesignDetail | null> {
  const result = await orNull(api.GET("/api/v1/me/designs/{id}", { headers: auth(token), params: { path: { id } } }));
  return result?.data ?? null;
}

export async function getMyDesignerProfile(token: string): Promise<MyDesignerProfile> {
  return unwrap(await api.GET("/api/v1/me/designer-profile", { headers: auth(token) })).data;
}

export async function getReviewQueue(token: string, query: ReviewQueueParams) {
  return unwrap(await api.GET("/api/v1/admin/designs", { headers: auth(token), params: { query } }));
}

export async function getReviewDesign(token: string, id: string): Promise<MyDesignDetail | null> {
  const result = await orNull(api.GET("/api/v1/admin/designs/{id}", { headers: auth(token), params: { path: { id } } }));
  return result?.data ?? null;
}

export async function getAdminProducts(token: string, query: AdminProductsParams) {
  return unwrap(await api.GET("/api/v1/admin/furniture-products", { headers: auth(token), params: { query } }));
}

export async function getAdminProduct(token: string, id: string): Promise<AdminProduct | null> {
  const result = await orNull(
    api.GET("/api/v1/admin/furniture-products/{id}", { headers: auth(token), params: { path: { id } } }),
  );
  return result?.data ?? null;
}

export async function getAdminReports(token: string, query: AdminReportsParams) {
  return unwrap(await api.GET("/api/v1/admin/reports", { headers: auth(token), params: { query } }));
}

// ---- Admin screens of phase 6 (docs/product/ADMIN_USE_CASES.md) ----
export type AdminUserSummary = Schemas["AdminUserSummaryDto"];
export type AdminUserDetail = Schemas["AdminUserDetailDto"];
export type AdminUsersParams = NonNullable<operations["AdminUsersController_list"]["parameters"]["query"]>;
export type AuditLog = Schemas["AuditLogDto"];
export type AuditLogParams = NonNullable<operations["AdminUsersController_auditLog"]["parameters"]["query"]>;
export type StaffMember = Schemas["StaffMemberDto"];
export type AdminFee = Schemas["AdminFeeDto"];
export type AdminPackage = Schemas["AdminPackageDto"];
export type Dashboard = Schemas["DashboardDto"];
export type CatalogKind = Schemas["CatalogItemListResponseDto"]["kind"];
export type CatalogItem = Schemas["CatalogItemDto"];
export type AdminHeroSlide = Schemas["AdminHeroSlideDto"];
export type SeoPage = Schemas["SeoPageDto"];
export type SeoRedirect = Schemas["SeoRedirectDto"];

export async function getAdminDashboard(token: string, from: string, to: string): Promise<Dashboard> {
  return unwrap(await api.GET("/api/v1/admin/dashboard", { headers: auth(token), params: { query: { from, to } } })).data;
}

export async function getAdminUsers(token: string, query: AdminUsersParams) {
  return unwrap(await api.GET("/api/v1/admin/users", { headers: auth(token), params: { query } }));
}

export async function getAdminUser(token: string, id: string): Promise<AdminUserDetail | null> {
  const result = await orNull(api.GET("/api/v1/admin/users/{id}", { headers: auth(token), params: { path: { id } } }));
  return result?.data ?? null;
}

export async function getAdminUserWalletEntries(token: string, id: string, page: number) {
  return unwrap(
    await api.GET("/api/v1/admin/users/{id}/wallet-entries", {
      headers: auth(token),
      params: { path: { id }, query: { page, pageSize: 50 } },
    }),
  );
}

export async function getStaff(token: string): Promise<StaffMember[]> {
  return unwrap(await api.GET("/api/v1/admin/staff", { headers: auth(token) })).data;
}

export async function getAuditLogs(token: string, query: AuditLogParams) {
  return unwrap(await api.GET("/api/v1/admin/audit-logs", { headers: auth(token), params: { query } }));
}

export async function getAuditActions(token: string): Promise<string[]> {
  return unwrap(await api.GET("/api/v1/admin/audit-logs/actions", { headers: auth(token) })).data;
}

export async function getAdminFees(token: string): Promise<AdminFee[]> {
  return unwrap(await api.GET("/api/v1/admin/fees", { headers: auth(token) })).data;
}

export async function getAdminPackages(token: string): Promise<AdminPackage[]> {
  return unwrap(await api.GET("/api/v1/admin/packages", { headers: auth(token) })).data;
}

export async function getAdminCatalog(token: string, kind: CatalogKind): Promise<CatalogItem[]> {
  return unwrap(await api.GET("/api/v1/admin/catalogs/{kind}", { headers: auth(token), params: { path: { kind } } })).data;
}

export async function getAdminHeroSlides(token: string) {
  return unwrap(await api.GET("/api/v1/admin/hero-slides", { headers: auth(token) }));
}

export async function getSeoPages(token: string, q: string | undefined, page: number) {
  return unwrap(await api.GET("/api/v1/admin/seo/pages", { headers: auth(token), params: { query: { q, page } } }));
}

export async function getSeoRedirects(token: string, q: string | undefined, page: number) {
  return unwrap(await api.GET("/api/v1/admin/seo/redirects", { headers: auth(token), params: { query: { q, page } } }));
}

export type MyLanding = Schemas["MyLandingSummaryDto"];
export type MyLandingDetail = Schemas["MyLandingDetailDto"];
export type LandingFee = Schemas["LandingFeeDto"];
export type Lead = Schemas["LeadDto"];
export type LeadsParams = NonNullable<operations["MyLandingPagesController_leadList"]["parameters"]["query"]>;
export type MyProjectPostsParams = NonNullable<operations["MyLandingPagesController_projectPosts"]["parameters"]["query"]>;

export async function getMyLandings(token: string): Promise<MyLanding[]> {
  return unwrap(await api.GET("/api/v1/me/landing-pages", { headers: auth(token) })).data;
}

/** null when the page is not the user's (or does not exist). */
export async function getMyLanding(token: string, id: string): Promise<MyLandingDetail | null> {
  const result = await orNull(api.GET("/api/v1/me/landing-pages/{id}", { headers: auth(token), params: { path: { id } } }));
  return result?.data ?? null;
}

export async function getLandingFees(token: string): Promise<LandingFee[]> {
  return unwrap(await api.GET("/api/v1/me/landing-pages/fees", { headers: auth(token) })).data;
}

export async function getMyProjectPosts(token: string, id: string, query: MyProjectPostsParams) {
  const result = await orNull(api.GET("/api/v1/me/landing-pages/{id}/posts", { headers: auth(token), params: { path: { id }, query } }));
  return result ?? null;
}

export async function getLeads(token: string, query: LeadsParams) {
  return unwrap(await api.GET("/api/v1/me/leads", { headers: auth(token), params: { query } }));
}
