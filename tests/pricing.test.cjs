const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync('src/lib/pricing.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const scope = { exports: {}, require, Date, Math, Number, Set, Error };
vm.runInNewContext(source, scope);
const price = scope.exports.computeServerBill;
const item = { id: 'burger', price: 100, is_available: true, variants: [{ id: 'double', price_delta: 50 }], addon_groups: [{ min_select: 0, max_select: 1, addons: [{ id: 'cheese', price: 20 }] }] };
const params = { cartItems: [{ itemId: 'burger', qty: 1 }], menuItems: [item], coupons: [], orderType: 'takeaway', outlet: { gst_percent: 5, platform_fee: 0, delivery_fee_rules: { base_fee: 29, free_above: 299, per_km_above_3km: 8 } } };
test('bill uses menu prices, applies the automatic offer, and adds the handling charge', () => {
  const result = price({ ...params, cartItems: [{ itemId: 'burger', qty: 2, variantId: 'double', addonIds: ['cheese'], price: 1 }] });
  assert.equal(result.itemTotal, 340); assert.equal(result.discount, 68); assert.equal(result.tax, 0);
  assert.equal(result.platformFee, 9); assert.equal(result.grandTotal, 281);
});
test('automatic offer starts at ₹299 and caps at ₹80', () => {
  const atMinimum = price({ ...params, menuItems: [{ ...item, price: 299 }] });
  const capped = price({ ...params, cartItems: [{ itemId: 'burger', qty: 5 }] });
  assert.equal(atMinimum.discount, 60);
  assert.equal(capped.discount, 80);
});
test('automatic offer does not stack with coupons and keeps the larger discount', () => {
  const coupon = { code: 'SAVE', is_active: true, type: 'flat', value: 20, min_order: 0 };
  const result = price({ ...params, coupons: [coupon], couponCode: 'SAVE', cartItems: [{ itemId: 'burger', qty: 3 }] });
  assert.equal(result.discount, 60);
  assert.equal(result.couponCode, null);
});
test('a larger valid coupon wins over the automatic offer without stacking', () => {
  const coupon = { code: 'SAVE', is_active: true, type: 'flat', value: 100, min_order: 0 };
  const result = price({ ...params, coupons: [coupon], couponCode: 'SAVE', cartItems: [{ itemId: 'burger', qty: 3 }] });
  assert.equal(result.discount, 100);
  assert.equal(result.couponCode, 'SAVE');
});
test('Badagaon applies 20% automatic discount up to ₹100 on ₹299+ and blocks old coupons', () => {
  const badagaon = { ...params, outlet: { ...params.outlet, slug: 'burger-budds-badagaon-gwalior' } };
  const legacyCoupon = { code: 'FLAT129', is_active: true, type: 'flat', value: 70, min_order: 199 };
  const bigCoupon = { code: 'PARTY150', is_active: true, type: 'flat', value: 150, min_order: 599 };

  const belowMin = price({ ...badagaon, coupons: [legacyCoupon], couponCode: 'FLAT129', menuItems: [{ ...item, price: 298 }] });
  assert.equal(belowMin.discount, 0);
  assert.equal(belowMin.couponCode, null);

  const atMin = price({ ...badagaon, menuItems: [{ ...item, price: 299 }] });
  assert.equal(atMin.discount, 60);
  assert.equal(atMin.couponCode, null);

  const midOrder = price({ ...badagaon, menuItems: [{ ...item, price: 450 }] });
  assert.equal(midOrder.discount, 90);

  const atCap = price({ ...badagaon, menuItems: [{ ...item, price: 500 }] });
  assert.equal(atCap.discount, 100);

  const overCap = price({ ...badagaon, coupons: [bigCoupon], couponCode: 'PARTY150', menuItems: [{ ...item, price: 700 }] });
  assert.equal(overCap.discount, 100);
  assert.equal(overCap.couponCode, null);
});
test('delivery becomes free at ₹199 before the automatic discount threshold', () => {
  const result = price({ ...params, orderType: 'delivery', menuItems: [{ ...item, price: 199 }] });
  assert.equal(result.deliveryFee, 0);
  assert.equal(result.platformFee, 9);
  assert.equal(result.grandTotal, 208);
});
test('invalid quantities cannot reduce the order total', () => {
  for (const qty of [-1, 0, 1.5, 51, Infinity, NaN]) assert.throws(() => price({ ...params, cartItems: [{ itemId: 'burger', qty }] }), /quantity/);
});
test('unknown or duplicate customisations are rejected', () => {
  assert.throws(() => price({ ...params, cartItems: [{ itemId: 'burger', qty: 1, variantId: 'other' }] }), /variant/);
  for (const addonIds of [['other'], ['cheese', 'cheese']]) assert.throws(() => price({ ...params, cartItems: [{ itemId: 'burger', qty: 1, addonIds }] }), /add-on/);
});
test('addon group max_select bounds allow up to limit and reject excess selections', () => {
  const multiItem = {
    ...item,
    variants: [],
    addon_groups: [
      { id: 'g1', min_select: 0, max_select: 1, addons: [{ id: 'fries-s', price: 119 }, { id: 'fries-l', price: 139 }] },
      { id: 'g2', min_select: 0, max_select: 2, addons: [{ id: 'cola', price: 99 }, { id: 'mint', price: 109 }] },
    ],
  };
  const valid = price({ ...params, menuItems: [multiItem], cartItems: [{ itemId: 'burger', qty: 1, addonIds: ['fries-s', 'cola', 'mint'] }] });
  assert.equal(valid.itemTotal, 427);
  assert.throws(
    () => price({ ...params, menuItems: [multiItem], cartItems: [{ itemId: 'burger', qty: 1, addonIds: ['fries-s', 'fries-l'] }] }),
    /required add-ons/
  );
});
test('expired and future coupons cannot discount an order', () => {
  const coupon = { code: 'SAVE', is_active: true, type: 'flat', value: 80, min_order: 0 };
  for (const dates of [{ ends_at: '2000-01-01' }, { starts_at: '2099-01-01' }]) assert.equal(price({ ...params, coupons: [{ ...coupon, ...dates }], couponCode: 'SAVE' }).discount, 0);
});
test('unavailable items are reported before order creation', () => assert.deepEqual(Array.from(price({ ...params, menuItems: [{ ...item, is_available: false }] }).unavailableItemIds), ['burger']));
