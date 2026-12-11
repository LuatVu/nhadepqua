"use client";

import { useState } from "react";
import type { AuthProviders } from "@/lib/api/public";
import { afterSignIn } from "@/lib/auth/staff";
import { hardNavigate } from "./hard-navigate";
import { SocialButtons, type SocialCredential } from "./social-buttons";
import { notifySessionChanged } from "./use-signed-in-user";

type ErrorBody = { error?: { code?: string; message?: string } };
type SignedIn = { data?: { user?: { roles?: string[] } } };

/** Sign-in choices (UC-AUTH-01..03). An email already used by another account is never merged silently. */
export function LoginPanel({ providers, next }: { providers: AuthProviders; next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; linkRequired: boolean } | null>(null);

  async function submit(path: "social" | "dev", body: object) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/auth/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as ErrorBody;
        setError({
          message: payload.error?.message ?? "Đăng nhập không thành công, vui lòng thử lại.",
          linkRequired: payload.error?.code === "ACCOUNT_LINK_REQUIRED",
        });
        return;
      }
      const payload = (await response.json().catch(() => ({}))) as SignedIn;
      notifySessionChanged();
      hardNavigate(afterSignIn(next, payload.data?.user?.roles ?? []));
    } catch {
      setError({ message: "Không kết nối được, vui lòng thử lại.", linkRequired: false });
    } finally {
      setBusy(false);
    }
  }

  const anySocial = providers.googleClientId || providers.facebookAppId || providers.appleClientId;

  return (
    <div className="flex flex-col gap-5">
      {error ? (
        <div role="alert" className="rounded-sm border border-danger bg-danger-soft p-3 text-sm text-text">
          <p>{error.message}</p>
          {error.linkRequired ? (
            <p className="mt-1 text-text-secondary">
              Sau khi đăng nhập, vào Tài khoản, mục Phương thức đăng nhập, để liên kết.
            </p>
          ) : null}
        </div>
      ) : null}

      {anySocial ? (
        <SocialButtons
          providers={providers}
          disabled={busy}
          onCredential={(credential: SocialCredential) => void submit("social", credential)}
          onError={(message) => setError({ message, linkRequired: false })}
        />
      ) : (
        <p className="rounded-sm bg-surface-muted p-3 text-sm text-text-secondary">
          Chưa bật phương thức đăng nhập nào. Quản trị viên cần cấu hình Google, Facebook hoặc Apple.
        </p>
      )}

      {providers.devLogin ? (
        <form
          className="flex flex-col gap-3 border-t border-border pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            void submit("dev", { email: data.get("email"), displayName: data.get("displayName") || undefined });
          }}
        >
          <p className="text-sm font-medium text-text-secondary">Đăng nhập thử (chỉ môi trường phát triển)</p>
          <label className="flex flex-col gap-1 text-sm">
            Email
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className="min-h-11 rounded-sm border border-border-input px-3 text-base"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Tên hiển thị
            <input name="displayName" maxLength={100} className="min-h-11 rounded-sm border border-border-input px-3 text-base" />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft disabled:opacity-60"
          >
            Đăng nhập thử
          </button>
        </form>
      ) : null}
    </div>
  );
}
