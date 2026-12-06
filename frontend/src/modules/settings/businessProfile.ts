import { previewKey } from "../../retailPreview";

export const businessProfileKey = previewKey("priyasaman-pos-business-profile");

const defaultBusinessProfile = {
  name: "Priyasaman Super Mart", type: "Retail Store", phone: "",
  email: "", website: "", address: "", city: "", province: "", postalCode: "", taxRegistrationNumber: "",
  currency: "LKR", vat: "15", fiscal: "January", logo: "",
};

export function loadBusinessProfile(fallbackName = defaultBusinessProfile.name) {
  const defaults = { ...defaultBusinessProfile, name: fallbackName };
  try {
    const raw = localStorage.getItem(businessProfileKey);
    const profile = raw ? { ...defaults, ...JSON.parse(raw) as Partial<typeof defaultBusinessProfile> } : defaults;
    return {
      ...profile,
      name: typeof profile.name === "string" && profile.name.trim() ? profile.name : fallbackName,
      address: typeof profile.address === "string" ? profile.address.trim() : "",
      city: typeof profile.city === "string" ? profile.city.trim() : "",
      province: typeof profile.province === "string" ? profile.province.trim() : "",
      postalCode: typeof profile.postalCode === "string" ? profile.postalCode.trim() : "",
      phone: typeof profile.phone === "string" ? profile.phone.trim() : "",
      email: typeof profile.email === "string" ? profile.email.trim() : "",
      website: typeof profile.website === "string" ? profile.website.trim() : "",
      taxRegistrationNumber: typeof profile.taxRegistrationNumber === "string" ? profile.taxRegistrationNumber.trim() : "",
      logo: typeof profile.logo === "string" && /^data:image\/(?:png|jpeg|webp);base64,/.test(profile.logo) ? profile.logo : "",
    };
  } catch {
    return defaults;
  }
}

export function documentBusiness(fallbackName: string) {
  const { name, logo, address, city, province, postalCode, phone, email, website, taxRegistrationNumber } = loadBusinessProfile(fallbackName);
  const locality = [city, province, postalCode].filter(Boolean).join(", ");
  return { name, logoUrl: logo, address: [address, locality].filter(Boolean).join("\n"), phone, email, website, taxRegistrationNumber };
}
