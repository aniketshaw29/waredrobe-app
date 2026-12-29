import { Suspense, lazy } from "react";
import { Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";

import { AppLayout } from "@/layouts/AppLayout";

const DashboardPage = lazy(() => import("@/pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const WardrobePage = lazy(() => import("@/pages/WardrobePage").then((m) => ({ default: m.WardrobePage })));
const ClothingDetailPage = lazy(() =>
  import("@/pages/ClothingDetailPage").then((m) => ({ default: m.ClothingDetailPage }))
);
const ClothingFormPage = lazy(() =>
  import("@/pages/ClothingFormPage").then((m) => ({ default: m.ClothingFormPage }))
);
const StylistPage = lazy(() => import("@/pages/StylistPage").then((m) => ({ default: m.StylistPage })));
const OutfitBuilderPage = lazy(() =>
  import("@/pages/OutfitBuilderPage").then((m) => ({ default: m.OutfitBuilderPage }))
);
const SavedOutfitsPage = lazy(() =>
  import("@/pages/SavedOutfitsPage").then((m) => ({ default: m.SavedOutfitsPage }))
);
const SettingsPage = lazy(() => import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })));

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        <span className="text-xs uppercase tracking-[0.18em]">Opening your wardrobe</span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/wardrobe" element={<WardrobePage />} />
            <Route path="/wardrobe/:id" element={<ClothingDetailPage />} />
            <Route path="/wardrobe/:id/edit" element={<ClothingFormPage mode="edit" />} />
            <Route path="/add" element={<ClothingFormPage mode="create" />} />
            <Route path="/stylist" element={<StylistPage />} />
            <Route path="/builder" element={<OutfitBuilderPage />} />
            <Route path="/builder/:outfitId" element={<OutfitBuilderPage />} />
            <Route path="/outfits" element={<SavedOutfitsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
      <Toaster position="top-center" richColors closeButton toastOptions={{ duration: 3200 }} />
    </>
  );
}
