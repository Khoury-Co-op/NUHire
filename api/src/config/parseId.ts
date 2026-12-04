// Nine digits keep it inside MySQL's INT.
const ID = /^\d{1,9}$/;

/**
 * Ids come from the URL as strings, and Prisma rejects a string for an Int
 * column, so a controller parses them first. Null means it is not an id.
 */
export function parseId(raw: string): number | null {
  return ID.test(raw) ? Number(raw) : null;
}
