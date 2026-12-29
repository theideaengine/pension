/**
 * Request-body validation derived from the database model itself.
 *
 * Every field of the body must (a) be on the allowed list of that route, so a body can never set userId, id or
 * any other column the route did not mean to expose, and (b) have the type and size its column allows:
 * strings up to 2,000 characters, whole numbers inside the integer range, money and rates as finite numbers
 * inside what the column can store, dates that parse, enum values that exist, JSON of a limited size.
 * Ages, percentages and scores get tighter bounds through the field name rules below.
 * A failure answers 400 with the first problem; nothing reaches the database.
 */

import { NextRequest, NextResponse } from "next/server";
import * as PrismaClientExports from "@prisma/client";
import { Prisma } from "@prisma/client";
import { z } from "zod";

type DmmfField = { name: string; kind: string; type: string; isRequired: boolean; isList: boolean };
type DmmfModel = { name: string; fields: DmmfField[] };

const models = Prisma.dmmf.datamodel.models as unknown as DmmfModel[];

const MAX_STRING = 2000;
const MAX_JSON_CHARS = 20000;
const MAX_MONEY = 1e13; // below Decimal(18,2)
const INT_MAX = 2147483647;

/** [min, max] by field name for numbers whose meaning is known. */
function limitsFor(model: string, name: string, type: string): [number, number] {
  const n = name.toLowerCase();
  if (n === "percentage") return [0, 100]; // a beneficiary's share
  if (model === "HealthcareExpense" && (n === "amount" || n === "insurancecovered")) return [0, MAX_MONEY];
  if (type === "Int") {
    if (/age$|age\b/.test(n) && !/percentage|usage|image|page|message/.test(n)) return [0, 120];
    if (/score$/.test(n)) return [0, 10];
    if (/months$|remainingmonths|termmonths/.test(n)) return [0, 1200];
    if (/^year$/.test(n)) return [1900, 2200];
    if (/^month$/.test(n)) return [1, 12];
    if (/bedrooms|bathrooms/.test(n)) return [0, 100];
    if (/yearbuilt/.test(n)) return [1000, 2200];
    return [0, INT_MAX];
  }
  if (/percent|percentage|rate$|taxrate|ownership/.test(n)) return [-100, 1000];
  return [-MAX_MONEY, MAX_MONEY];
}

function fieldSchema(model: string, field: DmmfField, name: string): z.ZodType {
  let base: z.ZodType;
  if (field.kind === "enum") {
    const values = Object.values((PrismaClientExports as unknown as Record<string, Record<string, string>>)[field.type] ?? {});
    base = values.length ? z.enum(values as [string, ...string[]]) : z.never();
  } else if (field.kind === "scalar") {
    switch (field.type) {
      case "String":
        base = field.isList ? z.array(z.string().max(200)).max(50) : z.string().max(MAX_STRING);
        // Totals group by the currency code, so "eur" and "EUR" must be one.
        if (name === "currency") base = z.string().trim().toUpperCase().max(MAX_STRING);
        break;
      case "Boolean":
        base = z.boolean();
        break;
      case "Int": {
        const [min, max] = limitsFor(model, name, "Int");
        base = z.number().int().min(min).max(max);
        break;
      }
      case "Float":
      case "Decimal": {
        const [min, max] = limitsFor(model, name, "Decimal");
        base = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/).max(30).transform(Number)]).pipe(z.number().finite().min(min).max(max));
        break;
      }
      case "DateTime":
        base = z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date");
        break;
      case "Json":
        base = z.any().refine((v) => JSON.stringify(v ?? null).length <= MAX_JSON_CHARS, "Value too large");
        break;
      default:
        base = z.never();
    }
  } else {
    base = z.never();
  }
  return field.isRequired ? base : base.nullable();
}

export interface ModelBodyOptions {
  /** PUT/PATCH: every field optional. */
  partial?: boolean;
  /** Fields that must be present (POST). */
  required?: string[];
  /** Extra identifier fields of the body that are not columns, e.g. "id" or "milestoneId". */
  ids?: string[];
}

export function modelBodySchema(model: string, allowed: readonly string[], opts: ModelBodyOptions = {}) {
  const m = models.find((x) => x.name === model);
  if (!m) throw new Error(`Unknown model ${model}`);
  const shape: Record<string, z.ZodType> = {};
  for (const name of allowed) {
    const f = m.fields.find((x) => x.name === name);
    if (!f) throw new Error(`Unknown field ${model}.${name}`);
    const schema = fieldSchema(model, f, name);
    shape[name] = opts.partial || !(opts.required ?? []).includes(name) ? schema.optional() : schema;
  }
  for (const id of opts.ids ?? []) shape[id] = z.string().uuid();
  return z.object(shape).strict();
}

/**
 * Reads and checks the JSON body. Returns the cleaned data, or a 400 NextResponse the route returns as it is.
 */
export async function readModelBody(
  request: NextRequest | Request,
  model: string,
  allowed: readonly string[],
  opts: ModelBodyOptions = {},
): Promise<Record<string, any> | NextResponse> { // eslint-disable-line @typescript-eslint/no-explicit-any
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body is not valid JSON" }, { status: 400 });
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return NextResponse.json({ error: "The request body must be a JSON object" }, { status: 400 });
  }
  const parsed = modelBodySchema(model, allowed, opts).safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue.path.length ? `${issue.path.join(".")}: ` : "";
    const message = issue.code === "unrecognized_keys" ? `Unknown field: ${(issue as { keys: string[] }).keys.join(", ")}` : issue.message;
    return NextResponse.json({ error: `${where}${message}` }, { status: 400 });
  }
  return parsed.data;
}
