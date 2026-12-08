export class ProvinceDto {
  code: string;
  name: string;
  fullName: string;
  slug: string;
  /** Absolute image URL, or null */
  imageUrl: string | null;
}

export class WardDto {
  code: string;
  provinceCode: string;
  name: string;
  fullName: string;
  slug: string;
}

export class PropertyTypeDto {
  code: string;
  slug: string;
  label: string;
}

export class ProvinceListResponseDto {
  data: ProvinceDto[];
}

export class WardListResponseDto {
  data: WardDto[];
}

export class PropertyTypeListResponseDto {
  data: PropertyTypeDto[];
}

export class OptionDto {
  code: string;
  label: string;
}

export class PostOptionsDto {
  directions: OptionDto[];
  furnitures: OptionDto[];
  legalStatuses: OptionDto[];
}

export class PostOptionsResponseDto {
  data: PostOptionsDto;
}

export class SlugOptionDto {
  code: string;
  label: string;
  slug: string;
}

export class CostOptionDto {
  /** VND */
  max: number;
  label: string;
}

/** Choices of the design filters and the design form (UC-DESIGN-01, 05). */
export class DesignOptionsDto {
  houseTypes: SlugOptionDto[];
  styles: SlugOptionDto[];
  furnitureCategories: OptionDto[];
  floors: number[];
  bedrooms: number[];
  costs: CostOptionDto[];
  /** Common lot sizes, "5x20" */
  lots: string[];
  /** Stores of furniture buy links (admin product form) */
  merchants: OptionDto[];
}

export class DesignOptionsResponseDto {
  data: DesignOptionsDto;
}
