import React from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("Burger Budds Gallery | Burgers, Fries & Shakes", "Explore the Burger Budds food gallery with smash burgers, paneer burgers, crinkle fries and shakes. Browse our Gwalior menu and order online.", "/gallery");
import { GlobalHeader } from "@/components/layout/GlobalHeader";
import { GlobalFooter } from "@/components/layout/GlobalFooter";
import { GalleryMenuLink } from "@/components/layout/StoreAwareLinks";
import { SEED_ITEMS } from "@/lib/seed-data";

export default function GalleryPage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface-page text-text-primary">
      <GlobalHeader />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">Burger Budds Gallery</h1>
            <p className="text-xs sm:text-sm text-text-secondary">
              Handcrafted smash burgers, crispy paneer specials, and loaded
              crinkle fries.
            </p>
          </div>
          <GalleryMenuLink />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
          {SEED_ITEMS.map((item) => (
            <div
              key={item.id}
              className="rounded-md overflow-hidden bg-surface-base border border-border-subtle shadow-card"
            >
              <div className="h-52 w-full bg-surface-raised">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.image_url}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <p className="text-sm font-extrabold text-text-primary">
                  {item.name}
                </p>
                <p className="text-xs text-text-secondary mt-1 line-clamp-2">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </main>
      <GlobalFooter />
    </div>
  );
}
