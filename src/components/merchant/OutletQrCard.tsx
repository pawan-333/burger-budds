"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Download, QrCode } from "lucide-react";
import type { Outlet } from "@/types/database";
import { encodeQrMatrix, renderQrSvg } from "@/lib/qr-code";
import { getOutletQrUrl } from "@/lib/qr-lock";

interface OutletQrCardProps {
  outlet: Pick<Outlet, "slug" | "name" | "area">;
}

export function OutletQrCard({ outlet }: OutletQrCardProps) {
  const [copied, setCopied] = useState(false);

  const qrUrl = useMemo(() => getOutletQrUrl(outlet.slug), [outlet.slug]);
  const matrix = useMemo(() => encodeQrMatrix(qrUrl), [qrUrl]);
  const margin = 4;
  const totalModules = matrix.length + margin * 2;

  const qrPath = useMemo(() => {
    let path = "";
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c]) {
          path += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
    }
    return path;
  }, [matrix]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadSvg = () => {
    const svg = renderQrSvg(qrUrl, {
      margin: 4,
      moduleSize: 16,
      ariaLabel: `Order QR code for ${outlet.name}`,
    });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${outlet.slug}-qr.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    const canvas = document.createElement("canvas");
    const width = 1000;
    const height = 1220;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Printable white poster with Burger Budds brand header
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#3B5630";
    ctx.fillRect(0, 0, width, 180);

    ctx.fillStyle = "#F7CE0C";
    ctx.font = "800 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BURGER BUDDS", width / 2, 84);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 26px sans-serif";
    ctx.fillText(outlet.area || outlet.name, width / 2, 138);

    const qrDrawSize = 760;
    const qrLeft = (width - qrDrawSize) / 2;
    const qrTop = 230;
    const cell = qrDrawSize / totalModules;

    ctx.fillStyle = "#111111";
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c]) {
          ctx.fillRect(
            Math.round(qrLeft + (c + margin) * cell),
            Math.round(qrTop + (r + margin) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }

    ctx.fillStyle = "#111111";
    ctx.font = "800 34px sans-serif";
    ctx.fillText("SCAN TO ORDER ONLINE", width / 2, 1055);

    ctx.fillStyle = "#555555";
    ctx.font = "600 22px sans-serif";
    ctx.fillText(outlet.name, width / 2, 1110);

    ctx.fillStyle = "#3B5630";
    ctx.font = "600 20px monospace";
    ctx.fillText(qrUrl, width / 2, 1160);

    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = `${outlet.slug}-qr.png`;
    link.click();
  };

  return (
    <section className="md:col-span-2 rounded-md bg-surface-base border border-border-subtle p-5 shadow-card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-brand-secondary" />
            <h2 className="text-base font-extrabold">
              Store-Only Customer QR Code
            </h2>
          </div>
          <p className="text-xs text-text-secondary leading-relaxed">
            Customers scanning this QR open{" "}
            <strong className="text-text-primary">{outlet.name}</strong>{" "}
            directly with store switching hidden, so no other Burger Budds
            branch is shown.
          </p>
          <p className="text-xs font-mono text-brand-secondary break-all bg-surface-raised px-2.5 py-1.5 rounded-xs border border-border-subtle">
            {qrUrl}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="min-h-[44px] px-4 rounded-xs bg-brand-primary hover:bg-brand-primaryHover text-text-onPrimary font-extrabold text-xs inline-flex items-center gap-2 shadow-1"
            >
              <Download className="w-4 h-4" />
              <span>Download Printable PNG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="min-h-[44px] px-4 rounded-xs bg-surface-raised border border-border-muted font-bold text-xs inline-flex items-center gap-2 hover:bg-brand-primarySoft"
            >
              <Download className="w-4 h-4" />
              <span>Download SVG</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] px-4 rounded-xs bg-surface-raised border border-border-muted font-bold text-xs inline-flex items-center gap-2 hover:bg-brand-primarySoft"
            >
              {copied ? (
                <Check className="w-4 h-4 text-status-open" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copied ? "Copied Link" : "Copy QR Link"}</span>
            </button>
          </div>
        </div>

        <div className="p-3 rounded-sm bg-white border border-border-subtle shadow-1 shrink-0 text-center space-y-1">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox={`0 0 ${totalModules} ${totalModules}`}
            width={160}
            height={160}
            shapeRendering="crispEdges"
            role="img"
            aria-label={`Customer QR code for ${outlet.name}`}
            className="w-40 h-40 block"
          >
            <rect width="100%" height="100%" fill="#FFFFFF" />
            <path d={qrPath} fill="#111111" />
          </svg>
          <p className="text-[11px] font-extrabold text-text-primary">
            {outlet.area || outlet.slug}
          </p>
        </div>
      </div>
    </section>
  );
}
