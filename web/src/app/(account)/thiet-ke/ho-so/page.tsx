import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { NOT_DESIGNER } from "@/features/my-designs/messages";
import { ProfileEditor } from "@/features/my-designs/profile-editor";
import { getMyDesignerProfile } from "@/lib/api/me";
import { getProvinces } from "@/lib/api/public";
import { withRole } from "@/lib/auth/role-page";

export const metadata: Metadata = { title: "Hồ sơ nhà thiết kế" };

export default function DesignerProfilePage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const [profile, provinces] = await Promise.all([withRole("/thiet-ke/ho-so", getMyDesignerProfile), getProvinces()]);
  if (profile === "forbidden") return <Forbidden text={NOT_DESIGNER} />;
  return <ProfileEditor profile={profile} provinces={provinces} />;
}
