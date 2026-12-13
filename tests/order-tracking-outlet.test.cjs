const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadSeedData() {
  const scope = { exports: {} };
  const code = fs.readFileSync("src/lib/seed-data.ts", "utf8");
  vm.runInNewContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    scope
  );
  return scope.exports;
}

function loadTrackHelpers() {
  const seeds = loadSeedData();
  const source = fs.readFileSync("src/app/track/[orderId]/page.tsx", "utf8");
  const start = source.indexOf("const FALLBACK_OUTLETS =");
  const end = source.indexOf("const TIMELINE_STEPS:");
  assert.ok(start >= 0 && end > start, "Expected outlet helpers in track page");

  const snippet = `${source.slice(start, end)}
exports.resolveOrderOutlet = resolveOrderOutlet;
exports.mergeOrderWithOutlet = mergeOrderWithOutlet;`;
  const scope = {
    exports: {},
    SEED_OUTLET: seeds.SEED_OUTLET,
    BADAGAON_OUTLET: seeds.BADAGAON_OUTLET,
    DEFAULT_OUTLET_SLUG: seeds.DEFAULT_OUTLET_SLUG,
  };
  vm.runInNewContext(
    ts.transpileModule(snippet, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    scope
  );
  return { ...scope.exports, seeds };
}

function loadOrdersRoute({
  user = null,
  guestHash = "guest-hash-1",
  badagaonRow,
} = {}) {
  const selects = [];
  const filters = [];
  const outlet = {
    id: "db-badagaon-uuid",
    slug: "burger-budds-badagaon-gwalior",
    name: "Burger Budds — Badagaon, Gwalior",
    area: "Badagaon, Gwalior",
    lat: 26.232214,
    lng: 78.2708995,
    min_order: 0,
    gst_percent: 0,
    platform_fee: 9,
    prep_time_min: 25,
    delivery_radius_km: 6,
    delivery_enabled: true,
    delivery_fee_rules: { base_fee: 29, free_above: 349, per_km_above_3km: 0 },
  };
  const orderRow = badagaonRow || {
    id: "ord-badagaon-1",
    order_no: "BB-1797188436406-8780999F",
    outlet_id: outlet.id,
    guest_session_hash: guestHash,
    items: [],
    events: [],
    outlet: {
      id: outlet.id,
      slug: outlet.slug,
      name: outlet.name,
      area: outlet.area,
    },
  };
  const db = {
    from(table) {
      assert.equal(table, "orders");
      const query = {
        select(columns) {
          selects.push(columns);
          return query;
        },
        order() {
          return query;
        },
        eq(col, val) {
          filters.push([col, val]);
          return query;
        },
        then(resolve, reject) {
          return Promise.resolve({ data: [orderRow], error: null }).then(
            resolve,
            reject
          );
        },
      };
      return query;
    },
    rpc: async (_name, args) => ({ data: args.order_payload, error: null }),
  };

  const pricingScope = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync("src/lib/pricing.ts", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    pricingScope
  );

  const modules = {
    "next/server": {
      NextResponse: {
        json: (data, options) => ({ data, status: options?.status || 200 }),
      },
    },
    crypto: require("node:crypto"),
    "@/lib/server-db": {
      getSupabaseAdminClient: () => db,
      getInitialStore: () => ({ orders: [], idempotencyKeys: {} }),
      getMenuBundle: async () => ({
        outlet,
        items: [
          {
            id: "pasta-1",
            name: "Red Sauce Tangy Pasta",
            price: 179,
            is_available: true,
            diet: "veg",
            variants: [],
            addon_groups: [],
          },
        ],
        coupons: [],
      }),
      computeDistanceKm: () => 2.1,
      isPointInPolygon: () => true,
    },
    "@/lib/pricing": pricingScope.exports,
    "@/lib/supabase/server": {
      getVerifiedUser: async () => user,
      getSupabaseServerClient: async () => db,
    },
    "@/lib/guest-session": {
      getGuestOrderHash: async () => guestHash,
      publicOrder: ({ guest_session_hash: _hidden, ...visible }) => visible,
    },
    "@/lib/site-access": { PUBLIC_MERCHANT_ACCESS: false },
    "@/lib/outlet-hours": { outletHours: () => ({ open: true }) },
    "@/lib/cashfree": {
      cashfreeEnabled: () => false,
      cashfreeConfig: () => ({ mode: "sandbox" }),
    },
    "@/lib/wallet": { walletAvailable: async () => 0 },
  };
  const scope = {
    exports: {},
    process,
    console: { error: () => {} },
    require: (name) => {
      if (name in modules) return modules[name];
      throw new Error(`Unexpected dependency: ${name}`);
    },
  };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync("src/app/api/orders/route.ts", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    scope
  );
  return {
    selects,
    filters,
    get: (url) => scope.exports.GET({ nextUrl: new URL(url) }),
    post: (body) => scope.exports.POST({ json: async () => body }),
  };
}

test("GET /api/orders joins outlet details and returns Badagaon outlet on Badagaon orders", async () => {
  const api = loadOrdersRoute();
  const res = await api.get("https://example.test/api/orders?id=ord-badagaon-1");
  assert.equal(res.status, 200);
  assert.match(api.selects[0], /outlet:outlets\(id,\s*slug,\s*name,\s*area\)/);
  assert.equal(res.data.order.outlet.name, "Burger Budds — Badagaon, Gwalior");
  assert.equal(res.data.order.outlet.slug, "burger-budds-badagaon-gwalior");
});

test("POST /api/orders attaches outlet summary to created order response", async () => {
  const api = loadOrdersRoute({ user: { id: "user-1" }, guestHash: null });
  const res = await api.post({
    outletSlug: "burger-budds-badagaon-gwalior",
    orderType: "delivery",
    paymentMethod: "cod",
    useWallet: false,
    idempotencyKey: "badagaon-track-test",
    address: { lat: 26.23, lng: 78.27, house: "Jb", phone: "9000000000" },
    items: [{ itemId: "pasta-1", qty: 1 }],
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.order.outlet.name, "Burger Budds — Badagaon, Gwalior");
  assert.equal(res.data.order.outlet.slug, "burger-budds-badagaon-gwalior");
});

test("resolveOrderOutlet shows Badagaon instead of Vinay Nagar even if activeOutlet is Vinay Nagar", () => {
  const { resolveOrderOutlet, mergeOrderWithOutlet, seeds } = loadTrackHelpers();
  const vinay = seeds.SEED_OUTLET;
  const badagaonOrder = {
    id: "ord-badagaon-1",
    outlet_id: "db-badagaon-uuid",
    outlet: {
      id: "db-badagaon-uuid",
      slug: "burger-budds-badagaon-gwalior",
      name: "Burger Budds — Badagaon, Gwalior",
      area: "Badagaon, Gwalior",
    },
  };

  const resolved = resolveOrderOutlet(badagaonOrder, vinay);
  assert.equal(resolved.name, "Burger Budds — Badagaon, Gwalior");
  assert.equal(resolved.slug, "burger-budds-badagaon-gwalior");

  // Preserves outlet metadata when status PATCH omits joined outlet
  const afterCancel = mergeOrderWithOutlet(badagaonOrder, {
    id: "ord-badagaon-1",
    outlet_id: "db-badagaon-uuid",
    status: "cancelled",
  });
  assert.equal(
    resolveOrderOutlet(afterCancel, vinay).name,
    "Burger Budds — Badagaon, Gwalior"
  );

  // Unknown outlet without joined outlet never mislabels as Vinay Nagar
  const unknown = resolveOrderOutlet(
    { id: "ord-other", outlet_id: "some-other-uuid" },
    vinay
  );
  assert.equal(unknown.name, "Burger Budds");

  // Track page source never renders hardcoded SEED_OUTLET.name
  const source = fs.readFileSync("src/app/track/[orderId]/page.tsx", "utf8");
  assert.equal(source.includes("{SEED_OUTLET.name}"), false);
});
