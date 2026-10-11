/**
 * The delivery address as a supplier (trader or cabin factory) may see it.
 *
 * Orders store the checkout form as-is in shippingAddress, and that form
 * carries the customer's email and phone next to the street. Supplier views
 * used to pass the JSON through after trimming `user` down to a name, so the
 * contact data the trim was meant to hide came back nested in the address.
 * This keeps an allow-list of address fields instead of a deny-list, so a
 * field added to the checkout form later is hidden until someone decides
 * suppliers need it.
 *
 * Phone: fulfilment views (sub-orders, delivery notes, an assigned cabin
 * order) already show the customer's phone so the driver can reach them, and
 * keep it here. Return views do not: the platform coordinates return pickup.
 * Email is never shown to suppliers.
 */
const ADDRESS_FIELDS = [
  "fullName",
  "name",
  "street",
  "address",
  "building",
  "floor",
  "apartment",
  "landmark",
  "area",
  "district",
  "city",
  "governorate",
  "postalCode",
  "zipCode",
  "destinationSectionId",
  "notes",
] as const;

export function toSupplierAddress(address: unknown, opts: { phone: boolean }): unknown {
  if (address == null || typeof address !== "object" || Array.isArray(address)) {
    // Legacy rows may hold a plain string; it was typed by the customer as an
    // address line and is shown as such (formatAddress does the same).
    return typeof address === "string" ? address : null;
  }
  const src = address as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of ADDRESS_FIELDS) {
    if (key in src) out[key] = src[key];
  }
  if (opts.phone && "phone" in src) out.phone = src.phone;
  return out;
}
