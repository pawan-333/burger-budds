// Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, EC Level M, Versions 1-9).

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  blocks: Array<[count: number, dataPerBlock: number, ecPerBlock: number]>;
  align: number[];
}

const VERSION_SPECS: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, blocks: [[1, 16, 10]], align: [] },
  { version: 2, size: 25, dataCodewords: 28, blocks: [[1, 28, 16]], align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, blocks: [[1, 44, 26]], align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, blocks: [[2, 32, 18]], align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, blocks: [[2, 43, 24]], align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, blocks: [[4, 27, 16]], align: [6, 34] },
  { version: 7, size: 45, dataCodewords: 124, blocks: [[4, 31, 18]], align: [6, 22, 38] },
  { version: 8, size: 49, dataCodewords: 154, blocks: [[2, 38, 22], [2, 39, 22]], align: [6, 24, 42] },
  { version: 9, size: 53, dataCodewords: 182, blocks: [[3, 36, 22], [2, 37, 22]], align: [6, 26, 46] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_EXP[i + 255] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = [...data, ...new Array<number>(ecCount).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      res[i + j] ^= gfMul(gen[j], factor);
    }
  }
  return res.slice(data.length);
}

function encodeDataCodewords(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const maxBits = spec.dataCodewords * 8;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const byte of bytes) pushBits(byte, 8);

  const terminator = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminator; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
    codewords.push(byte);
  }
  let padToggle = 0;
  while (codewords.length < spec.dataCodewords) {
    codewords.push(padToggle % 2 === 0 ? 0xec : 0x11);
    padToggle++;
  }
  return codewords;
}

function buildCodewordBits(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const data = encodeDataCodewords(bytes, spec);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;

  for (const [count, dataLen, ecLen] of spec.blocks) {
    for (let i = 0; i < count; i++) {
      const slice = data.slice(offset, offset + dataLen);
      offset += dataLen;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecLen));
    }
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) interleaved.push(block[i]);
    }
  }
  const maxEcLen = Math.max(...ecBlocks.map((b) => b.length));
  for (let i = 0; i < maxEcLen; i++) {
    for (const block of ecBlocks) {
      if (i < block.length) interleaved.push(block[i]);
    }
  }

  const bits: number[] = [];
  for (const cw of interleaved) {
    for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
  }
  return bits;
}

function getFormatBits(mask: number): number {
  const data = (0b00 << 3) | mask; // EC Level M = 00
  let rem = data << 10;
  for (let shift = 4; shift >= 0; shift--) {
    if (rem & (1 << (shift + 10))) rem ^= 0x537 << shift;
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function getVersionBits(version: number): number {
  let rem = version << 12;
  for (let shift = 5; shift >= 0; shift--) {
    if (rem & (1 << (shift + 12))) rem ^= 0x1f25 << shift;
  }
  return (version << 12) | rem;
}

function maskBit(mask: number, r: number, c: number): boolean {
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
}

function drawFunctionPatterns(spec: QrVersionSpec): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const { size, align, version } = spec;
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const dark =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(top + dr, left + dc, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (const rCenter of align) {
    for (const cCenter of align) {
      if (isFunction[rCenter][cCenter]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(rCenter + dr, cCenter + dc, dark);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Reserve format info cells & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFn(8, i, false);
      setFn(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) setFn(8, size - 1 - i, false);
  for (let i = 0; i < 7; i++) setFn(size - 1 - i, 8, false);
  setFn(size - 8, 8, true);

  if (version >= 7) {
    const vBits = getVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((vBits >> i) & 1) === 1;
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      setFn(r, c, dark);
      setFn(c, r, dark);
    }
  }

  return { modules, isFunction };
}

function applyFormatBits(modules: boolean[][], mask: number) {
  const size = modules.length;
  const format = getFormatBits(mask);

  for (let i = 0; i <= 5; i++) modules[8][i] = ((format >> (14 - i)) & 1) === 1;
  modules[8][7] = ((format >> 8) & 1) === 1;
  modules[8][8] = ((format >> 7) & 1) === 1;
  modules[7][8] = ((format >> 6) & 1) === 1;
  for (let i = 0; i <= 5; i++) modules[5 - i][8] = ((format >> (5 - i)) & 1) === 1;

  for (let i = 0; i < 7; i++) modules[size - 1 - i][8] = ((format >> (14 - i)) & 1) === 1;
  for (let i = 0; i < 8; i++) modules[8][size - 8 + i] = ((format >> (7 - i)) & 1) === 1;
}

function penaltyScore(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;

  // N1: 5+ consecutive same-color modules in rows/cols
  const countLine = (getCell: (i: number) => boolean) => {
    let runColor = getCell(0);
    let runLen = 1;
    for (let i = 1; i < size; i++) {
      const cell = getCell(i);
      if (cell === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = cell;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  };
  for (let r = 0; r < size; r++) countLine((c) => modules[r][c]);
  for (let c = 0; c < size; c++) countLine((r) => modules[r][c]);

  // N2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const val = modules[r][c];
      if (val === modules[r][c + 1] && val === modules[r + 1][c] && val === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // N3: finder-like 1:1:3:1:1 patterns
  const matchFinderPattern = (getCell: (i: number) => boolean) => {
    const p1 = [true, false, true, true, true, false, true, false, false, false, false];
    const p2 = [false, false, false, false, true, false, true, true, true, false, true];
    for (let i = 0; i <= size - 11; i++) {
      let ok1 = true;
      let ok2 = true;
      for (let k = 0; k < 11; k++) {
        const cell = getCell(i + k);
        if (cell !== p1[k]) ok1 = false;
        if (cell !== p2[k]) ok2 = false;
      }
      if (ok1 || ok2) score += 40;
    }
  };
  for (let r = 0; r < size; r++) matchFinderPattern((c) => modules[r][c]);
  for (let c = 0; c < size; c++) matchFinderPattern((r) => modules[r][c]);

  // N4: dark ratio deviation from 50%
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (modules[r][c]) darkCount++;
  }
  const percent = (darkCount * 100) / (size * size);
  const k = Math.min(Math.abs(Math.floor(percent / 5) * 5 - 50), Math.abs(Math.ceil(percent / 5) * 5 - 50)) / 5;
  score += k * 10;

  return score;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_SPECS.find((item) => item.dataCodewords >= bytes.length + 2);
  if (!spec) {
    throw new Error("QR payload exceeds maximum supported length.");
  }

  const bits = buildCodewordBits(bytes, spec);
  const { modules: base, isFunction } = drawFunctionPatterns(spec);
  const size = spec.size;

  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (!isFunction[r][c]) {
          base[r][c] = bitIdx < bits.length ? bits[bitIdx] === 1 : false;
          bitIdx++;
        }
      }
    }
    upward = !upward;
  }

  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix = base;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row, r) =>
      row.map((val, c) => (!isFunction[r][c] && maskBit(mask, r, c) ? !val : val))
    );
    applyFormatBits(candidate, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  void bestMask;
  return bestMatrix;
}

export function renderQrSvg(
  text: string,
  options: {
    margin?: number;
    moduleSize?: number;
    darkColor?: string;
    lightColor?: string;
    ariaLabel?: string;
  } = {}
): string {
  const matrix = encodeQrMatrix(text);
  const margin = options.margin ?? 4;
  const moduleSize = options.moduleSize ?? 10;
  const darkColor = options.darkColor ?? "#111111";
  const lightColor = options.lightColor ?? "#FFFFFF";
  const totalModules = matrix.length + margin * 2;
  const dimension = totalModules * moduleSize;

  let path = "";
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        const x = (c + margin) * moduleSize;
        const y = (r + margin) * moduleSize;
        path += `M${x},${y}h${moduleSize}v${moduleSize}h-${moduleSize}z`;
      }
    }
  }

  const labelAttr = options.ariaLabel
    ? ` role="img" aria-label="${options.ariaLabel.replace(/"/g, "&quot;")}"`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dimension} ${dimension}" width="${dimension}" height="${dimension}" shape-rendering="crispEdges"${labelAttr}><rect width="100%" height="100%" fill="${lightColor}"/><path d="${path}" fill="${darkColor}"/></svg>`;
}
