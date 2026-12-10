const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadLocationSearch() {
  const scope = {
    exports: {},
    AbortSignal,
    encodeURIComponent,
    Number,
    Set,
    Array,
    fetch: () => {
      throw new Error("Unexpected global fetch");
    },
  };
  const code = fs.readFileSync("src/lib/location-search.ts", "utf8");
  const transpiled = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(transpiled, scope);
  return scope.exports;
}

const sampleOutlets = [
  {
    id: "vinay",
    slug: "burger-budds-vinay-nagar-gwalior",
    name: "Burger Budds — Vinay Nagar, Gwalior",
    address: "Plot 14, Sector 3, Main Road, Vinay Nagar, Gwalior, MP 474012",
    area: "Vinay Nagar, Gwalior",
    lat: 26.2183,
    lng: 78.1828,
  },
  {
    id: "badagaon",
    slug: "burger-budds-badagaon-gwalior",
    name: "Burger Budds — Badagaon, Gwalior",
    address: "Badagaon, Gwalior, Madhya Pradesh",
    area: "Badagaon, Gwalior",
    lat: 26.232214,
    lng: 78.2708995,
  },
];

test("matchOutletLocation matches exact 6-digit outlet pincode and locality name", () => {
  const { matchOutletLocation } = loadLocationSearch();
  assert.deepEqual(
    JSON.parse(JSON.stringify(matchOutletLocation("474012", sampleOutlets))),
    { lat: 26.2183, lng: 78.1828 }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(matchOutletLocation("Badagaon", sampleOutlets))),
    { lat: 26.232214, lng: 78.2708995 }
  );
  assert.equal(matchOutletLocation("Gwalior", sampleOutlets), null);
});

test("resolveLocalityCoordinates uses Nominatim fallback when MAPBOX_ACCESS_TOKEN is unset", async () => {
  const { resolveLocalityCoordinates } = loadLocationSearch();
  let requestedUrl = "";
  let headers = {};
  const result = await resolveLocalityCoordinates("474002", {
    outlets: sampleOutlets,
    fetchFn: async (url, init) => {
      requestedUrl = String(url);
      headers = init?.headers || {};
      return {
        ok: true,
        json: async () => [{ lat: "26.2051", lon: "78.1965" }],
      };
    },
  });
  assert.match(requestedUrl, /nominatim\.openstreetmap\.org\/search/);
  assert.match(headers["User-Agent"], /BurgerBuddsWeb/);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    location: { lat: 26.2051, lng: 78.1965 },
    status: 200,
  });
});

test("resolveLocalityCoordinates handles empty results and upstream outages cleanly", async () => {
  const { resolveLocalityCoordinates } = loadLocationSearch();
  const empty = await resolveLocalityCoordinates("Unknown Place", {
    outlets: sampleOutlets,
    fetchFn: async () => ({ ok: true, json: async () => [] }),
  });
  assert.equal(empty.status, 200);
  assert.match(empty.error, /No location found/);

  const outage = await resolveLocalityCoordinates("474005", {
    outlets: sampleOutlets,
    fetchFn: async () => {
      throw new Error("timeout");
    },
  });
  assert.equal(outage.status, 503);
  assert.match(outage.error, /unavailable/i);
});

test("customer-facing header, footer, and order tracking pages do not link to /merchant", () => {
  for (const file of [
    "src/components/layout/GlobalHeader.tsx",
    "src/components/layout/GlobalFooter.tsx",
    "src/app/track/[orderId]/page.tsx",
  ]) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(/href=["']\/merchant["']/.test(content), false, `${file} still links to /merchant`);
  }
});

test("closed outlet & unrated modal safeguards are enforced across menu and checkout", () => {
  const card = fs.readFileSync("src/components/menu/MenuItemCard.tsx", "utf8");
  const modal = fs.readFileSync("src/components/modals/ItemDetailModal.tsx", "utf8");
  const menu = fs.readFileSync("src/components/menu/OrderMenuClient.tsx", "utf8");
  const checkout = fs.readFileSync("src/app/checkout/[cartId]/page.tsx", "utf8");
  const seeds = fs.readFileSync("src/lib/seed-data.ts", "utf8");

  assert.match(card, /isStoreOpen = true/);
  assert.match(card, /qty === 0 && !isStoreOpen/);
  assert.match(modal, /item\.rating >= 4\.0/);
  assert.match(modal, /disabled=\{!item\.is_available \|\| !isStoreOpen\}/);
  assert.match(menu, /const isStoreOpen = outletStatus\.open/);
  assert.match(menu, /isStoreOpen=\{isStoreOpen\}/);
  assert.equal(checkout.includes("useState<MenuItem[]>(SEED_ITEMS)"), false);
  assert.match(checkout, /if \(!hydrated\) return;/);
  assert.match(checkout, /Outlet Currently Closed/);
  assert.match(checkout, /img\.src = "\/logo\.png"/);
  assert.equal(seeds.includes("photo-1576107232684-1279f3908594"), false);
});
