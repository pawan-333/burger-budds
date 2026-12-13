"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BellRing,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  Download,
  ExternalLink,
  BarChart3,
  ImagePlus,
  Layers,
  PackageCheck,
  Phone,
  Plus,
  Power,
  Printer,
  RefreshCw,
  Settings,
  Sliders,
  Store,
  Utensils,
  Volume2,
  VolumeX,
  Wifi,
  XCircle,
} from "lucide-react";
import {
  Category,
  MenuItem,
  OrderRecord,
  OrderStatus,
  Outlet,
  StaffRole,
} from "@/types/database";
import { DietBadge } from "@/components/ui/DietBadge";
import { DEFAULT_OUTLET_SLUG, SEED_OUTLET } from "@/lib/seed-data";
import { useApp } from "@/context/AppContext";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { MerchantLogin } from "@/components/merchant/MerchantLogin";
import { PUBLIC_MERCHANT_ACCESS } from "@/lib/site-access";
import { verifyMerchantAccess } from "@/lib/merchant-access";
import { normalizeTimeString, outletHours } from "@/lib/outlet-hours";
import { parseRiderDetails } from "@/lib/order-rider";
import { collectionLabel } from "@/lib/payment-collection";
import { getAutoDiscountRule } from "@/lib/pricing";
import { RegisteredRiderPicker } from "@/components/merchant/RegisteredRiderPicker";
import { AddonGroupsEditor } from "@/components/merchant/AddonGroupsEditor";
import { OutletQrCard } from "@/components/merchant/OutletQrCard";
import {
  isStandardSyntheticAddonGroup,
  type MenuDiet,
  type ValidatedAddonGroupInput,
} from "@/lib/menu-admin";
import { uploadMenuItemImage } from "@/lib/menu-image-upload";
import {
  findNewlyArrivedOrders,
  getOrderNotificationPermission,
  ORDER_ALERT_INTERVAL_MS,
  ORDER_ALERT_VIBRATE_PATTERN,
  OrderNotificationPermission,
  playHappyBellTone,
  requestOrderNotificationPermission,
  resumeOrderAudioContext,
  showNewOrderNotification,
} from "@/lib/order-alert";
import {
  formatReceiptDateTime,
  getPaymentSummaryLabel,
  getReceiptItemCount,
  getReceiptVisibility,
  PrintReceiptMode,
  shortOrderToken,
} from "@/lib/print-receipt";

export default function MerchantAppPage() {
  const { notifyRealtimeUpdate } = useApp();

  // Staff Role & Screen Navigation
  const [merchantSlug, setMerchantSlug] = useState(DEFAULT_OUTLET_SLUG);
  const [staffRole, setStaffRole] = useState<StaffRole>("owner");
  const [staffAccess, setStaffAccess] = useState<"checking" | "login" | "denied" | "allowed">("checking");
  const [accessMessage, setAccessMessage] = useState("");
  const verifyStaffAccess = useCallback(async () => {
    setStaffAccess("checking");
    if (PUBLIC_MERCHANT_ACCESS) { setStaffAccess("allowed"); return; }
    const sb = getSupabaseBrowserClient();
    if (!sb) { setAccessMessage("Merchant login is not configured. Contact your administrator."); setStaffAccess("denied"); return; }
    const result = await verifyMerchantAccess(sb, new URLSearchParams(window.location.search).get("outlet"));
    if (result.status === "admin") { window.location.assign("/admin"); return; }
    if (result.status === "allowed") { setMerchantSlug(result.slug); setStaffRole(result.role); }
    if (result.status === "denied") setAccessMessage(result.message);
    setStaffAccess(result.status);
  }, []);
  useEffect(() => { void verifyStaffAccess(); }, [verifyStaffAccess]);
  const [activeScreen, setActiveScreen] = useState<
    "orders" | "menu" | "controls" | "reports"
  >("orders");
  const [orderTab, setOrderTab] = useState<
    "new" | "preparing" | "ready" | "completed"
  >("new");

  // Live Data State
  const [outlet, setOutlet] = useState<Outlet>(SEED_OUTLET);
  const outletStatus = outletHours(outlet);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [connected, setConnected] = useState<boolean>(true);
  const [orderActionError, setOrderActionError] = useState<string | null>(null);
  const [pendingOrders, setPendingOrders] = useState<Record<string, boolean>>({});
  const pendingOrderIds = useRef(new Set<string>());
  const refreshInFlight = useRef(false);
  const orderRevision = useRef(0);
  const controlRevision = useRef(0);
  const controlPending = useRef(false);
  const [savingControls, setSavingControls] = useState(false);
  const [controlError, setControlError] = useState<string | null>(null);
  const [controlMessage, setControlMessage] = useState("");
  const [openTimeInput, setOpenTimeInput] = useState("11:00");
  const [closeTimeInput, setCloseTimeInput] = useState("21:30");
  const [menuError, setMenuError] = useState<string | null>(null);
  const [menuMessage, setMenuMessage] = useState("");
  const [uploadingImageItemId, setUploadingImageItemId] = useState<string | null>(null);
  const [showAddItemForm, setShowAddItemForm] = useState(false);
  const [creatingItem, setCreatingItem] = useState(false);
  const [newItemName, setNewItemName] = useState("");
  const [newItemCategoryId, setNewItemCategoryId] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("");
  const [newItemDiet, setNewItemDiet] = useState<MenuDiet>("veg");
  const [newItemDesc, setNewItemDesc] = useState("");
  const [newItemImageFile, setNewItemImageFile] = useState<File | null>(null);
  const [newItemImagePreview, setNewItemImagePreview] = useState<string | null>(null);
  const [newItemImageUrl, setNewItemImageUrl] = useState("");
  const [newItemAddons, setNewItemAddons] = useState<ValidatedAddonGroupInput[]>([]);
  const [editingAddonsItemId, setEditingAddonsItemId] = useState<string | null>(null);
  const [addonDrafts, setAddonDrafts] = useState<ValidatedAddonGroupInput[]>([]);
  const [savingAddons, setSavingAddons] = useState(false);

  useEffect(() => {
    if (!newItemCategoryId && categories.length > 0) {
      setNewItemCategoryId(categories[0].id);
    }
  }, [categories, newItemCategoryId]);

  useEffect(() => {
    return () => {
      if (newItemImagePreview) URL.revokeObjectURL(newItemImagePreview);
    };
  }, [newItemImagePreview]);

  useEffect(() => {
    const openNormalized = normalizeTimeString(outlet.timings?.open || "", false);
    const closeNormalized = normalizeTimeString(outlet.timings?.close || "", true);
    if (openNormalized) setOpenTimeInput(openNormalized);
    if (closeNormalized) setCloseTimeInput(closeNormalized === "24:00" ? "00:00" : closeNormalized);
  }, [outlet.id, outlet.timings?.open, outlet.timings?.close]);

  // Audio Alarm & Browser Notification State
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [notificationPermission, setNotificationPermission] =
    useState<OrderNotificationPermission>("default");
  const audioCtxRef = useRef<AudioContext | null>(null);
  const baseTitleRef = useRef<string>("");
  const ordersLoadedRef = useRef<boolean>(false);
  const seenPlacedOrderIdsRef = useRef<Set<string>>(new Set());

  // Prep time selection per order & Reject Modal state
  const [selectedPrepTimes, setSelectedPrepTimes] = useState<
    Record<string, number>
  >({});
  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>(
    "Item out of stock"
  );
  const [printingOrder, setPrintingOrder] = useState<OrderRecord | null>(null);
  const [printMode, setPrintMode] = useState<PrintReceiptMode>("kot");
  const [handoverOrderId, setHandoverOrderId] = useState<string | null>(null);
  const [riderName, setRiderName] = useState("");
  const [riderPhone, setRiderPhone] = useState("");
  const [registeredRiderId, setRegisteredRiderId] = useState("");
  const [riderError, setRiderError] = useState<string | null>(null);

  useEffect(() => {
    setNotificationPermission(getOrderNotificationPermission());
    if (typeof document !== "undefined" && !baseTitleRef.current) {
      baseTitleRef.current = document.title;
    }
    return () => {
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
    };
  }, []);

  useEffect(() => {
    ordersLoadedRef.current = false;
    seenPlacedOrderIdsRef.current.clear();
  }, [merchantSlug, staffAccess]);

  const playKitchenBellTone = useCallback(() => {
    if (!audioUnlocked || soundMuted || typeof window === "undefined") return;
    const nextCtx = playHappyBellTone(audioCtxRef.current);
    if (nextCtx) audioCtxRef.current = nextCtx;
  }, [audioUnlocked, soundMuted]);

  const unlockAudio = useCallback(async () => {
    const { ctx } = await resumeOrderAudioContext(audioCtxRef.current);
    if (ctx) audioCtxRef.current = ctx;
    setAudioUnlocked(true);
    setSoundMuted(false);
    const playedCtx = playHappyBellTone(ctx || audioCtxRef.current);
    if (playedCtx) audioCtxRef.current = playedCtx;
    const permission = await requestOrderNotificationPermission();
    setNotificationPermission(permission);
  }, []);

  // Automatically unlock audio on the merchant's first dashboard click/keypress
  useEffect(() => {
    if (staffAccess !== "allowed" || audioUnlocked || typeof window === "undefined") return;
    let active = true;
    const handleFirstGesture = async () => {
      const { ctx, running } = await resumeOrderAudioContext(audioCtxRef.current);
      if (!active) return;
      if (ctx) audioCtxRef.current = ctx;
      if (running) setAudioUnlocked(true);
    };
    window.addEventListener("pointerdown", handleFirstGesture, { passive: true });
    window.addEventListener("keydown", handleFirstGesture, { passive: true });
    return () => {
      active = false;
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
  }, [staffAccess, audioUnlocked]);

  // Keep kitchen screen awake while alerts are active when supported
  useEffect(() => {
    if (
      staffAccess !== "allowed" ||
      !audioUnlocked ||
      soundMuted ||
      typeof navigator === "undefined" ||
      !("wakeLock" in navigator)
    ) {
      return;
    }
    let active = true;
    let sentinel: { release?: () => Promise<void> } | null = null;
    const requestLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          const lock = await nav.wakeLock.request("screen");
          if (!active) {
            lock.release().catch(() => {});
          } else {
            sentinel = lock;
          }
        }
      } catch {
        // Screen wake lock is optional
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") requestLock();
    };
    requestLock();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      sentinel?.release?.().catch(() => {});
    };
  }, [staffAccess, audioUnlocked, soundMuted]);

  const fetchMerchantData = useCallback(async () => {
    if (staffAccess !== "allowed" || refreshInFlight.current) return;
    refreshInFlight.current = true;
    const revision = orderRevision.current;
    const outletRevision = controlRevision.current;
    try {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token || session?.error) {
        if (session?.error?.status === 429) {
          setAccessMessage("Session refresh is temporarily rate limited. Wait a minute, then retry access.");
          setStaffAccess("denied");
        } else setStaffAccess("login");
        setOrders([]);
        setConnected(false);
        return;
      }
      const [menuRes, ordersRes] = await Promise.all([
        fetch(`/api/menu?outlet=${encodeURIComponent(merchantSlug)}`, { cache: "no-store" }),
        fetch(`/api/orders?merchant=1&outlet=${encodeURIComponent(merchantSlug)}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (ordersRes.status === 401) {
        setStaffAccess("login");
        setOrders([]);
        setConnected(false);
        return;
      }
      if (menuRes.ok) {
        const menuData = await menuRes.json();
        if (menuData.outlet && outletRevision === controlRevision.current && !controlPending.current) setOutlet(menuData.outlet);
        if (Array.isArray(menuData.categories))
          setCategories(menuData.categories);
        if (Array.isArray(menuData.items)) setItems(menuData.items);
      }
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        if (Array.isArray(ordersData.orders) && revision === orderRevision.current && pendingOrderIds.current.size === 0) {
          const placed = (ordersData.orders as OrderRecord[]).filter(
            (o) => o.status === "placed"
          );
          const newlyArrived = findNewlyArrivedOrders(
            placed,
            seenPlacedOrderIdsRef.current,
            ordersLoadedRef.current
          );
          ordersLoadedRef.current = true;
          setOrders(ordersData.orders);
          for (const freshOrder of newlyArrived) {
            showNewOrderNotification(freshOrder, () => {
              setActiveScreen("orders");
              setOrderTab("new");
            });
          }
        }
      }
      setConnected(menuRes.ok && ordersRes.ok);
    } catch {
      setConnected(false);
    } finally {
      refreshInFlight.current = false;
    }
  }, [staffAccess, merchantSlug]);

  useEffect(() => {
    if (staffAccess !== "allowed") return;
    fetchMerchantData();

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("burger-budds-realtime");
      channel.onmessage = () => {
        fetchMerchantData();
      };
    } catch {
      // Ignore
    }

    const sb = getSupabaseBrowserClient();
    const sub = sb
      ?.channel("merchant-pos-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => fetchMerchantData()
      )
      .subscribe();

    const pollInterval = setInterval(fetchMerchantData, 2000);

    return () => {
      if (channel) channel.close();
      if (sub && sb) sb.removeChannel(sub);
      clearInterval(pollInterval);
    };
  }, [fetchMerchantData, staffAccess]);

  const newOrders = useMemo(
    () => orders.filter((o) => o.status === "placed"),
    [orders]
  );
  const preparingOrders = useMemo(
    () =>
      orders.filter((o) => o.status === "accepted" || o.status === "preparing"),
    [orders]
  );
  const readyOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status === "ready" || o.status === "out_for_delivery"
      ),
    [orders]
  );
  const completedOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === "delivered" ||
          o.status === "rejected" ||
          o.status === "cancelled"
      ),
    [orders]
  );

  // Looping Happy Bell tone, vibration & blinking title while unaccepted 'placed' orders exist
  useEffect(() => {
    if (typeof document === "undefined" || newOrders.length === 0) return;

    const originalTitle = baseTitleRef.current || document.title;
    let blinkOn = false;
    const alertTitle =
      newOrders.length > 1
        ? `NAYA ORDER (${newOrders.length})!`
        : "NAYA ORDER!";
    const titleTimer = setInterval(() => {
      blinkOn = !blinkOn;
      document.title = blinkOn ? alertTitle : originalTitle;
    }, 800);

    let alarmTimer: ReturnType<typeof setInterval> | null = null;
    let vibTimer: ReturnType<typeof setInterval> | null = null;
    if (audioUnlocked && !soundMuted) {
      playKitchenBellTone();
      alarmTimer = setInterval(playKitchenBellTone, ORDER_ALERT_INTERVAL_MS);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(ORDER_ALERT_VIBRATE_PATTERN);
        vibTimer = setInterval(
          () => navigator.vibrate(ORDER_ALERT_VIBRATE_PATTERN),
          ORDER_ALERT_INTERVAL_MS
        );
      }
    }

    return () => {
      clearInterval(titleTimer);
      if (alarmTimer) clearInterval(alarmTimer);
      if (vibTimer) clearInterval(vibTimer);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(0);
      }
      document.title = originalTitle;
    };
  }, [newOrders.length, audioUnlocked, soundMuted, playKitchenBellTone]);

  const handleOrderStatusChange = async (
    orderId: string,
    status: OrderStatus,
    extra?: { prepTimeMin?: number; rejectReason?: string; riderName?: string; riderPhone?: string; riderId?: string }
  ) => {
    if (pendingOrderIds.current.has(orderId)) return false;
    pendingOrderIds.current.add(orderId);
    orderRevision.current += 1;
    setPendingOrders(previous => ({ ...previous, [orderId]: true }));
    setOrderActionError(null);
    try {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token || session?.error) {
        if (session?.error?.status === 429) {
          setAccessMessage("Session refresh is temporarily rate limited. Wait a minute, then retry access.");
          setStaffAccess("denied");
        } else setStaffAccess("login");
        setOrders([]);
        return false;
      }
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          status,
          actor: "merchant",
          prepTimeMin: extra?.prepTimeMin,
          rejectReason: extra?.rejectReason,
          riderName: extra?.riderName,
          riderPhone: extra?.riderPhone,
          riderId: extra?.riderId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        orderRevision.current += 1;
        setOrders(previous => previous.map(order => order.id === orderId ? data.order : order));
        notifyRealtimeUpdate("order_updated", data.order);
        setRejectingOrderId(null);
        return true;
      } else {
        const data = await res.json();
        setOrderActionError(data.error || "Unable to update order. Please refresh and try again.");
      }
    } catch {
      setOrderActionError("Connection interrupted. Refresh orders to check the saved status before retrying.");
    } finally {
      pendingOrderIds.current.delete(orderId);
      setPendingOrders(previous => { const next = { ...previous }; delete next[orderId]; return next; });
    }
    return false;
  };

  const handleRiderHandover = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!handoverOrderId) return;
    if (registeredRiderId) {
      setRiderError(null);
      const saved = await handleOrderStatusChange(handoverOrderId, "out_for_delivery", { riderId: registeredRiderId });
      if (saved) { setHandoverOrderId(null); setRegisteredRiderId(""); setRiderName(""); setRiderPhone(""); }
      return;
    }
    const rider = parseRiderDetails(riderName, riderPhone);
    if (!rider) { setRiderError("Enter the rider's name and a valid 10-digit mobile number."); return; }
    setRiderError(null);
    const saved = await handleOrderStatusChange(handoverOrderId, "out_for_delivery", { riderName: rider.name, riderPhone: rider.phone });
    if (saved) { setHandoverOrderId(null); setRiderName(""); setRiderPhone(""); }
  };

  const handleToggleItemStock = async (
    itemId: string,
    isAvailable: boolean
  ) => {
    // Optimistic update
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId ? { ...it, is_available: isAvailable } : it
      )
    );
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof getSupabaseBrowserClient === "function") {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    await fetch("/api/menu", {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        action: "update_item",
        outletSlug: merchantSlug,
        itemId,
        is_available: isAvailable,
      }),
    });
    notifyRealtimeUpdate("menu_updated", { itemId, isAvailable });
  };

  const handleUpdateItemPrice = async (itemId: string, newPrice: number) => {
    if (Number.isNaN(newPrice) || newPrice <= 0) return;
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, price: newPrice } : it))
    );
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof getSupabaseBrowserClient === "function") {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    await fetch("/api/menu", {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        action: "update_item",
        outletSlug: merchantSlug,
        itemId,
        price: newPrice,
      }),
    });
    notifyRealtimeUpdate("menu_updated", { itemId, price: newPrice });
  };

  const handleToggleCategoryStock = async (
    categoryId: string,
    isAvailable: boolean
  ) => {
    setItems((prev) =>
      prev.map((it) =>
        it.category_id === categoryId
          ? { ...it, is_available: isAvailable }
          : it
      )
    );
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof getSupabaseBrowserClient === "function") {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    await fetch("/api/menu", {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        action: "toggle_category_stock",
        outletSlug: merchantSlug,
        categoryId,
        is_available: isAvailable,
      }),
    });
    notifyRealtimeUpdate("menu_updated", { categoryId, isAvailable });
  };

  const handleUpdateOutletControls = async (patch: {
    is_open?: boolean;
    prep_time_min?: number;
    delivery_enabled?: boolean;
    pause_minutes?: number;
    timings?: { open: string; close: string };
  }) => {
    if (controlPending.current) return;
    controlPending.current = true;
    controlRevision.current += 1;
    setSavingControls(true);
    setControlError(null);
    setControlMessage("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (typeof getSupabaseBrowserClient === "function") {
        const session = await getSupabaseBrowserClient()?.auth.getSession();
        const token = session?.data.session?.access_token;
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch("/api/menu", {
        method: "PATCH",
        headers,
        signal: controller.signal,
        body: JSON.stringify({ action: "update_outlet", outletSlug: merchantSlug, ...patch }),
      });
      const data = await res.json();
      if (!res.ok || !data.outlet) throw new Error(data.error || "Could not save store settings.");
      setOutlet(data.outlet);
      setControlMessage(
        patch.pause_minutes
          ? "Orders paused for " + patch.pause_minutes + " minutes."
          : patch.timings
            ? "Opening hours saved (" + patch.timings.open + " – " + patch.timings.close + " IST). " + outletHours(data.outlet).label
            : "Store settings saved. " + outletHours(data.outlet).label
      );
      notifyRealtimeUpdate("menu_updated", data.outlet);
    } catch (error) {
      setControlError(error instanceof Error && error.name !== "AbortError" ? error.message : "Save timed out. Please retry.");
    } finally {
      clearTimeout(timeout);
      controlRevision.current += 1;
      controlPending.current = false;
      setSavingControls(false);
    }
  };

  // Simulate an incoming live order for instant testing of alarm & realtime flow
  const getMenuBearerHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof getSupabaseBrowserClient === "function") {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  const handleUploadItemImage = async (itemId: string, file: File) => {
    setMenuError(null);
    setMenuMessage("");
    setUploadingImageItemId(itemId);
    try {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      const imageUrl = await uploadMenuItemImage(file, merchantSlug, token);
      const headers = await getMenuBearerHeaders();
      const res = await fetch("/api/menu", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "update_item",
          outletSlug: merchantSlug,
          itemId,
          image_url: imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save item image.");
      setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, image_url: imageUrl } : it)));
      setMenuMessage("Item image uploaded and updated on customer menu.");
      notifyRealtimeUpdate("menu_updated", { itemId, imageUrl });
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : "Image upload failed. Please retry.");
    } finally {
      setUploadingImageItemId(null);
    }
  };

  const handleCreateMenuItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (creatingItem) return;
    setMenuError(null);
    setMenuMessage("");
    setCreatingItem(true);
    try {
      const session = await getSupabaseBrowserClient()?.auth.getSession();
      const token = session?.data.session?.access_token;
      let resolvedImageUrl = newItemImageUrl.trim();
      if (newItemImageFile) {
        resolvedImageUrl = await uploadMenuItemImage(newItemImageFile, merchantSlug, token);
      }
      const headers = await getMenuBearerHeaders();
      const res = await fetch("/api/menu", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "create_item",
          outletSlug: merchantSlug,
          categoryId: newItemCategoryId || categories[0]?.id,
          name: newItemName,
          description: newItemDesc,
          price: Number(newItemPrice),
          diet: newItemDiet,
          image_url: resolvedImageUrl || undefined,
          addonGroups: newItemAddons,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create item.");
      if (data.item) {
        setItems((prev) => [...prev, data.item]);
      }
      await fetchMerchantData();
      notifyRealtimeUpdate("menu_updated", { createdItemId: data.item?.id });
      setMenuMessage(`"${newItemName.trim()}" added to menu!`);
      setNewItemName("");
      setNewItemPrice("");
      setNewItemDesc("");
      setNewItemImageFile(null);
      if (newItemImagePreview) URL.revokeObjectURL(newItemImagePreview);
      setNewItemImagePreview(null);
      setNewItemImageUrl("");
      setNewItemAddons([]);
      setShowAddItemForm(false);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : "Could not add item.");
    } finally {
      setCreatingItem(false);
    }
  };

  const openAddonsEditor = (item: MenuItem) => {
    setMenuError(null);
    setMenuMessage("");
    if (editingAddonsItemId === item.id) {
      setEditingAddonsItemId(null);
      return;
    }
    const customGroups = (item.addon_groups || [])
      .filter((g) => !isStandardSyntheticAddonGroup(g))
      .map((g) => ({
        name: g.name,
        min_select: g.min_select,
        max_select: g.max_select,
        addons: (g.addons || []).map((a) => ({
          name: a.name,
          price: Number(a.price) || 0,
          diet: a.diet,
        })),
      }));
    setAddonDrafts(customGroups);
    setEditingAddonsItemId(item.id);
  };

  const handleSaveItemAddons = async (itemId: string) => {
    if (savingAddons) return;
    setMenuError(null);
    setMenuMessage("");
    setSavingAddons(true);
    try {
      const headers = await getMenuBearerHeaders();
      const res = await fetch("/api/menu", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "save_addons",
          outletSlug: merchantSlug,
          itemId,
          addonGroups: addonDrafts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save add-ons.");
      await fetchMerchantData();
      notifyRealtimeUpdate("menu_updated", { itemId, addonsUpdated: true });
      setMenuMessage("Add-ons saved and synced to customer menu.");
      setEditingAddonsItemId(null);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : "Could not save add-ons.");
    } finally {
      setSavingAddons(false);
    }
  };

  const handleSimulateNewOrder = async () => {
    if (!audioUnlocked) unlockAudio();
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        outletSlug: merchantSlug,
        customerName: "Demo Customer",
        customerPhone: "0000000000",
        orderType: "delivery",
        paymentMethod: "cod",
        couponCode: getAutoDiscountRule(merchantSlug).allowLegacyCoupons ? "FLAT129" : null,
        specialInstructions: "Demo order created by merchant.",
        address: {
          id: "addr-sim",
          user_id: "sim-user",
          label: "home",
          house: "Demo Address",
          landmark: "Near outlet",
          phone: "0000000000",
          email: "",
          lat: SEED_OUTLET.lat,
          lng: SEED_OUTLET.lng,
          locality: "Vinay Nagar, Gwalior",
          city: "Gwalior",
        },
        items: [
          {
            itemId: "33333333-3333-3333-3333-333333333303",
            variantId: "44444444-4444-4444-4444-444444444402",
            addonIds: ["66666666-6666-6666-6666-666666666601"],
            qty: 1,
          },
          {
            itemId: "33333333-3333-3333-3333-333333333309",
            qty: 1,
          },
        ],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      await fetchMerchantData();
      setActiveScreen("orders");
      setOrderTab("new");
      notifyRealtimeUpdate("order_created", data.order);
    }
  };

  const triggerReceiptPrint = (ord: OrderRecord, mode: PrintReceiptMode) => {
    setPrintMode(mode);
    setPrintingOrder(ord);
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 80);
    });
  };

  const handlePrintKot = (ord: OrderRecord) => triggerReceiptPrint(ord, "kot");

  const handlePrintBill = (ord: OrderRecord) => triggerReceiptPrint(ord, "bill");

  const handlePrintAcceptedOrder = (ord: OrderRecord) =>
    triggerReceiptPrint(ord, "both");

  const handleExportCsv = () => {
    const headers = [
      "Order No",
      "Placed At",
      "Customer",
      "Phone",
      "Type",
      "Status",
      "Payment",
      "Collection method",
      "Collected at",
      "Rider ID",
      "Payment reference",
      "Grand Total (INR)",
    ];
    const rows = orders.map((o) => [
      o.order_no,
      o.placed_at,
      `"${o.customer_name}"`,
      o.customer_phone,
      o.order_type,
      o.status,
      o.payment_method,
      collectionLabel(o),
      o.collected_at || "",
      o.collected_by || "",
      o.collection_reference || "",
      o.grand_total,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `burger-budds-orders-${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const visibleOrders =
    orderTab === "new"
      ? newOrders
      : orderTab === "preparing"
      ? preparingOrders
      : orderTab === "ready"
      ? readyOrders
      : completedOrders;

  const totalRevenue = orders
    .filter((o) => o.status !== "rejected" && o.status !== "cancelled")
    .reduce((sum, o) => sum + o.grand_total, 0);

  if (staffAccess === "checking") return <main className="min-h-screen p-6 bg-surface-page" role="status">Checking staff access…</main>;
  if (staffAccess === "login") return <MerchantLogin onSuccess={() => void verifyStaffAccess()} />;
  if (staffAccess === "denied") return <main className="min-h-screen p-6 bg-surface-page space-y-4"><h1 className="text-xl font-bold">Staff access required</h1><p role="alert">{accessMessage}</p><button className="min-h-[44px] px-4 bg-brand-primary rounded-xs" onClick={() => void verifyStaffAccess()}>Retry access check</button><button className="min-h-[44px] px-4 bg-brand-primary rounded-xs" onClick={async () => { await getSupabaseBrowserClient()?.auth.signOut(); setStaffAccess("login"); }}>Sign in with another email</button></main>;

  return (
    <div className="min-h-screen flex flex-col bg-surface-page text-text-primary print:min-h-0 print:h-auto print:block print:bg-surface-base">
      {/* Top Merchant PWA Bar */}
      <header className="sticky top-0 z-40 bg-brand-secondary text-text-onSecondary shadow-card print:hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Burger Budds Merchant"
              className="h-10 w-auto object-contain"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-extrabold text-brand-primary leading-none">
                  MERCHANT POS
                </span>
                <span
                  className={`px-2 py-0.5 rounded-pill text-[10px] font-extrabold uppercase inline-flex items-center gap-1 ${
                    connected
                      ? "bg-status-open text-text-onSecondary"
                      : "bg-status-error text-text-onSecondary"
                  }`}
                >
                  <Wifi className="w-3 h-3" />
                  {connected ? "Connected" : "Offline"}
                </span>
              </div>
              <p className="text-[11px] text-text-onSecondary/85">
                {outlet.name} • Store is{" "}
                <strong>{outletStatus.open ? "OPEN" : "CLOSED"}</strong> ({outletStatus.label})
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {/* Unlock Audio / Sound Toggle Button */}
            {!audioUnlocked ? (
              <button
                type="button"
                onClick={unlockAudio}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs inline-flex items-center gap-1.5 shadow-1 animate-pulse"
              >
                <Volume2 className="w-4 h-4" />
                <span>Tap to Enable Order Alerts &amp; Tone</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSoundMuted((m) => !m)}
                className="min-h-[40px] px-3 py-1.5 rounded-xs bg-brand-secondaryDark text-text-onSecondary font-bold text-xs inline-flex items-center gap-1.5 border border-text-onSecondary/20"
              >
                {soundMuted ? (
                  <>
                    <VolumeX className="w-4 h-4 text-status-error" />
                    <span>Alarm Muted</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 text-brand-primary" />
                    <span>Happy Bell Active</span>
                  </>
                )}
              </button>
            )}

            {/* Browser Notification Permission Control */}
            {notificationPermission === "default" ? (
              <button
                type="button"
                onClick={async () => {
                  const permission = await requestOrderNotificationPermission();
                  setNotificationPermission(permission);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xs bg-brand-primarySoft hover:bg-brand-primary text-text-onPrimary font-extrabold text-xs inline-flex items-center gap-1.5 border border-brand-primary"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Enable Notifications</span>
              </button>
            ) : notificationPermission === "granted" ? (
              <span className="min-h-[40px] px-3 py-1.5 rounded-xs bg-brand-secondaryDark text-brand-primary font-bold text-xs inline-flex items-center gap-1.5 border border-text-onSecondary/20">
                <BellRing className="w-3.5 h-3.5" />
                <span>Notifications On</span>
              </span>
            ) : notificationPermission === "denied" ? (
              <span
                title="Allow notifications in your browser settings to receive background order popups"
                className="min-h-[40px] px-3 py-1.5 rounded-xs bg-status-errorSoft text-status-error font-bold text-xs inline-flex items-center gap-1.5"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Notifications Blocked</span>
              </span>
            ) : null}

            {/* Simulate Incoming Order Button for Quick Testing */}
            {process.env.NODE_ENV !== "production" && !getSupabaseBrowserClient() && <button
              type="button"
              onClick={handleSimulateNewOrder}
              className="min-h-[40px] px-3 py-1.5 rounded-xs bg-surface-base text-text-primary hover:bg-brand-primary font-extrabold text-xs inline-flex items-center gap-1.5 shadow-1"
            >
              <BellRing className="w-3.5 h-3.5 text-status-error" />
              <span>+ Simulate New Order</span>
            </button>}

            <button type="button" className="min-h-[44px] px-3 text-xs font-bold" onClick={async () => { await getSupabaseBrowserClient()?.auth.signOut(); setOrders([]); setItems([]); setCategories([]); setStaffAccess("login"); }}>Sign out</button>
            {staffRole === "owner" && <Link href="/admin" className="min-h-[44px] px-3 py-2 font-bold text-xs">Super Admin</Link>}
            {/* Role Selector */}
            <select
              value={staffRole}
              disabled={!!getSupabaseBrowserClient()}
              onChange={(e) => setStaffRole(e.target.value as StaffRole)}
              aria-label="Select staff role"
              className="min-h-[40px] px-2.5 rounded-xs bg-brand-secondaryDark text-text-onSecondary text-xs font-bold border border-text-onSecondary/20"
            >
              <option value="owner">Role: Owner</option>
              <option value="manager">Role: Manager</option>
              <option value="staff">Role: Kitchen Staff</option>
            </select>

            <Link
              href={`/order/${merchantSlug}`}
              className="min-h-[40px] px-3 py-1.5 rounded-xs bg-brand-secondaryDark hover:bg-surface-dark text-text-onSecondary text-xs font-bold inline-flex items-center gap-1"
            >
              <span>Customer Site</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Navigation Tabs: Live Orders / Menu Manager / Store Controls / Reports */}
        <nav className="bg-brand-secondaryDark border-t border-text-onSecondary/15">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center gap-2 overflow-x-auto">
            {(
              [
                {
                  id: "orders",
                  label: `Live Orders (${newOrders.length} New)`,
                  icon: BellRing,
                },
                {
                  id: "menu",
                  label: `Menu & Stock (${items.filter((i) => !i.is_available).length} Out)`,
                  icon: Utensils,
                },
                {
                  id: "controls",
                  label: "Store Controls",
                  icon: Sliders,
                },
                {
                  id: "reports",
                  label: "Reports & CSV",
                  icon: BarChart3,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeScreen === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveScreen(tab.id)}
                  className={`min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 border-b-4 shrink-0 transition duration-fast ${
                    active
                      ? "border-brand-primary text-brand-primary"
                      : "border-transparent text-text-onSecondary hover:text-brand-primary"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Urgent Full-Width New Order Alert Banner when 'placed' orders are waiting */}
      {newOrders.length > 0 && (
        <div
          role="alert"
          className="bg-brand-primary text-text-onPrimary px-4 py-3 border-b-2 border-text-primary/20 shadow-card print:hidden"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-pill bg-status-error text-text-onSecondary flex items-center justify-center animate-bounce">
                <BellRing className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm sm:text-base font-extrabold">
                  NEW ORDER ALERT! {newOrders.length} Unaccepted{" "}
                  {newOrders.length === 1 ? "Order" : "Orders"} Waiting for
                  Kitchen Confirmation
                </p>
                <p className="text-xs font-bold">
                  Choose preparation time (10/15/20/30 min) and click Accept to
                  stop alarm.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveScreen("orders");
                setOrderTab("new");
                if (!audioUnlocked) unlockAudio();
              }}
              className="min-h-[40px] px-4 py-1.5 rounded-xs bg-surface-dark text-text-onSecondary font-extrabold text-xs self-start sm:self-center"
            >
              View New Orders ({newOrders.length})
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-6 print:hidden">
        {orderActionError && <p role="alert" className="mb-4 p-3 bg-status-errorSoft text-status-error rounded-xs">{orderActionError}</p>}
        {controlError && <p role="alert" className="mb-4 p-3 bg-status-errorSoft text-status-error rounded-xs">{controlError}</p>}
        {(savingControls || controlMessage) && <p role="status" className="mb-4 p-3 bg-surface-base rounded-xs">{savingControls ? "Saving store settings…" : controlMessage}</p>}
        {/* SCREEN 1: LIVE ORDERS */}
        {activeScreen === "orders" && (
          <div className="space-y-5">
            {/* Sub-tabs: New / Preparing / Ready / Completed */}
            <div className="flex items-center flex-wrap gap-2">
              {(
                [
                  { id: "new", label: "New", count: newOrders.length },
                  {
                    id: "preparing",
                    label: "Preparing",
                    count: preparingOrders.length,
                  },
                  {
                    id: "ready",
                    label: "Ready / Out",
                    count: readyOrders.length,
                  },
                  {
                    id: "completed",
                    label: "Completed",
                    count: completedOrders.length,
                  },
                ] as const
              ).map((st) => {
                const isActive = orderTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setOrderTab(st.id)}
                    className={`min-h-[44px] px-4 py-2 rounded-xs font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 border transition duration-fast ${
                      isActive
                        ? "bg-brand-secondary text-text-onSecondary border-brand-secondary shadow-1"
                        : "bg-surface-base text-text-primary border-border-muted hover:bg-surface-raised"
                    }`}
                  >
                    <span>{st.label}</span>
                    <span
                      className={`px-2 py-0.5 rounded-pill text-xs font-extrabold ${
                        isActive
                          ? "bg-brand-primary text-text-onPrimary"
                          : "bg-surface-raised text-text-secondary"
                      }`}
                    >
                      {st.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {visibleOrders.length === 0 ? (
              <div className="p-10 rounded-md bg-surface-base border border-border-subtle text-center space-y-3 shadow-card">
                <p className="text-base font-extrabold">
                  No orders in &ldquo;{orderTab.toUpperCase()}&rdquo; queue
                </p>
                <p className="text-xs text-text-secondary">
                  Place an order on the customer website or click &ldquo;+
                  Simulate New Order&rdquo; in the top bar.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {visibleOrders.map((ord) => {
                  const prepMin =
                    selectedPrepTimes[ord.id] ?? ord.prep_time_min ?? 20;

                  return (
                    <article
                      key={ord.id}
                      className={`rounded-md bg-surface-base border-2 p-5 shadow-card flex flex-col justify-between gap-4 ${
                        ord.status === "placed"
                          ? "border-brand-primary ring-2 ring-brand-primary/50"
                          : "border-border-subtle"
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Order Header */}
                        <div className="flex items-start justify-between gap-2 border-b border-border-subtle pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-base font-extrabold text-text-primary">
                                #{ord.order_no}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-pill bg-brand-secondary text-text-onSecondary text-[11px] font-extrabold uppercase">
                                {ord.status.replace(/_/g, " ")}
                              </span>
                              <span className="px-2 py-0.5 rounded-xs bg-surface-raised text-text-secondary text-[11px] font-bold uppercase">
                                {ord.order_type}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-text-secondary mt-1">
                              {ord.customer_name} •{" "}
                              <a
                                href={`tel:${ord.customer_phone}`}
                                className="text-brand-secondary font-bold underline"
                              >
                                {ord.customer_phone}
                              </a>
                            </p>
                          </div>

                          <div className="text-right">
                            <span
                              className={`px-2.5 py-1 rounded-xs text-xs font-extrabold inline-block ${
                                ord.payment_method === "cod"
                                  ? "bg-brand-primary text-text-onPrimary"
                                  : "bg-status-open text-text-onSecondary"
                              }`}
                            >
                              {ord.payment_method === "cod"
                                ? `${ord.payment_status === "paid" ? "PAID" : "COD"} ₹${ord.grand_total}`
                                : `${ord.payment_method === "cashfree" && ord.payment_environment !== "production" ? "TEST " : ""}${ord.payment_status === "paid" ? "PAID" : "PAYMENT PENDING"} ₹${ord.grand_total}`}
                            </span>
                            <p className="mt-1 text-xs font-bold">{ord.payment_environment === "sandbox" ? "TEST · " : ""}{collectionLabel(ord)}</p>
                            {ord.discount > 0 && (
                              <p className="mt-0.5 text-xs font-extrabold text-status-open">
                                {ord.coupon_code ? `Coupon ${ord.coupon_code}` : "20% Discount"}: − ₹{ord.discount}
                              </p>
                            )}
                            {ord.collected_at && <p className="break-all text-xs text-text-muted">{new Date(ord.collected_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · Rider: {ord.rider_name || ord.collected_by || "—"}{ord.collection_reference ? ` · Ref: ${ord.collection_reference}` : ""}</p>}
                            <p className="text-[11px] text-text-muted mt-1">
                              {new Date(ord.placed_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>
                        </div>

                        {/* Line Items */}
                        <ul className="space-y-2">
                          {ord.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-start justify-between text-xs sm:text-sm"
                            >
                              <div className="flex items-start gap-2">
                                <DietBadge diet={item.diet} size="sm" />
                                <div>
                                  <span className="font-extrabold text-text-primary">
                                    {item.qty} × {item.item_name}
                                  </span>
                                  {item.variant && (
                                    <p className="text-xs text-text-secondary">
                                      Size: {item.variant}
                                    </p>
                                  )}
                                  {item.addons && item.addons.length > 0 && (
                                    <p className="text-xs text-text-muted">
                                      +{" "}
                                      {item.addons
                                        .map((a) => a.name)
                                        .join(", ")}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span className="font-bold text-text-primary">
                                ₹{item.unit_price * item.qty}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {/* Special Instructions */}
                        {ord.special_instructions && (
                          <div className="p-2.5 rounded-xs bg-brand-primarySoft border border-brand-primary text-xs font-bold text-text-primary">
                            Kitchen Note: &ldquo;{ord.special_instructions}
                            &rdquo;
                          </div>
                        )}

                        {/* Delivery Address */}
                        {ord.address_snapshot && (
                          <div className="p-2.5 rounded-xs bg-surface-raised text-xs text-text-secondary">
                            <strong className="text-text-primary">
                              Deliver to:
                            </strong>{" "}
                            {ord.address_snapshot.house},{" "}
                            {ord.address_snapshot.locality} (
                            {ord.address_snapshot.distance_km ?? 1.2} km)
                          </div>
                        )}
                      </div>

                      {/* Order Actions Footer */}
                      <fieldset disabled={pendingOrders[ord.id]} aria-busy={!!pendingOrders[ord.id]} className="pt-3 border-t border-border-subtle space-y-3 disabled:opacity-60">
                        {pendingOrders[ord.id] && <p role="status" className="text-sm font-bold text-brand-secondary">Saving order status…</p>}
                        {ord.status === "placed" && (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-text-secondary">
                                Select Prep Time:
                              </span>
                              <div className="flex items-center gap-1.5">
                                {[10, 15, 20, 30].map((mins) => (
                                  <button
                                    key={mins}
                                    type="button"
                                    onClick={() =>
                                      setSelectedPrepTimes((prev) => ({
                                        ...prev,
                                        [ord.id]: mins,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded-xs text-xs font-extrabold border ${
                                      prepMin === mins
                                        ? "bg-brand-secondary text-text-onSecondary border-brand-secondary"
                                        : "bg-surface-base text-text-primary border-border-muted"
                                    }`}
                                  >
                                    {mins}m
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const accepted = await handleOrderStatusChange(ord.id, "accepted", {
                                    prepTimeMin: prepMin,
                                  });
                                  if (accepted) handlePrintAcceptedOrder(ord);
                                }}
                                className="min-h-[44px] rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-1"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Accept ({prepMin} mins)</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setRejectingOrderId(ord.id)}
                                className="min-h-[44px] rounded-xs bg-status-errorSoft hover:bg-status-error text-status-error hover:text-text-onSecondary font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
                              >
                                <XCircle className="w-4 h-4" />
                                <span>Reject Order</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Reject Reason Prompt */}
                        {rejectingOrderId === ord.id && (
                          <div className="p-3 rounded-xs bg-status-errorSoft border border-status-error space-y-2">
                            <label className="block text-xs font-extrabold text-status-error">
                              Reason for Rejection (Required):
                            </label>
                            <select
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              className="w-full min-h-[38px] px-2.5 rounded-xs border border-border-muted bg-surface-base text-xs font-bold text-text-primary"
                            >
                              <option value="Item out of stock">
                                Item out of stock
                              </option>
                              <option value="Kitchen overloaded / closing soon">
                                Kitchen overloaded / closing soon
                              </option>
                              <option value="Delivery rider unavailable in zone">
                                Delivery rider unavailable in zone
                              </option>
                            </select>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleOrderStatusChange(ord.id, "rejected", {
                                    rejectReason,
                                  })
                                }
                                className="flex-1 min-h-[38px] rounded-xs bg-status-error text-text-onSecondary text-xs font-extrabold"
                              >
                                Confirm Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingOrderId(null)}
                                className="px-3 min-h-[38px] rounded-xs bg-surface-base text-text-secondary text-xs font-bold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {ord.status === "accepted" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOrderStatusChange(ord.id, "preparing")
                            }
                            className="w-full min-h-[44px] rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-1"
                          >
                            <ChefHat className="w-4 h-4" />
                            <span>Mark Preparing</span>
                          </button>
                        )}

                        {ord.status === "preparing" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOrderStatusChange(ord.id, "ready")
                            }
                            className="w-full min-h-[44px] rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-1"
                          >
                            <PackageCheck className="w-4 h-4" />
                            <span>Mark Ready for Pickup / Rider</span>
                          </button>
                        )}

                        {ord.status === "ready" && (
                          <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => { setHandoverOrderId(ord.id); setRegisteredRiderId(""); setRiderName(""); setRiderPhone(""); setRiderError(null); setOrderActionError(null); }}
                              aria-expanded={handoverOrderId === ord.id}
                              aria-controls={`rider-form-${ord.id}`}
                              className="min-h-[44px] rounded-xs bg-brand-secondary text-text-onSecondary font-extrabold text-xs flex items-center justify-center gap-1.5"
                            >
                              <Bike className="w-4 h-4 text-brand-primary" />
                              <span>Hand Over to Rider</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleOrderStatusChange(ord.id, "delivered")
                              }
                              className="min-h-[44px] rounded-xs bg-brand-primary text-text-onPrimary font-extrabold text-xs flex items-center justify-center gap-1.5"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Mark Delivered</span>
                            </button>
                          </div>
                          {handoverOrderId === ord.id && (
                            <form id={`rider-form-${ord.id}`} aria-label="Rider details" onSubmit={handleRiderHandover} className="p-3 rounded-xs border border-border-subtle bg-surface-raised space-y-3">
                              <p className="text-sm font-extrabold">Rider details</p>
                              <RegisteredRiderPicker orderId={ord.id} value={registeredRiderId} onChange={setRegisteredRiderId} disabled={Boolean(pendingOrders[ord.id])} />
                              {!registeredRiderId && <>
                              <div className="space-y-1">
                                <label htmlFor={`rider-name-${ord.id}`} className="text-xs font-bold">Rider name</label>
                                <input id={`rider-name-${ord.id}`} value={riderName} onChange={event => setRiderName(event.target.value)} required maxLength={80} autoComplete="off" disabled={pendingOrders[ord.id]} className="w-full min-h-[44px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm" />
                              </div>
                              <div className="space-y-1">
                                <label htmlFor={`rider-phone-${ord.id}`} className="text-xs font-bold">Rider mobile number</label>
                                <input id={`rider-phone-${ord.id}`} type="tel" inputMode="tel" value={riderPhone} onChange={event => setRiderPhone(event.target.value)} required maxLength={18} autoComplete="off" placeholder="10-digit mobile number" disabled={pendingOrders[ord.id]} className="w-full min-h-[44px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm" />
                              </div>
                              </>}
                              {(riderError || orderActionError) && <p role="alert" className="text-xs text-status-error">{riderError || orderActionError}</p>}
                              <div className="flex gap-2">
                                <button type="submit" disabled={pendingOrders[ord.id]} className="flex-1 min-h-[44px] px-3 rounded-xs bg-brand-secondary text-text-onSecondary text-xs font-extrabold">{pendingOrders[ord.id] ? "Saving…" : "Save & Hand Over"}</button>
                                <button type="button" disabled={pendingOrders[ord.id]} onClick={() => setHandoverOrderId(null)} className="min-h-[44px] px-3 rounded-xs border border-border-muted text-xs font-bold">Cancel</button>
                              </div>
                            </form>
                          )}
                          </div>
                        )}

                        {ord.status === "out_for_delivery" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOrderStatusChange(ord.id, "delivered")
                            }
                            className="w-full min-h-[44px] rounded-xs bg-status-open text-text-onSecondary font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Mark Delivered</span>
                          </button>
                        )}

                        {/* Print KOT / Bill & Track Links */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handlePrintKot(ord)}
                              className="min-h-[36px] px-2.5 rounded-xs bg-surface-raised hover:bg-border-subtle text-text-primary text-xs font-extrabold inline-flex items-center gap-1"
                            >
                              <Printer className="w-3.5 h-3.5 text-brand-secondary" />
                              <span>Print KOT</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintBill(ord)}
                              className="min-h-[36px] px-2.5 rounded-xs bg-surface-raised hover:bg-border-subtle text-text-primary text-xs font-extrabold inline-flex items-center gap-1"
                            >
                              <Printer className="w-3.5 h-3.5 text-brand-secondary" />
                              <span>Print Bill</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintAcceptedOrder(ord)}
                              className="min-h-[36px] px-2.5 rounded-xs bg-brand-primarySoft hover:bg-brand-primary text-text-onPrimary text-xs font-extrabold inline-flex items-center gap-1"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>KOT + Bill</span>
                            </button>
                          </div>
                          <Link
                            href={`/track/${ord.id}`}
                            className="text-xs font-extrabold text-brand-secondary underline"
                          >
                            Customer Track View →
                          </Link>
                        </div>
                      </fieldset>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SCREEN 2: MENU MANAGER (INSTANT STOCK TOGGLE, ADD ITEM, IMAGE UPLOAD & ADD-ONS) */}
        {activeScreen === "menu" && (
          <div className="space-y-6">
            <div className="p-4 rounded-md bg-surface-base border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-base sm:text-lg font-extrabold">
                  Menu & Instant Stock Manager
                </h1>
                <p className="text-xs text-text-secondary">
                  Add items, upload crisp photos, edit add-ons, or toggle stock — customer menu syncs automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-pill bg-brand-primarySoft text-text-primary text-xs font-extrabold">
                  {items.filter((i) => i.is_available).length} / {items.length}{" "}
                  Items In Stock
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMenuError(null);
                    setShowAddItemForm((v) => !v);
                  }}
                  className="min-h-[40px] px-4 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showAddItemForm ? "Close Add Item" : "Add New Item"}</span>
                </button>
              </div>
            </div>

            {menuError && (
              <p role="alert" className="p-3 rounded-xs bg-status-errorSoft text-status-error text-xs font-bold">
                {menuError}
              </p>
            )}
            {menuMessage && (
              <p role="status" className="p-3 rounded-xs bg-status-openSoft text-status-open text-xs font-bold">
                {menuMessage}
              </p>
            )}

            {showAddItemForm && (
              <form
                onSubmit={handleCreateMenuItem}
                className="p-5 rounded-md bg-surface-base border border-border-subtle shadow-card space-y-4"
              >
                <h2 className="text-base font-extrabold">Add New Menu Item</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="new-item-name" className="block text-xs font-bold">
                      Item Name
                    </label>
                    <input
                      id="new-item-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      disabled={creatingItem}
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="e.g. Double Cheese Burger"
                      className="w-full min-h-[42px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="new-item-category" className="block text-xs font-bold">
                      Category
                    </label>
                    <select
                      id="new-item-category"
                      required
                      disabled={creatingItem}
                      value={newItemCategoryId || categories[0]?.id || ""}
                      onChange={(e) => setNewItemCategoryId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm font-semibold"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="new-item-price" className="block text-xs font-bold">
                      Price (₹)
                    </label>
                    <input
                      id="new-item-price"
                      type="number"
                      min={1}
                      max={100000}
                      step="any"
                      required
                      disabled={creatingItem}
                      value={newItemPrice}
                      onChange={(e) => setNewItemPrice(e.target.value)}
                      placeholder="149"
                      className="w-full min-h-[42px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="new-item-diet" className="block text-xs font-bold">
                      Diet Type
                    </label>
                    <select
                      id="new-item-diet"
                      disabled={creatingItem}
                      value={newItemDiet}
                      onChange={(e) => setNewItemDiet(e.target.value as MenuDiet)}
                      className="w-full min-h-[42px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm font-semibold"
                    >
                      <option value="veg">Veg</option>
                      <option value="nonveg">Non-Veg</option>
                      <option value="egg">Egg</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="new-item-desc" className="block text-xs font-bold">
                      Description (optional)
                    </label>
                    <textarea
                      id="new-item-desc"
                      rows={3}
                      maxLength={400}
                      disabled={creatingItem}
                      value={newItemDesc}
                      onChange={(e) => setNewItemDesc(e.target.value)}
                      placeholder="Crispy patty, melted cheese, fresh lettuce..."
                      className="w-full p-3 rounded-xs border border-border-muted bg-surface-base text-sm"
                    />
                    <label htmlFor="new-item-url" className="block text-xs font-bold">
                      Or Image HTTPS URL (optional)
                    </label>
                    <input
                      id="new-item-url"
                      type="url"
                      disabled={creatingItem || Boolean(newItemImageFile)}
                      value={newItemImageUrl}
                      onChange={(e) => setNewItemImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[40px] px-3 rounded-xs border border-border-muted bg-surface-base text-xs"
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold">Upload Item Image (JPG / PNG / WebP)</p>
                    <label className="min-h-[42px] px-4 rounded-xs border border-dashed border-brand-secondary bg-brand-secondarySoft/40 text-brand-secondary text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer">
                      <ImagePlus className="w-4 h-4" />
                      <span>{newItemImageFile ? newItemImageFile.name : "Choose Item Photo"}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={creatingItem}
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          if (newItemImagePreview) URL.revokeObjectURL(newItemImagePreview);
                          setNewItemImageFile(file);
                          setNewItemImagePreview(file ? URL.createObjectURL(file) : null);
                        }}
                      />
                    </label>
                    {(newItemImagePreview || newItemImageUrl) && (
                      <div className="flex items-end gap-3 pt-1">
                        <div>
                          <p className="text-[10px] font-bold text-text-muted mb-1">Menu Card Preview</p>
                          <div className="w-24 h-24 rounded-sm overflow-hidden border border-border-subtle bg-surface-raised">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={newItemImagePreview || newItemImageUrl}
                              alt="Card preview"
                              className="w-full h-full object-cover object-center"
                            />
                          </div>
                        </div>
                        <div className="flex-1 max-w-[200px]">
                          <p className="text-[10px] font-bold text-text-muted mb-1">Item Modal Preview</p>
                          <div className="w-full h-24 rounded-sm overflow-hidden border border-border-subtle bg-surface-raised">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={newItemImagePreview || newItemImageUrl}
                              alt="Modal preview"
                              className="w-full h-full object-cover object-center"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-border-subtle">
                  <AddonGroupsEditor
                    groups={newItemAddons}
                    onChange={setNewItemAddons}
                    disabled={creatingItem}
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={creatingItem}
                    className="min-h-[44px] px-5 rounded-xs bg-brand-secondary text-text-onSecondary text-xs font-extrabold disabled:opacity-50"
                  >
                    {creatingItem ? "Saving Item…" : "Save New Item"}
                  </button>
                  <button
                    type="button"
                    disabled={creatingItem}
                    onClick={() => setShowAddItemForm(false)}
                    className="min-h-[44px] px-4 rounded-xs border border-border-muted text-xs font-bold"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {categories.map((cat) => {
              const catItems = items.filter((i) => i.category_id === cat.id);
              const allInStock = catItems.every((i) => i.is_available);

              return (
                <section
                  key={cat.id}
                  className="rounded-md bg-surface-base border border-border-subtle overflow-hidden shadow-card"
                >
                  <div className="bg-brand-secondary text-text-onSecondary px-4 py-3 flex items-center justify-between">
                    <h2 className="text-sm font-extrabold uppercase tracking-wide">
                      {cat.name} ({catItems.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleCategoryStock(cat.id, !allInStock)
                      }
                      className="px-3 py-1 rounded-xs bg-brand-primary text-text-onPrimary text-xs font-extrabold"
                    >
                      {allInStock
                        ? "Mark Category Out of Stock"
                        : "Mark All In Stock"}
                    </button>
                  </div>

                  <div className="divide-y divide-border-subtle">
                    {catItems.map((item) => {
                      const customAddonCount = (item.addon_groups || []).filter(
                        (g) => !isStandardSyntheticAddonGroup(g)
                      ).length;
                      const isUploadingThis = uploadingImageItemId === item.id;
                      const isEditingAddons = editingAddonsItemId === item.id;

                      return (
                        <div key={item.id} className="p-4 space-y-3">
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-14 h-14 rounded-xs overflow-hidden bg-surface-raised border border-border-subtle shrink-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.image_url || "/logo.png"}
                                  alt={item.name}
                                  onError={(e) => {
                                    const img = e.currentTarget;
                                    if (!img.dataset.fallbackApplied) {
                                      img.dataset.fallbackApplied = "1";
                                      img.src = "/logo.png";
                                      img.className = "w-full h-full object-contain p-1.5";
                                    }
                                  }}
                                  className="w-full h-full object-cover object-center"
                                />
                              </div>
                              <DietBadge diet={item.diet} size="sm" />
                              <div>
                                <p className="text-sm font-extrabold text-text-primary">
                                  {item.name}
                                </p>
                                <p className="text-xs text-text-secondary">
                                  Current Price: ₹{item.price}
                                  {customAddonCount > 0 ? ` · ${customAddonCount} custom add-on group${customAddonCount === 1 ? "" : "s"}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                              {/* Quick Price Edit */}
                              <div className="flex items-center border border-border-muted rounded-xs overflow-hidden h-9">
                                <span className="px-2 bg-surface-raised text-xs font-bold text-text-secondary">
                                  ₹
                                </span>
                                <input
                                  type="number"
                                  defaultValue={item.price}
                                  onBlur={(e) =>
                                    handleUpdateItemPrice(
                                      item.id,
                                      Number(e.target.value)
                                    )
                                  }
                                  aria-label={`Price for ${item.name}`}
                                  className="w-20 px-2 text-xs font-extrabold text-text-primary focus:outline-none"
                                />
                              </div>

                              {/* Upload / Change Image */}
                              <label className="min-h-[40px] px-3 rounded-xs border border-border-muted bg-surface-raised hover:bg-brand-primarySoft text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                                <ImagePlus className="w-3.5 h-3.5 text-brand-secondary" />
                                <span>{isUploadingThis ? "Uploading…" : "Upload Photo"}</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  disabled={isUploadingThis}
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = "";
                                    if (file) void handleUploadItemImage(item.id, file);
                                  }}
                                />
                              </label>

                              {/* Manage Add-ons */}
                              <button
                                type="button"
                                onClick={() => openAddonsEditor(item)}
                                className="min-h-[40px] px-3 rounded-xs border border-border-muted bg-surface-raised hover:bg-brand-primarySoft text-xs font-bold inline-flex items-center gap-1.5"
                              >
                                <Layers className="w-3.5 h-3.5 text-brand-secondary" />
                                <span>
                                  {isEditingAddons ? "Close Add-ons" : `Add-ons (${customAddonCount})`}
                                </span>
                              </button>

                              {/* Stock Toggle Switch */}
                              <button
                                type="button"
                                role="switch"
                                aria-checked={item.is_available}
                                onClick={() =>
                                  handleToggleItemStock(item.id, !item.is_available)
                                }
                                className={`min-h-[40px] px-4 rounded-xs font-extrabold text-xs transition duration-fast ${
                                  item.is_available
                                    ? "bg-status-open text-text-onSecondary"
                                    : "bg-status-error text-text-onSecondary"
                                }`}
                              >
                                {item.is_available ? "IN STOCK" : "OUT OF STOCK"}
                              </button>
                            </div>
                          </div>

                          {isEditingAddons && (
                            <div className="p-4 rounded-xs border border-border-subtle bg-surface-page space-y-3">
                              <AddonGroupsEditor
                                groups={addonDrafts}
                                onChange={setAddonDrafts}
                                disabled={savingAddons}
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={savingAddons}
                                  onClick={() => void handleSaveItemAddons(item.id)}
                                  className="min-h-[40px] px-4 rounded-xs bg-brand-primary text-text-onPrimary text-xs font-extrabold disabled:opacity-50"
                                >
                                  {savingAddons ? "Saving Add-ons…" : "Save Add-ons"}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingAddons}
                                  onClick={() => setEditingAddonsItemId(null)}
                                  className="min-h-[40px] px-3 rounded-xs border border-border-muted bg-surface-base text-xs font-bold"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* SCREEN 3: STORE CONTROLS */}
        {activeScreen === "controls" && (
          <div className="space-y-6">
          <fieldset disabled={savingControls} aria-busy={savingControls} className="grid grid-cols-1 md:grid-cols-2 gap-6 disabled:opacity-60">
            <section className="rounded-md bg-surface-base border border-border-subtle p-5 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-extrabold">
                      Outlet Status (Open / Close)
                    </h2>
                    <span className={`px-2 py-0.5 rounded-pill text-[11px] font-extrabold ${outletStatus.open ? "bg-status-openSoft text-status-open" : "bg-status-errorSoft text-status-error"}`}>
                      {outletStatus.open ? "LIVE: OPEN" : "LIVE: CLOSED"}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary mt-1">
                    {outletStatus.reason === "manual_closed"
                      ? "Manually closed. Turn Store Switch ON to accept orders during store hours."
                      : outletStatus.reason === "paused"
                        ? "Temporarily paused for kitchen load."
                        : outletStatus.reason === "hours_missing"
                          ? "Opening & closing timings are not configured yet."
                          : outletStatus.reason === "outside_hours"
                            ? `Outside scheduled IST hours (${outlet.timings?.open || "--:--"} – ${outlet.timings?.close || "--:--"}).`
                            : `Accepting online orders (${outletStatus.label}).`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateOutletControls({ is_open: !outlet.is_open })
                  }
                  className={`min-h-[44px] px-5 rounded-xs font-extrabold text-xs inline-flex items-center gap-2 ${
                    outlet.is_open
                      ? "bg-status-open text-text-onSecondary"
                      : "bg-status-error text-text-onSecondary"
                  }`}
                >
                  <Power className="w-4 h-4" />
                  <span>{outlet.is_open ? "STORE SWITCH: ON" : "STORE SWITCH: OFF"}</span>
                </button>
              </div>

              <div className="pt-3 border-t border-border-subtle space-y-2">
                <p className="text-xs font-extrabold uppercase text-text-secondary">
                  Quick Pause Orders (Busy Kitchen)
                </p>
                <p className="text-xs text-text-secondary">{outlet.pause_until && Date.parse(outlet.pause_until) > Date.now() ? `Paused until ${new Date(outlet.pause_until).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}` : outletStatus.label}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateOutletControls({ pause_minutes: 30 })
                    }
                    className="min-h-[40px] px-3.5 rounded-xs bg-surface-raised border border-border-muted text-xs font-bold hover:bg-brand-primarySoft"
                  >
                    Pause for 30 Mins
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateOutletControls({ pause_minutes: 60 })
                    }
                    className="min-h-[40px] px-3.5 rounded-xs bg-surface-raised border border-border-muted text-xs font-bold hover:bg-brand-primarySoft"
                  >
                    Pause for 60 Mins
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateOutletControls({ pause_minutes: 0 })
                    }
                    className="min-h-[40px] px-3.5 rounded-xs bg-brand-primary text-text-onPrimary text-xs font-extrabold"
                  >
                    Resume Accepting Orders
                  </button>
                </div>
              </div>
            </section>

            <section className="rounded-md bg-surface-base border border-border-subtle p-5 shadow-card space-y-4">
              <h2 className="text-base font-extrabold">
                Preparation Time & Delivery Mode
              </h2>
              <div className="space-y-2">
                <p className="text-xs font-bold text-text-secondary">
                  Default Kitchen Prep Time: {outlet.prep_time_min} Mins
                </p>
                <div className="flex items-center gap-2">
                  {[15, 25, 35, 45].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        handleUpdateOutletControls({ prep_time_min: mins })
                      }
                      className={`min-h-[40px] px-4 rounded-xs text-xs font-extrabold border ${
                        outlet.prep_time_min === mins
                          ? "bg-brand-secondary text-text-onSecondary border-brand-secondary"
                          : "bg-surface-base text-text-primary border-border-muted"
                      }`}
                    >
                      {mins} Mins
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-border-subtle flex items-center justify-between">
                <div>
                  <p className="text-xs font-extrabold">Home Delivery Service</p>
                  <p className="text-[11px] text-text-secondary">
                    {outlet.delivery_radius_km} km radius around {outlet.area}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateOutletControls({
                      delivery_enabled: !(outlet.delivery_enabled ?? true),
                    })
                  }
                  className={`min-h-[40px] px-4 rounded-xs text-xs font-extrabold ${
                    outlet.delivery_enabled !== false
                      ? "bg-brand-secondary text-text-onSecondary"
                      : "bg-surface-raised text-text-muted border border-border-muted"
                  }`}
                >
                  {outlet.delivery_enabled !== false
                    ? "Delivery ON"
                    : "Delivery OFF"}
                </button>
              </div>
            </section>

            <section className="md:col-span-2 rounded-md bg-surface-base border border-border-subtle p-5 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold">
                    Store Opening &amp; Closing Timings (IST)
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Saved schedule: {outlet.timings?.open || "Not set"} – {outlet.timings?.close || "Not set"} IST. Customers can only order inside these hours when Store Switch is ON.
                  </p>
                </div>
              </div>
              <form
                className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!openTimeInput || !closeTimeInput || openTimeInput === closeTimeInput) {
                    setControlError("Opening and closing times must be different.");
                    return;
                  }
                  void handleUpdateOutletControls({
                    timings: { open: openTimeInput, close: closeTimeInput },
                  });
                }}
              >
                <div className="space-y-1">
                  <label htmlFor="outlet-open-time" className="block text-xs font-bold">
                    Opening time (IST)
                  </label>
                  <input
                    id="outlet-open-time"
                    type="time"
                    required
                    value={openTimeInput}
                    onChange={(event) => setOpenTimeInput(event.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="outlet-close-time" className="block text-xs font-bold">
                    Closing time (IST)
                  </label>
                  <input
                    id="outlet-close-time"
                    type="time"
                    required
                    value={closeTimeInput}
                    onChange={(event) => setCloseTimeInput(event.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xs border border-border-muted bg-surface-base text-sm font-bold"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs"
                >
                  Save Store Timings
                </button>
              </form>
              {openTimeInput && closeTimeInput && closeTimeInput < openTimeInput && (
                <p className="text-xs text-text-secondary">
                  Overnight schedule detected: store closes after midnight ({closeTimeInput} IST next day).
                </p>
              )}
            </section>
          </fieldset>
          <OutletQrCard outlet={outlet} />
          </div>
        )}

        {/* SCREEN 4: BASIC REPORTS & CSV EXPORT */}
        {activeScreen === "reports" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h1 className="text-base sm:text-lg font-extrabold">
                Today&apos;s Outlet Performance & Reports
              </h1>
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[44px] px-4 py-2 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs inline-flex items-center gap-2 shadow-1"
              >
                <Download className="w-4 h-4" />
                <span>Export Orders CSV</span>
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-md bg-surface-base border border-border-subtle shadow-card">
                <p className="text-xs font-bold text-text-secondary">
                  Total Orders
                </p>
                <p className="text-2xl font-extrabold text-text-primary mt-1">
                  {orders.length}
                </p>
              </div>
              <div className="p-4 rounded-md bg-surface-base border border-border-subtle shadow-card">
                <p className="text-xs font-bold text-text-secondary">
                  Net Revenue
                </p>
                <p className="text-2xl font-extrabold text-brand-secondary mt-1">
                  ₹{totalRevenue}
                </p>
              </div>
              <div className="p-4 rounded-md bg-surface-base border border-border-subtle shadow-card">
                <p className="text-xs font-bold text-text-secondary">
                  Active In-Stock Items
                </p>
                <p className="text-2xl font-extrabold text-status-open mt-1">
                  {items.filter((i) => i.is_available).length} / {items.length}
                </p>
              </div>
              <div className="p-4 rounded-md bg-surface-base border border-border-subtle shadow-card">
                <p className="text-xs font-bold text-text-secondary">
                  Rejection / Cancel Rate
                </p>
                <p className="text-2xl font-extrabold text-text-primary mt-1">
                  {orders.length > 0
                    ? Math.round(
                        (orders.filter(
                          (o) =>
                            o.status === "rejected" || o.status === "cancelled"
                        ).length /
                          orders.length) *
                          100
                      )
                    : 0}
                  %
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Printable 80mm Thermal KOT & Customer Bill (Separate Auto-Cut Slips) */}
      {printingOrder && (() => {
        const { showKot, showBill } = getReceiptVisibility(printMode);
        const token = shortOrderToken(printingOrder.order_no);
        const formattedTime = formatReceiptDateTime(printingOrder.placed_at);
        const totalItemQty = getReceiptItemCount(printingOrder.items);
        return (
          <div className="hidden print:block thermal-print-root">
            {showKot && (
              <section
                aria-label="Printable Kitchen Order Ticket"
                className={`thermal-slip ${showBill ? "thermal-page-break" : ""}`}
              >
                <div className="text-center border-b-2 border-dashed pb-2 mb-2">
                  <p className="text-base font-extrabold tracking-wide uppercase">
                    BURGER BUDDS
                  </p>
                  <p className="inline-block border-2 px-2.5 py-0.5 text-xs font-extrabold uppercase mt-1">
                    KOT — KITCHEN COPY
                  </p>
                  <p className="text-xs font-bold mt-1">
                    {outlet.area || outlet.name}
                  </p>
                </div>

                <div className="border-b-2 border-dashed pb-2 mb-2 space-y-0.5">
                  <div className="flex items-center justify-between text-sm font-extrabold">
                    <span>TOKEN: #{token}</span>
                    <span>{printingOrder.order_type.toUpperCase()}</span>
                  </div>
                  <p className="text-[10px] font-bold break-all">
                    Order: #{printingOrder.order_no}
                  </p>
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{formattedTime}</span>
                    <span>Prep: {printingOrder.prep_time_min}m</span>
                  </div>
                </div>

                <div className="border-b border-dashed pb-1 mb-1.5 flex items-center text-[11px] font-extrabold uppercase">
                  <span className="w-10 shrink-0">QTY</span>
                  <span className="flex-1">ITEM</span>
                </div>

                <div className="space-y-2 border-b-2 border-dashed pb-2 mb-2">
                  {printingOrder.items.map((it) => (
                    <div key={it.id} className="flex items-start gap-2">
                      <span className="w-8 shrink-0 text-sm font-extrabold">
                        {it.qty}x
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold leading-tight">
                          {it.item_name}
                        </p>
                        {it.variant && (
                          <p className="text-xs font-bold">
                            Size: {it.variant}
                          </p>
                        )}
                        {it.addons && it.addons.length > 0 && (
                          <p className="text-xs font-bold">
                            + {it.addons.map((addon) => addon.name).join(", ")}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {printingOrder.special_instructions && (
                  <div className="border-2 p-1.5 mb-2 text-xs font-extrabold">
                    KITCHEN NOTE: {printingOrder.special_instructions}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span>TOTAL ITEMS: {totalItemQty}</span>
                  <span>NO PRICE (KOT)</span>
                </div>
              </section>
            )}

            {showBill && (
              <section
                aria-label="Printable Customer Bill"
                className="thermal-slip"
              >
                <div className="text-center border-b-2 border-dashed pb-2 mb-2">
                  <p className="text-base font-extrabold tracking-wide uppercase">
                    BURGER BUDDS
                  </p>
                  <p className="text-xs font-bold">{outlet.name}</p>
                  {outlet.address && (
                    <p className="text-[11px] font-semibold">{outlet.address}</p>
                  )}
                  {outlet.phone && (
                    <p className="text-[11px] font-semibold">Ph: {outlet.phone}</p>
                  )}
                  <p className="border-y border-dashed py-0.5 my-1 text-xs font-extrabold uppercase">
                    ORDER BILL
                  </p>
                </div>

                <div className="border-b-2 border-dashed pb-2 mb-2 text-[11px] font-bold space-y-0.5">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span>Token: #{token}</span>
                    <span>{printingOrder.order_type.toUpperCase()}</span>
                  </div>
                  <p className="text-[10px] break-all">
                    Order: #{printingOrder.order_no}
                  </p>
                  <p>{formattedTime}</p>
                  <p className="pt-0.5">
                    Customer: {printingOrder.customer_name}
                    {printingOrder.customer_phone ? ` (${printingOrder.customer_phone})` : ""}
                  </p>
                  {printingOrder.address_snapshot && (
                    <p>
                      Address: {printingOrder.address_snapshot.house},{" "}
                      {printingOrder.address_snapshot.locality}
                      {printingOrder.address_snapshot.city
                        ? `, ${printingOrder.address_snapshot.city}`
                        : ""}
                    </p>
                  )}
                </div>

                <div className="border-b border-dashed pb-1 mb-1 flex items-center text-[11px] font-extrabold uppercase">
                  <span className="flex-1 pr-2">ITEM</span>
                  <span className="w-8 text-center shrink-0">QTY</span>
                  <span className="w-14 text-right shrink-0">AMT</span>
                </div>

                <div className="space-y-1.5 border-b-2 border-dashed pb-2 mb-2">
                  {printingOrder.items.map((it) => (
                    <div key={it.id} className="flex items-start text-xs font-bold">
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="font-extrabold leading-tight">
                          {it.item_name}
                        </p>
                        {it.variant && (
                          <p className="text-[11px]">Size: {it.variant}</p>
                        )}
                        {it.addons && it.addons.length > 0 && (
                          <p className="text-[11px]">
                            + {it.addons.map((addon) => addon.name).join(", ")}
                          </p>
                        )}
                      </div>
                      <span className="w-8 text-center shrink-0">{it.qty}</span>
                      <span className="w-14 text-right shrink-0 font-extrabold">
                        ₹{it.unit_price * it.qty}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 text-xs font-bold">
                  <div className="flex justify-between">
                    <span>Item Total</span>
                    <span>₹{printingOrder.item_total}</span>
                  </div>
                  {printingOrder.discount > 0 && (
                    <div className="flex justify-between">
                      <span>
                        {printingOrder.coupon_code
                          ? `Discount (${printingOrder.coupon_code})`
                          : "20% Discount"}
                      </span>
                      <span>− ₹{printingOrder.discount}</span>
                    </div>
                  )}
                  {printingOrder.tax > 0 && (
                    <div className="flex justify-between">
                      <span>GST</span>
                      <span>₹{printingOrder.tax}</span>
                    </div>
                  )}
                  {printingOrder.order_type === "delivery" && (
                    <div className="flex justify-between">
                      <span>Delivery Fee</span>
                      <span>
                        {printingOrder.delivery_fee === 0
                          ? "FREE"
                          : `₹${printingOrder.delivery_fee}`}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Handling Charge</span>
                    <span>₹{printingOrder.platform_fee}</span>
                  </div>
                  {printingOrder.wallet_used > 0 && (
                    <div className="flex justify-between">
                      <span>BB Coins Used</span>
                      <span>− ₹{printingOrder.wallet_used}</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between border-y-2 py-1.5 my-2 text-sm font-extrabold">
                  <span>
                    TOTAL (
                    {printingOrder.payment_method === "cod"
                      ? "COD"
                      : printingOrder.payment_status === "paid"
                        ? "PAID"
                        : "ONLINE"}
                    )
                  </span>
                  <span>₹{printingOrder.grand_total}</span>
                </div>

                <p className="text-center text-[11px] font-bold">
                  {getPaymentSummaryLabel(printingOrder)}
                </p>
                <p className="text-center text-[11px] font-bold mt-1">
                  Thank you for ordering from Burger Budds!
                </p>
              </section>
            )}
          </div>
        );
      })()}
    </div>
  );
}
