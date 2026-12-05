"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonSecondary } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";

/** Turns renewal of a wallet subscription off or back on (UC-PACKAGE-03). */
export function SubscriptionToggle({ id, autoRenew }: { id: string; autoRenew: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (autoRenew && !window.confirm("Tắt tự gia hạn? Gói vẫn dùng được tới hết kỳ hiện tại.")) return;
    setBusy(true);
    setError(null);
    try {
      const params = { params: { path: { id } } };
      const result = autoRenew
        ? await bff.POST("/api/v1/me/subscriptions/{id}/cancel", params)
        : await bff.POST("/api/v1/me/subscriptions/{id}/resume", params);
      if (!result.data) setError(errorMessage(result.error));
      else router.refresh();
    } catch {
      setError("Không kết nối được, vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" className={buttonSecondary} onClick={toggle} disabled={busy}>
        {autoRenew ? "Tắt tự gia hạn" : "Bật lại tự gia hạn"}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
