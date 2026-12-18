export const PRODUCT_IMAGES_BUCKET = "product-images";

/** Public link to a product photo. The bucket is readable by link; only editors can write. */
export function productImageUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${path}`;
}
