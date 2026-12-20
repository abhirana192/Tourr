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
  let groupId = "";
  do {
    groupId = `GRP-${crypto.randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}`;
  } while (normalizedExistingIds.has(normalizeGroupId(groupId)));
  return groupId;
};
