import { PlaceholderPage } from "@/pages/PlaceholderPage";

export function ClothingFormPage({ mode }: { mode: "create" | "edit" }) {
  return <PlaceholderPage title={mode === "create" ? "Add Clothing" : "Edit Clothing"} subtitle="Catalogue a new piece." />;
}
