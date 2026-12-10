import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/access";
import { detectImageFormat, MAX_MENU_IMAGE_BYTES, MENU_IMAGE_BUCKET } from "@/lib/menu-admin";
import { getMenuBundle } from "@/lib/server-db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const outletSlug = typeof formData.get("outletSlug") === "string" ? String(formData.get("outletSlug")).trim() : undefined;
    const file = formData.get("file");
    const { outlet } = await getMenuBundle(outletSlug || undefined);
    const access = await authorize(outlet.id, false, req);
    if (!access) {
      return NextResponse.json({ error: "Staff access required." }, { status: 403 });
    }
    if (!file || typeof file !== "object" || !("arrayBuffer" in file) || !("size" in file)) {
      return NextResponse.json({ error: "Select a JPG, PNG, or WebP image file." }, { status: 400 });
    }
    const blob = file as Blob;
    if (blob.size <= 0 || blob.size > MAX_MENU_IMAGE_BYTES) {
      return NextResponse.json({ error: "Image must be under 4 MB." }, { status: 400 });
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const format = detectImageFormat(bytes);
    if (!format) {
      return NextResponse.json({ error: "Only JPG, PNG, and WebP images are supported." }, { status: 400 });
    }

    const { client } = access;
    const { error: bucketCheckError } = await client.storage.getBucket(MENU_IMAGE_BUCKET);
    if (bucketCheckError) {
      const { error: createBucketError } = await client.storage.createBucket(MENU_IMAGE_BUCKET, {
        public: true,
        fileSizeLimit: MAX_MENU_IMAGE_BYTES,
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
      });
      if (createBucketError && !/already exists/i.test(createBucketError.message || "")) {
        return NextResponse.json({ error: "Image storage is not ready. Please retry." }, { status: 500 });
      }
    }

    const objectPath = `${outlet.id}/${Date.now()}-${randomUUID()}.${format.ext}`;
    const { error: uploadError } = await client.storage
      .from(MENU_IMAGE_BUCKET)
      .upload(objectPath, bytes, { contentType: format.mime, cacheControl: "31536000", upsert: false });
    if (uploadError) {
      return NextResponse.json({ error: "Could not upload image. Please retry." }, { status: 500 });
    }

    const { data: urlData } = client.storage.from(MENU_IMAGE_BUCKET).getPublicUrl(objectPath);
    if (!urlData?.publicUrl) {
      return NextResponse.json({ error: "Uploaded image URL could not be resolved." }, { status: 500 });
    }

    return NextResponse.json({ ok: true, imageUrl: urlData.publicUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Image upload failed. Please retry." }, { status: 400 });
  }
}
