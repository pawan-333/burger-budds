import {
  BillBreakdown,
  Coupon,
  MenuItem,
  OrderType,
  Outlet,
} from "@/types/database";

export const FREE_DELIVERY_MINIMUM = 199;
export const AUTO_DISCOUNT_MINIMUM = 299;
export const AUTO_DISCOUNT_PERCENT = 20;
export const AUTO_DISCOUNT_MAX = 80;
export const BADAGAON_OUTLET_SLUG = "burger-budds-badagaon-gwalior";
export const HANDLING_CHARGE = 9;

export interface AutoDiscountRule {
  minOrder: number;
  percent: number;
  maxDiscount: number;
  allowLegacyCoupons: boolean;
}

export const DEFAULT_AUTO_DISCOUNT: AutoDiscountRule = {
  minOrder: AUTO_DISCOUNT_MINIMUM,
  percent: AUTO_DISCOUNT_PERCENT,
  maxDiscount: AUTO_DISCOUNT_MAX,
  allowLegacyCoupons: true,
};

const OUTLET_AUTO_DISCOUNT_OVERRIDES: Record<string, AutoDiscountRule> = {
  [BADAGAON_OUTLET_SLUG]: {
    minOrder: 299,
    percent: 20,
    maxDiscount: 100,
    allowLegacyCoupons: false,
  },
};

/** Return the automatic discount rule and legacy coupon policy for an outlet. */
export function getAutoDiscountRule(
  outlet?: Pick<Outlet, "slug"> | string | null
): AutoDiscountRule {
  const slug = typeof outlet === "string" ? outlet : outlet?.slug;
  if (slug && OUTLET_AUTO_DISCOUNT_OVERRIDES[slug]) {
    return OUTLET_AUTO_DISCOUNT_OVERRIDES[slug];
  }
  return DEFAULT_AUTO_DISCOUNT;
}

/** Calculate automatic cart discount from item subtotal and outlet rule. */
export function computeAutoDiscount(
  itemTotal: number,
  rule: AutoDiscountRule
): number {
  if (itemTotal < rule.minOrder) return 0;
  return Math.min(Math.round((itemTotal * rule.percent) / 100), rule.maxDiscount);
}

export interface ServerCartItemInput {
  itemId: string;
  variantId?: string | null;
  addonIds?: string[];
  qty: number;
}

export function computeServerBill(params: {
  cartItems: ServerCartItemInput[];
  menuItems: MenuItem[];
  outlet: Outlet;
  coupons: Coupon[];
  orderType: OrderType;
  couponCode?: string | null;
  useWallet?: boolean;
  walletBalance?: number;
  distanceKm?: number;
}): BillBreakdown {
  const {
    cartItems,
    menuItems,
    outlet,
    coupons,
    orderType,
    couponCode,
    useWallet = false,
    walletBalance = 0,
    distanceKm = 1.8,
  } = params;

  let itemTotal = 0;
  const unavailableItemIds: string[] = [];

  for (const line of cartItems) {
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 50) throw new Error("Invalid cart quantity.");
    const dbItem = menuItems.find((m) => m.id === line.itemId);
    if (!dbItem) {
      unavailableItemIds.push(line.itemId);
      continue;
    }
    if (!dbItem.is_available) {
      unavailableItemIds.push(dbItem.id);
    }

    let unitPrice = Number(dbItem.price);

    if (line.variantId) {
      const foundVariant = dbItem.variants?.find((v) => v.id === line.variantId);
      if (!foundVariant) throw new Error("Invalid item variant.");
      unitPrice += Number(foundVariant.price_delta);
    }

    if (line.addonIds?.length) {
      if (new Set(line.addonIds).size !== line.addonIds.length) throw new Error("Duplicate add-ons.");
      const allAddons = dbItem.addon_groups?.flatMap((g) => g.addons || []) || [];
      for (const addonId of line.addonIds) {
        const foundAddon = allAddons.find((a) => a.id === addonId);
        if (!foundAddon) throw new Error("Invalid item add-on.");
        unitPrice += Number(foundAddon.price);
      }
    }
    for (const group of dbItem.addon_groups || []) {
      const count = (line.addonIds || []).filter((id) => group.addons.some((addon) => addon.id === id)).length;
      if (count < group.min_select || count > group.max_select) throw new Error("Please review required add-ons.");
    }

    itemTotal += unitPrice * line.qty;
  }

  if (itemTotal === 0) {
    return {
      itemTotal: 0,
      gstPercent: 0,
      tax: 0,
      deliveryFee: 0,
      platformFee: 0,
      discount: 0,
      couponCode: null,
      couponMessage: null,
      walletUsed: 0,
      grandTotal: 0,
      unavailableItemIds,
    };
  }

  const offerRule = getAutoDiscountRule(outlet);

  // Compare the automatic offer with one entered coupon; discounts never stack.
  let couponDiscount = 0;
  let validCoupon: Coupon | null = null;
  let couponMessage: string | null = null;

  if (offerRule.allowLegacyCoupons && couponCode && couponCode.trim().length > 0) {
    const normalized = couponCode.trim().toUpperCase();
    const coupon = coupons.find(
      (c) => c.code.toUpperCase() === normalized && c.is_active &&
        (!c.outlet_id || c.outlet_id === outlet.id) && (!c.approval_status || c.approval_status === "approved") &&
        (!c.starts_at || new Date(c.starts_at).getTime() <= Date.now()) &&
        (!c.ends_at || new Date(c.ends_at).getTime() > Date.now())
    );
    if (!coupon) {
      couponMessage = `Coupon "${normalized}" is invalid or expired.`;
    } else if (itemTotal < coupon.min_order) {
      const diff = Math.ceil(coupon.min_order - itemTotal);
      couponMessage = `Add items worth ₹${diff} more to apply ${coupon.code}`;
    } else {
      validCoupon = coupon;
      if (coupon.type === "flat") {
        couponDiscount = Math.min(coupon.value, itemTotal);
      } else if (coupon.type === "percent") {
        const raw = Math.round((itemTotal * coupon.value) / 100);
        couponDiscount = coupon.max_discount ? Math.min(raw, coupon.max_discount) : raw;
      }
      if (coupon.type === "fixed_price") couponDiscount = Math.max(0, itemTotal - coupon.value);
    }
  }

  const automaticDiscount = computeAutoDiscount(itemTotal, offerRule);
  let discount = 0;
  let appliedCode: string | null = null;
  if (automaticDiscount > 0 && automaticDiscount >= couponDiscount) {
    discount = automaticDiscount;
    couponMessage = `${offerRule.percent}% offer applied! You saved ₹${discount}`;
  } else if (validCoupon) {
    discount = couponDiscount;
    appliedCode = validCoupon.code;
    couponMessage = `Coupon ${validCoupon.code} applied! You saved ₹${discount}`;
  }

  const gstPercent = 0;
  const tax = 0;

  let deliveryFee = 0;
  if (orderType === "delivery") {
    const rules = outlet.delivery_fee_rules || {
      base_fee: 29,
      free_above: FREE_DELIVERY_MINIMUM,
      per_km_above_3km: 8,
    };
    if (itemTotal >= FREE_DELIVERY_MINIMUM) {
      deliveryFee = 0;
    } else {
      deliveryFee = rules.base_fee;
      if (distanceKm > 3) {
        deliveryFee += Math.ceil(distanceKm - 3) * rules.per_km_above_3km;
      }
    }
  }

  const platformFee = HANDLING_CHARGE;
  const preWalletTotal = Math.max(
    0,
    itemTotal - discount + tax + deliveryFee + platformFee
  );

  const maxWalletAllowed = Math.max(0, Math.min(walletBalance, Math.floor(preWalletTotal * 0.2)));
  const walletUsed = useWallet ? Math.round(maxWalletAllowed) : 0;

  const grandTotal = Math.max(0, Math.round(preWalletTotal - walletUsed));

  return {
    itemTotal,
    gstPercent,
    tax,
    deliveryFee,
    platformFee,
    discount,
    couponCode: appliedCode,
    couponMessage,
    walletUsed,
    grandTotal,
    unavailableItemIds,
  };
}
