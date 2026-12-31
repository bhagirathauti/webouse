import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { eq } from "drizzle-orm";
import { createDbClient } from "./index";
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
  platformStaff,
  rateCategories,
  rateCategoryTranslations,
  rates,
  rateTranslations,
  siteRevisions,
  siteSettings,
  subscriptions,
  user,
  verificationReviews,
} from "./schema";
import { hashPassword } from "better-auth/crypto";
import { canonicalJsonStringify, sha256Hex } from "../lib/security";
import { LOCALES } from "../lib/i18n/locales";
import type { TemplateId } from "../lib/templates";
import type { PublicSnapshotV1 } from "../modules/publication";

// Load .env.local if present (dev only)
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  const parsed = dotenv.parse(fs.readFileSync(envLocalPath, "utf8"));
  for (const [k, v] of Object.entries(parsed)) {
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

async function seed() {
  if (process.env.APP_ENV === "production" || process.env.NODE_ENV === "production") {
    console.error("[db:seed] REFUSED: Synthetic demo seed must NEVER run in production.");
    process.exit(1);
  }

  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL or DATABASE_URL is required");

  const baseDomain = (process.env.PUBLIC_BASE_DOMAIN || "localhost").trim().toLowerCase();
  const { db, pool } = createDbClient(url);

  try {
    const existingEst = await db
      .select({ id: establishments.id })
      .from(establishments)
      .where(eq(establishments.slug, "saihospital"))
      .limit(1);

    if (existingEst[0]) {
      console.log("[db:seed] Synthetic demo data already seeded. Skipping.");
      return;
    }

    const demoPassHash = await hashPassword("DemoPass@12345");
    const staffPassHash = await hashPassword("StaffPass@12345");

    // 1. Seed users (synthetic demo accounts only)
    const ownerA = "usr_demo_owner_a";
    const editorA = "usr_demo_editor_a";
    const ownerB = "usr_demo_owner_b";
    const staffUser = "usr_demo_staff_admin";

    const users = [
      { id: ownerA, name: "Dr. Meera Deshmukh (Demo Owner)", email: "owner.alpha@demo.niventra.test", emailVerified: true },
      { id: editorA, name: "Rohit Kulkarni (Demo Editor)", email: "editor.alpha@demo.niventra.test", emailVerified: true },
      { id: ownerB, name: "Dr. Anil Patil (Demo Owner)", email: "owner.beta@demo.niventra.test", emailVerified: true },
      { id: staffUser, name: "Platform Reviewer (Demo Staff)", email: "staff.admin@demo.niventra.test", emailVerified: true },
    ];
    for (const u of users) {
      await db.insert(user).values(u).onConflictDoNothing();
    }

    // Better Auth credential accounts (using Better Auth password hasher)
    const { account } = await import("./schema");
    for (const u of users) {
      await db
        .insert(account)
        .values({
          id: `acc_${u.id}`,
          accountId: u.id,
          providerId: "credential",
          userId: u.id,
          password: u.id === staffUser ? staffPassHash : demoPassHash,
        })
        .onConflictDoNothing();
    }

    // Grant platform admin role strictly via platform_staff table
    await db
      .insert(platformStaff)
      .values({
        id: "stf_demo_admin",
        userId: staffUser,
        role: "admin",
        status: "active",
        grantedBy: "dev_seed",
      })
      .onConflictDoNothing();

    // 2. Two distinct organisations (for tenant isolation demos)
    const orgA = "org_demo_alpha";
    const orgB = "org_demo_beta";
    await db
      .insert(organization)
      .values([
        { id: orgA, name: "Sahyadri Care Group (Demo)", slug: "sahyadri-demo" },
        { id: orgB, name: "Deccan Diagnostics & Clinic (Demo)", slug: "deccan-demo" },
      ])
      .onConflictDoNothing();

    await db
      .insert(member)
      .values([
        { id: "mem_a_owner", organizationId: orgA, userId: ownerA, role: "owner" },
        { id: "mem_a_editor", organizationId: orgA, userId: editorA, role: "editor" },
        { id: "mem_b_owner", organizationId: orgB, userId: ownerB, role: "owner" },
      ])
      .onConflictDoNothing();

    const now = new Date();
    const oneYearOut = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // 3. Helper to create and publish a complete multilingual synthetic establishment
    async function seedSite(cfg: {
      estId: string;
      tenantId: string;
      type: "hospital" | "clinic" | "pathology_lab";
      slug: string;
      legalName: string;
      display: { en: string; mr: string; hi: string };
      tagline: { en: string; mr: string; hi: string };
      description: { en: string; mr: string; hi: string };
      address: string;
      city: string;
      pincode: string;
      phone: string;
      email: string;
      regNo: string;
      authority: string;
      templateId: TemplateId;
      brandColor: string;
      secondaryColor: string;
      accentColor: string;
      doctors: Array<{
        name: string;
        qualification: string;
        speciality: string;
        regNo: string;
      }>;
      facilities: Array<{ category: string; en: string; mr: string; hi: string; descEn: string }>;
      categories: Array<{
        slug: string;
        en: string;
        mr: string;
        hi: string;
        items: Array<{
          priceType: "fixed" | "range" | "free";
          minPaise: number;
          maxPaise?: number;
          unit: string;
          en: string;
          mr: string;
          hi: string;
          notesEn: string;
        }>;
      }>;
    }) {
      const revId = `rev_seed_${cfg.slug}_1`;
      await db.insert(establishments).values({
        id: cfg.estId,
        tenantId: cfg.tenantId,
        type: cfg.type,
        legalName: cfg.legalName,
        displayName: cfg.display.en,
        slug: cfg.slug,
        addressLine: cfg.address,
        city: cfg.city,
        state: "Maharashtra",
        pincode: cfg.pincode,
        mapUrl: `https://maps.google.com/?q=${encodeURIComponent(`${cfg.city} Maharashtra`)}`,
        phone: cfg.phone,
        email: cfg.email,
        contactVisibility: true,
        publicRegistrationNumber: cfg.regNo,
        authority: cfg.authority,
        verificationState: "approved",
        siteState: "published",
        draftVersion: 1,
        publishedRevisionId: revId,
        pilotEntitlementUntil: oneYearOut,
        pilotEntitlementReason: "Synthetic local demo site",
        isDemo: true,
        translationAttestedAt: now,
        translationAttestedBy: cfg.tenantId === orgA ? ownerA : ownerB,
      });

      await db.insert(siteSettings).values({
        id: `set_seed_${cfg.slug}`,
        tenantId: cfg.tenantId,
        establishmentId: cfg.estId,
        templateId: cfg.templateId,
        brandColor: cfg.brandColor,
        secondaryColor: cfg.secondaryColor,
        accentColor: cfg.accentColor,
        defaultLocale: "en",
        enabledLocales: [...LOCALES],
      });

      for (const loc of ["en", "mr", "hi"] as const) {
        await db.insert(establishmentTranslations).values({
          id: `etr_seed_${cfg.slug}_${loc}`,
          tenantId: cfg.tenantId,
          establishmentId: cfg.estId,
          locale: loc,
          displayName: cfg.display[loc],
          tagline: cfg.tagline[loc],
          description: cfg.description[loc],
          addressDisplay: `${cfg.address}, ${cfg.city}, Maharashtra ${cfg.pincode}`,
          notes: "Synthetic demonstration record — verify real details with the establishment.",
          approvedAt: now,
          approvedBy: cfg.tenantId === orgA ? ownerA : ownerB,
        });
      }

      const hostname = `${cfg.slug}.${baseDomain}`;
      await db.insert(domains).values({
        id: `dom_seed_${cfg.slug}`,
        tenantId: cfg.tenantId,
        establishmentId: cfg.estId,
        normalizedHostname: hostname,
        kind: "subdomain",
        verificationState: "active",
        tlsState: "active",
        isPrimary: true,
      });

      await db.insert(subscriptions).values({
        id: `sub_seed_${cfg.slug}`,
        tenantId: cfg.tenantId,
        establishmentId: cfg.estId,
        provider: "mock",
        externalSubscriptionId: `sub_mock_seed_${cfg.slug}`,
        plan: "monthly",
        state: "active",
        periodStart: now,
        periodEnd: thirtyDaysOut,
        providerUpdatedAt: now,
      });

      await db.insert(verificationReviews).values({
        id: `vrev_seed_${cfg.slug}`,
        tenantId: cfg.tenantId,
        establishmentId: cfg.estId,
        outcome: "approved",
        reason: "Synthetic demo fixture approved for local walkthrough.",
        reviewerId: staffUser,
        reviewedAt: now,
      });

      const hours = Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        opening: weekday === 0 ? "00:00" : cfg.type === "hospital" ? "00:00" : "09:00",
        closing: weekday === 0 ? "00:00" : cfg.type === "hospital" ? "23:59" : "20:00",
        closed: cfg.type !== "hospital" && weekday === 0,
      }));
      await db.insert(operatingHours).values(
        hours.map((h) => ({
          id: `oph_seed_${cfg.slug}_${h.weekday}`,
          tenantId: cfg.tenantId,
          establishmentId: cfg.estId,
          ...h,
        }))
      );

      const snapDoctors: PublicSnapshotV1["doctors"] = [];
      for (let i = 0; i < cfg.doctors.length; i++) {
        const d = cfg.doctors[i]!;
        const docId = `doc_seed_${cfg.slug}_${i}`;
        await db.insert(doctorProfiles).values({
          id: docId,
          tenantId: cfg.tenantId,
          establishmentId: cfg.estId,
          name: d.name,
          qualification: d.qualification,
          speciality: d.speciality,
          registrationNumber: d.regNo,
          sortOrder: i,
          active: true,
        });
        for (const loc of ["en", "mr", "hi"] as const) {
          await db.insert(doctorTranslations).values({
            id: `dtr_seed_${cfg.slug}_${i}_${loc}`,
            tenantId: cfg.tenantId,
            establishmentId: cfg.estId,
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
      for (let i = 0; i < cfg.facilities.length; i++) {
        const f = cfg.facilities[i]!;
        const facId = `fac_seed_${cfg.slug}_${i}`;
        await db.insert(facilities).values({
          id: facId,
          tenantId: cfg.tenantId,
          establishmentId: cfg.estId,
          category: f.category,
          sortOrder: i,
          active: true,
        });
        for (const loc of ["en", "mr", "hi"] as const) {
          await db.insert(facilityTranslations).values({
            id: `ftr_seed_${cfg.slug}_${i}_${loc}`,
            tenantId: cfg.tenantId,
            establishmentId: cfg.estId,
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
      for (let ci = 0; ci < cfg.categories.length; ci++) {
        const c = cfg.categories[ci]!;
        const catId = `rcat_seed_${cfg.slug}_${ci}`;
        await db.insert(rateCategories).values({
          id: catId,
          tenantId: cfg.tenantId,
          establishmentId: cfg.estId,
          slug: c.slug,
          sortOrder: ci,
        });
        for (const loc of ["en", "mr", "hi"] as const) {
          await db.insert(rateCategoryTranslations).values({
            id: `rct_seed_${cfg.slug}_${ci}_${loc}`,
            tenantId: cfg.tenantId,
            establishmentId: cfg.estId,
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
          const rateId = `rate_seed_${cfg.slug}_${ci}_${ri}`;
          await db.insert(rates).values({
            id: rateId,
            tenantId: cfg.tenantId,
            establishmentId: cfg.estId,
            categoryId: catId,
            priceType: item.priceType,
            amountMinPaise: item.minPaise,
            amountMaxPaise: item.priceType === "range" ? (item.maxPaise ?? item.minPaise) : null,
            currency: "INR",
            unit: item.unit,
            active: true,
            sortOrder: ri,
          });
          for (const loc of ["en", "mr", "hi"] as const) {
            await db.insert(rateTranslations).values({
              id: `rtr_seed_${cfg.slug}_${ci}_${ri}_${loc}`,
              tenantId: cfg.tenantId,
              establishmentId: cfg.estId,
              rateId,
              locale: loc,
              name: item[loc],
              notes: item.notesEn,
              approvedAt: now,
              approvedBy: cfg.tenantId === orgA ? ownerA : ownerB,
            });
          }
          snapRates.push({
            id: rateId,
            categoryId: catId,
            priceType: item.priceType,
            amountMinPaise: item.minPaise,
            amountMaxPaise: item.priceType === "range" ? (item.maxPaise ?? item.minPaise) : null,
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
        establishmentId: cfg.estId,
        slug: cfg.slug,
        type: cfg.type,
        isDemo: true,
        publishedAt: now.toISOString(),
        contact: {
          phone: cfg.phone,
          email: cfg.email,
          addressLine: cfg.address,
          city: cfg.city,
          state: "Maharashtra",
          pincode: cfg.pincode,
          mapUrl: `https://maps.google.com/?q=${encodeURIComponent(`${cfg.city} Maharashtra`)}`,
          visible: true,
        },
        registration: { number: cfg.regNo, authority: cfg.authority },
        branding: {
          templateId: cfg.templateId,
          brandColor: cfg.brandColor,
          secondaryColor: cfg.secondaryColor,
          accentColor: cfg.accentColor,
          defaultLocale: "en",
          enabledLocales: [...LOCALES],
          logoUrl: null,
          heroUrl: null,
        },
        locales: {
          en: {
            displayName: cfg.display.en,
            tagline: cfg.tagline.en,
            description: cfg.description.en,
            addressDisplay: `${cfg.address}, ${cfg.city}, Maharashtra ${cfg.pincode}`,
            notes: "Synthetic demo data",
          },
          mr: {
            displayName: cfg.display.mr,
            tagline: cfg.tagline.mr,
            description: cfg.description.mr,
            addressDisplay: `${cfg.address}, ${cfg.city}, महाराष्ट्र ${cfg.pincode}`,
            notes: "नमुना माहिती",
          },
          hi: {
            displayName: cfg.display.hi,
            tagline: cfg.tagline.hi,
            description: cfg.description.hi,
            addressDisplay: `${cfg.address}, ${cfg.city}, महाराष्ट्र ${cfg.pincode}`,
            notes: "नमूना जानकारी",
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
        tenantId: cfg.tenantId,
        establishmentId: cfg.estId,
        revisionNo: 1,
        schemaVersion: 1,
        snapshotJson: snapshot as unknown as Record<string, unknown>,
        hash: sha256Hex(canonicalJsonStringify(snapshot)),
        createdBy: cfg.tenantId === orgA ? ownerA : ownerB,
        publishedAt: now,
      });

      return hostname;
    }

    const h1 = await seedSite({
      estId: "est_demo_saihospital",
      tenantId: orgA,
      type: "hospital",
      slug: "saihospital",
      legalName: "Sai Multispeciality Hospital Trust (Demo)",
      display: {
        en: "Sai Multispeciality Hospital",
        mr: "साई मल्टीस्पेशालिटी रुग्णालय",
        hi: "साई मल्टीस्पेशलिटी अस्पताल",
      },
      tagline: {
        en: "Transparent outpatient, ward, and diagnostic rate card.",
        mr: "पारदर्शक बाह्यरुग्ण, वॉर्ड आणि तपासणी दरपत्रक.",
        hi: "पारदर्शी ओपीडी, वार्ड और जांच दर सूची।",
      },
      description: {
        en: "A fictional demo multispeciality hospital in Pune showing published INR service rates in English, Marathi, and Hindi.",
        mr: "पुण्यातील हे एक काल्पनिक नमुना रुग्णालय असून इंग्रजी, मराठी आणि हिंदीमध्ये सेवा दरपत्रक दर्शवते.",
        hi: "पुणे का यह एक काल्पनिक नमूना अस्पताल है जो अंग्रेजी, मराठी और हिंदी में सेवा दरें प्रदर्शित करता है।",
      },
      address: "14 Demo Healthcare Lane, Shivajinagar",
      city: "Pune",
      pincode: "411005",
      phone: "+91 20 0000 1001",
      email: "info@saihospital.example.test",
      regNo: "DEMO-MH-HOSP-0001",
      authority: "Demo Municipal Registry",
      templateId: "modern-hospital",
      brandColor: "#101828",
      secondaryColor: "#0F9D76",
      accentColor: "#DDF6EE",
      doctors: [
        { name: "Dr. Meera Deshmukh", qualification: "MBBS, MD (Medicine)", speciality: "Internal Medicine", regNo: "DEMO-MMC-101" },
        { name: "Dr. Sameer Joshi", qualification: "MBBS, MS (Ortho)", speciality: "Orthopaedics", regNo: "DEMO-MMC-102" },
      ],
      facilities: [
        { category: "emergency", en: "24x7 Casualty & Pharmacy", mr: "२४x७ आपत्कालीन विभाग आणि औषधालय", hi: "24x7 आपातकालीन विभाग और फार्मेसी", descEn: "Illustrative facility entry for demo site." },
        { category: "diagnostics", en: "In-house X-Ray & Lab", mr: "एक्स-रे आणि प्रयोगशाळा", hi: "एक्स-रे और लैब", descEn: "Illustrative facility entry for demo site." },
      ],
      categories: [
        {
          slug: "opd-consultation",
          en: "OPD Consultation",
          mr: "बाह्यरुग्ण सल्लामसलत",
          hi: "ओपीडी परामर्श",
          items: [
            { priceType: "fixed", minPaise: 30000, unit: "per visit", en: "General Physician Consultation", mr: "सामान्य वैद्यकीय सल्लामसलत", hi: "सामान्य चिकित्सक परामर्श", notesEn: "Sample demo rate; excludes medicines." },
            { priceType: "fixed", minPaise: 50000, unit: "per visit", en: "Specialist Consultation", mr: "तज्ज्ञ डॉक्टर सल्लामसलत", hi: "विशेषज्ञ परामर्श", notesEn: "Sample demo rate; follow-up within 7 days may differ." },
          ],
        },
        {
          slug: "room-charges",
          en: "Room & Ward Charges",
          mr: "कक्ष आणि वॉर्ड शुल्क",
          hi: "कमरा और वार्ड शुल्क",
          items: [
            { priceType: "fixed", minPaise: 120000, unit: "per day", en: "General Ward Bed", mr: "सामान्य वॉर्ड बेड", hi: "जनरल वार्ड बेड", notesEn: "Sample demo rate; nursing included." },
            { priceType: "range", minPaise: 250000, maxPaise: 400000, unit: "per day", en: "Private AC Room", mr: "खाजगी एसी कक्ष", hi: "प्राइवेट एसी कमरा", notesEn: "Depends on wing availability (demo)." },
          ],
        },
      ],
    });

    const h2 = await seedSite({
      estId: "est_demo_patilclinic",
      tenantId: orgB,
      type: "clinic",
      slug: "patilclinic",
      legalName: "Patil Family Clinic (Demo)",
      display: {
        en: "Patil Family Clinic",
        mr: "पाटील फॅमिली क्लिनिक",
        hi: "पाटिल फैमिली क्लिनिक",
      },
      tagline: {
        en: "Neighbourhood primary care clinic with clear fees.",
        mr: "स्पष्ट शुल्कासह स्थानिक प्राथमिक आरोग्य क्लिनिक.",
        hi: "स्पष्ट शुल्क के साथ प्राथमिक स्वास्थ्य क्लिनिक।",
      },
      description: {
        en: "A fictional demo outpatient clinic in Nashik demonstrating single-doctor fee disclosure.",
        mr: "नाशिकमधील एक काल्पनिक नमुना क्लिनिक.",
        hi: "नासिक का एक काल्पनिक नमूना क्लिनिक।",
      },
      address: "8 Sample Park Road, College Road",
      city: "Nashik",
      pincode: "422005",
      phone: "+91 253 000 2002",
      email: "desk@patilclinic.example.test",
      regNo: "DEMO-MH-CLN-0002",
      authority: "Demo District Health Office",
      templateId: "gentle-care",
      brandColor: "#2C5282",
      secondaryColor: "#4A6B53",
      accentColor: "#E6D5B8",
      doctors: [
        { name: "Dr. Anil Patil", qualification: "MBBS, DNB (Family Med)", speciality: "Family Medicine", regNo: "DEMO-MMC-201" },
      ],
      facilities: [
        { category: "care", en: "BP & Sugar Monitoring", mr: "बीपी आणि शुगर तपासणी", hi: "बीपी और शुगर जांच", descEn: "Illustrative facility entry." },
      ],
      categories: [
        {
          slug: "consultation",
          en: "Consultation",
          mr: "सल्लामसलत",
          hi: "परामर्श",
          items: [
            { priceType: "fixed", minPaise: 20000, unit: "per visit", en: "Standard OPD Visit", mr: "सामान्य ओपीडी भेट", hi: "सामान्य ओपीडी परामर्श", notesEn: "Sample demo rate." },
            { priceType: "fixed", minPaise: 15000, unit: "per procedure", en: "Wound Dressing", mr: "जखम ड्रेसिंग", hi: "घाव ड्रेसिंग", notesEn: "Sample demo rate; consumables extra." },
            { priceType: "free", minPaise: 0, unit: "per check", en: "Blood Pressure Check (Demo)", mr: "रक्तदाब तपासणी (नमुना)", hi: "रक्तचाप जांच (नमूना)", notesEn: "Free during OPD visit." },
          ],
        },
      ],
    });

    const h3 = await seedSite({
      estId: "est_demo_citylab",
      tenantId: orgB,
      type: "pathology_lab",
      slug: "citylab",
      legalName: "City Pathology & Diagnostics (Demo)",
      display: {
        en: "City Pathology Lab",
        mr: "सिटी पॅथॉलॉजी लॅब",
        hi: "सिटी पैथोलॉजी लैब",
      },
      tagline: {
        en: "Published rates for blood tests and health panels.",
        mr: "रक्त तपासण्या आणि आरोग्य पॅकेजेसचे प्रसिद्ध दर.",
        hi: "रक्त जांच और स्वास्थ्य पैकेज की प्रकाशित दरें।",
      },
      description: {
        en: "A fictional demo pathology lab in Nagpur showing searchable test rates across three languages.",
        mr: "नागपूरमधील एक काल्पनिक नमुना पॅथॉलॉजी प्रयोगशाळा.",
        hi: "नागपुर की एक काल्पनिक नमूना पैथोलॉजी लैब।",
      },
      address: "22 Demo Square, Dharampeth",
      city: "Nagpur",
      pincode: "440010",
      phone: "+91 712 000 3003",
      email: "lab@citylab.example.test",
      regNo: "DEMO-MH-LAB-0003",
      authority: "Demo Clinical Registry",
      templateId: "diagnostic-trust",
      brandColor: "#1D4ED8",
      secondaryColor: "#0F172A",
      accentColor: "#059669",
      doctors: [],
      facilities: [
        { category: "collection", en: "Morning Sample Collection", mr: "सकाळचे नमुना संकलन", hi: "सुबह का सैंपल कलेक्शन", descEn: "Illustrative facility entry." },
      ],
      categories: [
        {
          slug: "hematology",
          en: "Hematology & Blood Tests",
          mr: "रक्त तपासण्या",
          hi: "रक्त जांच",
          items: [
            { priceType: "fixed", minPaise: 35000, unit: "per test", en: "Complete Blood Count (CBC)", mr: "संपूर्ण रक्त गणना (CBC)", hi: "कंप्लीट ब्लड काउंट (CBC)", notesEn: "Sample demo rate." },
            { priceType: "fixed", minPaise: 12000, unit: "per test", en: "Fasting Blood Sugar", mr: "उपाशी पोटी रक्तातील साखर", hi: "फास्टिंग ब्लड शुगर", notesEn: "8-12 hr fasting required (demo)." },
            { priceType: "fixed", minPaise: 60000, unit: "per test", en: "HbA1c", mr: "एचबीए१सी (HbA1c)", hi: "एचबीए1सी (HbA1c)", notesEn: "Sample demo rate." },
          ],
        },
        {
          slug: "panels",
          en: "Screening Panels",
          mr: "आरोग्य तपासणी पॅकेजेस",
          hi: "स्वास्थ्य जांच पैकेज",
          items: [
            { priceType: "fixed", minPaise: 55000, unit: "per panel", en: "Lipid Profile", mr: "लिपिड प्रोफाइल", hi: "लिपिड प्रोफाइल", notesEn: "Sample demo rate." },
            { priceType: "fixed", minPaise: 99900, unit: "per panel", en: "Basic Wellness Panel", mr: "मूलभूत आरोग्य पॅनेल", hi: "बेसिक वेलनेस पैनल", notesEn: "CBC, Sugar, Lipid, Thyroid (demo)." },
          ],
        },
      ],
    });

    // Silence unused import warning cleanly
    void crypto;

    console.log("[db:seed] Seeded 2 organisations, 4 demo users, and 3 published synthetic sites:");
    console.log(`  - Hospital:  http://${h1}:3000/en`);
    console.log(`  - Clinic:    http://${h2}:3000/en`);
    console.log(`  - Lab:       http://${h3}:3000/en`);
    console.log("  - Demo Owner A: owner.alpha@demo.niventra.test / DemoPass@12345");
    console.log("  - Demo Owner B: owner.beta@demo.niventra.test / DemoPass@12345");
    console.log("  - Demo Editor A: editor.alpha@demo.niventra.test / DemoPass@12345");
    console.log("  - Demo Staff Admin: staff.admin@demo.niventra.test / StaffPass@12345");
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error("[db:seed] FAILED:", err);
  process.exit(1);
});
