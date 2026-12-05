"use client";

import { useState } from "react";
import { Notice, buttonDanger, buttonSecondary } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import { hardNavigate } from "../auth/hard-navigate";
import { signOut } from "../auth/sign-out";
import { notifySessionChanged } from "../auth/use-signed-in-user";

/** Sign out everywhere (UC-AUTH-07) and delete the account (UC-AUTH-08). */
export function DangerZone() {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    const result = await bff.DELETE("/api/v1/me").catch(() => null);
    if (!result?.response.ok) {
      setError(result ? errorMessage(result.error) : "Không kết nối được, vui lòng thử lại.");
      setBusy(false);
      return;
    }
    notifySessionChanged();
    hardNavigate("/");
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="font-medium">Đăng xuất khỏi mọi thiết bị</h3>
        <p className="mt-1 text-sm text-text-secondary">Dùng khi bạn đăng nhập trên máy lạ hoặc mất điện thoại.</p>
        <button type="button" className={`${buttonSecondary} mt-3`} onClick={() => void signOut(true)}>
          Đăng xuất mọi nơi
        </button>
      </div>
      <div className="border-t border-border pt-6">
        <h3 className="font-medium text-danger">Xoá tài khoản</h3>
        <p className="mt-1 text-sm text-text-secondary">
          Tin đăng của bạn bị gỡ, thông tin cá nhân bị xoá, tin đã lưu và các liên kết đăng nhập bị huỷ. Không khôi phục được.
        </p>
        {error ? <div className="mt-3"><Notice tone="error">{error}</Notice></div> : null}
        {confirming ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={buttonDanger} disabled={busy} onClick={() => void deleteAccount()}>
              {busy ? "Đang xoá…" : "Tôi hiểu, xoá tài khoản"}
            </button>
            <button type="button" className={buttonSecondary} disabled={busy} onClick={() => setConfirming(false)}>
              Không xoá
            </button>
          </div>
        ) : (
          <button type="button" className={`${buttonSecondary} mt-3 border-danger text-danger hover:bg-danger-soft`} onClick={() => setConfirming(true)}>
            Xoá tài khoản
          </button>
        )}
      </div>
    </div>
  );
}
