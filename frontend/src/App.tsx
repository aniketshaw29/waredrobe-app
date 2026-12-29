import { Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";

import { AppLayout } from "@/layouts/AppLayout";
import { DashboardPage } from "@/pages/DashboardPage";
import { WardrobePage } from "@/pages/WardrobePage";
import { ClothingDetailPage } from "@/pages/ClothingDetailPage";
import { ClothingFormPage } from "@/pages/ClothingFormPage";
import { StylistPage } from "@/pages/StylistPage";
import { OutfitBuilderPage } from "@/pages/OutfitBuilderPage";
import { SavedOutfitsPage } from "@/pages/SavedOutfitsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

export default function App() {
  return (
    <>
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
      <Toaster position="top-center" richColors closeButton toastOptions={{ duration: 3200 }} />
    </>
  );
}
