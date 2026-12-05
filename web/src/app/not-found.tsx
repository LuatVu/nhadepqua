import type { Metadata } from "next";
import { StatusMessage } from "@/components/status-message";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <StatusMessage title="Không tìm thấy trang" text="Đường dẫn không tồn tại hoặc tin đăng đã bị xoá." />
  );
}
