export const TEMPLATE_IDS = [
  "clinical-calm",
  "modern-hospital",
  "gentle-care",
  "diagnostic-trust",
  "editorial-serif",
  "nordic-slate",
  "emerald-pavilion",
  "sapphire-card",
  "plum-atelier",
  "carbon-grid",
] as const;

export type TemplateId = (typeof TEMPLATE_IDS)[number];

export type TemplateLayoutStyle =
  | "sanctuary-split"
  | "midnight-concierge"
  | "oatmeal-atelier"
  | "ivory-classic"
  | "editorial-serif"
  | "pearl-minimal"
  | "botanical-band"
  | "coastal-linen"
  | "bordeaux-split"
  | "espresso-gallery";

export interface HealthcareTemplate {
  id: TemplateId;
  name: string;
  styleTag: string;
  tagline: string;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    surface: string;
  };
  colorLabels: {
    primary: string;
    secondary: string;
    accent: string;
  };
  layoutStyle: TemplateLayoutStyle;
  navVariant: "light" | "dark";
  fontStyle: "sans" | "serif";
}

/**
 * 10 generic, boutique-editorial single-page healthcare templates.
 * Zero establishment-specific lock-in. Zero developer count/stat clutter.
 * Every template uses the exact same PublicSnapshotV1 data contract.
 */
export const HEALTHCARE_TEMPLATES: HealthcareTemplate[] = [
  {
    id: "clinical-calm",
    name: "Travertine Sanctuary",
    styleTag: "Warm Split",
    tagline: "Calm stone canvas with editorial serif title and concierge contact panel",
    colors: {
      primary: "#0F5C63",
      secondary: "#1F2D30",
      accent: "#C88A5A",
      surface: "#F8F6F2",
    },
    colorLabels: { primary: "Deep Lagoon", secondary: "Slate Charcoal", accent: "Sandstone" },
    layoutStyle: "sanctuary-split",
    navVariant: "light",
    fontStyle: "serif",
  },
  {
    id: "modern-hospital",
    name: "Midnight Concierge",
    styleTag: "Dark Editorial",
    tagline: "Refined midnight-navy masthead with champagne divider and contact cards",
    colors: {
      primary: "#132238",
      secondary: "#2B6B74",
      accent: "#D4B483",
      surface: "#F7F8F9",
    },
    colorLabels: { primary: "Midnight Navy", secondary: "Calm Teal", accent: "Champagne" },
    layoutStyle: "midnight-concierge",
    navVariant: "dark",
    fontStyle: "serif",
  },
  {
    id: "gentle-care",
    name: "Oatmeal Atelier",
    styleTag: "Organic Soft",
    tagline: "Warm linen palette with delicate arched frame and welcoming typography",
    colors: {
      primary: "#3F5B48",
      secondary: "#2B2A27",
      accent: "#B87D64",
      surface: "#F6F2EC",
    },
    colorLabels: { primary: "Deep Olive", secondary: "Warm Espresso", accent: "Terracotta" },
    layoutStyle: "oatmeal-atelier",
    navVariant: "light",
    fontStyle: "serif",
  },
  {
    id: "diagnostic-trust",
    name: "Ivory Classic",
    styleTag: "Heritage",
    tagline: "Timeless cream canvas with double-rule framing and calm utility bar",
    colors: {
      primary: "#1B365D",
      secondary: "#2D6A4F",
      accent: "#B08D57",
      surface: "#FBF9F5",
    },
    colorLabels: { primary: "Heritage Navy", secondary: "Forest Sage", accent: "Brushed Brass" },
    layoutStyle: "ivory-classic",
    navVariant: "light",
    fontStyle: "serif",
  },
  {
    id: "editorial-serif",
    name: "Monograph Serif",
    styleTag: "Editorial Serif",
    tagline: "Magazine-inspired serif typography on warm ivory canvas with fine rules",
    colors: {
      primary: "#1F2933",
      secondary: "#2F6F62",
      accent: "#C87D55",
      surface: "#FAF8F4",
    },
    colorLabels: { primary: "Charcoal Ink", secondary: "Eucalyptus", accent: "Terracotta" },
    layoutStyle: "editorial-serif",
    navVariant: "light",
    fontStyle: "serif",
  },
  {
    id: "nordic-slate",
    name: "Pearl Minimal",
    styleTag: "Quiet Minimal",
    tagline: "Airy Kinfolk-inspired centered serif layout with generous negative space",
    colors: {
      primary: "#232B32",
      secondary: "#4A6572",
      accent: "#A68A64",
      surface: "#F8F8F6",
    },
    colorLabels: { primary: "Soft Charcoal", secondary: "Quiet Slate", accent: "Muted Bronze" },
    layoutStyle: "pearl-minimal",
    navVariant: "light",
    fontStyle: "serif",
  },
  {
    id: "emerald-pavilion",
    name: "Emerald Pavilion",
    styleTag: "Botanical Band",
    tagline: "Deep pine header band with floating Location, Hours & Call cards",
    colors: {
      primary: "#14453D",
      secondary: "#2E7D6B",
      accent: "#D4A359",
      surface: "#F4F8F6",
    },
    colorLabels: { primary: "Deep Pine", secondary: "Emerald", accent: "Warm Gold" },
    layoutStyle: "botanical-band",
    navVariant: "dark",
    fontStyle: "serif",
  },
  {
    id: "sapphire-card",
    name: "Coastal Linen",
    styleTag: "Framed Calm",
    tagline: "Framed ivory sanctuary card over a gentle sea-glass linen backdrop",
    colors: {
      primary: "#1E4E79",
      secondary: "#3B7A8C",
      accent: "#C99D6B",
      surface: "#F2F6F8",
    },
    colorLabels: { primary: "Coastal Navy", secondary: "Sea Glass", accent: "Driftwood" },
    layoutStyle: "coastal-linen",
    navVariant: "light",
    fontStyle: "serif",
  },
  {
    id: "plum-atelier",
    name: "Bordeaux & Stone",
    styleTag: "Boutique Split",
    tagline: "Rich muted bordeaux panel paired with refined ivory editorial column",
    colors: {
      primary: "#4E2A38",
      secondary: "#2F5D62",
      accent: "#C9A27E",
      surface: "#FAF6F4",
    },
    colorLabels: { primary: "Bordeaux", secondary: "Deep Teal", accent: "Champagne" },
    layoutStyle: "bordeaux-split",
    navVariant: "light",
    fontStyle: "serif",
  },
  {
    id: "carbon-grid",
    name: "Espresso Gallery",
    styleTag: "Gallery Band",
    tagline: "Deep espresso masthead band with antique-gold accent and warm cream flow",
    colors: {
      primary: "#26211D",
      secondary: "#3E5C50",
      accent: "#C29B61",
      surface: "#F9F6F1",
    },
    colorLabels: { primary: "Espresso Ink", secondary: "Muted Pine", accent: "Antique Gold" },
    layoutStyle: "espresso-gallery",
    navVariant: "dark",
    fontStyle: "serif",
  },
];

export function isValidTemplateId(id: string | undefined | null): id is TemplateId {
  return Boolean(id && (TEMPLATE_IDS as readonly string[]).includes(id));
}

export function getTemplate(id: string | undefined | null): HealthcareTemplate {
  const match = HEALTHCARE_TEMPLATES.find((t) => t.id === id);
  return match ?? HEALTHCARE_TEMPLATES[0]!;
}
