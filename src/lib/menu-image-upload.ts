"use client";

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024;
const MAX_DIMENSION = 1000;

/** Resize and compress camera/gallery photos cleanly before uploading to Supabase Storage. */
export async function prepareItemImageFile(file: File): Promise<File> {
  if (!file || file.size <= 0) throw new Error("Choose an image file first.");
  if (file.size > MAX_RAW_FILE_BYTES) throw new Error("Image file is too large (max 15 MB).");
  const lowerName = file.name.toLowerCase();
  const validType =
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(lowerName);
  if (!validType) throw new Error("Only JPG, PNG, and WebP images are supported.");

  if (typeof document === "undefined" || typeof Image === "undefined") {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not read this image file."));
      element.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return file;

    const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    if (scale === 1 && file.size <= 1.5 * 1024 * 1024 && ["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const preferPng = file.type === "image/png";
    const targetMime = preferPng ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), targetMime, 0.86)
    );
    if (!blob || blob.size === 0) return file;
    // If PNG stayed huge, re-encode as compact JPEG so serverless upload stays well under limits.
    if (preferPng && blob.size > 1.8 * 1024 * 1024) {
      const jpgBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), "image/jpeg", 0.86)
      );
      if (jpgBlob && jpgBlob.size > 0) {
        return new File([jpgBlob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
      }
    }
    const ext = targetMime === "image/png" ? ".png" : ".jpg";
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ext, { type: targetMime });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadMenuItemImage(
  file: File,
  outletSlug: string,
  bearerToken?: string
): Promise<string> {
  const prepared = await prepareItemImageFile(file);
  const body = new FormData();
  body.append("outletSlug", outletSlug);
  body.append("file", prepared);

  const headers: Record<string, string> = {};
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;

  const res = await fetch("/api/menu/image", {
    method: "POST",
    headers,
    body,
  });
  const data = await res.json();
  if (!res.ok || !data.imageUrl) {
    throw new Error(data.error || "Image upload failed. Please retry.");
  }
  return data.imageUrl as string;
}
