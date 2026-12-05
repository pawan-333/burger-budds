const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadReceiptHelper() {
  const source = ts.transpileModule(
    fs.readFileSync("src/lib/print-receipt.ts", "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } }
  ).outputText;
  const scope = { exports: {}, require, Date, Number, String, Array };
  vm.runInNewContext(source, scope);
  return scope.exports;
}

test("getReceiptVisibility prints KOT only, Bill only, or separate auto-cut KOT + Bill", () => {
  const { getReceiptVisibility } = loadReceiptHelper();
  assert.deepEqual(JSON.parse(JSON.stringify(getReceiptVisibility("kot"))), {
    showKot: true,
    showBill: false,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(getReceiptVisibility("bill"))), {
    showKot: false,
    showBill: true,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(getReceiptVisibility("both"))), {
    showKot: true,
    showBill: true,
  });
});

test("shortOrderToken shortens timestamped order IDs without hiding short numbers", () => {
  const { shortOrderToken } = loadReceiptHelper();
  assert.equal(shortOrderToken("BB-179630638136304-BCC35125"), "BCC35125");
  assert.equal(shortOrderToken("BB-2401"), "BB-2401");
});

test("getReceiptItemCount, formatReceiptDateTime and payment labels handle receipt data cleanly", () => {
  const { getReceiptItemCount, formatReceiptDateTime, getPaymentSummaryLabel } =
    loadReceiptHelper();
  assert.equal(getReceiptItemCount([{ qty: 3 }, { qty: 2 }]), 5);
  assert.equal(
    getPaymentSummaryLabel({ payment_method: "cod", payment_status: "pending" }),
    "CASH ON DELIVERY (COD)"
  );
  assert.equal(
    getPaymentSummaryLabel({ payment_method: "cashfree", payment_status: "paid" }),
    "PAID ONLINE (UPI)"
  );
  const ist = formatReceiptDateTime("2026-12-03T16:07:33.000Z");
  assert.match(ist, /2026/);
  assert.match(ist, /09:37/i);
});
