import type { Locale } from "./locales";
import en from "@/messages/en.json";
import as from "@/messages/as.json";
import bn from "@/messages/bn.json";
import brx from "@/messages/brx.json";
import doi from "@/messages/doi.json";
import gu from "@/messages/gu.json";
import hi from "@/messages/hi.json";
import kn from "@/messages/kn.json";
import ks from "@/messages/ks.json";
import kok from "@/messages/kok.json";
import mai from "@/messages/mai.json";
import ml from "@/messages/ml.json";
import mni from "@/messages/mni.json";
import mr from "@/messages/mr.json";
import ne from "@/messages/ne.json";
import or from "@/messages/or.json";
import pa from "@/messages/pa.json";
import sa from "@/messages/sa.json";
import sat from "@/messages/sat.json";
import sd from "@/messages/sd.json";
import ta from "@/messages/ta.json";
import te from "@/messages/te.json";
import ur from "@/messages/ur.json";

export type SiteMessages = typeof en;

export const SITE_MESSAGES: Record<Locale, SiteMessages> = {
  en,
  as,
  bn,
  brx,
  doi,
  gu,
  hi,
  kn,
  ks,
  kok,
  mai,
  ml,
  mni,
  mr,
  ne,
  or,
  pa,
  sa,
  sat,
  sd,
  ta,
  te,
  ur,
};

export function getSiteMessages(locale: Locale): SiteMessages {
  return SITE_MESSAGES[locale] ?? en;
}
