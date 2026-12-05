export const ORDER_ALERT_INTERVAL_MS = 1900;
export const ORDER_ALERT_VIBRATE_PATTERN = [200, 100, 200, 100, 200, 400, 300];
export type OrderNotificationPermission = NotificationPermission | "unsupported";

export interface NotifiableOrder {
  id: string;
  order_no: string;
  customer_name: string;
  order_type: string;
  grand_total: number;
  items?: Array<{ qty: number }>;
}

// Happy bell: C6-E6-G6-C7 ascending chime followed by a short "tada" ending.
export const HAPPY_BELL_NOTES: ReadonlyArray<readonly [number, number]> = [
  [0, 1047],
  [0.12, 1319],
  [0.24, 1568],
  [0.36, 2093],
  [0.8, 1568],
  [0.92, 2093],
];

const BELL_PARTIALS: ReadonlyArray<readonly [number, number, OscillatorType]> = [
  [1, 1, "sine"],
  [1, 0.6, "square"],
  [2.76, 0.6, "sine"],
  [5.4, 0.3, "sine"],
];

const masterNodeCache = new WeakMap<AudioContext, AudioNode>();

function buildLoudMasterChain(ctx: AudioContext): AudioNode {
  const cached = masterNodeCache.get(ctx);
  if (cached) return cached;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -50;
  compressor.knee.value = 0;
  compressor.ratio.value = 20;
  compressor.attack.value = 0;
  compressor.release.value = 0.05;

  const boost = ctx.createGain();
  boost.gain.value = 4;

  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i += 1) {
    curve[i] = Math.tanh((i / 512 - 1) * 3);
  }
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  shaper.oversample = "4x";

  compressor.connect(boost);
  boost.connect(shaper);
  shaper.connect(ctx.destination);

  masterNodeCache.set(ctx, compressor);
  return compressor;
}

/** Play the loud glockenspiel "Happy bell" new-order chime using Web Audio API. */
export function playHappyBellTone(existingCtx?: AudioContext | null): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;

    const ctx = existingCtx || new AudioContextClass();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const master = buildLoudMasterChain(ctx);
    HAPPY_BELL_NOTES.forEach(([offsetSec, freq], index) => {
      const dur = index === HAPPY_BELL_NOTES.length - 1 ? 1.0 : 0.55;
      BELL_PARTIALS.forEach(([ratio, vol, wave], partialIdx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + offsetSec;
        const decay = dur / (1 + partialIdx * 0.8);

        osc.type = wave;
        osc.frequency.value = freq * ratio;

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);

        osc.connect(gain).connect(master);
        osc.start(start);
        osc.stop(start + decay + 0.05);
      });
    });
    return ctx;
  } catch {
    return existingCtx ?? null;
  }
}

/** Resume or create a Web Audio context inside a user gesture without forcing a chime. */
export async function resumeOrderAudioContext(
  existingCtx?: AudioContext | null
): Promise<{ ctx: AudioContext | null; running: boolean }> {
  if (typeof window === "undefined") return { ctx: null, running: false };
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return { ctx: null, running: false };

    const ctx = existingCtx || new AudioContextClass();
    buildLoudMasterChain(ctx);
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    return { ctx, running: ctx.state === "running" };
  } catch {
    return { ctx: existingCtx ?? null, running: false };
  }
}

export function getOrderNotificationPermission(): OrderNotificationPermission {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestOrderNotificationPermission(): Promise<OrderNotificationPermission> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  if (Notification.permission !== "default") {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Format title/body for a browser notification without leaking unused data. */
export function buildOrderNotificationContent(order: NotifiableOrder): {
  title: string;
  body: string;
  tag: string;
} {
  const itemCount =
    order.items?.reduce((sum, line) => sum + (Number(line.qty) || 0), 0) ?? 0;
  const orderKind = order.order_type === "takeaway" ? "Pickup" : "Delivery";
  const countLabel =
    itemCount > 0 ? `${itemCount} ${itemCount === 1 ? "item" : "items"} • ` : "";
  return {
    title: `New Order #${order.order_no} — ₹${order.grand_total}`,
    body: `${order.customer_name || "Customer"} • ${countLabel}${orderKind}`,
    tag: `bb-order-${order.id}`,
  };
}

/** Return only newly arrived placed orders after the initial loaded snapshot. */
export function findNewlyArrivedOrders<T extends { id: string }>(
  placedOrders: T[],
  seenIds: Set<string>,
  isHydrated: boolean
): T[] {
  if (!isHydrated) {
    for (const order of placedOrders) {
      seenIds.add(order.id);
    }
    return [];
  }
  const fresh: T[] = [];
  for (const order of placedOrders) {
    if (!seenIds.has(order.id)) {
      seenIds.add(order.id);
      fresh.push(order);
    }
  }
  return fresh;
}

/** Trigger an OS/browser notification using ServiceWorker fallback when available. */
export async function showNewOrderNotification(
  order: NotifiableOrder,
  onSelect?: () => void
): Promise<boolean> {
  if (getOrderNotificationPermission() !== "granted") {
    return false;
  }
  const { title, body, tag } = buildOrderNotificationContent(order);
  const options: NotificationOptions = {
    body,
    tag,
    icon: "/logo.png",
    badge: "/logo.png",
    requireInteraction: true,
  };
  try {
    if (typeof navigator !== "undefined" && navigator.serviceWorker?.getRegistration) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration?.showNotification) {
        await registration.showNotification(title, options);
        return true;
      }
    }
    const notification = new Notification(title, options);
    notification.onclick = () => {
      if (typeof window !== "undefined") window.focus();
      onSelect?.();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}
