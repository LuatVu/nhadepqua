import type { Metadata } from "next";
import { Suspense } from "react";
import { TopupResult } from "@/features/wallet/topup-result";

export const metadata: Metadata = { title: "Kết quả nạp tiền" };

/** PayOS returns here (returnUrl and cancelUrl) with ?orderCode=…&status=…&cancel=… */
export default function TopupReturnPage({ searchParams }: PageProps<"/vi-tien/nap-tien">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Nạp tiền</h1>
      <div className="mx-auto mt-6 max-w-lg">
        <Suspense fallback={<div className="h-48 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
          <Result searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Result({ searchParams }: Pick<PageProps<"/vi-tien/nap-tien">, "searchParams">) {
  const query = await searchParams;
  const orderCode = Number(query.orderCode);
  if (!Number.isSafeInteger(orderCode) || orderCode <= 0) {
    return <p className="rounded-md border border-border bg-surface p-6 text-center">Không tìm thấy lệnh nạp.</p>;
  }
  return <TopupResult orderCode={orderCode} cancelled={query.cancel === "true"} />;
}
