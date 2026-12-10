const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const crypto = require("node:crypto");

function loadTs(file, modules = {}) {
  const scope = {
    exports: {},
    URL,
    Date,
    Number,
    Error,
    Object,
    Array,
    Uint8Array,
    require: (name) => {
      if (name === "crypto") return crypto;
      if (name in modules) return modules[name];
      throw new Error("Unexpected dependency: " + name);
    },
  };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    scope
  );
  return scope.exports;
}

const menuAdmin = loadTs("src/lib/menu-admin.ts");
const outletHours = loadTs("src/lib/outlet-hours.ts");

test("image format and URL validators reject SVG, HTML, and unsafe protocols", () => {
  assert.equal(menuAdmin.detectImageFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])).ext, "jpg");
  assert.equal(menuAdmin.detectImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])).ext, "png");
  assert.equal(menuAdmin.detectImageFormat(Buffer.from("RIFF1234WEBP")).ext, "webp");
  assert.equal(menuAdmin.detectImageFormat(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>")), null);

  assert.equal(menuAdmin.sanitizeImageUrl("/logo.png"), "/logo.png");
  assert.equal(menuAdmin.sanitizeImageUrl("https://abc.supabase.co/storage/v1/object/public/menu-images/x.jpg"), "https://abc.supabase.co/storage/v1/object/public/menu-images/x.jpg");
  assert.equal(menuAdmin.sanitizeImageUrl("javascript:alert(1)"), null);
  assert.equal(menuAdmin.sanitizeImageUrl("http://insecure.example/a.png"), null);
  assert.equal(menuAdmin.sanitizeImageUrl("//evil.example/a.png"), null);
});

test("item and addon validators reject invalid inputs and keep valid shapes", () => {
  const badItem = menuAdmin.validateNewItemPayload({ categoryId: "c1", name: "A", price: 100, diet: "veg" });
  assert.ok("error" in badItem);
  const badUrl = menuAdmin.validateNewItemPayload({ categoryId: "c1", name: "Burger", price: 100, diet: "veg", image_url: "javascript:alert(1)" });
  assert.ok("error" in badUrl);
  const goodItem = menuAdmin.validateNewItemPayload({ categoryId: "c1", name: "Cheese Burst", price: 159, diet: "veg" });
  assert.equal(goodItem.imageUrl, "/logo.png");

  const badAddons = menuAdmin.validateAddonGroupsPayload([{ name: "Toppings", min_select: 3, max_select: 1, addons: [{ name: "Cheese", price: 20 }] }]);
  assert.ok("error" in badAddons);
  const goodAddons = menuAdmin.validateAddonGroupsPayload([{ name: "Toppings", min_select: 0, max_select: 2, addons: [{ name: "Cheese", price: 30, diet: "veg" }] }]);
  assert.equal(goodAddons.length, 1);
  assert.equal(goodAddons[0].addons[0].price, 30);
});

test("image upload API verifies staff auth, checks magic bytes, auto-creates bucket, and returns public URL", async () => {
  const uploads = [];
  let bucketCreated = false;
  const client = {
    storage: {
      getBucket: async () => ({ error: { message: "not found" } }),
      createBucket: async (name) => { bucketCreated = name === "menu-images"; return { error: null }; },
      from: (bucket) => ({
        upload: async (path, bytes, opts) => { uploads.push({ bucket, path, size: bytes.length, opts }); return { error: null }; },
        getPublicUrl: (path) => ({ data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/menu-images/${path}` } }),
      }),
    },
  };
  const route = (allowed = true) => loadTs("src/app/api/menu/image/route.ts", {
    "next/server": { NextResponse: { json: (data, opts) => ({ data, status: opts?.status || 200, headers: opts?.headers || {} }) } },
    "@/lib/access": { authorize: async () => (allowed ? { client, brand: false } : null) },
    "@/lib/menu-admin": menuAdmin,
    "@/lib/server-db": { getMenuBundle: async () => ({ outlet: { id: "outlet-1", slug: "badagaon" } }) },
  });

  const makeReq = (bytes, type = "image/png") => ({
    headers: new Headers(),
    formData: async () => ({
      get: (k) => (k === "outletSlug" ? "badagaon" : { size: bytes.length, type, arrayBuffer: async () => bytes.buffer }),
    }),
  });

  const unauth = await route(false).POST(makeReq(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])));
  assert.equal(unauth.status, 403);

  const svg = await route(true).POST(makeReq(Buffer.from("<svg><script>alert(1)</script></svg>"), "image/svg+xml"));
  assert.equal(svg.status, 400);
  assert.equal(uploads.length, 0);

  const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  const ok = await route(true).POST(makeReq(validPng, "image/png"));
  assert.equal(ok.status, 200);
  assert.equal(bucketCreated, true);
  assert.equal(uploads.length, 1);
  assert.match(ok.data.imageUrl, /^https:\/\/proj\.supabase\.co\/storage\/v1\/object\/public\/menu-images\/outlet-1\/.+\.png$/);
});

test("menu PATCH supports create_item, image_url update, and safe save_addons on legacy DB without outlet_menu_items", async () => {
  const ops = [];
  const outlet = { id: "outlet-1", slug: "badagaon", allow_price_override: false };
  const client = {
    from(table) {
      const state = { table, action: null, payload: null, eqs: {}, ins: {} };
      const q = {
        select() { return q; },
        insert(payload) { state.action = "insert"; state.payload = payload; ops.push(state); return q; },
        update(payload) { state.action = "update"; state.payload = payload; ops.push(state); return q; },
        delete() { state.action = "delete"; ops.push(state); return q; },
        eq(col, val) { state.eqs[col] = val; return q; },
        in(col, vals) { state.ins[col] = vals; return q; },
        maybeSingle: async () => {
          if (table === "categories") return { data: { id: "cat-1", name: "Burgers" }, error: null };
          if (table === "items") return { data: { id: "item-1" }, error: null };
          if (table === "outlet_menu_items") return { data: null, error: { code: "PGRST205", message: "Could not find the table 'public.outlet_menu_items'" } };
          return { data: null, error: null };
        },
        single: async () => {
          if (table === "items" && state.action === "insert") return { data: { id: "item-new", ...state.payload }, error: null };
          if (table === "addon_groups" && state.action === "insert") return { data: { id: "grp-new", ...state.payload }, error: null };
          return { data: null, error: null };
        },
        then(resolve, reject) {
          let result = { data: [], error: null };
          if (table === "items" && !state.action) result = { data: [{ id: "item-1" }], error: null };
          if (table === "addon_groups" && !state.action) result = { data: [{ id: "grp-old" }], error: null };
          if (table === "addons" && state.action === "insert") result = { data: state.payload.map((a, i) => ({ id: `ad-${i}`, ...a })), error: null };
          if (table === "menu_items" || table === "outlet_menu_items") result = { data: null, error: { code: "PGRST205", message: "Could not find the table 'public.outlet_menu_items'" } };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return q;
    },
  };

  const api = loadTs("src/app/api/menu/route.ts", {
    "next/server": { NextResponse: { json: (data, opts) => ({ data, status: opts?.status || 200, headers: opts?.headers || {} }) } },
    "@/lib/access": { authorize: async () => ({ client, brand: false }) },
    "@/lib/menu-admin": menuAdmin,
    "@/lib/outlet-hours": outletHours,
    "@/lib/server-db": { getMenuBundle: async () => ({ outlet }) },
  });

  const created = await api.PATCH({
    headers: new Headers(),
    json: async () => ({
      action: "create_item",
      outletSlug: "badagaon",
      categoryId: "cat-1",
      name: "Loaded Burger",
      description: "Extra patty",
      price: 169,
      diet: "veg",
      image_url: "https://proj.supabase.co/storage/v1/object/public/menu-images/outlet-1/burger.jpg",
      addonGroups: [{ name: "Extras", min_select: 0, max_select: 2, addons: [{ name: "Cheese", price: 30, diet: "veg" }] }],
    }),
  });
  assert.equal(created.status, 200);
  assert.equal(created.data.item.id, "item-new");
  assert.equal(created.data.item.addon_groups[0].addons[0].name, "Cheese");

  const imgUpdate = await api.PATCH({
    headers: new Headers(),
    json: async () => ({
      action: "update_item",
      outletSlug: "badagaon",
      itemId: "item-1",
      image_url: "https://proj.supabase.co/storage/v1/object/public/menu-images/outlet-1/updated.jpg",
    }),
  });
  assert.equal(imgUpdate.status, 200);

  ops.length = 0;
  const savedAddons = await api.PATCH({
    headers: new Headers(),
    json: async () => ({
      action: "save_addons",
      outletSlug: "badagaon",
      itemId: "item-1",
      addonGroups: [{ name: "Sauces", min_select: 0, max_select: 1, addons: [{ name: "Chipotle", price: 20, diet: "veg" }] }],
    }),
  });
  assert.equal(savedAddons.status, 200);
  const insertIdx = ops.findIndex((o) => o.table === "addon_groups" && o.action === "insert");
  const deleteIdx = ops.findIndex((o) => o.table === "addon_groups" && o.action === "delete");
  assert.ok(insertIdx !== -1 && deleteIdx !== -1 && insertIdx < deleteIdx, "must insert new addon groups before deleting old ones");
});
