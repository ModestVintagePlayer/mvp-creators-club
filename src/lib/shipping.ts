import { cleanText } from "./http";

export type ShippingDetails = {
  firstName: string;
  lastName: string;
  address1: string;
  address2: string;
  city: string;
  province: string;
  zip: string;
  countryCode: string;
  phone: string;
};

export function parseShippingDetails(
  body: Record<string, unknown> | null | undefined,
  fallback: { fullName: string; addressLine: string; city?: string | null; region?: string | null; postcode?: string | null; country: string },
): ShippingDetails {
  const nameParts = fallback.fullName.trim().split(/\s+/);
  const firstName = cleanText(body?.firstName, 80) || nameParts[0] || "";
  const lastName = cleanText(body?.lastName, 80) || nameParts.slice(1).join(" ") || firstName;
  return {
    firstName,
    lastName,
    address1: cleanText(body?.address1, 180) || cleanText(body?.address, 300) || fallback.addressLine,
    address2: cleanText(body?.address2, 120),
    city: cleanText(body?.city, 80) || fallback.city || "",
    province: cleanText(body?.province, 80) || fallback.region || "",
    zip: cleanText(body?.zip, 20) || fallback.postcode || "",
    countryCode: fallback.country.trim().toUpperCase(),
    phone: cleanText(body?.phone, 40),
  };
}

export function shippingMissing(details: ShippingDetails): string | null {
  if (!details.firstName || !details.lastName) return "Please enter the first and last name for shipping.";
  if (!details.address1) return "Please enter the street address.";
  if (!details.city) return "Please enter the city.";
  if (!details.province) return "Please enter the state or province.";
  if (!details.zip) return "Please enter the ZIP or postcode.";
  if (!details.phone) return "Please enter a phone number for shipping.";
  return null;
}

export function formatShippingAddress(details: ShippingDetails): string {
  const lines = [
    `${details.firstName} ${details.lastName}`.trim(),
    details.address1,
    details.address2,
    [details.city, details.province, details.zip].filter(Boolean).join(", "),
    details.countryCode,
    details.phone,
  ].filter(Boolean);
  return lines.join("\n");
}
