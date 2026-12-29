import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SavedOutfitsPage } from "@/pages/SavedOutfitsPage";
import { AI_CONFIGURED, ITEMS, makeOutfit } from "@/test/fixtures";

vi.mock("@/services/api", () => ({
  api: {
    getAiStatus: vi.fn(),
    getOutfits: vi.fn(),
    toggleOutfitFavourite: vi.fn(),
    deleteOutfit: vi.fn(),
    updateOutfit: vi.fn(),
    stylingAdvice: vi.fn(),
  },
  exportUrls: {},
  ApiError: class ApiError extends Error {},
}));

import { api } from "@/services/api";

const mocked = vi.mocked(api);

const weekend = makeOutfit(1, "Weekend Classic");
const dateNight = makeOutfit(
  2,
  "Date Night",
  {
    source: "ai",
    is_favourite: true,
    occasion: "Date",
    description: "Elevated but easy.",
    tags: ["evening", "navy"],
  },
  [
    { item: ITEMS.blazer, role: "upper" },
    { item: ITEMS.jeans, role: "bottom" },
    { item: ITEMS.sneakers, role: "footwear" },
    { item: ITEMS.belt, role: "accessory" },
    { item: ITEMS.watch, role: "accessory" },
  ]
);

function renderPage() {
  return render(
    <MemoryRouter>
      <SavedOutfitsPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.getAiStatus.mockResolvedValue(AI_CONFIGURED);
  mocked.getOutfits.mockResolvedValue([weekend, dateNight]);
});

describe("SavedOutfitsPage", () => {
  it("lists outfits with source badges, tags and counts", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Weekend Classic" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Date Night" })).toBeInTheDocument();
    expect(screen.getByText("AI styled")).toBeInTheDocument();
    expect(screen.getByText("#evening")).toBeInTheDocument();
    expect(screen.getByText(/2 outfits/)).toBeInTheDocument();
    expect(screen.getByText(/5 pieces/)).toBeInTheDocument();

    // Links into the builder for editing
    const editLinks = screen.getAllByRole("link", { name: /Edit$/ });
    expect(editLinks.map((link) => link.getAttribute("href"))).toEqual(["/builder/1", "/builder/2"]);
    expect(screen.getByRole("link", { name: /Build an outfit/ })).toHaveAttribute("href", "/builder");
  });

  it("shows an empty state when nothing is saved", async () => {
    mocked.getOutfits.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("No saved outfits yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ask the stylist/ })).toHaveAttribute("href", "/stylist");
  });

  it("debounces search and sends filters to the API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Weekend Classic" });

    await user.type(screen.getByLabelText("Search saved outfits"), "office");
    await waitFor(
      () => {
        expect(mocked.getOutfits).toHaveBeenLastCalledWith({
          favourite: undefined,
          search: "office",
          sort: "recent",
        });
      },
      { timeout: 2000 }
    );

    await user.click(screen.getByRole("button", { name: "Favourites" }));
    await waitFor(() => {
      expect(mocked.getOutfits).toHaveBeenLastCalledWith({
        favourite: true,
        search: "office",
        sort: "recent",
      });
    });
  });

  it("toggles a favourite on the card", async () => {
    mocked.toggleOutfitFavourite.mockResolvedValue({ ...weekend, is_favourite: true });
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Weekend Classic" });

    const addButton = screen.getByRole("button", { name: "Add to favourites" });
    await user.click(addButton);

    expect(mocked.toggleOutfitFavourite).toHaveBeenCalledWith(1);
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Remove from favourites" })).toHaveLength(2);
    });
  });

  it("deletes an outfit after confirmation", async () => {
    mocked.deleteOutfit.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Weekend Classic" });

    await user.click(screen.getByRole("button", { name: "Delete Weekend Classic" }));
    expect(await screen.findByText("Delete “Weekend Classic”?")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete outfit" }));
    expect(mocked.deleteOutfit).toHaveBeenCalledWith(1);
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Weekend Classic" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: "Date Night" })).toBeInTheDocument();
  });

  it("edits outfit details and sends only the metadata fields", async () => {
    const updated = { ...weekend, name: "Friday Casual", tags: ["friday", "work"] };
    mocked.updateOutfit.mockResolvedValue(updated);
    mocked.getOutfits
      .mockResolvedValueOnce([weekend, dateNight])
      .mockResolvedValue([updated, dateNight]);
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Weekend Classic" });

    await user.click(screen.getAllByRole("button", { name: "Details" })[0]);
    const dialog = await screen.findByRole("dialog");
    const nameInput = within(dialog).getByLabelText(/Outfit name/);
    expect(nameInput).toHaveValue("Weekend Classic");

    await user.clear(nameInput);
    await user.type(nameInput, "Friday Casual");
    const tagsInput = within(dialog).getByLabelText(/Tags/);
    await user.clear(tagsInput);
    await user.type(tagsInput, "friday, work, Friday");

    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(mocked.updateOutfit).toHaveBeenCalledWith(1, {
        name: "Friday Casual",
        occasion: "Casual outing",
        description: "Easy weekend look.",
        tags: ["friday", "work"],
        is_favourite: false,
      });
    });
    expect(await screen.findByRole("heading", { name: "Friday Casual" })).toBeInTheDocument();
  });

  it("opens the view dialog, groups items by role and fetches styling advice", async () => {
    mocked.stylingAdvice.mockResolvedValue({ advice: "Tuck the tee and keep it simple.", tips: ["Cuff the jeans"] });
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Weekend Classic" });

    await user.click(screen.getAllByRole("button", { name: "View" })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Weekend Classic" })).toBeInTheDocument();
    expect(within(dialog).getByText("Easy weekend look.")).toBeInTheDocument();
    // Items grouped by role
    expect(within(dialog).getByText("Upper wear")).toBeInTheDocument();
    expect(within(dialog).getByText("Bottom wear")).toBeInTheDocument();
    expect(within(dialog).getByText("Footwear")).toBeInTheDocument();
    expect(within(dialog).getByTitle("White Tee — view in wardrobe")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /Get styling advice/ }));
    expect(mocked.stylingAdvice).toHaveBeenCalledWith({
      item_ids: [1, 3, 4],
      occasion: "Casual outing",
      name: "Weekend Classic",
    });
    expect(await within(dialog).findByText("Tuck the tee and keep it simple.")).toBeInTheDocument();
    expect(within(dialog).getByText("Cuff the jeans")).toBeInTheDocument();
  });

  it("shows an error state with retry when loading fails", async () => {
    mocked.getOutfits.mockRejectedValueOnce(new Error("Server down")).mockResolvedValueOnce([]);
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("We couldn't load your outfits")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No saved outfits yet")).toBeInTheDocument();
  });
});
