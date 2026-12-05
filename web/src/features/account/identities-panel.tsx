"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Notice } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import type { AuthProviders } from "@/lib/api/public";
import { formatDate } from "@/lib/format/price";
import { SocialButtons, type SocialCredential } from "../auth/social-buttons";

const LABELS: Record<string, string> = { GOOGLE: "Google", FACEBOOK: "Facebook", APPLE: "Apple", DEV: "Đăng nhập thử" };
const LINKABLE = ["GOOGLE", "FACEBOOK", "APPLE"] as const;

/** Sign-in methods of the account; link another one (UC-AUTH-05 option C) or remove one. */
export function IdentitiesPanel({ identities, providers }: { identities: Schemas["IdentityDto"][]; providers: AuthProviders }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const linked = new Set(identities.map((i) => i.provider));
  const missing = LINKABLE.filter((p) => !linked.has(p));

  async function run(call: () => Promise<{ error?: unknown; response: Response }>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await call();
      setMessage(result.response.ok ? { tone: "success", text: done } : { tone: "error", text: errorMessage(result.error) });
      if (result.response.ok) router.refresh();
    } catch {
      setMessage({ tone: "error", text: "Không kết nối được, vui lòng thử lại." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <ul className="divide-y divide-border rounded-sm border border-border">
        {identities.map((identity) => (
          <li key={identity.provider} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div>
              <p className="font-medium">{LABELS[identity.provider] ?? identity.provider}</p>
              <p className="text-sm text-text-secondary">
                {identity.email ?? "Không có email"} · liên kết {formatDate(identity.createdAt)}
              </p>
            </div>
            {identities.length > 1 && identity.provider !== "DEV" ? (
              <button
                type="button"
                disabled={busy}
                className="min-h-11 rounded-sm px-3 text-sm font-medium text-danger hover:bg-danger-soft"
                onClick={() =>
                  void run(
                    () => bff.DELETE("/api/v1/me/identities/{provider}", { params: { path: { provider: identity.provider } } }),
                    `Đã gỡ ${LABELS[identity.provider]}.`,
                  )
                }
              >
                Gỡ liên kết
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {missing.length && (providers.googleClientId || providers.facebookAppId || providers.appleClientId) ? (
        <div>
          <p className="mb-2 text-sm font-medium text-text-secondary">Liên kết thêm để đăng nhập bằng nhiều cách:</p>
          <div className="max-w-sm">
            <SocialButtons
              providers={providers}
              only={[...missing]}
              disabled={busy}
              onError={(text) => setMessage({ tone: "error", text })}
              onCredential={(credential: SocialCredential) =>
                void run(() => bff.POST("/api/v1/me/identities", { body: credential }), `Đã liên kết ${LABELS[credential.provider]}.`)
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
