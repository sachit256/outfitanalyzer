// Single entry point for all Supabase utilities.
// Import from "@/supabase" anywhere in the app.

export { supabase } from "./client";
export {
  saveProfilePhoto,
  loadProfilePhoto,
  deleteProfilePhoto,
  saveUserPhoto,
  loadUserPhoto,
  deleteUserPhoto,
  hydrateUnifiedProfilePhoto,
  resolveUnifiedPhoto,
  PROFILE_SINGLE_PHOTO_NOTICE_KEY,
  subscribeProfilePhotoChanges,
  subscribeProfileRowChanges,
  applyRemoteProfilePhotoUpdate,
  applyRemotePhotoUpdate,
  type ProfileRow,
  type PhotoKind,
} from "./profilePhotosStorage";
export { uploadWardrobeImage, deleteWardrobeImage, refreshWardrobeSignedUrl } from "./wardrobeStorage";
export {
  listWardrobeItemsFromCloud,
  upsertWardrobeItemsToCloud,
  updateWardrobeItemsStoragePath,
  deleteWardrobeItemsFromCloud,
  mergeWardrobeWithCloud,
  discardStaleWardrobeCache,
  type CloudWardrobeItem,
} from "./wardrobeItemsStorage";
export {
  saveAnalysisToCloud,
  listSavedAnalyses,
  deleteSavedAnalysis,
  refreshSavedAnalysisUrl,
  type SavedAnalysisRecord,
} from "./savedAnalysesStorage";
