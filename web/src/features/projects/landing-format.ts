/** Links shared by landing page views. */
export const zaloHref = (phone: string) => `https://zalo.me/${phone.replace(/\D/g, "")}`;

/** Google Maps directions to a point (works without an API key). */
export const directionsHref = (latitude: number, longitude: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;

/** Google Maps Embed API (free); the key is restricted to this site's domain. */
export const mapEmbedSrc = (key: string, latitude: number, longitude: number) =>
  `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${latitude},${longitude}&zoom=15&language=vi`;
