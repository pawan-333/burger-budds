const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadOrderAlert(globals = {}) {
  const source = ts.transpileModule(
    fs.readFileSync("src/lib/order-alert.ts", "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } }
  ).outputText;
  const scope = {
    exports: {},
    require,
    Set,
    WeakMap,
    Float32Array,
    Math,
    Number,
    ...globals,
  };
  vm.runInNewContext(source, scope);
  return scope.exports;
}

test("findNewlyArrivedOrders seeds initial snapshot without notification spam and notifies only once per new order", () => {
  const { findNewlyArrivedOrders } = loadOrderAlert();
  const seen = new Set();

  const initial = findNewlyArrivedOrders(
    [{ id: "ord-1" }, { id: "ord-2" }],
    seen,
    false
  );
  assert.deepEqual(Array.from(initial), []);
  assert.equal(seen.has("ord-1"), true);
  assert.equal(seen.has("ord-2"), true);

  const pollSame = findNewlyArrivedOrders(
    [{ id: "ord-1" }, { id: "ord-2" }],
    seen,
    true
  );
  assert.deepEqual(Array.from(pollSame), []);

  const arrived = findNewlyArrivedOrders(
    [{ id: "ord-3" }, { id: "ord-1" }],
    seen,
    true
  );
  assert.deepEqual(Array.from(arrived, (o) => o.id), ["ord-3"]);

  const pollAfter = findNewlyArrivedOrders(
    [{ id: "ord-3" }, { id: "ord-1" }],
    seen,
    true
  );
  assert.deepEqual(Array.from(pollAfter), []);
});

test("buildOrderNotificationContent summarizes order number, customer, item count and total", () => {
  const { buildOrderNotificationContent } = loadOrderAlert();
  const content = buildOrderNotificationContent({
    id: "abc",
    order_no: "BB-901",
    customer_name: "Aman",
    order_type: "delivery",
    grand_total: 429,
    items: [{ qty: 2 }, { qty: 1 }],
  });
  assert.equal(content.title, "New Order #BB-901 — ₹429");
  assert.equal(content.body, "Aman • 3 items • Delivery");
  assert.equal(content.tag, "bb-order-abc");
});

test("playHappyBellTone builds loud compressor/waveshaper chain and plays the 6-note Happy Bell chime", () => {
  const createdOscillators = [];
  let gainNodeValue = null;
  let compressorThreshold = null;
  let shaperOversample = null;

  const makeParam = (onSet) => ({
    value: 0,
    setValueAtTime: (v) => {
      if (onSet) onSet(v);
    },
    exponentialRampToValueAtTime: () => {},
  });

  const fakeCtx = {
    state: "suspended",
    currentTime: 10,
    destination: { kind: "dest" },
    resume: async () => {},
    createDynamicsCompressor: () => ({
      threshold: { set value(v) { compressorThreshold = v; } },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
      connect() { return this; },
    }),
    createGain: () => ({
      gain: makeParam((v) => {
        if (gainNodeValue === null) gainNodeValue = v;
      }),
      connect() { return this; },
    }),
    createWaveShaper: () => ({
      curve: null,
      set oversample(v) { shaperOversample = v; },
      connect() { return this; },
    }),
    createOscillator: () => {
      const osc = {
        type: "",
        frequency: { value: 0 },
        connect(target) { return target; },
        start(when) { osc.startedAt = when; },
        stop(when) { osc.stoppedAt = when; },
      };
      createdOscillators.push(osc);
      return osc;
    },
  };

  const { playHappyBellTone, HAPPY_BELL_NOTES } = loadOrderAlert({
    window: { AudioContext: function FakeAudio() { return fakeCtx; } },
  });

  const returned = playHappyBellTone(fakeCtx);
  assert.equal(returned, fakeCtx);
  assert.equal(compressorThreshold, -50);
  assert.equal(shaperOversample, "4x");
  assert.equal(createdOscillators.length, HAPPY_BELL_NOTES.length * 4);
  assert.equal(createdOscillators[0].frequency.value, 1047);
});

test("showNewOrderNotification prefers ServiceWorker notification when registered and falls back cleanly", async () => {
  const swCalls = [];
  const winCalls = [];

  class FakeNotification {
    constructor(title, options) {
      winCalls.push({ title, options });
    }
    close() {}
  }
  FakeNotification.permission = "granted";

  const alertWithSw = loadOrderAlert({
    window: { focus: () => {} },
    Notification: FakeNotification,
    navigator: {
      serviceWorker: {
        getRegistration: async () => ({
          showNotification: async (title, options) => {
            swCalls.push({ title, options });
          },
        }),
      },
    },
  });

  const sentSw = await alertWithSw.showNewOrderNotification({
    id: "o1",
    order_no: "BB-10",
    customer_name: "Guest",
    order_type: "takeaway",
    grand_total: 199,
    items: [{ qty: 1 }],
  });
  assert.equal(sentSw, true);
  assert.equal(swCalls.length, 1);
  assert.equal(swCalls[0].title, "New Order #BB-10 — ₹199");
  assert.equal(swCalls[0].options.body, "Guest • 1 item • Pickup");

  const alertDirect = loadOrderAlert({
    window: { focus: () => {} },
    Notification: FakeNotification,
    navigator: {},
  });
  const sentDirect = await alertDirect.showNewOrderNotification({
    id: "o2",
    order_no: "BB-11",
    customer_name: "Riya",
    order_type: "delivery",
    grand_total: 350,
    items: [{ qty: 2 }],
  });
  assert.equal(sentDirect, true);
  assert.equal(winCalls.length, 1);
  assert.equal(winCalls[0].title, "New Order #BB-11 — ₹350");
});
