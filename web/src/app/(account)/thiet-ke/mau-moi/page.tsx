import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { DesignEditor } from "@/features/my-designs/design-editor";
import { NOT_DESIGNER } from "@/features/my-designs/messages";
import { getMyDesignerProfile } from "@/lib/api/me";
import { getDesignOptions } from "@/lib/api/public";
import { withRole } from "@/lib/auth/role-page";

export const metadata: Metadata = { title: "Đăng mẫu mới" };

export default function NewDesignPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
      <NewDesign />
    </Suspense>
  );
}

async function NewDesign() {
  // The profile call only checks the role before showing an empty form.
  const [profile, options] = await Promise.all([withRole("/thiet-ke/mau-moi", getMyDesignerProfile), getDesignOptions()]);
  if (profile === "forbidden") return <Forbidden text={NOT_DESIGNER} />;
  return <DesignEditor design={null} options={options} />;
}
