"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GlobalHeader } from "@/components/layout/GlobalHeader";
import { GlobalFooter } from "@/components/layout/GlobalFooter";
import { useApp } from "@/context/AppContext";
import type { OrderRecord } from "@/types/database";

export default function TrackOrdersPage() {
  const { activeOutlet, lockedOutletSlug } = useApp();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [search, setSearch] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/orders", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load orders");
        const data = await response.json();
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        setState("ready");
      })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, []);

  const query = search.trim().toLowerCase();
  const visibleOrders = query
    ? orders.filter(
        (order) =>
          (order.order_no || order.id).toLowerCase().includes(query) ||
          order.status.toLowerCase().replace(/_/g, " ").includes(query)
      )
    : orders;

  return (
    <div className="min-h-screen flex flex-col bg-surface-page text-text-primary">
      <GlobalHeader />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 space-y-5">
        <h1 className="text-2xl font-extrabold">Track Your Burger Budds Orders</h1>
        <p className="text-sm text-text-secondary">Orders placed in this browser or linked to your signed-in account appear here.</p>
        {orders.length > 0 && (
          <label className="block">
            <span className="sr-only">Filter your orders by order number or status</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your orders by Order ID or status (e.g. preparing)"
              className="w-full min-h-[44px] rounded-xs border border-border-muted bg-surface-base px-3.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-secondary"
            />
          </label>
        )}
        <div aria-live="polite" className="space-y-3">
          {state === "loading" && <p role="status">Loading your orders…</p>}
          {state === "error" && <p role="alert">Unable to load your orders. Please refresh and try again.</p>}
          {state === "ready" && orders.length === 0 && (
            <p className="text-sm text-text-secondary">
              No orders found on this browser. Orders placed here or under your signed-in account show up automatically.
            </p>
          )}
          {state === "ready" && orders.length > 0 && visibleOrders.length === 0 && (
            <p className="text-sm text-text-secondary">No matching orders found for &ldquo;{search}&rdquo;.</p>
          )}
          {visibleOrders.map((order) => (
            <Link key={order.id} href={`/track/${encodeURIComponent(order.id)}`} className="block p-5 rounded-md bg-surface-base border border-border-subtle shadow-card hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
              <span className="font-extrabold">Order {order.order_no || order.id}</span>
              <span className="block text-sm text-text-secondary capitalize">{order.status.replace(/_/g, " ")}</span>
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-5 pt-2">
          <Link href={`/order/${lockedOutletSlug || activeOutlet.slug}`} className="inline-flex min-h-[44px] items-center font-bold text-brand-secondary hover:underline">
            Browse Menu ({activeOutlet.area})
          </Link>
          {!lockedOutletSlug && (
            <Link href="/stores" className="inline-flex min-h-[44px] items-center font-bold text-text-secondary hover:text-brand-secondary hover:underline">
              Change Store
            </Link>
          )}
        </div>
      </main>
      <GlobalFooter />
    </div>
  );
}
