"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { AuthProviders } from "@/lib/api/public";
import { appleSignIn, facebookLogin, renderGoogleButton } from "./social-sdk";

export interface SocialCredential {
  provider: "GOOGLE" | "FACEBOOK" | "APPLE";
  token: string;
  authorizationCode?: string;
  displayName?: string;
}

/**
 * Google / Facebook / Apple buttons for the providers the API has switched on. Used to
 * sign in and, on the account page, to link another method.
 */
export function SocialButtons({
  providers,
  only,
  disabled,
  onCredential,
  onError,
}: {
  providers: AuthProviders;
  /** Show only these providers (linking shows the ones not linked yet) */
  only?: SocialCredential["provider"][];
  disabled?: boolean;
  onCredential: (credential: SocialCredential) => void;
  onError: (message: string) => void;
}) {
  const googleBox = useRef<HTMLDivElement>(null);
  const [googleFailed, setGoogleFailed] = useState(false);
  const show = (provider: SocialCredential["provider"]) => !only || only.includes(provider);
  const onGoogle = useEffectEvent((token: string) => onCredential({ provider: "GOOGLE", token }));

  const googleClientId = show("GOOGLE") ? providers.googleClientId : null;
  useEffect(() => {
    if (!googleClientId || !googleBox.current) return;
    renderGoogleButton(googleBox.current, googleClientId, (token) => onGoogle(token)).catch(
      () => setGoogleFailed(true),
    );
  }, [googleClientId]);

  const facebook = async () => {
    try {
      const token = await facebookLogin(providers.facebookAppId!);
      if (token) onCredential({ provider: "FACEBOOK", token });
    } catch {
      onError("Không mở được đăng nhập Facebook. Kiểm tra kết nối mạng rồi thử lại.");
    }
  };

  const apple = async () => {
    try {
      const result = await appleSignIn(providers.appleClientId!);
      if (result) {
        onCredential({ provider: "APPLE", token: result.idToken, authorizationCode: result.code, displayName: result.displayName });
      }
    } catch {
      onError("Không mở được đăng nhập Apple. Kiểm tra kết nối mạng rồi thử lại.");
    }
  };

  const button =
    "flex min-h-11 w-full items-center justify-center gap-3 rounded-sm border border-border-input bg-surface px-4 font-medium hover:bg-surface-muted disabled:opacity-60";

  return (
    <div className="flex flex-col gap-3" aria-busy={disabled}>
      {googleClientId ? (
        googleFailed ? (
          <p className="text-sm text-danger">Không tải được nút đăng nhập Google.</p>
        ) : (
          <div ref={googleBox} className="flex min-h-11 w-full justify-center" data-testid="google-button" />
        )
      ) : null}
      {show("FACEBOOK") && providers.facebookAppId ? (
        <button type="button" className={button} onClick={facebook} disabled={disabled}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
            <path fill="currentColor" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.6-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12" />
          </svg>
          Tiếp tục với Facebook
        </button>
      ) : null}
      {show("APPLE") && providers.appleClientId ? (
        <button type="button" className={button} onClick={apple} disabled={disabled}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
            <path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.5.9-1.4 1.3-2.8 1.3-2.9 0 0-2.6-1-2.6-4ZM13.9 5c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z" />
          </svg>
          Tiếp tục với Apple
        </button>
      ) : null}
    </div>
  );
}
