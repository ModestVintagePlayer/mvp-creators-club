function cleanText(value: unknown, max = 500): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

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

export type RegionOption = { code: string; name: string };

export const US_STATES: RegionOption[] = [
  { code: "AL", name: "Alabama" },
  { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" },
  { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" },
  { code: "DE", name: "Delaware" },
  { code: "DC", name: "District of Columbia" },
  { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" },
  { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" },
  { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" },
  { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" },
  { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" },
  { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" },
  { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" },
  { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" },
  { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" },
  { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" },
  { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" },
  { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" },
  { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" },
  { code: "VA", name: "Virginia" },
  { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" },
  { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];

export const AU_STATES: RegionOption[] = [
  { code: "ACT", name: "Australian Capital Territory" },
  { code: "NSW", name: "New South Wales" },
  { code: "NT", name: "Northern Territory" },
  { code: "QLD", name: "Queensland" },
  { code: "SA", name: "South Australia" },
  { code: "TAS", name: "Tasmania" },
  { code: "VIC", name: "Victoria" },
  { code: "WA", name: "Western Australia" },
];

export const CA_PROVINCES: RegionOption[] = [
  { code: "AB", name: "Alberta" },
  { code: "BC", name: "British Columbia" },
  { code: "MB", name: "Manitoba" },
  { code: "NB", name: "New Brunswick" },
  { code: "NL", name: "Newfoundland and Labrador" },
  { code: "NS", name: "Nova Scotia" },
  { code: "NT", name: "Northwest Territories" },
  { code: "NU", name: "Nunavut" },
  { code: "ON", name: "Ontario" },
  { code: "PE", name: "Prince Edward Island" },
  { code: "QC", name: "Quebec" },
  { code: "SK", name: "Saskatchewan" },
  { code: "YT", name: "Yukon" },
];

export function regionsForCountry(country: string): RegionOption[] {
  const code = country.trim().toUpperCase();
  if (code === "AU") return AU_STATES;
  if (code === "CA") return CA_PROVINCES;
  return US_STATES;
}

export function normalizeProvinceCode(country: string, raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  const options = regionsForCountry(country);
  const upper = value.toUpperCase();
  const byCode = options.find((item) => item.code === upper);
  if (byCode) return byCode.code;
  const compact = value.toLowerCase().replace(/[^a-z]/g, "");
  const byName = options.find((item) => item.name.toLowerCase().replace(/[^a-z]/g, "") === compact);
  return byName?.code || "";
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function parseShippingDetails(
  body: Record<string, unknown> | null | undefined,
  fallback: { fullName: string; addressLine: string; city?: string | null; region?: string | null; postcode?: string | null; country: string },
): ShippingDetails {
  const nameParts = fallback.fullName.trim().split(/\s+/);
  const firstName = cleanText(body?.firstName, 80) || nameParts[0] || "";
  const lastName = cleanText(body?.lastName, 80) || nameParts.slice(1).join(" ") || firstName;
  const countryCode = fallback.country.trim().toUpperCase();
  const provinceRaw = cleanText(body?.province, 80) || fallback.region || "";
  return {
    firstName,
    lastName,
    address1: cleanText(body?.address1, 180) || cleanText(body?.address, 300) || fallback.addressLine,
    address2: cleanText(body?.address2, 120),
    city: cleanText(body?.city, 80) || fallback.city || "",
    province: normalizeProvinceCode(countryCode, provinceRaw) || provinceRaw,
    zip: cleanText(body?.zip, 20) || fallback.postcode || "",
    countryCode,
    phone: cleanText(body?.phone, 40),
  };
}

export function shippingMissing(details: ShippingDetails): string | null {
  if (!details.firstName || !details.lastName) return "Please enter the first and last name for shipping.";
  if (!details.address1) return "Please enter the street address.";
  if (!details.city) return "Please enter the city.";
  if (!details.province) return "Please choose the state or province.";
  if (!normalizeProvinceCode(details.countryCode, details.province)) {
    return "Please choose a valid state, province, or territory.";
  }
  if (!details.zip) return "Please enter the ZIP or postcode.";
  if (!details.phone) return "Please enter a phone number for shipping.";
  if (!isValidPhone(details.phone)) return "Please enter a valid phone number for shipping.";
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
