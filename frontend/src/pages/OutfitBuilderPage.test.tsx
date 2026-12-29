import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OutfitBuilderPage } from "@/pages/OutfitBuilderPage";
import { AI_CONFIGURED, ITEMS, makeOutfit } from "@/test/fixtures";

vi.mock("@/services/api", () => ({
  api: {
    getAiStatus: vi.fn(),
    getClothing: vi.fn(),
    getOutfit: vi.fn(),
    createOutfit: vi.fn(),
    updateOutfit: vi.fn(),
    compatibility: vi.fn(),
  },
  exportUrls: {},
  ApiError: class ApiError extends Error {},
}));

import { api } from "@/services/api";

const mocked = vi.mocked(api);

const wardrobe = [ITEMS.tee, ITEMS.blazer, ITEMS.jeans, ITEMS.sneakers, ITEMS.belt, ITEMS.watch, ITEMS.hoodie];

function renderBuilder(path = "/builder") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/builder" element={<OutfitBuilderPage />} />
        <Route path="/builder/:outfitId" element={<OutfitBuilderPage />} />
        <Route path="/outfits" element={<h1>Saved outfits page</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.getAiStatus.mockResolvedValue(AI_CONFIGURED);
  mocked.getClothing.mockResolvedValue(wardrobe);
});

describe("OutfitBuilderPage", () => {
  it("shows an empty state that links to adding clothing when the wardrobe is empty", async () => {
    mocked.getClothing.mockResolvedValue([]);
    renderBuilder();

    expect(await screen.findByText("Add some pieces first")).toBeInTheDocument();
    const add = screen.getAllByRole("link", { name: /Add clothing/ })[0];
    expect(add).toHaveAttribute("href", "/add");
  });

  it("composes an outfit across roles and saves it with role-tagged items", async () => {
    mocked.createOutfit.mockResolvedValue(makeOutfit(1, "Friday smart casual"));
    const user = userEvent.setup();
    renderBuilder();

    await screen.findByTitle("Add White Tee");
    // Upper role is active by default and lists only Upper Wear pieces
    expect(screen.queryByTitle("Add Blue Jeans")).not.toBeInTheDocument();
    await user.click(screen.getByTitle("Add White Tee"));

    await user.click(screen.getByRole("tab", { name: /Bottom wear/ }));
    await user.click(screen.getByTitle("Add Blue Jeans"));

    await user.click(screen.getByRole("tab", { name: /Footwear/ }));
    await user.click(screen.getByTitle("Add White Sneakers"));

    await user.click(screen.getByRole("tab", { name: /Accessories/ }));
    await user.click(screen.getByTitle("Add Brown Belt"));
    await user.click(screen.getByTitle("Add Silver Watch"));

    await user.click(screen.getByRole("tab", { name: /Layering/ }));
    // Layering only offers upper pieces in the layering subcategories
    expect(screen.queryByTitle("Add White Tee")).not.toBeInTheDocument();
    await user.click(screen.getByTitle("Add Navy Blazer"));

    // Preview panel shows four lower pieces + three main slots
    expect(screen.getByText("6 pieces")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Outfit name/), "  Friday smart casual  ");
    await user.type(screen.getByLabelText(/Tags/), "work, friday, WORK, ");

    await user.click(screen.getByRole("button", { name: "Save outfit" }));

    await waitFor(() => {
      expect(mocked.createOutfit).toHaveBeenCalledWith({
        name: "Friday smart casual",
        description: null,
        occasion: null,
        tags: ["work", "friday"],
        is_favourite: false,
        source: "manual",
        items: [
          { clothing_item_id: 1, role: "upper" },
          { clothing_item_id: 3, role: "bottom" },
          { clothing_item_id: 4, role: "footwear" },
          { clothing_item_id: 5, role: "accessory" },
          { clothing_item_id: 6, role: "accessory" },
          { clothing_item_id: 2, role: "layering" },
        ],
      });
    });
    expect(await screen.findByRole("heading", { name: "Saved outfits page" })).toBeInTheDocument();
  });

  it("toggles a single-role piece and removes accessories from the preview", async () => {
    const user = userEvent.setup();
    renderBuilder();

    await screen.findByTitle("Add White Tee");
    await user.click(screen.getByTitle("Add White Tee"));
    expect(screen.getByText("1 piece")).toBeInTheDocument();
    expect(screen.getByTitle("Remove White Tee")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Accessories/ }));
    await user.click(screen.getByTitle("Add Brown Belt"));
    expect(screen.getByText("2 pieces")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove Brown Belt from accessories" }));
    expect(screen.getByText("1 piece")).toBeInTheDocument();
  });

  it("runs the AI compatibility check with the chosen items and renders the verdict", async () => {
    mocked.compatibility.mockResolvedValue({
      score: 8.7,
      verdict: "A clean, balanced combination.",
      colour_analysis: "White and blue are fresh together.",
      style_analysis: "Relaxed and cohesive.",
      improvements: ["Add a belt to finish it."],
    });
    const user = userEvent.setup();
    renderBuilder();

    await screen.findByTitle("Add White Tee");
    await user.click(screen.getByTitle("Add White Tee"));
    await user.click(screen.getByRole("tab", { name: /Bottom wear/ }));
    await user.click(screen.getByTitle("Add Blue Jeans"));

    await user.click(screen.getByRole("button", { name: "Check compatibility with AI" }));

    await waitFor(() => {
      expect(mocked.compatibility).toHaveBeenCalledWith({ item_ids: [1, 3], occasion: null });
    });
    expect(await screen.findByText("A clean, balanced combination.")).toBeInTheDocument();
    expect(screen.getByText("8.7")).toBeInTheDocument();
    expect(screen.getByText("Add a belt to finish it.")).toBeInTheDocument();
    expect(screen.getByText("White and blue are fresh together.")).toBeInTheDocument();
  });

  it("hides the AI check and links to settings when no Gemini key is configured", async () => {
    mocked.getAiStatus.mockResolvedValue({ configured: false, model: "gemini-2.5-flash", provider: "gemini" });
    renderBuilder();

    await screen.findByTitle("Add White Tee");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Check compatibility with AI" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
  });

  it("loads an existing outfit in edit mode and updates it", async () => {
    const existing = makeOutfit(
      42,
      "Old Favourite",
      { occasion: "Office", description: "My notes", tags: ["work"] },
      [
        { item: ITEMS.tee, role: "upper" },
        { item: ITEMS.jeans, role: "bottom" },
        { item: ITEMS.sneakers, role: "footwear" },
      ]
    );
    mocked.getOutfit.mockResolvedValue(existing);
    mocked.updateOutfit.mockResolvedValue({ ...existing, name: "New Favourite" });
    const user = userEvent.setup();
    renderBuilder("/builder/42");

    await waitFor(() => {
      expect(mocked.getOutfit).toHaveBeenCalledWith(42);
    });
    const nameInput = (await screen.findByLabelText(/Outfit name/)) as HTMLInputElement;
    await waitFor(() => expect(nameInput.value).toBe("Old Favourite"));
    expect(screen.getByText("3 pieces")).toBeInTheDocument();
    expect(screen.getByTitle("Remove White Tee")).toBeInTheDocument();

    await user.clear(nameInput);
    await user.type(nameInput, "New Favourite");
    await user.click(screen.getByRole("button", { name: "Update outfit" }));

    await waitFor(() => {
      expect(mocked.updateOutfit).toHaveBeenCalledWith(42, {
        name: "New Favourite",
        description: "My notes",
        occasion: "Office",
        tags: ["work"],
        is_favourite: false,
        items: [
          { clothing_item_id: 1, role: "upper" },
          { clothing_item_id: 3, role: "bottom" },
          { clothing_item_id: 4, role: "footwear" },
        ],
      });
    });
    expect(await screen.findByRole("heading", { name: "Saved outfits page" })).toBeInTheDocument();
  });

  it("shows an error state when the outfit to edit cannot be loaded", async () => {
    mocked.getOutfit.mockRejectedValue(new Error("Outfit not found."));
    renderBuilder("/builder/999");

    expect(await screen.findByText("Outfit not found")).toBeInTheDocument();
    const back = screen.getByRole("link", { name: /Back to saved outfits/ });
    expect(back).toHaveAttribute("href", "/outfits");
  });

  it("clears the selection with the reset control", async () => {
    const user = userEvent.setup();
    renderBuilder();

    await screen.findByTitle("Add White Tee");
    await user.click(screen.getByTitle("Add White Tee"));
    expect(screen.getByText("1 piece")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Clear selection/ }));
    expect(screen.getByText("0 pieces")).toBeInTheDocument();

    const preview = screen.getByText("Your look").closest("aside") as HTMLElement;
    expect(within(preview).queryByTitle("White Tee")).not.toBeInTheDocument();
  });
});
