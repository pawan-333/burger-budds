const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadTs(file, modules = {}) {
  const scope = {
    exports: {},
    TextEncoder,
    Uint8Array,
    URL,
    URLSearchParams,
    Math,
    Array,
    Infinity,
    Error,
    require: (name) => {
      if (name in modules) return modules[name];
      throw new Error(`Unexpected dependency: ${name}`);
    },
  };
  const code = fs.readFileSync(file, "utf8");
  vm.runInNewContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    scope
  );
  return scope.exports;
}

const seedData = loadTs("src/lib/seed-data.ts");
const qrLock = loadTs("src/lib/qr-lock.ts", {
  "@/lib/seed-data": seedData,
});
const qrCode = loadTs("src/lib/qr-code.ts");

function decodeBytePayloadFromQrMatrix(matrix) {
  const size = matrix.length;
  const version = (size - 21) / 4 + 1;
  assert.equal(Number.isInteger(version), true);

  // Read top-left format info & verify BCH(15,5)
  let rawFormat = 0;
  const formatCoords = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (const [r, c] of formatCoords) {
    rawFormat = (rawFormat << 1) | (matrix[r][c] ? 1 : 0);
  }
  const unmaskedFormat = rawFormat ^ 0x5412;
  let bchRem = unmaskedFormat;
  for (let shift = 4; shift >= 0; shift--) {
    if (bchRem & (1 << (shift + 10))) bchRem ^= 0x537 << shift;
  }
  assert.equal(bchRem, 0, "Format info BCH syndrome must be 0");
  const ecLevelBits = (unmaskedFormat >> 13) & 0x3;
  assert.equal(ecLevelBits, 0, "EC level must be M (00)");
  const mask = (unmaskedFormat >> 10) & 0x7;

  // Rebuild function mask to extract data bits
  const isFn = Array.from({ length: size }, () => new Array(size).fill(false));
  const markRect = (r0, c0, h, w) => {
    for (let r = r0; r < r0 + h; r++) {
      for (let c = c0; c < c0 + w; c++) {
        if (r >= 0 && r < size && c >= 0 && c < size) isFn[r][c] = true;
      }
    }
  };
  markRect(0, 0, 9, 9);
  markRect(0, size - 8, 9, 8);
  markRect(size - 8, 0, 8, 9);
  for (let i = 0; i < size; i++) {
    isFn[6][i] = true;
    isFn[i][6] = true;
  }
  const alignTable = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
  };
  const align = alignTable[version] || [];
  for (const rC of align) {
    for (const cC of align) {
      if (!isFn[rC][cC]) markRect(rC - 2, cC - 2, 5, 5);
    }
  }
  assert.equal(matrix[size - 8][8], true, "Dark module must be set");

  const maskFn = (r, c) => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  };

  const bits = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (!isFn[r][c]) {
          const val = matrix[r][c];
          bits.push(maskFn(r, c) ? !val : val);
        }
      }
    }
    upward = !upward;
  }

  const codewords = [];
  for (let i = 0; i + 7 < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | (bits[i + b] ? 1 : 0);
    codewords.push(byte);
  }

  const specs = {
    3: { blocks: 1, dataPerBlock: 44, ecPerBlock: 26 },
    5: { blocks: 2, dataPerBlock: 43, ecPerBlock: 24 },
  };
  const spec = specs[version];
  assert.ok(spec, `Decoder expects V3 or V5, got V${version}`);
  assert.equal(codewords.length, spec.blocks * (spec.dataPerBlock + spec.ecPerBlock));

  // De-interleave and check Reed-Solomon syndromes in GF(256)
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    exp[i] = x;
    exp[i + 255] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : exp[log[a] + log[b]]);

  const blocks = Array.from({ length: spec.blocks }, () => []);
  let idx = 0;
  for (let i = 0; i < spec.dataPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) blocks[b].push(codewords[idx++]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) blocks[b].push(codewords[idx++]);
  }

  for (const block of blocks) {
    for (let root = 0; root < spec.ecPerBlock; root++) {
      let syndrome = 0;
      const alpha = exp[root];
      for (const cw of block) {
        syndrome = gfMul(syndrome, alpha) ^ cw;
      }
      assert.equal(syndrome, 0, `RS syndrome at root ${root} must be 0`);
    }
  }

  const dataStream = [];
  for (const block of blocks) {
    for (let i = 0; i < spec.dataPerBlock; i++) {
      for (let b = 7; b >= 0; b--) dataStream.push((block[i] >> b) & 1);
    }
  }
  const readInt = (pos, len) => {
    let v = 0;
    for (let i = 0; i < len; i++) v = (v << 1) | dataStream[pos + i];
    return v;
  };
  assert.equal(readInt(0, 4), 0b0100, "Mode indicator must be Byte mode");
  const byteCount = readInt(4, 8);
  const out = [];
  for (let i = 0; i < byteCount; i++) {
    out.push(readInt(12 + i * 8, 8));
  }
  return Buffer.from(out).toString("utf8");
}

test("QR encoder generates spec-valid, round-trip decodable QR codes for Badagaon URLs", () => {
  for (const url of [
    "https://www.burgerbudds.in/badagaon",
    "https://www.burgerbudds.in/order/burger-budds-badagaon-gwalior?qr=1",
  ]) {
    const matrix = qrCode.encodeQrMatrix(url);
    assert.equal(decodeBytePayloadFromQrMatrix(matrix), url);
    const svg = qrCode.renderQrSvg(url, { ariaLabel: "Badagaon QR" });
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /role="img" aria-label="Badagaon QR"/);
  }
});

test("QR lock helpers extract Badagaon slug, block invalid slugs, and keep customer locked to Badagaon", () => {
  const badagaonSlug = "burger-budds-badagaon-gwalior";
  assert.equal(
    qrLock.getOutletQrUrl(badagaonSlug),
    "https://www.burgerbudds.in/badagaon"
  );
  assert.equal(
    qrLock.extractQrLockSlug(`/order/${badagaonSlug}`, "?qr=1"),
    badagaonSlug
  );
  assert.equal(qrLock.extractQrLockSlug(`/order/${badagaonSlug}`, ""), null);
  assert.equal(qrLock.extractQrLockSlug("/order/../admin", "?qr=1"), null);

  assert.equal(
    qrLock.getLockedRedirectPath("/", "", badagaonSlug),
    `/order/${badagaonSlug}`
  );
  assert.equal(
    qrLock.getLockedRedirectPath("/stores", "", badagaonSlug),
    `/order/${badagaonSlug}`
  );
  assert.equal(
    qrLock.getLockedRedirectPath(
      "/order/burger-budds-vinay-nagar-gwalior",
      "",
      badagaonSlug
    ),
    `/order/${badagaonSlug}`
  );
  assert.equal(
    qrLock.getLockedRedirectPath("/checkout/cart-1", "", badagaonSlug),
    null
  );
  assert.equal(
    qrLock.getLockedRedirectPath("/track/ord-1", "", badagaonSlug),
    null
  );
});

test("/badagaon route redirects directly to Badagaon menu with qr=1 lock", () => {
  let redirected = null;
  const route = loadTs("src/app/badagaon/route.ts", {
    "next/server": {
      NextResponse: {
        redirect: (url, status) => {
          redirected = { url: String(url), status };
          return redirected;
        },
      },
    },
    "@/lib/seed-data": seedData,
    "@/lib/qr-lock": qrLock,
  });

  const res = route.GET({ url: "https://www.burgerbudds.in/badagaon" });
  assert.equal(res.status, 307);
  assert.equal(
    res.url,
    "https://www.burgerbudds.in/order/burger-budds-badagaon-gwalior?qr=1"
  );
});

test("Customer UI and store-discovery components gate /stores and Vinay Nagar behind QR lock", () => {
  for (const file of [
    "src/components/layout/GlobalHeader.tsx",
    "src/components/layout/GlobalFooter.tsx",
    "src/components/menu/OrderMenuClient.tsx",
    "src/app/checkout/[cartId]/page.tsx",
    "src/app/track/page.tsx",
    "src/components/stores/StoreFinder.tsx",
    "src/components/stores/StoreLocatorContent.tsx",
  ]) {
    const content = fs.readFileSync(file, "utf8");
    assert.match(content, /lockedOutletSlug/, `${file} must read lockedOutletSlug`);
  }

  for (const file of [
    "src/app/about/page.tsx",
    "src/app/faqs/page.tsx",
    "src/app/gallery/page.tsx",
    "src/app/contact/page.tsx",
  ]) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(
      content.includes("Vinay Nagar"),
      false,
      `${file} should not hardcode Vinay Nagar`
    );
    assert.equal(
      content.includes('href="/stores"'),
      false,
      `${file} should delegate store links to StoreAwareLinks`
    );
  }
});
