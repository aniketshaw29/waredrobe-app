import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DashboardPage } from "@/pages/DashboardPage";
import { AI_CONFIGURED, ITEMS, makeItem, makeOutfit, makeStats } from "@/test/fixtures";

vi.mock("@/services/api", () => ({
  api: {
    getStats: vi.fn(),
    toggleClothingFavourite: vi.fn(),
    getAiStatus: vi.fn(),
  },
  exportUrls: {},
  ApiError: class ApiError extends Error {},
}));

import { api } from "@/services/api";

const mocked = vi.mocked(api);

function renderPage() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>
  );
}

const populated = makeStats({
  total: 5,
  upper_wear: 2,
  bottom_wear: 1,
  footwear: 1,
  accessories: 1,
  favourites: 1,
  category_breakdown: [
    { category: "Upper Wear", count: 2 },
    { category: "Bottom Wear", count: 1 },
    { category: "Footwear", count: 1 },
    { category: "Accessories", count: 1 },
  ],
  recently_added: [ITEMS.tee, ITEMS.jeans],
  favourite_outfits: [makeOutfit(1, "Weekend Classic", { is_favourite: true })],
  total_outfits: 2,
  favourite_outfit_count: 1,
});

function cardFor(label: string): HTMLElement {
  const card = screen.getByText(label).closest(".surface");
  if (!card) throw new Error(`No stat card for ${label}`);
  return card as HTMLElement;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.getAiStatus.mockResolvedValue(AI_CONFIGURED);
});

describe("DashboardPage", () => {
  it("shows onboarding for an empty wardrobe", async () => {
    mocked.getStats.mockResolvedValue(makeStats());
    renderPage();

    expect(await screen.findByText("Welcome to Vestiaire")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Add your first piece/i })).toHaveAttribute("href", "/add");
    expect(screen.getByRole("link", { name: /Set up AI stylist/i })).toHaveAttribute("href", "/settings");
    expect(screen.queryByText("Total pieces")).not.toBeInTheDocument();
  });

  it("renders stats, category links, favourite outfits and recent items", async () => {
    mocked.getStats.mockResolvedValue(populated);
    renderPage();

    expect(await screen.findByText("Total pieces")).toBeInTheDocument();
    expect(within(cardFor("Total pieces")).getByText("5")).toBeInTheDocument();
    expect(within(cardFor("Favourites")).getByText("1")).toBeInTheDocument();
    expect(within(cardFor("Saved outfits")).getByText("2")).toBeInTheDocument();
    expect(within(cardFor("Saved outfits")).getByText("1 favourite")).toBeInTheDocument();
    expect(screen.getByText("Connected and ready")).toBeInTheDocument();

    // Category tiles deep-link into the filtered wardrobe
    const upperLink = screen.getByRole("link", { name: /Upper Wear/ });
    expect(upperLink).toHaveAttribute("href", "/wardrobe?category=Upper%20Wear");
    expect(within(upperLink).getByText("2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Footwear/ })).toHaveAttribute("href", "/wardrobe?category=Footwear");

    // Favourite outfit preview
    const outfitLink = screen.getByRole("link", { name: /Weekend Classic/ });
    expect(outfitLink).toHaveAttribute("href", "/outfits");
    expect(within(outfitLink).getByText(/Casual outing · 3 pieces/)).toBeInTheDocument();

    // Recently added pieces
    expect(screen.getByRole("link", { name: "View White Tee" })).toHaveAttribute("href", "/wardrobe/1");
    expect(screen.getByRole("link", { name: "View Blue Jeans" })).toHaveAttribute("href", "/wardrobe/3");
    expect(screen.getByRole("link", { name: /See all 5 pieces/ })).toHaveAttribute("href", "/wardrobe");
  });

  it("toggles a favourite from the recently added grid and updates the count", async () => {
    mocked.getStats.mockResolvedValue(populated);
    mocked.toggleClothingFavourite.mockResolvedValue(makeItem({ ...ITEMS.tee, is_favourite: true }));
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Total pieces");
    expect(within(cardFor("Favourites")).getByText("1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add White Tee to favourites" }));

    expect(mocked.toggleClothingFavourite).toHaveBeenCalledWith(1);
    await waitFor(() => {
      expect(within(cardFor("Favourites")).getByText("2")).toBeInTheDocument();
    });
  });

  it("shows a friendly hint when the stylist is not configured", async () => {
    mocked.getAiStatus.mockResolvedValue({
      configured: false,
      model: "gemini-2.5-flash",
      provider: "gemini",
    });
    mocked.getStats.mockResolvedValue({
      ...populated,
      total_outfits: 0,
      favourite_outfit_count: 0,
      favourite_outfits: [],
    });
    renderPage();

    await screen.findByText("Total pieces");
    expect(screen.getByText("Add a Gemini key in Settings")).toBeInTheDocument();
    expect(screen.getByText("No favourites yet")).toBeInTheDocument();
  });

  it("recovers from a loading error via retry", async () => {
    mocked.getStats.mockRejectedValueOnce(new Error("Database is busy")).mockResolvedValueOnce(makeStats());
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("We couldn't load your overview")).toBeInTheDocument();
    expect(screen.getByText("Database is busy")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Welcome to Vestiaire")).toBeInTheDocument();
    expect(mocked.getStats).toHaveBeenCalledTimes(2);
  });
});
