import Image from "next/image";

const VIP: Record<string, { icon: string; className: string } | undefined> = {
  DIAMOND: { icon: "/brand/VipDiamond.svg", className: "text-vip-diamond" },
  GOLD: { icon: "/brand/VipGold.svg", className: "text-vip-gold-text" },
  SILVER: { icon: "/brand/VipSilver.svg", className: "text-action-hover" },
};

/** VIP label (ui.md 3.3). Normal posts show no badge. */
export function VipBadge({ level }: { level: { code: string; label: string } }) {
  const style = VIP[level.code];
  if (!style) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-caption font-bold shadow-card ${style.className}`}
    >
      <Image src={style.icon} alt="" width={20} height={20} unoptimized aria-hidden="true" />
      {level.label}
    </span>
  );
}
