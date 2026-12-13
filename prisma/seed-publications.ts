import ExcelJS from "exceljs";
import type { Publisher } from "@prisma/client";
import { db } from "../src/db/db_config.js";

// ─────────────────────────────────────────────
// Enums (mirror of Prisma schema)
// ─────────────────────────────────────────────
const PUBLISHERS = [
  "IEEE",
  "APS",
  "Royal Society",
  "Frontrier",
  "ACS",
  "ACM",
  "Taylor & Francis",
  "Oxford",
  "ElSevier",
  "Springer",
  "Sage",
  "MDPI",
] as const;

type PublisherLabel = (typeof PUBLISHERS)[number];

const PUBLISHER_PRISMA_MAP: Record<PublisherLabel, Publisher> = {
  IEEE: "IEEE",
  APS: "APS",
  "Royal Society": "RoyalSociety",
  Frontrier: "Frontrier",
  ACS: "ACS",
  ACM: "ACM",
  "Taylor & Francis": "TaylorAFrancis",
  Oxford: "Oxford",
  ElSevier: "ElSevier",
  Springer: "Springer",
  Sage: "Sage",
  MDPI: "MDPI",
};

const PUBLICATION_TYPES = ["Transaction", "Magazine", "Journal", "Letter"] as const;

const PUBLICATION_ACCESS_TYPES = [
  "Hybrid",
  "Full Open Access",
  "Golden Open Access",
  "Diamond Open Access",
  "Green Open Access",
  "Bronze Open Access",
  "Subscriber Based Access",
] as const;

const PUBLICATION_INDICES = ["SCIE", "ESCI", "SSCI"] as const;

const QUARTILES = ["Q1", "Q2", "Q3", "Q4"] as const;

// Normalize "Full Open Access" -> "Full_Open_Access" etc.
function normalizeAccessType(raw: string): string | null {
  const value = raw.trim();
  // Special case: "Hybrid Open Access" -> "Hybrid"
  if (value.toLowerCase() === "hybrid open access") return "Hybrid";
  const mapped = value.replace(/\s+/g, "_");
  if ((PUBLICATION_ACCESS_TYPES as readonly string[]).includes(value)) return mapped;
  // Try direct underscore form already
  if (
    (PUBLICATION_ACCESS_TYPES as readonly string[])
      .map((v) => v.replace(/\s+/g, "_"))
      .includes(mapped)
  ) {
    return mapped;
  }
  return null;
}

function enumMatch<T extends readonly string[]>(list: T, raw: string): T[number] | null {
  const value = raw.trim();
  if ((list as readonly string[]).includes(value)) return value as T[number];
  return null;
}

function matchPublisherCI(raw: string): PublisherLabel | null {
  const lower = raw.trim().toLowerCase();
  return PUBLISHERS.find((p) => p.toLowerCase() === lower) ?? null;
}

// ─────────────────────────────────────────────
// XLSX column header constants (exact match)
// ─────────────────────────────────────────────
const COL = {
  acronym: "Publication Acronym",
  type: "Publication Type",
  title: "Publication Title",
  domain: "Primary Domain",
  subCategory: "Sub-Category",
  focusScope: "Specific Focus / Scope",
  openAccess: "Open Access Type",
  issn: "ISSN",
  eissn: "eISSN",
  index: "Index",
  jif: "Journal Impact Factor (JIF)*",
  jif5: "5-Year Impact Factor*",
  quartile: "Quartile (JIF)",
  jci: "JCI",
  eigenfactor: "Eigenfactor",
  ais: "Article Influence Score (AIS)",
  citescore: "CiteScore",
  website: "Website Link",
  scope: "Journal Scope",
  publisher: "Publisher",
} as const;

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────
function extractCellValue(cell: ExcelJS.Cell): unknown {
  const val = cell.value;
  if (val === null || val === undefined) return null;
  if (typeof val === "object") {
    if ("hyperlink" in val && (val as any).hyperlink) {
      return (val as any).hyperlink;
    }
    if ("result" in val) {
      return (val as any).result ?? null;
    }
    if ("richText" in val && Array.isArray((val as any).richText)) {
      return (val as any).richText.map((t: any) => t.text ?? "").join("");
    }
    if ("text" in val) {
      return (val as any).text ?? null;
    }
  }
  return val;
}

function numOrNull(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const s = String(v).trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isNaN(n) ? null : n;
}

function strOrNull(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

function stripIssn(v: unknown): string | null {
  const s = strOrNull(v);
  if (!s) return null;
  const cleaned = s.replace(/[-\s]/g, "").toUpperCase();
  return /^[0-9]{7}[0-9X]$/.test(cleaned) ? cleaned : null;
}

function isValidHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────
// Row processing
// ─────────────────────────────────────────────
interface RowResult {
  rowNumber: number;
  status: "ok" | "fail" | "warn";
  title: string;
  errors: string[];
  warnings: string[];
}

interface ValidationContext {
  seenIssns: Map<string, number>;
  seenEissns: Map<string, number>;
}

function processRow(
  raw: Record<string, unknown>,
  rowNumber: number,
  ctx?: ValidationContext,
): RowResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Required #1: Publication Title
  const rawTitle = strOrNull(raw[COL.title]);
  const title = rawTitle ?? `Row ${rowNumber}`;
  if (!rawTitle) {
    errors.push("Publication Title: required, cannot be empty");
  }

  // Required #2: Website Link (URL)
  const website = strOrNull(raw[COL.website]);
  if (!website) {
    errors.push("Website Link: required, cannot be empty");
  } else if (website.length > 500) {
    errors.push(`Website Link: exceeds 500 characters (${website.length})`);
  } else if (!isValidHttpUrl(website)) {
    errors.push(`Website Link: "${website}" is not a valid http(s) URL`);
  }

  // Optional: Primary Domain & Sub-Category
  const domain = strOrNull(raw[COL.domain]);
  const subCategory = strOrNull(raw[COL.subCategory]);
  if (domain && domain.length > 255) {
    errors.push(`Primary Domain: exceeds 255 characters (${domain.length})`);
  }
  if (subCategory && subCategory.length > 255) {
    errors.push(`Sub-Category: exceeds 255 characters (${subCategory.length})`);
  }
  if (subCategory && !domain) {
    warnings.push(
      "Sub-Category provided without Primary Domain; category link will be skipped",
    );
  } else if (domain && !subCategory) {
    warnings.push(
      "Primary Domain provided without Sub-Category; domain will be created without linking publication",
    );
  }

  // Optional: Acronym & Specific Focus / Scope length checks
  const acronym = strOrNull(raw[COL.acronym]);
  if (acronym && acronym.length > 100) {
    errors.push(`Publication Acronym: exceeds 100 characters (${acronym.length})`);
  }
  const focusScope = strOrNull(raw[COL.focusScope]);
  if (focusScope && focusScope.length > 500) {
    errors.push(`Specific Focus / Scope: exceeds 500 characters (${focusScope.length})`);
  }

  // Optional: Publisher column (validated if present; overrides CLI publisher when filled)
  const rawPub = strOrNull(raw[COL.publisher]);
  if (rawPub) {
    const matchedPub = matchPublisherCI(rawPub);
    if (!matchedPub) {
      errors.push(
        `Publisher: "${rawPub}" is not a valid value (${PUBLISHERS.join(", ")})`,
      );
    }
  }

  // Optional: Publication Type (validated if present)
  const type = strOrNull(raw[COL.type]);
  if (type) {
    const publicationType = enumMatch(PUBLICATION_TYPES, type);
    if (!publicationType) {
      errors.push(
        `Publication Type: "${type}" is not a valid value (${PUBLICATION_TYPES.join("/")})`,
      );
    }
  }

  // Optional: Open Access Type (validated if present)
  const oaRaw = strOrNull(raw[COL.openAccess]);
  if (oaRaw) {
    const openAccessType = normalizeAccessType(oaRaw);
    if (!openAccessType) {
      errors.push(`Open Access Type: "${oaRaw}" is not a valid value`);
    }
  }

  // Optional: ISSN & eISSN (validated + uniqueness checked if present)
  const rawIssn = strOrNull(raw[COL.issn]);
  const issn = stripIssn(raw[COL.issn]);
  if (rawIssn && !issn) {
    errors.push(
      `ISSN: "${rawIssn}" must be 8 valid ISSN characters (####-###X)`,
    );
  } else if (issn && ctx) {
    const firstRow = ctx.seenIssns.get(issn);
    if (firstRow !== undefined) {
      errors.push(`ISSN: "${rawIssn}" duplicates row ${firstRow}`);
    } else {
      ctx.seenIssns.set(issn, rowNumber);
    }
  }

  const rawEissn = strOrNull(raw[COL.eissn]);
  const eissn = stripIssn(raw[COL.eissn]);
  if (rawEissn && !eissn) {
    errors.push(
      `eISSN: "${rawEissn}" must be 8 valid ISSN characters (####-###X)`,
    );
  } else if (eissn && ctx) {
    const firstRow = ctx.seenEissns.get(eissn);
    if (firstRow !== undefined) {
      errors.push(`eISSN: "${rawEissn}" duplicates row ${firstRow}`);
    } else {
      ctx.seenEissns.set(eissn, rowNumber);
    }
  }

  // Optional: Index & Quartile
  const index = strOrNull(raw[COL.index]);
  if (index && !enumMatch(PUBLICATION_INDICES, index)) {
    errors.push(`Index: "${index}" is not a valid value (SCIE/ESCI/SSCI)`);
  }

  const quartile = strOrNull(raw[COL.quartile]);
  if (quartile && !enumMatch(QUARTILES, quartile)) {
    errors.push(`Quartile (JIF): "${quartile}" is not a valid value (Q1-Q4)`);
  }

  // Optional: Numeric metrics
  const metricFields = [
    [COL.jif, "Journal Impact Factor"],
    [COL.jif5, "5-Year Impact Factor"],
    [COL.jci, "JCI"],
    [COL.eigenfactor, "Eigenfactor"],
    [COL.ais, "Article Influence Score"],
    [COL.citescore, "CiteScore"],
  ] as const;

  for (const [field, label] of metricFields) {
    const rawMetric = strOrNull(raw[field]);
    if (rawMetric !== null) {
      const n = numOrNull(rawMetric);
      if (n === null) {
        warnings.push(`${label}: "${rawMetric}" is not a valid number and will be ignored`);
      } else if (n < 0) {
        errors.push(`${label}: must not be negative`);
      }
    }
  }

  const status: RowResult["status"] =
    errors.length > 0 ? "fail" : warnings.length > 0 ? "warn" : "ok";

  return {
    rowNumber,
    status,
    title,
    errors,
    warnings,
  };
}

// ─────────────────────────────────────────────
// Import mode — actually write to DB
// ─────────────────────────────────────────────
async function importRow(
  raw: Record<string, unknown>,
  rowNumber: number,
  publisher: Publisher | null,
  ctx: ValidationContext,
): Promise<RowResult> {
  const validation = processRow(raw, rowNumber, ctx);
  if (validation.status === "fail") return validation;

  try {
    const domainName = strOrNull(raw[COL.domain]);
    const subCatName = strOrNull(raw[COL.subCategory]);

    let subCategoryId: number | null = null;
    if (domainName) {
      const domain = await db.publicationDomain.upsert({
        where: { name: domainName },
        update: {},
        create: { name: domainName },
      });

      if (subCatName) {
        const subCategory = await db.publicationSubCategory.upsert({
          where: {
            domainId_name: {
              domainId: domain.id,
              name: subCatName,
            },
          },
          update: {},
          create: { name: subCatName, domainId: domain.id },
        });
        subCategoryId = subCategory.id;
      }
    }

    const title = strOrNull(raw[COL.title])!;
    const website = strOrNull(raw[COL.website])!;
    const rawType = strOrNull(raw[COL.type]);
    const rawOa = strOrNull(raw[COL.openAccess]);
    const rawPub = strOrNull(raw[COL.publisher]);
    const resolvedPublisher: Publisher | null = rawPub
      ? PUBLISHER_PRISMA_MAP[matchPublisherCI(rawPub)!]
      : publisher;

    const publication = await db.academicPublication.create({
      data: {
        subCategoryId,
        acronym: strOrNull(raw[COL.acronym]),
        publisher: resolvedPublisher,
        publicationType: rawType ? (enumMatch(PUBLICATION_TYPES, rawType) as any) : null,
        title,
        issn: stripIssn(raw[COL.issn]),
        eissn: stripIssn(raw[COL.eissn]),
        URL: website,
        openAccessType: rawOa ? (normalizeAccessType(rawOa) as any) : null,
        specificFocusScope: strOrNull(raw[COL.focusScope]),
        journalScope: strOrNull(raw[COL.scope]),
      },
    });

    const metricYear = 2026;
    const impactFactor = numOrNull(raw[COL.jif]);
    const impactFactor5yr = numOrNull(raw[COL.jif5]);
    const jci = numOrNull(raw[COL.jci]);
    const eigenfactor = numOrNull(raw[COL.eigenfactor]);
    const ais = numOrNull(raw[COL.ais]);
    const citescore = numOrNull(raw[COL.citescore]);
    const index = strOrNull(raw[COL.index]);
    const quartile = strOrNull(raw[COL.quartile]);

    const hasAnyMetric = [
      impactFactor,
      impactFactor5yr,
      jci,
      eigenfactor,
      ais,
      citescore,
      index,
      quartile,
    ].some((v) => v !== null);

    if (hasAnyMetric) {
      await db.publicationYearlyMetric.create({
        data: {
          publicationId: publication.id,
          metricYear,
          indexingService: index ? (enumMatch(PUBLICATION_INDICES, index) as any) : null,
          impactFactor,
          impactFactor5yr,
          quartile: quartile ? (enumMatch(QUARTILES, quartile) as any) : null,
          jci,
          eigenfactor,
          articleInfluenceScore: ais,
          citescore,
        },
      });
    }

    return validation;
  } catch (err: any) {
    validation.status = "fail";
    validation.errors.push(`DB Error: ${err?.message ?? String(err)}`);
    return validation;
  }
}

// ─────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);
  let dryRun = false;
  let issuesOnly = false;
  let sheetArg: string | null = null;
  let onlyPublisherArg: string | null = null;
  const positionalArgs: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--issues-only") {
      issuesOnly = true;
    } else if (arg === "--only-publisher") {
      onlyPublisherArg = args[++i] ?? null;
    } else if (arg.startsWith("--only-publisher=")) {
      onlyPublisherArg = arg.slice("--only-publisher=".length);
    } else if (arg === "--sheet") {
      sheetArg = args[++i] ?? null;
    } else if (arg.startsWith("--sheet=")) {
      sheetArg = arg.slice("--sheet=".length);
    } else {
      positionalArgs.push(arg);
    }
  }

  const [xlsxPath, publisherArg] = positionalArgs;

  if (!xlsxPath) {
    console.error(
      "Usage: npx tsx prisma/seed-publications.ts <path-to-xlsx> [publisher] [--sheet <number|name>] [--only-publisher <publisher>] [--dry-run] [--issues-only]",
    );
    console.error(`Valid publishers: ${PUBLISHERS.join(", ")}`);
    process.exit(1);
  }

  let onlyPublisherLabel: PublisherLabel | null = null;
  if (onlyPublisherArg) {
    onlyPublisherLabel = matchPublisherCI(onlyPublisherArg);
    if (!onlyPublisherLabel) {
      console.error(`Invalid --only-publisher "${onlyPublisherArg}".`);
      console.error(`Valid publishers: ${PUBLISHERS.join(", ")}`);
      process.exit(1);
    }
  }

  let publisherLabel: PublisherLabel | null = null;
  let prismaPublisher: Publisher | null = null;
  if (publisherArg) {
    publisherLabel = matchPublisherCI(publisherArg);
    if (!publisherLabel) {
      console.error(`Invalid publisher "${publisherArg}".`);
      console.error(`Valid publishers: ${PUBLISHERS.join(", ")}`);
      process.exit(1);
    }
    prismaPublisher = PUBLISHER_PRISMA_MAP[publisherLabel];
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(xlsxPath);

  let worksheet: ExcelJS.Worksheet | undefined;
  if (sheetArg !== null) {
    const asNum = Number(sheetArg);
    if (Number.isInteger(asNum) && asNum >= 1) {
      worksheet = workbook.worksheets[asNum - 1];
    } else {
      worksheet = workbook.worksheets.find(
        (ws) => ws.name.trim().toLowerCase() === sheetArg!.trim().toLowerCase(),
      );
    }
    if (!worksheet) {
      const available = workbook.worksheets
        .map((ws, idx) => `${idx + 1}:"${ws.name}"`)
        .join(", ");
      console.error(`Sheet "${sheetArg}" not found. Available sheets: ${available}`);
      process.exit(1);
    }
  } else if (publisherLabel) {
    worksheet =
      workbook.worksheets.find(
        (ws) => ws.name.trim().toLowerCase() === publisherLabel!.toLowerCase(),
      ) ?? workbook.worksheets[0];
  } else {
    worksheet = workbook.worksheets[0];
  }

  if (!worksheet) {
    console.error("No worksheet found in the Excel file.");
    process.exit(1);
  }

  const headerRow = worksheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const rawVal = extractCellValue(cell);
    headers[colNumber] = rawVal !== null && rawVal !== undefined ? String(rawVal).trim() : "";
  });

  const hasPublisherCol = headers.includes(COL.publisher);
  const sheetIndex = workbook.worksheets.indexOf(worksheet) + 1;
  console.log(`\n📄 Reading XLSX: ${xlsxPath}`);
  console.log(`📑 Sheet: #${sheetIndex} ("${worksheet.name}")`);
  console.log(
    `🏢 Publisher: ${
      hasPublisherCol
        ? publisherLabel
          ? `from "Publisher" column (fallback: ${publisherLabel})`
          : 'from "Publisher" column'
        : (publisherLabel ?? "(none / optional)")
    }`,
  );
  if (onlyPublisherLabel) {
    console.log(`🎯 Filter: only rows where Publisher = "${onlyPublisherLabel}"`);
  }
  console.log(`🔍 Mode: ${dryRun ? "DRY-RUN (no DB writes)" : "IMPORT"}\n`);

  const rows: { raw: Record<string, unknown>; rowNumber: number }[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // skip header
    const raw: Record<string, unknown> = {};
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const header = headers[colNumber];
      if (header) {
        raw[header] = extractCellValue(cell);
      }
    });
    const isBlank = Object.values(raw).every((v) => strOrNull(v) === null);
    if (!isBlank) {
      if (onlyPublisherLabel) {
        const rowPub = strOrNull(raw[COL.publisher]);
        if (!rowPub || rowPub.toLowerCase() !== onlyPublisherLabel.toLowerCase()) {
          return;
        }
      }
      rows.push({ raw, rowNumber });
    }
  });

  if (rows.length === 0) {
    console.error(`No data rows found in sheet #${sheetIndex} ("${worksheet.name}").`);
    process.exit(1);
  }

  let okCount = 0;
  let failCount = 0;
  let warnCount = 0;

  const ctx: ValidationContext = {
    seenIssns: new Map(),
    seenEissns: new Map(),
  };

  for (const item of rows) {
    const { raw, rowNumber } = item;
    const result = dryRun
      ? processRow(raw, rowNumber, ctx)
      : await importRow(raw, rowNumber, prismaPublisher, ctx);

    const icon = result.status === "ok" ? "✅" : result.status === "warn" ? "⚠️" : "❌";
    let line = `${icon} Row ${rowNumber} — "${result.title}"`;
    if (result.status !== "ok") {
      const details = [
        ...result.errors.map((e) => `   - ${e}`),
        ...result.warnings.map((w) => `   - ${w}`),
      ].join("\n");
      line += `\n${details}`;
    }
    if (!issuesOnly || result.status !== "ok") {
      console.log(line);
    }

    if (result.status === "ok") okCount++;
    else if (result.status === "warn") warnCount++;
    else failCount++;
  }

  console.log(`\n─────────────────────────────────`);
  console.log(`✅ ${okCount} valid`);
  console.log(`⚠️  ${warnCount} warnings (importable)`);
  console.log(`❌ ${failCount} failed`);
  console.log(`─────────────────────────────────`);

  if (!dryRun) {
    console.log(`\n📊 Import complete for publisher: ${publisherLabel ?? "(none)"}`);
  }
}

main()
  .catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
