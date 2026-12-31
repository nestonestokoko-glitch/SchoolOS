import { z } from "zod";

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date in YYYY-MM-DD format.")
  .refine(value => {
    const date = new Date(value + "T00:00:00Z");
    return value >= "1000-01-01" && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.");

export const optionalDate = z.union([isoDate, z.literal("")]).optional().nullable();
export const isoMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Enter a valid month.");
