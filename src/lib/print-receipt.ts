import { OrderRecord } from "@/types/database";

export type PrintReceiptMode = "kot" | "bill" | "both";

export function getReceiptVisibility(mode: PrintReceiptMode): {
  showKot: boolean;
  showBill: boolean;
} {
  return {
    showKot: mode === "kot" || mode === "both",
    showBill: mode === "bill" || mode === "both",
  };
}

/** Extract a concise readable token from long UUID-suffixed order numbers. */
export function shortOrderToken(orderNo: string): string {
  const trimmed = String(orderNo || "").trim();
  if (!trimmed) return "—";
  const parts = trimmed.split("-").filter(Boolean);
  if (parts.length >= 3) {
    return parts[parts.length - 1];
  }
  return trimmed;
}

export function formatReceiptDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function getReceiptItemCount(
  items: Array<{ qty: number }> | undefined
): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
}

export function getPaymentSummaryLabel(
  order: Pick<OrderRecord, "payment_method" | "payment_status">
): string {
  if (order.payment_status === "paid") {
    return "PAID ONLINE (UPI)";
  }
  if (order.payment_method === "cashfree") {
    return "ONLINE PAYMENT PENDING";
  }
  return "CASH ON DELIVERY (COD)";
}
