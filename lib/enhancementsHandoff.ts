/**
 * Passes results → enhancements without huge router params (base64 freezes navigation).
 * Single-slot handoff: each stash replaces the previous pending payload.
 */
export type EnhancementsHandoffPayload = {
  analysis: unknown;
  imageBase64: string;
  imageUri: string;
};

let handoff: { id: string; payload: EnhancementsHandoffPayload } | null = null;

export function stashEnhancementsPayload(payload: EnhancementsHandoffPayload): string {
  const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 11)}`;
  handoff = { id, payload };
  return id;
}

export function peekEnhancementsPayload(id: string): EnhancementsHandoffPayload | null {
  if (!handoff || handoff.id !== id) return null;
  return handoff.payload;
}
