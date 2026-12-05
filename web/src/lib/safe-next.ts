/** A same-site path to go back to after sign-in; anything else becomes the home page. */
export function safeNextPath(value: string | string[] | undefined | null): string {
  const next = Array.isArray(value) ? value[0] : value;
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/dang-nhap") || next.startsWith("/api/")) return "/";
  return next;
}
