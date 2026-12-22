import { PRICE_OPTIONS } from "@/lib/commerce-config";
import type { Product } from "@/lib/products";

export { PRICE_OPTIONS } from "@/lib/commerce-config";

export function filterProductsByParams(
  products: Product[],
  category?: string | null,
  priceValue?: string | null,
) {
  return products.filter((product) => {
    const categoryMatch = !category || product.category === category;
    const priceOption = PRICE_OPTIONS.find((o) => o.value === priceValue);
    const priceMatch =
      !priceOption || priceOption.value === "" ||
      ((priceOption.min === undefined || product.price >= priceOption.min) &&
       (priceOption.max === undefined || product.price <= priceOption.max));
    return categoryMatch && priceMatch;
  });
}
