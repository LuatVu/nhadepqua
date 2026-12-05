/** Data-dependent e2e tests need the API with `pnpm seed:dev` data; they skip when it is down. */
export async function backendUp(): Promise<boolean> {
  const base = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api/v1";
  try {
    const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(2000) });
    return response.ok;
  } catch {
    return false;
  }
}
