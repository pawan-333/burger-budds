"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Check,
  Coins,
  CreditCard,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
} from "lucide-react";
import { GlobalHeader } from "@/components/layout/GlobalHeader";
import { CancellationPolicyFooter } from "@/components/layout/OrderPageFooter";
import { DietBadge } from "@/components/ui/DietBadge";
import { useApp } from "@/context/AppContext";
import {
  SEED_COUPONS,
} from "@/lib/seed-data";
import { outletHours } from "@/lib/outlet-hours";
import {
  computeAutoDiscount,
  FREE_DELIVERY_MINIMUM,
  getAutoDiscountRule,
  HANDLING_CHARGE,
} from "@/lib/pricing";
import {
  BillBreakdown,
  Coupon,
  MenuItem,
  Outlet,
  PaymentMethod,
} from "@/types/database";

export default function CheckoutPage() {
  const router = useRouter();
  const {
    hydrated,
    lockedOutletSlug,
    activeOutlet,
    orderType,
    setOrderType,
    cartItems,
    updateLineQty,
    updateSimpleItemQty,
    clearCart,
    cartSubtotal,
    specialInstructions,
    setSpecialInstructions,
    couponCode,
    setCouponCode,
    useWallet,
    setUseWallet,
    marketingOptIn,
    setMarketingOptIn,
    user,
    openAuthModal,
    selectedAddress,
    openAddressModal,
    notifyRealtimeUpdate,
  } = useApp();

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>(() =>
    getAutoDiscountRule(activeOutlet).allowLegacyCoupons ? SEED_COUPONS : []
  );
  const [pricingOutlet, setPricingOutlet] = useState<Outlet | null>(null);
  const outletForPricing = pricingOutlet?.slug === activeOutlet.slug ? pricingOutlet : activeOutlet;
  const outletStatus = outletHours(outletForPricing);
  const isStoreOpen = outletStatus.open;
  const autoOffer = getAutoDiscountRule(outletForPricing);
  const visibleCoupons = autoOffer.allowLegacyCoupons ? coupons : [];
  const effectiveCouponCode = autoOffer.allowLegacyCoupons ? couponCode : null;
  const [showInstructionsBox, setShowInstructionsBox] = useState<boolean>(
    Boolean(specialInstructions)
  );
  const [showAllCoupons, setShowAllCoupons] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [onlineEnabled, setOnlineEnabled] = useState(false);
  const [testPayment, setTestPayment] = useState(false);
  const [paymentSetup, setPaymentSetup] = useState<"loading" | "ready" | "pending" | "error">("loading");
  useEffect(() => {
    let active = true;
    fetch("/api/payments/cashfree", { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); }).then((data) => { if (active) { setOnlineEnabled(data.enabled === true); setTestPayment(data.mode === "sandbox"); setPaymentSetup(data.enabled === true ? "ready" : "pending"); } })
      .catch(() => { if (active) setPaymentSetup("error"); });
    return () => { active = false; };
  }, []);
  const [pickupPhone, setPickupPhone] = useState("");
  const requestIdentity = useRef<{ signature: string; key: string } | null>(null);
  const billRequest = useRef(0);

  const [bill, setBill] = useState<BillBreakdown | null>(null);
  const [loadingBill, setLoadingBill] = useState<boolean>(false);
  const [billError, setBillError] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Clear coupons and stale codes when outlet disables legacy coupons
  useEffect(() => {
    if (!autoOffer.allowLegacyCoupons) {
      setCoupons([]);
      if (couponCode) setCouponCode(null);
    }
  }, [autoOffer.allowLegacyCoupons, couponCode, setCouponCode]);

  // Fetch live menu & coupons only after persisted activeOutlet hydrates
  useEffect(() => {
    if (!hydrated) return;
    setMenuItems([]);
    setPricingOutlet(null);
    const controller = new AbortController();
    fetch(`/api/menu?outlet=${activeOutlet.slug}`, { cache: "no-store", signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.outlet && data.outlet.slug !== activeOutlet.slug) return;
        if (Array.isArray(data.items)) setMenuItems(data.items);
        if (Array.isArray(data.coupons)) setCoupons(data.coupons);
        if (data.outlet?.slug === activeOutlet.slug) setPricingOutlet(data.outlet);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hydrated, activeOutlet.slug]);

  // Recompute server-side bill whenever cart/coupon/wallet/address/orderType changes
  const fetchServerBill = useCallback(async () => {
    const request = ++billRequest.current;
    setBill(null);
    setBillError(null);
    if (cartItems.length === 0) {
      setLoadingBill(false);
      return;
    }
    setLoadingBill(true);
    try {
      const payload = {
        outletSlug: activeOutlet.slug,
        activeOutlet,
    orderType,
        couponCode: effectiveCouponCode,
        useWallet,
        walletBalance: user?.wallet_balance ?? 150,
        distanceKm: selectedAddress?.distance_km ?? 1.5,
        items: cartItems.map((line) => ({
          itemId: line.itemId,
          variantId: line.variant?.id || null,
          addonIds: line.addons.map((a) => a.id),
          qty: line.qty,
        })),
      };
      const res = await fetch("/api/cart/price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Could not confirm your bill. Please retry.");
      const data: BillBreakdown = await res.json();
      if (request === billRequest.current) setBill(data);
    } catch {
      if (request === billRequest.current) setBillError("Could not confirm your bill. Please retry.");
    } finally {
      if (request === billRequest.current) setLoadingBill(false);
    }
  }, [
    cartItems,
    activeOutlet,
    orderType,
    effectiveCouponCode,
    useWallet,
    user?.wallet_balance,
    selectedAddress?.distance_km,
  ]);

  useEffect(() => {
    fetchServerBill();
  }, [fetchServerBill]);

  // Upsell items ("Craving More?" carousel — items not yet in cart)
  const upsellItems = useMemo(() => {
    const inCartIds = new Set(cartItems.map((c) => c.itemId));
    return menuItems.filter((m) => m.is_available && !inCartIds.has(m.id));
  }, [menuItems, cartItems]);

  const handlePlaceOrder = async () => {
    setOrderError(null);

    if (!isStoreOpen) {
      setOrderError(`${outletForPricing.name} is currently closed (${outletStatus.label}). Please try again during store hours.`);
      return;
    }

    if (orderType === "delivery" && !selectedAddress) {
      openAddressModal();
      return;
    }

    if (orderType === "takeaway" && !/^[6-9]\d{9}$/.test(pickupPhone)) {
      setOrderError("Please enter your 10-digit mobile number for pickup updates."); return;
    }

    if (!bill || loadingBill) {
      setOrderError("Please wait for your bill to be confirmed, or retry the bill calculation.");
      return;
    }

    setPlacingOrder(true);
    try {
      const signature = JSON.stringify({ user: user?.id || "guest", outlet: activeOutlet.slug, cartItems, selectedAddress, orderType, couponCode: effectiveCouponCode, specialInstructions, pickupPhone, paymentMethod, useWallet });
      if (requestIdentity.current?.signature !== signature) requestIdentity.current = { signature, key: crypto.randomUUID() };
      const idempotencyKey = requestIdentity.current.key;
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          outletSlug: activeOutlet.slug,
          customerName: user?.name || "Guest Customer",
          customerPhone: orderType === "takeaway" ? pickupPhone : selectedAddress?.phone,
          activeOutlet,
    orderType,
          address: orderType === "delivery" ? selectedAddress : null,
          couponCode: effectiveCouponCode,
          useWallet,
          walletBalance: 0,
          paymentMethod,
          specialInstructions,
          marketingOptIn,
          items: cartItems.map((line) => ({
            itemId: line.itemId,
            variantId: line.variant?.id || null,
            addonIds: line.addons.map((a) => a.id),
            qty: line.qty,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setOrderError(data.error || "Could not place order. Please try again.");
        setPlacingOrder(false);
        return;
      }

      // Broadcast to Merchant App (/merchant) in real time!
      if (paymentMethod === "cod") notifyRealtimeUpdate("order_created", data.order);
      clearCart();
      router.push(`/track/${data.order.id}${paymentMethod === "cashfree" ? "?pay=1" : ""}`);
    } catch {
      setOrderError("Network error while placing your order. Please retry.");
      setPlacingOrder(false);
    }
  };

  const feeRules = outletForPricing.delivery_fee_rules;
  const estimatedDiscount = computeAutoDiscount(cartSubtotal, autoOffer);
  const autoOfferShortfall = Math.max(0, Math.ceil(autoOffer.minOrder - cartSubtotal));
  const discount = bill?.discount ?? estimatedDiscount;
  const estimatedDeliveryFee = orderType !== "delivery" || cartSubtotal >= FREE_DELIVERY_MINIMUM
    ? 0
    : Number(feeRules.base_fee) + Math.max(0, Math.ceil((selectedAddress?.distance_km ?? 1.5) - 3)) * Number(feeRules.per_km_above_3km);
  const tax = bill?.tax ?? 0;
  const deliveryFee = bill?.deliveryFee ?? estimatedDeliveryFee;
  const platformFee = bill?.platformFee ?? HANDLING_CHARGE;
  const grandTotal = bill?.grandTotal ?? cartSubtotal - discount + tax + deliveryFee + platformFee;
  const walletBalance = user?.wallet_balance ?? 150;

  return (
    <div className="min-h-screen flex flex-col bg-surface-page text-text-primary">
      <GlobalHeader totalMenuItems={menuItems.length} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-5 pb-28">
        {/* Top Back Link */}
        <div className="mb-4 flex items-center justify-between">
          <Link
            href={`/order/${activeOutlet.slug}`}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-brand-secondary hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {activeOutlet.name} Menu</span>
          </Link>

          <div className="inline-flex rounded-xs border border-border-muted bg-surface-base p-0.5">
            <button
              type="button"
              onClick={() => setOrderType("delivery")}
              className={`px-3 py-1 rounded-xs text-xs font-extrabold transition duration-fast ${
                orderType === "delivery"
                  ? "bg-brand-secondary text-text-onSecondary"
                  : "text-text-secondary"
              }`}
            >
              Delivery
            </button>
            <button
              type="button"
              onClick={() => setOrderType("takeaway")}
              className={`px-3 py-1 rounded-xs text-xs font-extrabold transition duration-fast ${
                orderType === "takeaway"
                  ? "bg-brand-secondary text-text-onSecondary"
                  : "text-text-secondary"
              }`}
            >
              Takeaway
            </button>
          </div>
        </div>

        {cartItems.length === 0 ? (
          <div className="p-10 rounded-md bg-surface-base border border-border-subtle text-center space-y-4 shadow-card max-w-lg mx-auto my-8">
            <div className="w-14 h-14 rounded-pill bg-brand-primarySoft text-text-primary mx-auto flex items-center justify-center">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-extrabold">Your Cart is Empty</h1>
            <p className="text-xs sm:text-sm text-text-secondary">
              Looks like you haven&apos;t added any smash burgers or peri-peri
              fries yet!
            </p>
            <Link
              href={`/order/${activeOutlet.slug}`}
              className="min-h-[44px] px-6 py-2.5 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-sm inline-flex items-center gap-2 shadow-1"
            >
              <span>Browse Burger Budds Menu</span>
            </Link>
          </div>
        ) : (
          <>
          {!isStoreOpen && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-md bg-status-errorSoft border border-status-error/30 text-status-error text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                {outletForPricing.name} is currently closed ({outletStatus.label}). New orders are paused until the store reopens.
              </span>
              {!lockedOutletSlug && (
                <Link href="/stores" className="underline font-extrabold text-status-error">
                  Check open stores
                </Link>
              )}
            </div>
          )}
          {/* Desktop: Two Columns (Left: Items/Upsell/Savings, Right: Delivery + Bill + CTA) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN */}
            <div className="lg:col-span-7 space-y-5">
              {/* SECTION 1: Items Added */}
              <section
                aria-labelledby="checkout-items-heading"
                className="rounded-md bg-surface-base border border-border-subtle p-4 sm:p-5 shadow-card space-y-4"
              >
                <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                  <h1
                    id="checkout-items-heading"
                    className="text-base sm:text-lg font-extrabold uppercase tracking-wide"
                  >
                    1. Items Added ({cartItems.reduce((s, i) => s + i.qty, 0)})
                  </h1>
                  <span className="text-xs font-bold text-brand-secondary">
                    {activeOutlet.area}
                  </span>
                </div>

                <div className="divide-y divide-border-subtle">
                  {cartItems.map((line) => {
                    const variantExtra = line.variant?.price_delta || 0;
                    const addonsExtra = line.addons.reduce(
                      (s, a) => s + a.price,
                      0
                    );
                    const unitPrice =
                      line.basePrice + variantExtra + addonsExtra;
                    const lineTotal = unitPrice * line.qty;

                    return (
                      <div
                        key={line.cartItemId}
                        className="py-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5">
                            <DietBadge diet={line.diet} size="sm" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-text-primary">
                              {line.name}
                            </p>
                            {line.variant && (
                              <p className="text-xs font-semibold text-text-secondary">
                                Size: {line.variant.name}
                              </p>
                            )}
                            {line.addons.length > 0 && (
                              <p className="text-xs text-text-muted">
                                Add-ons:{" "}
                                {line.addons.map((a) => a.name).join(", ")}
                              </p>
                            )}
                            {line.note && (
                              <p className="text-xs font-semibold text-brand-secondary mt-0.5">
                                Note: {line.note}
                              </p>
                            )}
                            <p className="text-xs font-bold text-text-secondary mt-0.5">
                              ₹{unitPrice} each
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {/* Yellow Stepper */}
                          <div className="h-9 rounded-xs bg-brand-primary text-text-onPrimary font-extrabold text-xs flex items-center border border-text-primary/15 shadow-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateLineQty(line.cartItemId, -1)
                              }
                              aria-label={`Decrease quantity of ${line.name}`}
                              className="w-8 h-full flex items-center justify-center text-sm hover:bg-brand-primaryHover"
                            >
                              −
                            </button>
                            <span className="px-2 font-extrabold">
                              {line.qty}
                            </span>
                            <button
                              type="button"
                              disabled={!isStoreOpen}
                              onClick={() =>
                                isStoreOpen && updateLineQty(line.cartItemId, 1)
                              }
                              aria-label={isStoreOpen ? `Increase quantity of ${line.name}` : `${line.name} — Outlet closed`}
                              className="w-8 h-full flex items-center justify-center text-sm hover:bg-brand-primaryHover disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              +
                            </button>
                          </div>

                          <span className="w-16 text-right text-sm font-extrabold text-text-primary">
                            ₹{lineTotal}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Action Buttons: "Add More Items" + "Add Special Instructions" */}
                <div className="pt-2 flex flex-wrap items-center gap-3 border-t border-border-subtle">
                  <Link
                    href={`/order/${activeOutlet.slug}`}
                    className="min-h-[40px] px-3.5 py-2 rounded-xs bg-surface-raised hover:bg-brand-secondarySoft text-brand-secondary font-extrabold text-xs inline-flex items-center gap-1.5 border border-border-muted transition duration-fast"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add More Items</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setShowInstructionsBox((p) => !p)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xs bg-surface-raised hover:bg-brand-primarySoft text-text-primary font-extrabold text-xs inline-flex items-center gap-1.5 border border-border-muted transition duration-fast"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 text-brand-secondary" />
                    <span>Add Special Instructions</span>
                  </button>
                </div>

                {showInstructionsBox && (
                  <div className="pt-1">
                    <label
                      htmlFor="cooking-instructions"
                      className="block text-xs font-bold text-text-secondary mb-1"
                    >
                      Cooking / Delivery Note for Burger Budds Kitchen
                    </label>
                    <textarea
                      id="cooking-instructions"
                      rows={2}
                      value={specialInstructions}
                      onChange={(e) => setSpecialInstructions(e.target.value)}
                      placeholder="e.g. Make burger extra spicy, no raw onions, send extra peri-peri seasoning..."
                      className="w-full p-3 rounded-xs border border-border-muted text-xs font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-secondary"
                    />
                  </div>
                )}
              </section>

              {/* SECTION 2: Craving More? (Horizontal Carousel of Upsell Items with + Button) */}
              {upsellItems.length > 0 && isStoreOpen && (
                <section
                  aria-labelledby="craving-more-heading"
                  className="rounded-md bg-surface-base border border-border-subtle p-4 sm:p-5 shadow-card space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h2
                      id="craving-more-heading"
                      className="text-sm sm:text-base font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                    >
                      <Sparkles className="w-4 h-4 text-brand-secondary" />
                      <span>2. Craving More?</span>
                    </h2>
                    <span className="text-xs font-semibold text-text-muted">
                      Complete your meal
                    </span>
                  </div>

                  <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
                    {upsellItems.slice(0, 6).map((up) => (
                      <div
                        key={up.id}
                        className="w-44 shrink-0 rounded-sm border border-border-subtle bg-surface-raised p-2.5 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="relative h-24 w-full rounded-xs overflow-hidden bg-surface-base mb-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={up.image_url || "/logo.png"}
                              alt={up.name}
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset.fallbackApplied) {
                                  img.dataset.fallbackApplied = "1";
                                  img.src = "/logo.png";
                                  img.className = "w-full h-full object-contain p-3 bg-surface-base";
                                }
                              }}
                              className={`w-full h-full ${up.image_url ? "object-cover" : "object-contain p-3"}`}
                            />
                            <span className="absolute top-1.5 left-1.5 bg-surface-base/90 p-0.5 rounded-xs">
                              <DietBadge diet={up.diet} size="sm" />
                            </span>
                          </div>
                          <p className="text-xs font-extrabold text-text-primary line-clamp-2">
                            {up.name}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs font-extrabold text-text-primary">
                            ₹{up.price}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateSimpleItemQty(up, 1)}
                            aria-label={`Add ${up.name} to cart`}
                            className="min-h-[34px] px-2.5 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs inline-flex items-center gap-1 shadow-1"
                          >
                            <span>+</span>
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* SECTION 3: Savings Corner (Automatic Outlet Offer + Eligible Coupons + BB Coins Wallet) */}
              <section
                aria-labelledby="savings-corner-heading"
                className="rounded-md bg-surface-base border border-border-subtle p-4 sm:p-5 shadow-card space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2
                    id="savings-corner-heading"
                    className="text-sm sm:text-base font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                  >
                    <Tag className="w-4 h-4 text-brand-secondary" />
                    <span>3. Savings Corner</span>
                  </h2>
                  {visibleCoupons.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllCoupons((p) => !p)}
                      className="text-xs font-extrabold text-brand-secondary underline"
                    >
                      {showAllCoupons ? "Show Less" : "View All Offers"}
                    </button>
                  )}
                </div>

                {/* Automatic Outlet Discount Card */}
                <div
                  className={`p-3.5 rounded-xs border flex items-center justify-between gap-3 ${
                    discount > 0 && !bill?.couponCode
                      ? "border-status-open bg-status-openSoft/50"
                      : "border-border-subtle bg-surface-raised"
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-xs bg-brand-primary text-text-onPrimary text-xs font-extrabold">
                        AUTO {autoOffer.percent}% OFF
                      </span>
                      <span className="text-xs font-extrabold text-text-primary">
                        {autoOffer.percent}% OFF up to ₹{autoOffer.maxDiscount} on ₹{autoOffer.minOrder}+
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-text-secondary">
                      {bill?.couponCode
                        ? `Eligible on ₹${autoOffer.minOrder}+ — ${bill.couponCode} gives you a bigger discount`
                        : estimatedDiscount > 0
                          ? `Applied automatically! Saving ₹${discount} on this order (max ₹${autoOffer.maxDiscount})`
                          : `Add items worth ₹${autoOfferShortfall} more to unlock ${autoOffer.percent}% OFF up to ₹${autoOffer.maxDiscount}`}
                    </p>
                  </div>

                  <span
                    className={`min-h-[34px] px-3 rounded-xs text-xs font-extrabold inline-flex items-center shrink-0 ${
                      discount > 0 && !bill?.couponCode
                        ? "bg-status-open text-text-onSecondary"
                        : "bg-surface-base text-text-muted border border-border-muted"
                    }`}
                  >
                    {discount > 0 && !bill?.couponCode
                      ? "Applied ✓"
                      : bill?.couponCode
                        ? "Coupon active"
                        : `Min ₹${autoOffer.minOrder}`}
                  </span>
                </div>

                {/* Coupons List */}
                {visibleCoupons.length > 0 && (
                  <div className="space-y-2.5">
                    {(showAllCoupons ? visibleCoupons : visibleCoupons.slice(0, 2)).map(
                      (coupon) => {
                        const shortfall = Math.max(
                          0,
                          Math.ceil(coupon.min_order - cartSubtotal)
                        );
                        const canApply = shortfall === 0;
                        const isApplied = couponCode === coupon.code;

                        return (
                          <div
                            key={coupon.id}
                            className={`p-3.5 rounded-xs border flex items-center justify-between gap-3 ${
                              isApplied
                                ? "border-status-open bg-status-openSoft/50"
                                : "border-border-subtle bg-surface-raised"
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-xs bg-brand-primary text-text-onPrimary text-xs font-extrabold">
                                  {coupon.code}
                                </span>
                                <span className="text-xs font-extrabold text-text-primary">
                                  {coupon.title}
                                </span>
                              </div>
                              <p className="text-[11px] font-medium text-text-secondary">
                                {canApply
                                  ? coupon.description
                                  : `Add items worth ₹${shortfall} more to apply`}
                              </p>
                            </div>

                            {isApplied ? (
                              <button
                                type="button"
                                onClick={() => setCouponCode(null)}
                                className="min-h-[38px] px-3 rounded-xs bg-status-open text-text-onSecondary text-xs font-extrabold shrink-0"
                              >
                                Applied ✓ (Remove)
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!canApply}
                                onClick={() => setCouponCode(coupon.code)}
                                className="min-h-[38px] px-4 rounded-xs bg-brand-primary hover:bg-brand-primaryHover disabled:bg-surface-base disabled:text-text-muted disabled:border disabled:border-border-muted text-text-onPrimary text-xs font-extrabold shrink-0 transition duration-fast"
                              >
                                Apply
                              </button>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                )}

                {/* Wallet Row: "Available BB Coins: 150 — Use Wallet Balance" */}
                <label className="p-3.5 rounded-xs bg-brand-primarySoft border border-brand-primary flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Coins className="w-5 h-5 text-brand-secondary shrink-0" />
                    <div>
                      <p className="text-xs sm:text-sm font-extrabold text-text-primary">
                        BB Coins — Coming soon
                      </p>
                      <p className="text-[11px] font-medium text-text-secondary">
                        Rewards will be available in a future update
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled
                    checked={useWallet}
                    onChange={(e) => setUseWallet(e.target.checked)}
                    className="w-5 h-5 accent-brand-secondary cursor-pointer"
                  />
                </label>
              </section>
            </div>

            {/* RIGHT COLUMN: Delivery Details + Bill Details + Marketing Opt-in + Sticky CTA */}
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
              {/* SECTION 4: Delivery Details */}
              <section
                aria-labelledby="delivery-details-heading"
                className="rounded-md bg-surface-base border border-border-subtle p-4 sm:p-5 shadow-card space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2
                    id="delivery-details-heading"
                    className="text-sm sm:text-base font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                  >
                    <MapPin className="w-4 h-4 text-brand-secondary" />
                    <span>
                      4.{" "}
                      {orderType === "delivery"
                        ? "Delivery Details"
                        : "Takeaway Pickup Details"}
                    </span>
                  </h2>
                  {orderType === "delivery" && (
                    <button
                      type="button"
                      onClick={openAddressModal}
                      className="text-xs font-extrabold text-brand-secondary underline"
                    >
                      {selectedAddress ? "Change" : "Select Address"}
                    </button>
                  )}
                </div>

                {orderType === "takeaway" ? (
                  <div className="p-3.5 rounded-xs bg-surface-raised border border-border-subtle text-xs space-y-1">
                    <p className="font-extrabold text-text-primary">
                      Self Pickup at {activeOutlet.name}
                    </p>
                    <p className="text-text-secondary">{activeOutlet.address}</p>
                    <label htmlFor="pickup-phone" className="block font-bold pt-2">Mobile number for pickup updates</label>
                    <input id="pickup-phone" type="tel" autoComplete="tel-national" inputMode="numeric" maxLength={10} value={pickupPhone} onChange={(event) => setPickupPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} className="w-full min-h-[44px] rounded-xs border border-border-muted px-3 text-sm" placeholder="10-digit mobile number" />
                    <p className="font-bold text-status-open">
                      Zero Delivery Fee • Ready in ~{activeOutlet.prep_time_min}{" "}
                      Mins
                    </p>
                  </div>
                ) : selectedAddress ? (
                  <div className="p-3.5 rounded-xs bg-brand-secondarySoft/40 border border-brand-secondary/30 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-pill bg-brand-secondary text-text-onSecondary text-[10px] font-extrabold uppercase">
                        {selectedAddress.label}
                      </span>
                      <span className="text-xs font-extrabold text-text-primary">
                        {selectedAddress.locality}, {selectedAddress.city}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-text-secondary">
                      {selectedAddress.house}
                      {selectedAddress.landmark
                        ? `, ${selectedAddress.landmark}`
                        : ""}
                    </p>
                    <p className="text-[11px] font-bold text-text-muted">
                      Phone: {selectedAddress.phone}
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xs bg-surface-raised border border-dashed border-border-muted text-center space-y-2">
                    <p className="text-xs font-bold text-text-secondary">
                      No delivery address selected yet.
                    </p>
                    <button
                      type="button"
                      onClick={openAddressModal}
                      className="min-h-[40px] px-4 py-2 rounded-xs bg-brand-primary text-text-onPrimary font-extrabold text-xs shadow-1"
                    >
                      Select Delivery Address
                    </button>
                  </div>
                )}
              </section>

              {/* SECTION 5: Bill Details (Item Total, Delivery Fee, Handling Charge, Discount, Grand Total) */}
              <section
                aria-labelledby="bill-details-heading"
                className="rounded-md bg-surface-base border border-border-subtle p-4 sm:p-5 shadow-card space-y-3"
              >
                <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
                  <h2
                    id="bill-details-heading"
                    className="text-sm sm:text-base font-extrabold uppercase tracking-wide"
                  >
                    5. Bill Details
                  </h2>
                  {loadingBill && (
                    <Loader2 className="w-4 h-4 animate-spin text-brand-secondary" />
                  )}
                </div>

                <div className="space-y-2 text-xs sm:text-sm font-semibold text-text-secondary">
                  <div className="flex justify-between">
                    <span>Item Total</span>
                    <span className="font-bold text-text-primary">
                      ₹{bill?.itemTotal ?? cartSubtotal}
                    </span>
                  </div>

                  {discount > 0 && (
                    <div className="flex justify-between text-status-open font-bold">
                      <span>{bill?.couponCode ? `Coupon Discount (${bill.couponCode})` : bill ? "20% Discount" : "Estimated 20% Discount"}</span>
                      <span>− ₹{discount}</span>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <span>
                      Delivery Fee{" "}
                      {orderType === "delivery"
                        ? `(Free from ₹${FREE_DELIVERY_MINIMUM})`
                        : ""}
                    </span>
                    <span className="font-bold text-text-primary">
                      {deliveryFee === 0 ? (
                        <span className="text-status-open font-extrabold">
                          FREE
                        </span>
                      ) : (
                        `₹${deliveryFee}`
                      )}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span>Handling Charge</span>
                    <span className="font-bold text-text-primary">
                      ₹{platformFee}
                    </span>
                  </div>

                  {bill && bill.walletUsed > 0 && (
                    <div className="flex justify-between text-brand-secondary font-bold">
                      <span>BB Coins Wallet Used</span>
                      <span>− ₹{bill.walletUsed}</span>
                    </div>
                  )}

                  <div className="pt-2.5 border-t-2 border-border-subtle flex items-center justify-between text-base font-extrabold text-text-primary">
                    <span>Grand Total</span>
                    <span>₹{grandTotal}</span>
                  </div>
                </div>

                {!bill && <p className="text-xs text-text-secondary">Estimated total. Final bill will be confirmed before placing your order.</p>}
                {billError && <p role="alert" className="text-xs text-status-error">{billError} <button type="button" onClick={() => void fetchServerBill()} disabled={loadingBill} className="underline font-bold">Retry</button></p>}

                {/* Payment Method Selector */}
                <div className="pt-3 border-t border-border-subtle space-y-2">
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-text-secondary">
                    Payment Method
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("cod")}
                      className={`min-h-[44px] px-3 py-2 rounded-xs border text-xs font-extrabold flex items-center justify-center gap-1.5 transition duration-fast ${
                        paymentMethod === "cod"
                          ? "border-brand-secondary bg-brand-secondary text-text-onSecondary"
                          : "border-border-muted bg-surface-base text-text-primary"
                      }`}
                    >
                      <Banknote className="w-4 h-4" />
                      <span>Cash on Delivery</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("cashfree")}
                      disabled={!onlineEnabled}
                      aria-label={onlineEnabled ? (testPayment ? "UPI test payment" : "Pay with UPI") : "Online payment not configured"}
                      className={`min-h-[44px] px-3 py-2 rounded-xs border text-xs font-extrabold flex items-center justify-center gap-1.5 transition duration-fast ${
                        paymentMethod === "cashfree"
                          ? "border-brand-secondary bg-brand-secondary text-text-onSecondary"
                          : "border-border-muted bg-surface-base text-text-primary"
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>{onlineEnabled ? (testPayment ? "UPI · Test" : "UPI") : paymentSetup === "loading" ? "UPI · Checking…" : paymentSetup === "error" ? "UPI · Temporarily unavailable" : "UPI · Setup pending"}</span>
                    </button>
                  </div>
                </div>

                {/* SECTION 6: Marketing Opt-in Checkbox (Unchecked by default) */}
                <label className="pt-2 flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-brand-secondary rounded-xs shrink-0"
                  />
                  <span className="text-xs font-medium text-text-secondary leading-snug">
                    Yes, I would like to receive updates and exclusive offers
                    from Burger Budds
                  </span>
                </label>

                {orderError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xs bg-status-errorSoft border border-status-error text-status-error text-xs font-bold flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{orderError}</span>
                  </div>
                )}

                {/* SECTION 7: Sticky CTA ("Select Delivery Address" -> "Pay ₹X") */}
                <div className="pt-2">
                  {!isStoreOpen ? (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[50px] rounded-xs bg-surface-raised border border-border-muted text-text-muted font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-not-allowed"
                    >
                      <span>Outlet Currently Closed</span>
                    </button>
                  ) : orderType === "delivery" && !selectedAddress ? (
                    <button
                      type="button"
                      onClick={openAddressModal}
                      className="w-full min-h-[50px] rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary"
                    >
                      <MapPin className="w-5 h-5" />
                      <span>Select Delivery Address</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={placingOrder}
                      onClick={handlePlaceOrder}
                      className="w-full min-h-[50px] rounded-xs bg-brand-primary hover:bg-brand-primaryHover disabled:opacity-50 text-text-onPrimary font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary transition duration-fast"
                    >
                      {placingOrder ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Placing Your Burger Budds Order...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-5 h-5" />
                          <span>
                            {paymentMethod === "cashfree"
                              ? `Continue to UPI · ₹${grandTotal}`
                              : user
                              ? `Pay ₹${grandTotal} (${
                                  paymentMethod === "cod"
                                    ? "Cash on Delivery"
                                    : "Online Pay"
                                })`
                              : `Place COD Order · ₹${grandTotal}`}
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </section>
            </div>
          </div>
          </>
        )}
      </main>

      {/* Mobile Sticky Bottom CTA Bar */}
      {cartItems.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-surface-base border-t border-border-muted p-3 shadow-floating">
          {!isStoreOpen ? (
            <button
              type="button"
              disabled
              className="w-full min-h-[48px] rounded-xs bg-surface-raised border border-border-muted text-text-muted font-extrabold text-sm flex items-center justify-center cursor-not-allowed"
            >
              Outlet Currently Closed
            </button>
          ) : orderType === "delivery" && !selectedAddress ? (
            <button
              type="button"
              onClick={openAddressModal}
              className="w-full min-h-[48px] rounded-xs bg-brand-primary text-text-onPrimary font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <MapPin className="w-4 h-4" />
              <span>Select Delivery Address</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={placingOrder}
              onClick={handlePlaceOrder}
              className="w-full min-h-[48px] rounded-xs bg-brand-primary text-text-onPrimary font-extrabold text-sm flex items-center justify-between px-5"
            >
              <span>Total: ₹{grandTotal}</span>
              <span>
                {placingOrder
                  ? "Placing Order..."
                  : paymentMethod === "cashfree"
                  ? "Continue to UPI →"
                  : user
                  ? `Pay ₹${grandTotal} →`
                  : `Place COD Order →`}
              </span>
            </button>
          )}
        </div>
      )}

      <CancellationPolicyFooter />
    </div>
  );
}
