import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { and, eq } from "drizzle-orm";
import { createDbClient } from "../src/db";
import {
  doctorProfiles,
  doctorTranslations,
  domains,
  establishments,
  establishmentTranslations,
  facilities,
  facilityTranslations,
  member,
  operatingHours,
  organization,
  rateCategories,
  rateCategoryTranslations,
  rates,
  rateTranslations,
  siteRevisions,
  siteSettings,
  subscriptions,
} from "../src/db/schema";
import { HEALTHCARE_TEMPLATES, type TemplateId } from "../src/lib/templates";
import { canonicalJsonStringify, sha256Hex } from "../src/lib/security";
import { LOCALES } from "../src/lib/i18n/locales";
import type { PublicSnapshotV1 } from "../src/modules/publication";

if (process.env.APP_ENV !== "production" && process.env.NODE_ENV !== "production") {
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envLocalPath, "utf8"));
    for (const [k, v] of Object.entries(parsed)) {
      if (process.env[k] === undefined) process.env[k] = v;
    }
  }
}

const SLUG_BY_TEMPLATE: Record<TemplateId, string> = {
  "clinical-calm": "gem-atelier",
  "modern-hospital": "gem-meridian",
  "gentle-care": "gem-bento",
  "diagnostic-trust": "gem-ledger",
  "editorial-serif": "gem-monograph",
  "nordic-slate": "gem-nordic",
  "emerald-pavilion": "gem-emerald",
  "sapphire-card": "gem-sapphire",
  "plum-atelier": "gem-plum",
  "carbon-grid": "gem-architectural",
};

const GEM_DISPLAY = {
  en: "GEM Hospitals — Perungudi",
  mr: "जेम हॉस्पिटल्स — पेरुंगुडी",
  hi: "जेम हॉस्पिटल्स — पेरुंगुडी",
};

const GEM_TAGLINE = {
  en: "Multi-speciality tertiary care, surgical excellence, and transparent published service tariffs.",
  mr: "मल्टीस्पेशालिटी रुग्णालय सेवा, शस्त्रक्रिया विभाग आणि पारदर्शक सेवा दरपत्रक.",
  hi: "मल्टीस्पेशलिटी तृतीयक देखभाल, शल्य चिकित्सा और पारदर्शी सेवा दर सूची।",
};

const GEM_DESCRIPTION = {
  en: "GEM Hospitals (Perungudi Demo) represents a flagship multi-speciality hospital group offering round-the-clock emergency care, specialist outpatient departments, advanced diagnostics, and clear INR service rate disclosures in English, Marathi, and Hindi. All details shown here are synthetic demonstration data.",
  mr: "जेम हॉस्पिटल्स (पेरुंगुडी नमुना) हे आधुनिक मल्टीस्पेशालिटी रुग्णालय समूह असून येथे २४x७ आपत्कालीन सेवा, तज्ज्ञ ओपीडी, आधुनिक तपासण्या आणि इंग्रजी, मराठी व हिंदीमध्ये स्पष्ट दरपत्रक उपलब्ध आहे. ही केवळ नमुना माहिती आहे.",
  hi: "जेम हॉस्पिटल्स (पेरुंगुडी नमूना) एक प्रमुख मल्टीस्पेशलिटी अस्पताल समूह है जो 24x7 आपातकालीन देखभाल, विशेषज्ञ ओपीडी, आधुनिक जांच और अंग्रेजी, मराठी व हिंदी में स्पष्ट दर सूची प्रदान करता है। यह केवल नमूना जानकारी है।",
};

const GEM_ADDRESS_EN = "227 MGR Main Road, Perungudi, Chennai, Tamil Nadu 600096 (Demo Address)";
const GEM_ADDRESS_MR = "२२७ एमजीआर मुख्य मार्ग, पेरुंगुडी, चेन्नई, तामिळनाडू ६०००९६ (नमुना पत्ता)";
const GEM_ADDRESS_HI = "227 एमजीआर मुख्य मार्ग, पेरुंगुडी, चेन्नई, तमिलनाडु 600096 (नमूना पता)";

const GEM_DOCTORS = [
  { name: "Dr. Arvind Subramanian", qualification: "MBBS, MS, MCh (Surgical Gastro)", speciality: "Surgical Gastroenterology", regNo: "DEMO-TN-41001" },
  { name: "Dr. Priya Narayanan", qualification: "MBBS, MD, DM (Hepatology)", speciality: "Hepatology & Liver Care", regNo: "DEMO-TN-41002" },
  { name: "Dr. Rajeshwar Kulkarni", qualification: "MBBS, MD, DM (Cardiology)", speciality: "Interventional Cardiology", regNo: "DEMO-TN-41003" },
  { name: "Dr. Kavita Menon", qualification: "MBBS, MD (Internal Medicine)", speciality: "Internal Medicine", regNo: "DEMO-TN-41004" },
  { name: "Dr. Vikramaditya Rao", qualification: "MBBS, MS (Orthopaedics)", speciality: "Joint Replacement & Spine", regNo: "DEMO-TN-41005" },
  { name: "Dr. Snehal Deshpande", qualification: "MBBS, MD (Radiodiagnosis)", speciality: "Imaging & Radiology", regNo: "DEMO-TN-41006" },
];

const GEM_FACILITIES = [
  { category: "emergency", en: "24×7 Emergency & Trauma Care", mr: "२४×७ आपत्कालीन व ट्रॉमा विभाग", hi: "24×7 आपातकालीन व ट्रॉमा देखभाल", descEn: "Round-the-clock triage, resuscitation bays, and ambulance coordination (demo)." },
  { category: "surgery", en: "Modular Operation Theatres", mr: "मॉड्युलर ऑपरेशन थिएटर्स", hi: "मॉड्यूलर ऑपरेशन थिएटर", descEn: "Multi-discipline laminar-flow surgical suites (demo)." },
  { category: "icu", en: "Intensive Care Unit (ICU)", mr: "अतिदक्षता विभाग (आयसीयू)", hi: "गहन चिकित्सा इकाई (आईसीयू)", descEn: "Dedicated critical care and post-operative monitoring beds (demo)." },
  { category: "diagnostics", en: "MRI, CT & Digital X-Ray", mr: "एमआरआय, सीटी व डिजिटल एक्स-रे", hi: "एमआरआई, सीटी व डिजिटल एक्स-रे", descEn: "In-house radiology and ultrasound imaging centre (demo)." },
  { category: "gastro", en: "Endoscopy & Day Care Suite", mr: "एंडोस्कोपी आणि डे-केअर विभाग", hi: "एंडोस्कोपी और डे-केयर सुइट", descEn: "Diagnostic and therapeutic GI endoscopy wing (demo)." },
  { category: "pharmacy", en: "24×7 Pharmacy & Pathology Lab", mr: "२४×७ औषधालय आणि पॅथॉलॉजी लॅब", hi: "24×7 फार्मेसी और पैथोलॉजी लैब", descEn: "Automated sample processing and hospital pharmacy (demo)." },
];

const GEM_CATEGORIES = [
  {
    slug: "opd-consultations",
    en: "OPD & Specialist Consultations",
    mr: "बाह्यरुग्ण व तज्ज्ञ सल्लामसलत",
    hi: "ओपीडी और विशेषज्ञ परामर्श",
    items: [
      { priceType: "fixed" as const, minPaise: 50000, unit: "per visit", en: "General Physician Consultation", mr: "सामान्य वैद्यकीय सल्लामसलत", hi: "सामान्य चिकित्सक परामर्श", notesEn: "Synthetic demo tariff; medicines extra." },
      { priceType: "fixed" as const, minPaise: 80000, unit: "per visit", en: "Super-Specialist Consultation", mr: "अतिविशेषज्ञ डॉक्टर सल्लामसलत", hi: "सुपर-स्पेशलिस्ट परामर्श", notesEn: "Gastro / Cardiology / Hepatology (demo)." },
      { priceType: "fixed" as const, minPaise: 40000, unit: "per visit", en: "Follow-up Visit (Within 14 Days)", mr: "पुनर्भेट (१४ दिवसांच्या आत)", hi: "फॉलो-अप परामर्श (14 दिन)", notesEn: "Same department follow-up (demo)." },
    ],
  },
  {
    slug: "rooms-wards",
    en: "Room & Ward Tariffs",
    mr: "कक्ष आणि वॉर्ड शुल्क",
    hi: "कमरा और वार्ड शुल्क",
    items: [
      { priceType: "fixed" as const, minPaise: 250000, unit: "per day", en: "General Ward Bed", mr: "सामान्य वॉर्ड बेड", hi: "जनरल वार्ड बेड", notesEn: "Includes basic nursing care (demo)." },
      { priceType: "fixed" as const, minPaise: 450000, unit: "per day", en: "Twin Sharing AC Room", mr: "ट्विन शेअरिंग एसी कक्ष", hi: "ट्विन शेयरिंग एसी कमरा", notesEn: "Demo tariff; diet and consumables extra." },
      { priceType: "range" as const, minPaise: 700000, maxPaise: 1200000, unit: "per day", en: "Deluxe Private Suite", mr: "डीलक्स खाजगी कक्ष", hi: "डीलक्स प्राइवेट सुइट", notesEn: "Depending on floor and wing (demo)." },
    ],
  },
  {
    slug: "diagnostics-imaging",
    en: "Diagnostics & Imaging",
    mr: "तपासण्या आणि इमेजिंग",
    hi: "जांच और इमेजिंग",
    items: [
      { priceType: "fixed" as const, minPaise: 45000, unit: "per test", en: "Complete Blood Count (CBC)", mr: "संपूर्ण रक्त गणना (CBC)", hi: "कंप्लीट ब्लड काउंट (CBC)", notesEn: "Sample demo rate." },
      { priceType: "fixed" as const, minPaise: 95000, unit: "per test", en: "Liver Function Test (LFT)", mr: "लिव्हर फंक्शन टेस्ट (LFT)", hi: "लिवर फंक्शन टेस्ट (LFT)", notesEn: "Sample demo rate." },
      { priceType: "fixed" as const, minPaise: 180000, unit: "per scan", en: "Ultrasound Abdomen & Pelvis", mr: "सोनोग्राफी (पोट व ओटीपोट)", hi: "अल्ट्रासाउंड पेट", notesEn: "Prior appointment recommended (demo)." },
      { priceType: "range" as const, minPaise: 450000, maxPaise: 850000, unit: "per scan", en: "CT / MRI Scan", mr: "सीटी / एमआरआय स्कॅन", hi: "सीटी / एमआरआई स्कैन", notesEn: "Contrast charges extra if advised (demo)." },
    ],
  },
  {
    slug: "health-packages",
    en: "Executive Health Panels",
    mr: "आरोग्य तपासणी पॅकेजेस",
    hi: "स्वास्थ्य जांच पैकेज",
    items: [
      { priceType: "fixed" as const, minPaise: 249900, unit: "per package", en: "Essential Preventive Checkup", mr: "मूलभूत आरोग्य तपासणी", hi: "बेसिक स्वास्थ्य जांच", notesEn: "CBC, Sugar, Lipid, LFT, KFT, ECG (demo)." },
      { priceType: "fixed" as const, minPaise: 599900, unit: "per package", en: "Comprehensive Cardiac & GI Panel", mr: "संपूर्ण हृदय व पचन तपासणी पॅकेज", hi: "संपूर्ण हृदय व पाचन पैकेज", notesEn: "Includes specialist review & ultrasound (demo)." },
    ],
  },
];

async function run() {
  if (process.env.APP_ENV === "production" || process.env.NODE_ENV === "production") {
    console.error("REFUSED in production!");
    process.exit(1);
  }

  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL / MIGRATION_DATABASE_URL required");
  const baseDomain = (process.env.PUBLIC_BASE_DOMAIN || "localhost").trim().toLowerCase();

  const { db, pool } = createDbClient(url);
  try {
    // Find Gem Hospitals org
    const orgs = await db
      .select()
      .from(organization)
      .where(eq(organization.slug, "gem-hospital-perungudi"))
      .limit(1);
    const gemOrg = orgs[0];
    if (!gemOrg) {
      throw new Error("Could not find organization 'gem-hospital-perungudi'.");
    }

    const memRows = await db
      .select()
      .from(member)
      .where(eq(member.organizationId, gemOrg.id))
      .limit(1);
    const ownerId = memRows[0]?.userId ?? "system_gem_demo";

    const now = new Date();
    const oneYearOut = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const createdUrls: Array<{ template: string; style: string; url: string }> = [];

    for (const tpl of HEALTHCARE_TEMPLATES) {
      const slug = SLUG_BY_TEMPLATE[tpl.id];
      const estId = `est_gem_${tpl.id.replace(/-/g, "_")}`;
      const revId = `rev_gem_${tpl.id.replace(/-/g, "_")}_1`;
      const hostname = `${slug}.${baseDomain}`;

      // Cleanly skip if already created
      const existing = await db
        .select({ id: establishments.id })
        .from(establishments)
        .where(and(eq(establishments.tenantId, gemOrg.id), eq(establishments.slug, slug)))
        .limit(1);
      if (existing[0]) {
        createdUrls.push({
          template: tpl.name,
          style: tpl.styleTag,
          url: `http://${hostname}:3000/en`,
        });
        continue;
      }

      const displayEn = `GEM Hospitals — ${tpl.name}`;
      const displayMr = `${GEM_DISPLAY.mr} (${tpl.name})`;
      const displayHi = `${GEM_DISPLAY.hi} (${tpl.name})`;

      await db.insert(establishments).values({
        id: estId,
        tenantId: gemOrg.id,
        type: "hospital",
        legalName: "GEM Hospitals & Research Centre (Synthetic Demo)",
        displayName: displayEn,
        slug,
        addressLine: "227 MGR Main Road, Perungudi",
        city: "Chennai",
        state: "Tamil Nadu",
        pincode: "600096",
        mapUrl: "https://maps.google.com/?q=Perungudi+Chennai+Tamil+Nadu",
        phone: "+91 44 0000 9001",
        whatsappNumber: "+91 98000 90001",
        email: "info@gem-demo.example.test",
        contactVisibility: true,
        publicRegistrationNumber: "DEMO-TN-GEM-2026",
        authority: "Demo Clinical Registry (Synthetic)",
        verificationState: "unsubmitted", // Demonstrates publishing works without mandatory platform approval!
        siteState: "published",
        draftVersion: 1,
        publishedRevisionId: revId,
        pilotEntitlementUntil: oneYearOut,
        pilotEntitlementReason: "GEM Hospitals template showcase (demo)",
        isDemo: true,
        translationAttestedAt: now,
        translationAttestedBy: ownerId,
      });

      await db.insert(siteSettings).values({
        id: `set_gem_${tpl.id.replace(/-/g, "_")}`,
        tenantId: gemOrg.id,
        establishmentId: estId,
        templateId: tpl.id,
        brandColor: tpl.colors.primary,
        secondaryColor: tpl.colors.secondary,
        accentColor: tpl.colors.accent,
        defaultLocale: "en",
        enabledLocales: [...LOCALES],
      });

      for (const loc of ["en", "mr", "hi"] as const) {
        await db.insert(establishmentTranslations).values({
          id: `etr_gem_${tpl.id.replace(/-/g, "_")}_${loc}`,
          tenantId: gemOrg.id,
          establishmentId: estId,
          locale: loc,
          displayName: loc === "en" ? displayEn : loc === "mr" ? displayMr : displayHi,
          tagline: GEM_TAGLINE[loc],
          description: GEM_DESCRIPTION[loc],
          addressDisplay: loc === "en" ? GEM_ADDRESS_EN : loc === "mr" ? GEM_ADDRESS_MR : GEM_ADDRESS_HI,
          notes: "Synthetic demo site for template preview.",
          approvedAt: now,
          approvedBy: ownerId,
        });
      }

      await db.insert(domains).values({
        id: `dom_gem_${tpl.id.replace(/-/g, "_")}`,
        tenantId: gemOrg.id,
        establishmentId: estId,
        normalizedHostname: hostname,
        kind: "subdomain",
        verificationState: "active",
        tlsState: "active",
        isPrimary: true,
      });

      await db.insert(subscriptions).values({
        id: `sub_gem_${tpl.id.replace(/-/g, "_")}`,
        tenantId: gemOrg.id,
        establishmentId: estId,
        provider: "mock",
        externalSubscriptionId: `sub_mock_gem_${tpl.id.replace(/-/g, "_")}`,
        plan: "monthly",
        state: "active",
        periodStart: now,
        periodEnd: thirtyDaysOut,
        providerUpdatedAt: now,
      });

      const hours = Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        opening: "00:00",
        closing: "23:59",
        closed: false,
      }));
      await db.insert(operatingHours).values(
        hours.map((h) => ({
          id: `oph_gem_${tpl.id.replace(/-/g, "_")}_${h.weekday}`,
          tenantId: gemOrg.id,
          establishmentId: estId,
          ...h,
        }))
      );

      const snapDoctors: PublicSnapshotV1["doctors"] = [];
      for (let i = 0; i < GEM_DOCTORS.length; i++) {
        const d = GEM_DOCTORS[i]!;
        const docId = `doc_gem_${tpl.id.replace(/-/g, "_")}_${i}`;
        await db.insert(doctorProfiles).values({
          id: docId,
          tenantId: gemOrg.id,
          establishmentId: estId,
          name: d.name,
          qualification: d.qualification,
          speciality: d.speciality,
          registrationNumber: d.regNo,
          sortOrder: i,
          active: true,
        });
        for (const loc of ["en", "mr", "hi"] as const) {
          await db.insert(doctorTranslations).values({
            id: `dtr_gem_${tpl.id.replace(/-/g, "_")}_${i}_${loc}`,
            tenantId: gemOrg.id,
            establishmentId: estId,
            doctorId: docId,
            locale: loc,
            displayName: d.name,
            qualification: d.qualification,
            speciality: d.speciality,
          });
        }
        snapDoctors.push({
          id: docId,
          name: d.name,
          qualification: d.qualification,
          speciality: d.speciality,
          registrationNumber: d.regNo,
          translations: {
            en: { displayName: d.name, qualification: d.qualification, speciality: d.speciality },
            mr: { displayName: d.name, qualification: d.qualification, speciality: d.speciality },
            hi: { displayName: d.name, qualification: d.qualification, speciality: d.speciality },
          },
        });
      }

      const snapFacilities: PublicSnapshotV1["facilities"] = [];
      for (let i = 0; i < GEM_FACILITIES.length; i++) {
        const f = GEM_FACILITIES[i]!;
        const facId = `fac_gem_${tpl.id.replace(/-/g, "_")}_${i}`;
        await db.insert(facilities).values({
          id: facId,
          tenantId: gemOrg.id,
          establishmentId: estId,
          category: f.category,
          sortOrder: i,
          active: true,
        });
        for (const loc of ["en", "mr", "hi"] as const) {
          await db.insert(facilityTranslations).values({
            id: `ftr_gem_${tpl.id.replace(/-/g, "_")}_${i}_${loc}`,
            tenantId: gemOrg.id,
            establishmentId: estId,
            facilityId: facId,
            locale: loc,
            name: f[loc],
            description: f.descEn,
          });
        }
        snapFacilities.push({
          id: facId,
          category: f.category,
          translations: {
            en: { name: f.en, description: f.descEn },
            mr: { name: f.mr, description: f.descEn },
            hi: { name: f.hi, description: f.descEn },
          },
        });
      }

      const snapCats: PublicSnapshotV1["rateCategories"] = [];
      const snapRates: PublicSnapshotV1["rates"] = [];
      for (let ci = 0; ci < GEM_CATEGORIES.length; ci++) {
        const c = GEM_CATEGORIES[ci]!;
        const catId = `rcat_gem_${tpl.id.replace(/-/g, "_")}_${ci}`;
        await db.insert(rateCategories).values({
          id: catId,
          tenantId: gemOrg.id,
          establishmentId: estId,
          slug: c.slug,
          sortOrder: ci,
        });
        for (const loc of ["en", "mr", "hi"] as const) {
          await db.insert(rateCategoryTranslations).values({
            id: `rct_gem_${tpl.id.replace(/-/g, "_")}_${ci}_${loc}`,
            tenantId: gemOrg.id,
            establishmentId: estId,
            categoryId: catId,
            locale: loc,
            name: c[loc],
          });
        }
        snapCats.push({
          id: catId,
          slug: c.slug,
          sortOrder: ci,
          names: { en: c.en, mr: c.mr, hi: c.hi },
        });

        for (let ri = 0; ri < c.items.length; ri++) {
          const item = c.items[ri]!;
          const rateId = `rate_gem_${tpl.id.replace(/-/g, "_")}_${ci}_${ri}`;
          await db.insert(rates).values({
            id: rateId,
            tenantId: gemOrg.id,
            establishmentId: estId,
            categoryId: catId,
            priceType: item.priceType,
            amountMinPaise: item.minPaise,
            amountMaxPaise: item.priceType === "range" ? ((item as { maxPaise?: number }).maxPaise ?? item.minPaise) : null,
            currency: "INR",
            unit: item.unit,
            active: true,
            sortOrder: ri,
          });
          for (const loc of ["en", "mr", "hi"] as const) {
            await db.insert(rateTranslations).values({
              id: `rtr_gem_${tpl.id.replace(/-/g, "_")}_${ci}_${ri}_${loc}`,
              tenantId: gemOrg.id,
              establishmentId: estId,
              rateId,
              locale: loc,
              name: item[loc],
              notes: item.notesEn,
              approvedAt: now,
              approvedBy: ownerId,
            });
          }
          snapRates.push({
            id: rateId,
            categoryId: catId,
            priceType: item.priceType,
            amountMinPaise: item.minPaise,
            amountMaxPaise: item.priceType === "range" ? ((item as { maxPaise?: number }).maxPaise ?? item.minPaise) : null,
            currency: "INR",
            unit: item.unit,
            translations: {
              en: { name: item.en, notes: item.notesEn },
              mr: { name: item.mr, notes: item.notesEn },
              hi: { name: item.hi, notes: item.notesEn },
            },
          });
        }
      }

      const snapshot: PublicSnapshotV1 = {
        schemaVersion: 1,
        establishmentId: estId,
        slug,
        type: "hospital",
        isDemo: true,
        publishedAt: now.toISOString(),
        contact: {
          phone: "+91 44 0000 9001",
          whatsappNumber: "+91 98000 90001",
          email: "info@gem-demo.example.test",
          addressLine: "227 MGR Main Road, Perungudi",
          city: "Chennai",
          state: "Tamil Nadu",
          pincode: "600096",
          mapUrl: "https://maps.google.com/?q=Perungudi+Chennai+Tamil+Nadu",
          visible: true,
        },
        registration: {
          number: "DEMO-TN-GEM-2026",
          authority: "Demo Clinical Registry (Synthetic)",
        },
        branding: {
          templateId: tpl.id,
          brandColor: tpl.colors.primary,
          secondaryColor: tpl.colors.secondary,
          accentColor: tpl.colors.accent,
          defaultLocale: "en",
          enabledLocales: [...LOCALES],
          logoUrl: null,
          heroUrl: null,
        },
        locales: {
          en: {
            displayName: displayEn,
            tagline: GEM_TAGLINE.en,
            description: GEM_DESCRIPTION.en,
            addressDisplay: GEM_ADDRESS_EN,
            notes: "Synthetic demonstration record.",
          },
          mr: {
            displayName: displayMr,
            tagline: GEM_TAGLINE.mr,
            description: GEM_DESCRIPTION.mr,
            addressDisplay: GEM_ADDRESS_MR,
            notes: "नमुना माहिती.",
          },
          hi: {
            displayName: displayHi,
            tagline: GEM_TAGLINE.hi,
            description: GEM_DESCRIPTION.hi,
            addressDisplay: GEM_ADDRESS_HI,
            notes: "नमूना जानकारी.",
          },
        },
        hours,
        doctors: snapDoctors,
        facilities: snapFacilities,
        rateCategories: snapCats,
        rates: snapRates,
      };

      await db.insert(siteRevisions).values({
        id: revId,
        tenantId: gemOrg.id,
        establishmentId: estId,
        revisionNo: 1,
        schemaVersion: 1,
        snapshotJson: snapshot as unknown as Record<string, unknown>,
        hash: sha256Hex(canonicalJsonStringify(snapshot)),
        createdBy: ownerId,
        publishedAt: now,
      });

      createdUrls.push({
        template: tpl.name,
        style: tpl.styleTag,
        url: `http://${hostname}:3000/en`,
      });
    }

    console.log(`[gem-seed] Ready under org '${gemOrg.name}' (${gemOrg.id}):`);
    for (const u of createdUrls) {
      console.log(`  - ${u.template} (${u.style}): ${u.url}`);
    }
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error("[gem-seed] FAILED:", err);
  process.exit(1);
});
