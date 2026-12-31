"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, Menu, X } from "lucide-react";
import { getLocaleMeta, type Locale } from "@/lib/i18n/locales";

interface NavItem {
  id: string;
  label: string;
}

export function SinglePageNav({
  displayName,
  logoUrl,
  primaryColor,
  secondaryColor,
  navBg = "white",
  navItems,
  locale,
  enabledLocales,
  isPreview,
  languageLabel,
  buttonColor,
}: {
  displayName: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  navBg?: "white" | "dark";
  navItems: NavItem[];
  locale: Locale;
  enabledLocales: Locale[];
  isPreview: boolean;
  languageLabel: string;
  buttonColor?: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const isDark = navBg === "dark";
  const activeColor = buttonColor || primaryColor;
  const useDropdown = enabledLocales.length > 4;

  const getLocaleHref = (loc: Locale) => (isPreview ? `?locale=${loc}` : `/${loc}#home`);

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md transition-colors"
      style={{
        backgroundColor: isDark ? secondaryColor : "rgba(255,255,255,0.94)",
        borderColor: isDark ? "rgba(255,255,255,0.12)" : "#e2e8f0",
      }}
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3">
        <a
          href="#home"
          onClick={() => setOpen(false)}
          className="flex items-center gap-2.5 min-w-0"
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={`${displayName} logo`}
              className="h-9 w-9 rounded-lg object-cover shrink-0 border border-slate-200/50"
            />
          ) : (
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white font-bold text-sm shadow-xs"
              style={{ backgroundColor: activeColor }}
              aria-hidden="true"
            >
              {displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span
            className={`font-semibold text-base sm:text-[17px] tracking-tight truncate ${
              isDark ? "text-white" : "text-slate-900"
            }`}
          >
            {displayName}
          </span>
        </a>

        {/* Desktop single-page smooth-scroll nav */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-1 text-sm">
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                isDark
                  ? "text-slate-100 hover:bg-white/10"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              }`}
            >
              {item.label}
            </a>
          ))}

          <div
            className={`flex items-center gap-1 ml-2 pl-3 border-l ${
              isDark ? "border-white/20" : "border-slate-200"
            }`}
            aria-label={languageLabel}
          >
            {useDropdown ? (
              <label className="relative inline-flex items-center gap-1.5">
                <Globe
                  className={`h-3.5 w-3.5 shrink-0 ${isDark ? "text-slate-200" : "text-slate-500"}`}
                  aria-hidden="true"
                />
                <span className="sr-only">{languageLabel}</span>
                <select
                  value={locale}
                  onChange={(e) => router.push(getLocaleHref(e.target.value as Locale))}
                  className={`rounded-md border px-2 py-1 text-xs font-medium cursor-pointer focus:outline-none ${
                    isDark
                      ? "bg-white/10 text-white border-white/25"
                      : "bg-white text-slate-700 border-slate-300"
                  }`}
                >
                  {enabledLocales.map((loc) => {
                    const meta = getLocaleMeta(loc);
                    return (
                      <option key={loc} value={loc} className="text-slate-900 bg-white">
                        {meta.nativeName} ({meta.name})
                      </option>
                    );
                  })}
                </select>
              </label>
            ) : (
              enabledLocales.map((loc) => (
                <Link
                  key={loc}
                  href={getLocaleHref(loc)}
                  hrefLang={loc}
                  className="rounded-md px-2 py-1 text-xs font-medium transition-colors"
                  style={
                    loc === locale
                      ? { backgroundColor: activeColor, color: "#ffffff" }
                      : { color: isDark ? "#e2e8f0" : "#475569" }
                  }
                >
                  {getLocaleMeta(loc).nativeName}
                </Link>
              ))
            )}
          </div>
        </nav>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Toggle navigation menu"
          className={`md:hidden rounded-lg p-2 ${
            isDark ? "text-white hover:bg-white/10" : "text-slate-800 hover:bg-slate-100"
          }`}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile single-page drawer */}
      {open && (
        <nav
          aria-label="Mobile navigation"
          className={`md:hidden border-t px-5 py-3 space-y-2 ${
            isDark ? "border-white/10 text-white" : "border-slate-200 bg-white text-slate-800"
          }`}
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setOpen(false)}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  isDark ? "hover:bg-white/10" : "hover:bg-slate-100"
                }`}
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-200/30">
            {useDropdown ? (
              <label className="flex items-center gap-2 text-xs font-medium">
                <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="sr-only">{languageLabel}</span>
                <select
                  value={locale}
                  onChange={(e) => {
                    setOpen(false);
                    router.push(getLocaleHref(e.target.value as Locale));
                  }}
                  className={`w-full rounded-md border px-2.5 py-2 text-xs font-medium ${
                    isDark
                      ? "bg-white/10 text-white border-white/25"
                      : "bg-white text-slate-800 border-slate-300"
                  }`}
                >
                  {enabledLocales.map((loc) => {
                    const meta = getLocaleMeta(loc);
                    return (
                      <option key={loc} value={loc} className="text-slate-900 bg-white">
                        {meta.nativeName} ({meta.name})
                      </option>
                    );
                  })}
                </select>
              </label>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {enabledLocales.map((loc) => (
                  <Link
                    key={loc}
                    href={getLocaleHref(loc)}
                    hrefLang={loc}
                    onClick={() => setOpen(false)}
                    className="rounded-md px-3 py-1.5 text-xs font-medium border"
                    style={
                      loc === locale
                        ? { backgroundColor: activeColor, color: "#ffffff", borderColor: activeColor }
                        : {
                            color: isDark ? "#f1f5f9" : "#334155",
                            borderColor: isDark ? "rgba(255,255,255,0.25)" : "#cbd5e1",
                          }
                    }
                  >
                    {getLocaleMeta(loc).nativeName}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
