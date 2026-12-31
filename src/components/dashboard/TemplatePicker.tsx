"use client";

import { Check } from "lucide-react";
import { HEALTHCARE_TEMPLATES, type HealthcareTemplate, type TemplateId } from "@/lib/templates";

function MiniWireframe({ tpl }: { tpl: HealthcareTemplate }) {
  const { primary, secondary, accent, surface } = tpl.colors;
  const isDarkNav = tpl.navVariant === "dark";

  return (
    <div
      className="rounded-lg border border-stone-200 overflow-hidden mb-3 h-24 flex flex-col"
      style={{ backgroundColor: surface }}
      aria-hidden="true"
    >
      <div
        className="h-3.5 px-2.5 flex items-center justify-between border-b"
        style={{
          backgroundColor: isDarkNav ? primary : "#ffffff",
          borderColor: isDarkNav ? "rgba(255,255,255,0.12)" : "#e7e5e4",
        }}
      >
        <span className="h-1.5 w-8 rounded-full" style={{ backgroundColor: isDarkNav ? "#ffffff" : primary }} />
        <span className="flex gap-1">
          <span className="h-1 w-2.5 rounded-full bg-stone-300/80" />
          <span className="h-1 w-2.5 rounded-full bg-stone-300/80" />
        </span>
      </div>

      {tpl.layoutStyle === "sanctuary-split" && (
        <div className="flex-1 grid grid-cols-12 gap-2 p-2.5 items-center">
          <div className="col-span-7 space-y-1.5">
            <span className="block h-1 w-8 rounded-full" style={{ backgroundColor: accent }} />
            <span className="block h-2.5 w-20 rounded-xs" style={{ backgroundColor: secondary }} />
            <span className="block h-2 w-12 rounded-full" style={{ backgroundColor: primary }} />
          </div>
          <div className="col-span-5 h-full rounded-xl bg-white border border-stone-200 p-1.5 flex flex-col justify-between">
            <span className="h-1.5 w-8 rounded-full" style={{ backgroundColor: accent }} />
            <span className="h-2.5 w-full rounded-md" style={{ backgroundColor: primary }} />
          </div>
        </div>
      )}

      {(tpl.layoutStyle === "midnight-concierge" || tpl.layoutStyle === "botanical-band") && (
        <div className="flex-1 flex flex-col">
          <div className="h-12 p-2 flex flex-col items-center justify-center gap-1" style={{ backgroundColor: primary }}>
            <span className="block h-2 w-24 rounded-xs bg-white" />
            <span className="block h-1 w-10 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="flex-1 px-2 -mt-2 grid grid-cols-3 gap-1.5 items-start">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-6 rounded-md bg-white border border-stone-200 shadow-xs" />
            ))}
          </div>
        </div>
      )}

      {tpl.layoutStyle === "oatmeal-atelier" && (
        <div className="flex-1 p-2 flex items-end justify-center">
          <div className="w-4/5 h-full rounded-t-full rounded-b-md bg-white border border-stone-200 flex flex-col items-center justify-center gap-1 px-2">
            <span className="h-1 w-6 rounded-full" style={{ backgroundColor: accent }} />
            <span className="h-2 w-16 rounded-xs" style={{ backgroundColor: primary }} />
            <span className="h-2 w-10 rounded-full" style={{ backgroundColor: primary }} />
          </div>
        </div>
      )}

      {tpl.layoutStyle === "ivory-classic" && (
        <div className="flex-1 p-2.5 flex items-center justify-center">
          <div className="w-full h-full border-y-2 py-1 flex flex-col items-center justify-center gap-1" style={{ borderColor: primary }}>
            <span className="h-1 w-8 rounded-full" style={{ backgroundColor: accent }} />
            <span className="h-2.5 w-24 rounded-xs" style={{ backgroundColor: primary }} />
            <div className="flex gap-1.5">
              <span className="h-2 w-8 rounded-xs" style={{ backgroundColor: primary }} />
              <span className="h-2 w-8 rounded-xs" style={{ backgroundColor: secondary }} />
            </div>
          </div>
        </div>
      )}

      {tpl.layoutStyle === "editorial-serif" && (
        <div className="flex-1 p-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <span className="block h-1 w-10 rounded-full" style={{ backgroundColor: accent }} />
            <span className="block h-3 w-28 rounded-xs" style={{ backgroundColor: primary }} />
            <span className="block h-px w-10" style={{ backgroundColor: accent }} />
          </div>
          <span className="h-2.5 w-12 rounded-full" style={{ backgroundColor: secondary }} />
        </div>
      )}

      {tpl.layoutStyle === "pearl-minimal" && (
        <div className="flex-1 p-3 flex flex-col items-center justify-center gap-1.5">
          <span className="h-2.5 w-24 rounded-xs" style={{ backgroundColor: primary }} />
          <span className="h-px w-8" style={{ backgroundColor: accent }} />
          <span className="h-1.5 w-16 rounded-full bg-stone-300" />
          <span className="h-2.5 w-12 rounded-full" style={{ backgroundColor: primary }} />
        </div>
      )}

      {tpl.layoutStyle === "coastal-linen" && (
        <div className="flex-1 p-2.5 flex items-center justify-center">
          <div className="w-full h-full rounded-xl bg-white border border-stone-200 overflow-hidden flex flex-col">
            <span className="h-1 w-full" style={{ backgroundColor: primary }} />
            <div className="flex-1 p-2 flex items-center justify-between gap-2">
              <span className="h-2.5 w-20 rounded-xs" style={{ backgroundColor: primary }} />
              <span className="h-3 w-10 rounded-full" style={{ backgroundColor: secondary }} />
            </div>
          </div>
        </div>
      )}

      {tpl.layoutStyle === "bordeaux-split" && (
        <div className="flex-1 grid grid-cols-12">
          <div className="col-span-5 p-2 flex flex-col justify-center gap-1" style={{ backgroundColor: primary }}>
            <span className="h-1 w-6 rounded-full" style={{ backgroundColor: accent }} />
            <span className="h-2.5 w-12 rounded-xs bg-white" />
          </div>
          <div className="col-span-7 p-2 bg-white flex flex-col justify-center gap-1.5">
            <span className="h-1.5 w-20 rounded-full bg-stone-300" />
            <span className="h-2 w-12 rounded-full" style={{ backgroundColor: secondary }} />
          </div>
        </div>
      )}

      {tpl.layoutStyle === "espresso-gallery" && (
        <div className="flex-1 flex flex-col">
          <div className="flex-1 p-2.5 flex flex-col justify-center gap-1" style={{ backgroundColor: primary }}>
            <span className="h-px w-8" style={{ backgroundColor: accent }} />
            <span className="h-2.5 w-24 rounded-xs bg-white" />
            <span className="h-2 w-10 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="h-4 bg-white border-t border-stone-200" />
        </div>
      )}
    </div>
  );
}

export function TemplatePicker({
  value,
  onChange,
}: {
  value: TemplateId;
  onChange: (tpl: HealthcareTemplate) => void;
}) {
  return (
    <div
      className="grid gap-3.5 sm:grid-cols-2"
      role="radiogroup"
      aria-label="Choose a website template"
    >
      {HEALTHCARE_TEMPLATES.map((tpl) => {
        const selected = tpl.id === value;
        return (
          <button
            key={tpl.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(tpl)}
            className={`group rounded-xl border-2 p-3 text-left transition-all cursor-pointer ${
              selected
                ? "border-brand-700 bg-brand-50/40 shadow-sm ring-1 ring-brand-700/20"
                : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
            }`}
          >
            <MiniWireframe tpl={tpl} />

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-sm text-navy-900">{tpl.name}</p>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    {tpl.styleTag}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{tpl.tagline}</p>
              </div>
              {selected && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-2.5 pt-2 border-t border-slate-100">
              {(["primary", "secondary", "accent"] as const).map((key) => (
                <span
                  key={key}
                  title={`${tpl.colorLabels[key]} (${tpl.colors[key]})`}
                  className="inline-flex items-center gap-1 text-[10px] text-slate-600"
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
                    style={{ backgroundColor: tpl.colors[key] }}
                  />
                  <span className="hidden sm:inline">{tpl.colorLabels[key]}</span>
                </span>
              ))}
            </div>
          </button>
        );
      })}
    </div>
  );
}
