// An edit follows the same rules as the create form: every field of the create schema, each one optional.
// Defaults of the create schema are dropped (an edit that does not mention a field must leave it as it is),
// and fields that are optional on create may be sent as null to clear them.

import { z } from "zod";

type UpdateShape<T extends z.ZodRawShape> = {
  [K in keyof T]: T[K] extends z.ZodDefault<infer Inner extends z.ZodType>
    ? z.ZodOptional<Inner>
    : T[K] extends z.ZodOptional<infer Inner extends z.ZodType>
      ? z.ZodOptional<z.ZodNullable<Inner>>
      : z.ZodOptional<T[K]>;
};

export function updateSchemaFrom<T extends z.ZodRawShape>(create: z.ZodObject<T>) {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(create.shape) as unknown as Array<[string, z.ZodType]>) {
    if (field instanceof z.ZodDefault) shape[key] = (field as z.ZodDefault<z.ZodType>).removeDefault();
    else if (field instanceof z.ZodOptional) shape[key] = (field as z.ZodOptional<z.ZodType>).unwrap().nullable();
    else shape[key] = field;
  }
  return z.object(shape).partial().strict() as unknown as z.ZodObject<UpdateShape<T>, z.core.$strict>;
}
