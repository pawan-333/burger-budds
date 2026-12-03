import fs from "fs";
import { cache } from "react";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import type { WebSocketLikeConstructor } from "@supabase/realtime-js";
import {
  Outlet,
  Category,
  MenuItem,
  AddonGroup,
  Coupon,
  OrderRecord,
  OrderStatus,
  Address,
} from "@/types/database";
import {
  SEED_OUTLET,
  BADAGAON_OUTLET,
  SEED_CATEGORIES,
  SEED_ITEMS,
  SEED_COUPONS,
  SEED_ORDERS,
} from "@/lib/seed-data";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import badagaonMenu from "@/lib/data/badagaon-menu.json";

const STANDARD_ADDON_SPECS: Array<{
  key: string;
  name: string;
  min_select: number;
  max_select: number;
  addons: Array<{ id: string; name: string; price: number }>;
}> = [
  {
    key: "bb-addon-fries",
    name: "Addon Fries",
    min_select: 0,
    max_select: 1,
    addons: [
      { id: "bb-addon-small-fries", name: "Small Fries", price: 119 },
      { id: "bb-addon-large-fries", name: "Large Fries", price: 139 },
    ],
  },
  {
    key: "bb-addon-shake",
    name: "Addon Shake",
    min_select: 0,
    max_select: 1,
    addons: [
      { id: "bb-addon-cold-coffee-shake", name: "Cold Coffee Shake", price: 179 },
      { id: "bb-addon-oreo-shake", name: "Oreo Shake", price: 189 },
    ],
  },
  {
    key: "bb-addons-extras",
    name: "Addons",
    min_select: 0,
    max_select: 1,
    addons: [
      { id: "bb-addon-choco-lava-cake", name: "Choco Lava Cake", price: 119 },
      { id: "bb-addon-extra-dip", name: "Extra Dip", price: 30 },
      { id: "bb-addon-extra-cheese", name: "Extra Cheese", price: 30 },
      { id: "bb-addon-extra-cheese-burst", name: "Extra Cheese Burst", price: 89 },
    ],
  },
  {
    key: "bb-addon-beverages",
    name: "Addon Beverages",
    min_select: 0,
    max_select: 2,
    addons: [
      { id: "bb-addon-cola-mojito", name: "Cola Mojito", price: 99 },
      { id: "bb-addon-mint-mojito", name: "Mint Mojito", price: 109 },
    ],
  },
];

/** Attach shared menu add-on groups to items without duplicating non-matching existing groups. */
export function withStandardAddons(items: MenuItem[]): MenuItem[] {
  return items.map((item) => {
    const existing = Array.isArray(item.addon_groups) ? item.addon_groups : [];
    const existingNames = new Set(existing.map((g) => g.name.trim().toLowerCase()));
    const appended: AddonGroup[] = STANDARD_ADDON_SPECS
      .filter((spec) => !existingNames.has(spec.name.toLowerCase()))
      .map((spec) => {
        const groupId = `${spec.key}:${item.id}`;
        return {
          id: groupId,
          item_id: item.id,
          name: spec.name,
          min_select: spec.min_select,
          max_select: spec.max_select,
          addons: spec.addons.map((addon) => ({
            id: addon.id,
            group_id: groupId,
            name: addon.name,
            price: addon.price,
            diet: "veg",
          })),
        };
      });
    return {
      ...item,
      addon_groups: [...existing, ...appended],
    };
  });
}

interface LocalStoreSchema {
  outlet: Outlet;
  categories: Category[];
  items: MenuItem[];
  coupons: Coupon[];
  orders: OrderRecord[];
  idempotencyKeys: Record<string, string>;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "burger-budds-db.json");

export function getInitialStore(): LocalStoreSchema {
  return {
    outlet: structuredClone(SEED_OUTLET),
    categories: structuredClone(SEED_CATEGORIES),
    items: structuredClone(SEED_ITEMS),
    coupons: structuredClone(SEED_COUPONS),
    orders: structuredClone(SEED_ORDERS),
    idempotencyKeys: {},
  };
}

export function readLocalStore(): LocalStoreSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initial = getInitialStore();
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(raw) as LocalStoreSchema;
    if (!parsed.outlet || !parsed.items || !parsed.categories) {
      const initial = getInitialStore();
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    return parsed;
  } catch {
    return getInitialStore();
  }
}

export function writeLocalStore(store: LocalStoreSchema): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write local store:", err);
  }
}

export function getSupabaseAdminClient() {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required on the server.");
  return createClient(url, key, {
    auth: { persistSession: false },
    realtime: { transport: WebSocket as unknown as WebSocketLikeConstructor },
  });
}

// Haversine distance in kilometers
export function computeDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Earth radius km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

// Ray-casting point in polygon check
export function isPointInPolygon(
  lat: number,
  lng: number,
  polygon: Array<[number, number]>
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0];
    const yi = polygon[i][1];
    const xj = polygon[j][0];
    const yj = polygon[j][1];
    const intersect =
      yi > lng !== yj > lng &&
      lat < ((xj - xi) * (lng - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

async function loadMenuBundle(outletSlug?: string) {
  const store = isSupabaseConfigured() || process.env.NODE_ENV === "production"
    ? getInitialStore() : readLocalStore();
  const sb = isSupabaseConfigured() ? createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false }, realtime: { transport: WebSocket as unknown as WebSocketLikeConstructor } }
  ) : null;
  if (sb) {
    try {
      let { data: outletData, error: outletError } = await sb
        .from("outlets")
        .select("*")
        .eq("slug", outletSlug || store.outlet.slug)
        .eq("is_active", true)
        .single();
      // Legacy databases have no archive flag until migration 007 is applied.
      if (outletError?.code === "42703" && outletError.message.includes("is_active")) {
        const legacy = await sb.from("outlets").select("*").eq("slug", outletSlug || store.outlet.slug).single();
        outletData = legacy.data;
        outletError = legacy.error;
      }
      if (outletError) throw outletError;
      if (outletData) {
        const [{ data: categories }, { data: items }, { data: coupons }, { data: links, error: linkError }] =
          await Promise.all([
            sb
              .from("categories")
              .select("*")
              .eq("outlet_id", outletData.id)
              .order("sort_order"),
            sb
              .from("items")
              .select("*, variants:item_variants(*), addon_groups(*, addons(*))")
              .eq("outlet_id", outletData.id)
              .order("sort_order"),
            sb.from("coupons").select("*").eq("is_active", true),
            sb.from("outlet_menu_items").select("*, central:menu_items(*)").eq("outlet_id", outletData.id),
          ]);
        if (categories && items) {
          // During a rolling migration, legacy outlet-scoped menus remain usable.
          // Permission, network and relationship errors still fail closed.
          const catalogMissing = linkError && (
            (linkError.code === 'PGRST205' && /(?:public\.)?(?:outlet_menu_items|menu_items)/.test(linkError.message)) ||
            (linkError.code === '42P01' && /relation ["']?(?:public\.)?(?:outlet_menu_items|menu_items)["']? does not exist/.test(linkError.message))
          );
          if (linkError && !catalogMissing) throw linkError;
          const resolvedItems=items.map(item=>{
            const link=links?.find(link=>link.legacy_item_id===item.id);
            if(!link || !link.central) return item;
            const central=link.central;
            return {...item,name:central.name,description:central.description,image_url:central.image_url,diet:central.diet,
              price:link.price_override ?? central.price,is_available:link.available,sort_order:link.sort_order,
              is_bestseller:central.is_bestseller,is_new:central.is_new,
              variants:(central.variants || []).map((v:Record<string,unknown>)=>({...v,...link.variant_overrides?.[String(v.id)]})),
              addon_groups:central.addon_groups || []};
          });
          const activeCategories = categories.filter((category) => category.is_active);
          const activeCategoryIds = new Set(activeCategories.map((category) => category.id));
          const badagaonSlug = BADAGAON_OUTLET?.slug ?? "burger-budds-badagaon-gwalior";
          const allowLegacyCoupons = outletData.slug !== badagaonSlug;
          return {
            outlet: outletData as Outlet,
            categories: activeCategories as Category[],
            items: withStandardAddons(
              resolvedItems.filter((item) => activeCategoryIds.has(item.category_id)) as MenuItem[]
            ),
            coupons: allowLegacyCoupons
              ? ((coupons || []).filter(c => (!c.outlet_id || c.outlet_id===outletData.id) && (!c.approval_status || c.approval_status === "approved")) as Coupon[])
              : [],
          };
        }
      }
      throw new Error("Unable to load the outlet menu from Supabase.");
    } catch (error) {
      if (error instanceof Error) throw error;
      const databaseError = error as { code?: string; message?: string };
      throw Object.assign(new Error(databaseError.message || 'Unable to load the outlet menu.'), { code: databaseError.code });
    }
  }
  if (outletSlug === BADAGAON_OUTLET.slug) {
    return {
      outlet: BADAGAON_OUTLET,
      categories: structuredClone(badagaonMenu.categories) as Category[],
      items: withStandardAddons(structuredClone(badagaonMenu.items) as MenuItem[]),
      coupons: [],
    };
  }
  if(outletSlug && outletSlug !== store.outlet.slug) throw Object.assign(new Error("Outlet not found"),{code:"PGRST116"});
  return {
    outlet: store.outlet,
    categories: store.categories.filter((c) => c.is_active),
    items: withStandardAddons(store.items),
    coupons: store.coupons.filter((c) => c.is_active),
  };
}

// Deduplicate metadata/page reads in one server render, without sharing cached prices across requests.
export const getMenuBundle = cache(loadMenuBundle);

// Validate status transition rules per PLAN.md section 8
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ["accepted", "rejected", "cancelled"],
  accepted: ["preparing", "ready", "rejected", "cancelled"],
  preparing: ["ready"],
  ready: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: [],
  rejected: [],
  cancelled: [],
};

export function canTransitionStatus(
  current: OrderStatus,
  next: OrderStatus
): boolean {
  if (current === next) return true;
  return VALID_TRANSITIONS[current]?.includes(next) ?? false;
}

export type { LocalStoreSchema, Address };

export async function listOutlets():Promise<Outlet[]> {
 if(!isSupabaseConfigured())return [SEED_OUTLET,BADAGAON_OUTLET];
 const sb=getSupabaseAdminClient()!;const {data,error}=await sb.from('outlets').select('*').eq('is_active',true).order('name');
 if(error)throw error;return data || [];
}
