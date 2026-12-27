import { after } from "next/server";
import { getTypeIndex } from "./drive/client";
import { parseType, type TypeFilter } from "./drive/types";

/**
 * The filter for an address's `?type=`, from the stored folder index. A missing
 * or old index is rebuilt after the response, never while the member waits.
 */
export async function typeFilter(value: unknown): Promise<TypeFilter | undefined> {
  const kind = parseType(value);
  if (!kind) return undefined;
  const typeIndex = getTypeIndex();
  const index = await typeIndex.read();
  if (typeIndex.isStale(index)) after(() => typeIndex.rebuild());
  return { kind, folders: index && new Set(index[kind]) };
}
