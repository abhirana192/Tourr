/**
 * Shared code between client and server
 * Useful to share types between client and server
 * and/or small pure JS functions that can be used on both client and server
 */

/**
 * Example response type for /api/demo
 */
export interface DemoResponse {
  message: string;
}

export const normalizeGroupId = (value: string) =>
  value.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

export const generateGroupId = (existingIds: string[] = []) => {
  const normalizedExistingIds = new Set(existingIds.map(normalizeGroupId));
  let number = 1;
  let groupId = `GRP-${String(number).padStart(3, "0")}`;
  while (normalizedExistingIds.has(normalizeGroupId(groupId))) {
    number += 1;
    groupId = `GRP-${String(number).padStart(3, "0")}`;
  }
  return groupId;
};
