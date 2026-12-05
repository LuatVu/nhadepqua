export class HeroSlideDto {
  id: string;
  imageUrl: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  linkUrl: string | null;
}

export class HeroSlideListResponseDto {
  data: HeroSlideDto[];
}
