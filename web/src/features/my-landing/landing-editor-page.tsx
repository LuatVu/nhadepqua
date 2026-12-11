import { Monitor } from "lucide-react";
import { getLandingFees, getWallet, type MyLandingDetail } from "@/lib/api/me";
import { getPropertyTypes, getProvinces, getWards } from "@/lib/api/public";
import { LandingEditor } from "./landing-editor";

type Kind = MyLandingDetail["kind"];

/** Loads what the builder needs; the builder is desktop only (Q7), phones get a notice. */
export async function LandingEditorPage({
  token,
  page,
  kind,
  openPublish = false,
}: {
  token: string;
  page: MyLandingDetail | null;
  kind?: Kind;
  openPublish?: boolean;
}) {
  const [provinces, propertyTypes, fees, wallet, wards] = await Promise.all([
    getProvinces(),
    getPropertyTypes(),
    getLandingFees(token),
    getWallet(token),
    page?.provinceCode ? getWards(page.provinceCode) : Promise.resolve(null),
  ]);
  return (
    <>
      <div className="mt-6 flex items-start gap-3 rounded-md border border-border bg-surface p-5 lg:hidden">
        <Monitor size={28} aria-hidden="true" className="shrink-0 text-action-hover" />
        <p className="text-text-secondary">Trình soạn landing page dùng trên máy tính. Hãy mở trang này trên máy tính để tạo hoặc sửa trang.</p>
      </div>
      <div className="mt-6 hidden lg:block">
        <LandingEditor
          key={page?.id ?? "new"}
          page={page}
          initialKind={kind}
          provinces={provinces.map(({ code, name }) => ({ code, name }))}
          initialWards={(wards ?? []).map(({ code, name }) => ({ code, name }))}
          propertyTypes={propertyTypes.map(({ code, label }) => ({ code, label }))}
          fees={fees}
          spendable={wallet.spendable}
          openPublish={openPublish}
        />
      </div>
    </>
  );
}
