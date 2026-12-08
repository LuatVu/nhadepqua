"use client";

import { Download, FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Notice } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { useSignedInUser } from "../auth/use-signed-in-user";
import { formatBytes } from "./design-format";

type DownloadLink = Schemas["DesignDownloadDto"];

/**
 * Free drawing download for signed-in users (UC-DESIGN-11). The API signs short-lived links
 * to the stamped copies and records the download; the links are used right away.
 */
export function DownloadDrawings({ publicId, hint }: { publicId: number; hint: string }) {
  const user = useSignedInUser();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<DownloadLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function request() {
    if (!user) {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await bff
      .POST("/api/v1/designs/{publicId}/downloads", { params: { path: { publicId } } })
      .catch(() => null);
    setBusy(false);
    if (result?.response.status === 401) {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (!result?.data) {
      setError(errorMessage(result?.error));
      return;
    }
    const files = result.data.data;
    if (files.length === 1 && files[0]) window.location.assign(files[0].url);
    setLinks(files);
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => void request()}
        disabled={busy}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm bg-action font-medium text-surface hover:bg-action-hover disabled:opacity-60"
      >
        <Download size={20} aria-hidden="true" />
        {busy ? "Đang chuẩn bị…" : "Tải bộ bản vẽ miễn phí"}
      </button>
      <p className="text-caption text-text-muted">{user ? hint : `Cần đăng nhập. ${hint}`}</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {links && links.length > 1 ? (
        <ul className="flex flex-col gap-1" aria-label="Tệp bản vẽ">
          {links.map((link) => (
            <li key={link.url}>
              <a href={link.url} className="flex min-h-10 items-center gap-2 text-action-hover hover:underline">
                <FileText size={18} aria-hidden="true" />
                {link.title}
                {link.sizeBytes ? <span className="text-sm text-text-muted">({formatBytes(link.sizeBytes)})</span> : null}
              </a>
            </li>
          ))}
          <li className="text-caption text-text-muted">Link tải có hiệu lực 15 phút.</li>
        </ul>
      ) : null}
    </div>
  );
}
