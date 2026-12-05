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
