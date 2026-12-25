"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { formatPaiseToInr, type Locale } from "@/lib/validation";
import type { PublicSnapshotV1 } from "@/modules/publication";

interface RateSearchLabels {
  searchPlaceholder: string;
  allCategories: string;
  serviceName: string;
  category: string;
  charge: string;
  unit: string;
  notes: string;
  free: string;
  contactForPrice: string;
  noResults: string;
  empty: string;
  resultsCount: string;
}

export function RateSearchTable({
  snapshot,
  locale,
  labels,
}: {
  snapshot: PublicSnapshotV1;
  locale: Locale;
  labels: RateSearchLabels;
}) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");

  const catNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of snapshot.rateCategories) {
      m.set(c.id, c.names[locale] || c.names[snapshot.branding.defaultLocale] || c.slug);
    }
    return m;
  }, [snapshot, locale]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.rates.filter((r) => {
      if (categoryId !== "all" && r.categoryId !== categoryId) return false;
      if (!q) return true;
      const locText = r.translations[locale]?.name ?? "";
      const notesText = r.translations[locale]?.notes ?? "";
      const enText = r.translations.en?.name ?? "";
      const catText = catNameMap.get(r.categoryId) ?? "";
      return (
        locText.toLowerCase().includes(q) ||
        notesText.toLowerCase().includes(q) ||
        enText.toLowerCase().includes(q) ||
        catText.toLowerCase().includes(q)
      );
    });
  }, [snapshot.rates, query, categoryId, locale, catNameMap]);

  function renderPrice(r: PublicSnapshotV1["rates"][number]): string {
    if (r.priceType === "free") return labels.free;
    if (r.priceType === "contact") return labels.contactForPrice;
    if (r.priceType === "range" && r.amountMinPaise !== null && r.amountMaxPaise !== null) {
      return `${formatPaiseToInr(r.amountMinPaise, locale)} – ${formatPaiseToInr(r.amountMaxPaise, locale)}`;
    }
    if (r.amountMinPaise !== null) {
      return formatPaiseToInr(r.amountMinPaise, locale);
    }
    return labels.contactForPrice;
  }

  if (snapshot.rates.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
        {labels.empty}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="rate-search" className="sr-only">
            {labels.searchPlaceholder}
          </label>
          <input
            id="rate-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-navy-900 placeholder:text-slate-500 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
        </div>
        <div className="sm:w-64">
          <label htmlFor="rate-category-filter" className="sr-only">
            {labels.category}
          </label>
          <select
            id="rate-category-filter"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
          >
            <option value="all">{labels.allCategories}</option>
            {snapshot.rateCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {catNameMap.get(c.id)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-xs font-medium text-slate-600" aria-live="polite">
        {labels.resultsCount.replace("{count}", String(filtered.length))}
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">
          {labels.noResults}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-700">
              <tr>
                <th scope="col" className="px-4 py-3 border-b border-slate-200">
                  {labels.serviceName}
                </th>
                <th scope="col" className="px-4 py-3 border-b border-slate-200">
                  {labels.category}
                </th>
                <th scope="col" className="px-4 py-3 border-b border-slate-200 text-right">
                  {labels.charge}
                </th>
                <th scope="col" className="px-4 py-3 border-b border-slate-200">
                  {labels.unit}
                </th>
                <th scope="col" className="px-4 py-3 border-b border-slate-200">
                  {labels.notes}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => {
                const name =
                  r.translations[locale]?.name ||
                  r.translations[snapshot.branding.defaultLocale]?.name ||
                  "";
                const notes = r.translations[locale]?.notes || r.translations.en?.notes || "";
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-navy-900">{name}</td>
                    <td className="px-4 py-3 text-slate-600">{catNameMap.get(r.categoryId)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-brand-800 whitespace-nowrap">
                      {renderPrice(r)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{r.unit}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{notes || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
