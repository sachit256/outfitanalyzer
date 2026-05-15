// Single entry point for all Supabase utilities.
// Import from "@/supabase" anywhere in the app.

export { supabase } from "./client";
export { saveProfilePhoto, loadProfilePhoto, deleteProfilePhoto } from "./photoStorage";
export { uploadWardrobeImage, deleteWardrobeImage, refreshWardrobeSignedUrl } from "./wardrobeStorage";
export {
  saveAnalysisToCloud,
  listSavedAnalyses,
  deleteSavedAnalysis,
  refreshSavedAnalysisUrl,
  type SavedAnalysisRecord,
} from "./savedAnalysesStorage";
