"use client";

import Link from "next/link";
import { Utensils } from "lucide-react";
import { useApp } from "@/context/AppContext";

export function AboutOutletCta() {
  const { activeOutlet, lockedOutletSlug } = useApp();
  const slug = lockedOutletSlug || activeOutlet.slug;
  const label = activeOutlet.area ? `${activeOutlet.area} Outlet` : "Menu";
  return (
    <Link
      href={`/order/${slug}`}
      className="min-h-[44px] px-6 py-2.5 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-sm inline-flex items-center gap-2 shadow-1"
    >
      <Utensils className="w-4 h-4" />
      <span>Order Now from {label}</span>
    </Link>
  );
}

export function FaqsDeliveryRadiusText() {
  const { activeOutlet } = useApp();
  const radius = activeOutlet.delivery_radius_km || 5;
  const area = activeOutlet.area || "local";
  return (
    <p className="text-xs text-text-secondary">
      We deliver within a {radius} km radius of our {area} outlet to ensure
      every burger arrives piping hot and crispy.
    </p>
  );
}

export function GalleryMenuLink() {
  const { activeOutlet, lockedOutletSlug } = useApp();
  return (
    <Link
      href={`/order/${lockedOutletSlug || activeOutlet.slug}`}
      className="min-h-[44px] px-5 py-2 rounded-xs bg-brand-primary text-text-onPrimary font-extrabold text-xs sm:text-sm inline-flex items-center"
    >
      Order Full Menu →
    </Link>
  );
}

export function ContactStoreLink() {
  const { activeOutlet, lockedOutletSlug } = useApp();
  if (lockedOutletSlug) {
    return (
      <div className="space-y-1 text-sm">
        <p className="font-bold">{activeOutlet.name}</p>
        <p className="text-text-secondary">{activeOutlet.address}</p>
        {activeOutlet.phone && (
          <p>
            Outlet phone:{" "}
            <a href={`tel:${activeOutlet.phone}`} className="underline font-bold">
              {activeOutlet.phone}
            </a>
          </p>
        )}
      </div>
    );
  }
  return (
    <Link href="/stores" className="underline">
      Find outlet contact details
    </Link>
  );
}
