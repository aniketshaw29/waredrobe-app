import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { ClothingCard } from "@/components/clothing/ClothingCard";
import { ITEMS, makeItem } from "@/test/fixtures";

function renderCard(item = ITEMS.tee, onToggleFavourite?: (item: ReturnType<typeof makeItem>) => void) {
  return render(
    <MemoryRouter>
      <ClothingCard item={item} onToggleFavourite={onToggleFavourite} />
    </MemoryRouter>
  );
}

describe("ClothingCard", () => {
  it("links to the detail page and shows name, subcategory and colour", () => {
    renderCard();
    const link = screen.getByRole("link", { name: "View White Tee" });
    expect(link).toHaveAttribute("href", "/wardrobe/1");
    expect(screen.getByText("White Tee")).toBeInTheDocument();
    expect(screen.getByText("T-Shirt")).toBeInTheDocument();
    expect(screen.getByText("White")).toBeInTheDocument();
    const img = screen.getByAltText("White Tee");
    expect(img).toHaveAttribute("src", "/uploads/2026/12/tee.jpg");
  });

  it("falls back to category when there is no subcategory", () => {
    renderCard(makeItem({ id: 8, name: "Mystery Piece", subcategory: null, primary_colour: "Multicolour" }));
    expect(screen.getByText("Upper Wear")).toBeInTheDocument();
  });

  it("toggles favourite without following the link", async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    renderCard(ITEMS.tee, onToggle);
    const favouriteButton = screen.getByRole("button", { name: "Add White Tee to favourites" });
    expect(favouriteButton).toHaveAttribute("aria-pressed", "false");

    await user.click(favouriteButton);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle.mock.calls[0][0]).toMatchObject({ id: 1, name: "White Tee" });
  });

  it("shows a static heart for favourite items when toggling is not available", () => {
    renderCard(makeItem({ id: 9, name: "Loved Shirt", is_favourite: true }));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
