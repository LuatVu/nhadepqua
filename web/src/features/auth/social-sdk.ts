"use client";

/*
 * Official browser SDKs. Each returns the credential the API verifies once:
 * Google and Apple an id_token, Facebook a user access token.
 */
type GoogleId = {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void; ux_mode?: string }): void;
  renderButton(element: HTMLElement, options: Record<string, unknown>): void;
};
type FacebookSdk = {
  init(options: { appId: string; version: string; cookie?: boolean; xfbml?: boolean }): void;
  login(
    callback: (response: { authResponse?: { accessToken: string } | null; status: string }) => void,
    options: { scope: string },
  ): void;
};
type AppleIdSdk = {
  auth: {
    init(options: { clientId: string; scope: string; redirectURI: string; usePopup: boolean; state?: string }): void;
    signIn(): Promise<{
      authorization: { id_token: string; code: string };
      user?: { name?: { firstName?: string; lastName?: string } };
    }>;
  };
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
    FB?: FacebookSdk;
    AppleID?: AppleIdSdk;
  }
}

const loading = new Map<string, Promise<void>>();

export function loadScript(src: string): Promise<void> {
  let promise = loading.get(src);
  if (!promise) {
    promise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        loading.delete(src);
        reject(new Error(`Không tải được ${src}`));
      };
      document.head.appendChild(script);
    });
    loading.set(src, promise);
  }
  return promise;
}

export async function renderGoogleButton(
  element: HTMLElement,
  clientId: string,
  onCredential: (idToken: string) => void,
): Promise<void> {
  await loadScript("https://accounts.google.com/gsi/client");
  const id = window.google!.accounts.id;
  id.initialize({ client_id: clientId, callback: (response) => onCredential(response.credential) });
  id.renderButton(element, {
    type: "standard",
    theme: "outline",
    size: "large",
    text: "continue_with",
    shape: "rectangular",
    locale: "vi",
    width: Math.min(element.clientWidth || 320, 400),
  });
}

let facebookReady: Promise<FacebookSdk> | null = null;

export function facebookLogin(appId: string): Promise<string | null> {
  facebookReady ??= loadScript("https://connect.facebook.net/vi_VN/sdk.js").then(() => {
    window.FB!.init({ appId, version: "v21.0", cookie: false, xfbml: false });
    return window.FB!;
  });
  return facebookReady.then(
    (FB) =>
      new Promise((resolve) => {
        FB.login((response) => resolve(response.authResponse?.accessToken ?? null), { scope: "public_profile,email" });
      }),
  );
}

/** Sign in with Apple JS in a popup. Needs an HTTPS domain registered with Apple. */
export async function appleSignIn(
  clientId: string,
): Promise<{ idToken: string; code: string; displayName?: string } | null> {
  await loadScript("https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/vi_VN/appleid.auth.js");
  window.AppleID!.auth.init({
    clientId,
    scope: "name email",
    redirectURI: `${window.location.origin}/dang-nhap`,
    usePopup: true,
  });
  try {
    const result = await window.AppleID!.auth.signIn();
    const name = [result.user?.name?.lastName, result.user?.name?.firstName].filter(Boolean).join(" ");
    return { idToken: result.authorization.id_token, code: result.authorization.code, displayName: name || undefined };
  } catch {
    return null; // closed the popup
  }
}
