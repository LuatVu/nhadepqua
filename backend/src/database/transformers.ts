import type { ValueTransformer } from 'typeorm';

/**
 * The pg driver returns bigint and numeric columns as strings. Adding two such
 * strings concatenates them silently ("500000" + "200000"), so every bigint and
 * numeric column must use one of these transformers (docs/conventions/database.md).
 */

/** Money and other bigint columns: integer VND, must stay a safe JS integer. */
export const bigintTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null): number | null => {
    if (value === null) return null;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
      throw new RangeError(`bigint value out of safe integer range: ${value}`);
    }
    return parsed;
  },
};

/** numeric columns (area, coordinates, percentages). */
export const numericTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null): number | null =>
    value === null ? null : Number(value),
};
