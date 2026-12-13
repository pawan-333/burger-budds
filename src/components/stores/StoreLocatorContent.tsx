"use client";

import React from "react";
import { useApp } from "@/context/AppContext";

export function StoreLocatorContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const { lockedOutletSlug } = useApp();
  if (lockedOutletSlug) return null;
  return <>{children}</>;
}
