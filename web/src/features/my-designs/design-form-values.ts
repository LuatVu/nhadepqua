import type { Schemas } from "@/lib/api/client";

type DesignBody = Schemas["DesignBody"];
type MyDesignDetail = Schemas["MyDesignDetailDto"];

/** Form state: text as typed; numbers parsed only when sent. Costs are typed in millions of VND. */
export interface DesignFormValues {
  title: string;
  summary: string;
  description: string;
  houseType: string;
  style: string;
  floors: string;
  lotWidthM: string;
  lotLengthM: string;
  floorAreaM2: string;
  bedrooms: string;
  bathrooms: string;
  estCostMinMillion: string;
  estCostMaxMillion: string;
}

const MILLION = 1_000_000;
const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export function initialDesignValues(design: MyDesignDetail | null, defaultHouseType: string): DesignFormValues {
  return {
    title: design?.title ?? "",
    summary: design?.summary ?? "",
    description: design?.description ?? "",
    houseType: design?.houseType ?? defaultHouseType,
    style: design?.style ?? "",
    floors: text(design?.floors ?? 1),
    lotWidthM: text(design?.lotWidthM),
    lotLengthM: text(design?.lotLengthM),
    floorAreaM2: text(design?.floorAreaM2),
    bedrooms: text(design?.bedrooms),
    bathrooms: text(design?.bathrooms),
    estCostMinMillion: design?.estCostMin ? text(Math.round(design.estCostMin / MILLION)) : "",
    estCostMaxMillion: design?.estCostMax ? text(Math.round(design.estCostMax / MILLION)) : "",
  };
}

/** "5,5" and "5.5" both read as 5.5; empty is null. NaN is left for the API to refuse. */
export function parseDecimal(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  return trimmed === "" ? null : Number(trimmed);
}

/** Whole millions of VND to whole VND (money stays an integer, root CLAUDE.md rule 4). */
export function millionsToVnd(value: string): number | null {
  const millions = parseDecimal(value);
  return millions === null ? null : Math.round(millions) * MILLION;
}

export function toDesignBody(values: DesignFormValues, coverMediaId: string | null): DesignBody {
  return {
    title: values.title.trim(),
    summary: values.summary.trim() || null,
    description: values.description.trim(),
    houseType: values.houseType,
    style: values.style || null,
    floors: parseDecimal(values.floors) ?? 0,
    lotWidthM: parseDecimal(values.lotWidthM),
    lotLengthM: parseDecimal(values.lotLengthM),
    floorAreaM2: parseDecimal(values.floorAreaM2),
    bedrooms: parseDecimal(values.bedrooms),
    bathrooms: parseDecimal(values.bathrooms),
    estCostMin: millionsToVnd(values.estCostMinMillion),
    estCostMax: millionsToVnd(values.estCostMaxMillion),
    coverMediaId,
  };
}
