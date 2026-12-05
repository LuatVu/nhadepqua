import type { Metadata } from "next";
import { StatusMessage } from "@/components/status-message";

export const metadata: Metadata = {
  title: "Nội dung đã gỡ",
  robots: { index: false, follow: true },
};

/** Rendered by proxy.ts with status 410 (old site URLs, removed content). */
export default function GonePage() {
  return (
    <StatusMessage
      title="Nội dung này không còn"
      text="Tin đăng hoặc trang này đã được gỡ khỏi Nhà Đẹp Quá. Mời bạn xem các tin đang đăng."
    />
  );
}
