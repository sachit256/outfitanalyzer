import { supabase } from "./client";
import { dataUrlToUploadBody } from "./uploadBody";

const BUCKET = "analysis-images";
const EXPIRY = 365 * 24 * 3600;

function newId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export type SavedAnalysisRecord = {
  id: string;
  storage_path: string;
  overall_rating: number | null;
  style_category: string | null;
  analysis_json: Record<string, unknown>;
  created_at: string;
  image_url: string;
};

async function signedUrlFor(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, EXPIRY);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Upload image + insert row. Returns null if not signed in or upload fails. */
export async function saveAnalysisToCloud(
  dataUrl: string,
  analysis: Record<string, unknown>,
): Promise<SavedAnalysisRecord | null> {
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return null;

  const id = newId();
  const path = `${user.id}/${id}.jpg`;

  try {
    const body = dataUrlToUploadBody(dataUrl);
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, body, { upsert: false, contentType: "image/jpeg" });

    if (uploadErr) {
      console.warn("[SavedAnalyses] Upload failed:", uploadErr.message);
      return null;
    }

    const overall_rating =
      typeof analysis.overall_rating === "number" ? analysis.overall_rating : null;
    const style_category =
      typeof analysis.style_category === "string" ? analysis.style_category : null;

    const { data: row, error: insertErr } = await supabase
      .from("saved_analyses")
      .insert({
        id,
        user_id: user.id,
        storage_path: path,
        overall_rating,
        style_category,
        analysis_json: analysis,
      })
      .select("id, storage_path, overall_rating, style_category, analysis_json, created_at")
      .single();

    if (insertErr || !row) {
      await supabase.storage.from(BUCKET).remove([path]);
      console.warn("[SavedAnalyses] Insert failed:", insertErr?.message);
      return null;
    }

    const image_url = (await signedUrlFor(path)) ?? "";
    return { ...row, image_url };
  } catch (e) {
    console.warn("[SavedAnalyses] Save error:", e);
    return null;
  }
}

/** List saved analyses newest first, with fresh signed image URLs. */
export async function listSavedAnalyses(): Promise<SavedAnalysisRecord[]> {
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return [];

  const { data: rows, error } = await supabase
    .from("saved_analyses")
    .select("id, storage_path, overall_rating, style_category, analysis_json, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error || !rows?.length) return [];

  const withUrls = await Promise.all(
    rows.map(async (row) => ({
      ...row,
      image_url: (await signedUrlFor(row.storage_path)) ?? "",
    })),
  );

  return withUrls.filter((r) => r.image_url);
}

export async function deleteSavedAnalysis(
  id: string,
  storagePath: string,
): Promise<boolean> {
  const { error: storageErr } = await supabase.storage.from(BUCKET).remove([storagePath]);
  if (storageErr) console.warn("[SavedAnalyses] Storage delete:", storageErr.message);

  const { error: rowErr } = await supabase.from("saved_analyses").delete().eq("id", id);
  if (rowErr) {
    console.warn("[SavedAnalyses] Row delete:", rowErr.message);
    return false;
  }
  return true;
}

export async function refreshSavedAnalysisUrl(storagePath: string): Promise<string | null> {
  return signedUrlFor(storagePath);
}
