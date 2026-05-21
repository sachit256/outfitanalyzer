// Single entry point for all Supabase utilities.
// Import from "@/supabase" anywhere in the app.

export { supabase } from "./client";
export {
  saveProfilePhoto,
  loadProfilePhoto,
  deleteProfilePhoto,
  subscribeProfilePhotoChanges,
  applyRemoteProfilePhotoUpdate,
  type ProfileRow,
} from "./photoStorage";
export { uploadWardrobeImage, deleteWardrobeImage, refreshWardrobeSignedUrl } from "./wardrobeStorage";
export {
  listWardrobeItemsFromCloud,
  upsertWardrobeItemsToCloud,
  updateWardrobeItemsStoragePath,
  deleteWardrobeItemsFromCloud,
  mergeWardrobeWithCloud,
  type CloudWardrobeItem,
} from "./wardrobeItemsStorage";
export {
  saveAnalysisToCloud,
  listSavedAnalyses,
  deleteSavedAnalysis,
  refreshSavedAnalysisUrl,
  type SavedAnalysisRecord,
} from "./savedAnalysesStorage";
