export const MENU_IMAGE_BUCKET = "menu-images";
export const MAX_MENU_IMAGE_BYTES = 4 * 1024 * 1024;
export const ALLOWED_DIETS = ["veg", "nonveg", "egg"] as const;
export type MenuDiet = (typeof ALLOWED_DIETS)[number];

export interface ValidatedAddonItemInput {
  name: string;
  price: number;
  diet: MenuDiet;
}

export interface ValidatedAddonGroupInput {
  name: string;
  min_select: number;
  max_select: number;
  addons: ValidatedAddonItemInput[];
}

export interface ValidatedNewItemInput {
  categoryId: string;
  name: string;
  description: string;
  price: number;
  diet: MenuDiet;
  imageUrl: string;
}

/** Detect safe raster image format using magic bytes so SVG/HTML cannot masquerade as images. */
export function detectImageFormat(
  bytes: Uint8Array
): { ext: "jpg" | "png" | "webp"; mime: "image/jpeg" | "image/png" | "image/webp" } | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

/** Accept only relative app asset paths or clean HTTPS URLs (blocks javascript:/data:/http:). */
export function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024 || /[\s\u0000-\u001f]/.test(trimmed)) return null;
  if (trimmed.startsWith("/")) {
    return trimmed.startsWith("//") ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function validateNewItemPayload(body: Record<string, unknown>): ValidatedNewItemInput | { error: string } {
  const categoryId = typeof body.categoryId === "string" ? body.categoryId.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const price = Number(body.price);
  const diet = body.diet as MenuDiet;

  if (!categoryId) return { error: "Select a category for the new item." };
  if (name.length < 2 || name.length > 100) return { error: "Item name must be 2 to 100 characters." };
  if (description.length > 400) return { error: "Description must be 400 characters or fewer." };
  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    return { error: "Enter a valid price greater than 0." };
  }
  if (!ALLOWED_DIETS.includes(diet)) return { error: "Select veg, non-veg, or egg." };

  const rawImage = typeof body.image_url === "string" ? body.image_url.trim() : "";
  const imageUrl = rawImage ? sanitizeImageUrl(rawImage) : "/logo.png";
  if (!imageUrl) return { error: "Provide a valid HTTPS image URL or upload an image file." };

  return {
    categoryId,
    name,
    description,
    price: Math.round(price * 100) / 100,
    diet,
    imageUrl,
  };
}

export function validateAddonGroupsPayload(rawGroups: unknown): ValidatedAddonGroupInput[] | { error: string } {
  if (!Array.isArray(rawGroups)) return { error: "Add-on groups must be a list." };
  if (rawGroups.length > 15) return { error: "Maximum 15 custom add-on groups per item." };

  const cleaned: ValidatedAddonGroupInput[] = [];
  for (const rawGroup of rawGroups) {
    if (!rawGroup || typeof rawGroup !== "object") return { error: "Invalid add-on group." };
    const group = rawGroup as Record<string, unknown>;
    const name = typeof group.name === "string" ? group.name.trim() : "";
    const minSelect = Number(group.min_select ?? 0);
    const maxSelect = Number(group.max_select ?? 1);
    if (name.length < 1 || name.length > 60) return { error: "Add-on group name must be 1 to 60 characters." };
    if (!Number.isInteger(minSelect) || minSelect < 0 || minSelect > 20) {
      return { error: `Invalid minimum selection for "${name}".` };
    }
    if (!Number.isInteger(maxSelect) || maxSelect < 1 || maxSelect > 20 || maxSelect < minSelect) {
      return { error: `Maximum selection must be >= minimum for "${name}".` };
    }
    if (!Array.isArray(group.addons) || group.addons.length === 0 || group.addons.length > 30) {
      return { error: `Add at least 1 option inside "${name}" (max 30).` };
    }
    const addons: ValidatedAddonItemInput[] = [];
    for (const rawAddon of group.addons) {
      if (!rawAddon || typeof rawAddon !== "object") return { error: `Invalid option in "${name}".` };
      const addon = rawAddon as Record<string, unknown>;
      const addonName = typeof addon.name === "string" ? addon.name.trim() : "";
      const addonPrice = Number(addon.price ?? 0);
      const diet = (ALLOWED_DIETS.includes(addon.diet as MenuDiet) ? addon.diet : "veg") as MenuDiet;
      if (addonName.length < 1 || addonName.length > 60) {
        return { error: `Add-on option name must be 1 to 60 characters in "${name}".` };
      }
      if (!Number.isFinite(addonPrice) || addonPrice < 0 || addonPrice > 10000) {
        return { error: `Enter a valid add-on price (0 or higher) for "${addonName}".` };
      }
      addons.push({
        name: addonName,
        price: Math.round(addonPrice * 100) / 100,
        diet,
      });
    }
    cleaned.push({ name, min_select: minSelect, max_select: maxSelect, addons });
  }
  return cleaned;
}

export function isMissingCatalogError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return Boolean(
    (error.code === "PGRST205" && /(?:public\.)?(?:outlet_menu_items|menu_items)/.test(error.message || "")) ||
      (error.code === "42P01" && /relation ["']?(?:public\.)?(?:outlet_menu_items|menu_items)["']? does not exist/.test(error.message || ""))
  );
}

export function isStandardSyntheticAddonGroup(group: { id?: string }): boolean {
  return typeof group.id === "string" && group.id.startsWith("bb-addon-");
}
