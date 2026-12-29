import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { RecommendedOutfitCard } from "@/components/outfits/RecommendedOutfitCard";
import { makeRecommendedOutfit } from "@/test/fixtures";

function renderCard(outfit = makeRecommendedOutfit(), index = 0, actions?: ReactNode) {
  return render(
    <MemoryRouter>
      <RecommendedOutfitCard outfit={outfit} index={index} actions={actions} />
    </MemoryRouter>
  );
}

describe("RecommendedOutfitCard", () => {
  it("renders outfit name, rating and index eyebrow", () => {
    renderCard();
    expect(screen.getByRole("heading", { name: "Smart Lunch" })).toBeInTheDocument();
    expect(screen.getByText(/Look 01/)).toBeInTheDocument();
    expect(screen.getByText(/Stylist's pick/)).toBeInTheDocument();
    expect(screen.getByText("9.1")).toBeInTheDocument();
  });

  it("renders main pieces with role labels and links, plus accessories", () => {
    renderCard();
    expect(screen.getByText("Upper wear")).toBeInTheDocument();
    expect(screen.getByText("Bottom wear")).toBeInTheDocument();
    expect(screen.getByText("Footwear")).toBeInTheDocument();
    expect(screen.getByText("Accessory")).toBeInTheDocument();

    expect(screen.getByTitle("Navy Blazer — view in wardrobe")).toHaveAttribute("href", "/wardrobe/2");
    expect(screen.getByTitle("Blue Jeans — view in wardrobe")).toHaveAttribute("href", "/wardrobe/3");
    expect(screen.getByTitle("White Sneakers — view in wardrobe")).toHaveAttribute("href", "/wardrobe/4");
    expect(screen.getByTitle("Brown Belt — view in wardrobe")).toHaveAttribute("href", "/wardrobe/5");
  });

  it("shows all explanations, tips and actions", () => {
    renderCard(makeRecommendedOutfit(), 1, <button type="button">Save this outfit</button>);
    expect(screen.getByText("Why these items work")).toBeInTheDocument();
    expect(screen.getByText("Clean basics with a sharp jacket.")).toBeInTheDocument();
    expect(screen.getByText("Colour coordination")).toBeInTheDocument();
    expect(screen.getByText("Navy and blue with a crisp white finish.")).toBeInTheDocument();
    expect(screen.getByText("Occasion fit")).toBeInTheDocument();
    expect(screen.getByText("Weather fit")).toBeInTheDocument();
    expect(screen.getByText("Styling tips")).toBeInTheDocument();
    expect(screen.getByText("Roll the sleeves")).toBeInTheDocument();

    const actions = screen.getByRole("button", { name: "Save this outfit" });
    expect(actions).toBeInTheDocument();
    // Second look is not labelled as the stylist's pick
    expect(screen.getByText(/Look 02/)).toBeInTheDocument();
    expect(screen.queryByText(/Stylist's pick/)).not.toBeInTheDocument();
  });

  it("handles optional pieces and missing explanations gracefully", () => {
    renderCard(
      makeRecommendedOutfit({
        upper: null,
        accessories: [],
        layering: [],
        all_items: [],
        styling_tips: [],
        colour_coordination: "",
      })
    );
    expect(screen.getByRole("heading", { name: "Smart Lunch" })).toBeInTheDocument();
    expect(screen.queryByText("Accessory")).not.toBeInTheDocument();
    expect(screen.queryByText("Styling tips")).not.toBeInTheDocument();
    const colourSection = screen.getByText("Colour coordination").parentElement as HTMLElement;
    expect(within(colourSection).getByText("Colour coordination")).toBeInTheDocument();
  });
});
