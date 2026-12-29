import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StylistPage } from "@/pages/StylistPage";
import {
  AI_CONFIGURED,
  ITEMS,
  makeOutfit,
  makeRecommendedOutfit,
  makeSettings,
} from "@/test/fixtures";
import type { RecommendationResponse, WeatherContext } from "@/types";

vi.mock("@/services/api", () => ({
  api: {
    getAiStatus: vi.fn(),
    getSettings: vi.fn(),
    getWeather: vi.fn(),
    getRecommendationHistory: vi.fn(),
    generateRecommendations: vi.fn(),
    createOutfit: vi.fn(),
  },
  exportUrls: {},
  ApiError: class ApiError extends Error {},
}));

import { api } from "@/services/api";

const mocked = vi.mocked(api);

const weather: WeatherContext = {
  source: "auto",
  location: "Bengaluru",
  temperature_c: 28,
  feels_like_c: 30,
  humidity: 55,
  wind_kph: 9,
  precipitation_mm: 0,
  condition: "Clear sky",
  summary: "Clear skies, 28°C",
  is_rainy: false,
};

const recommendation: RecommendationResponse = {
  history_id: 7,
  occasion: "Office",
  location: "Bengaluru",
  weather,
  outfits: [makeRecommendedOutfit()],
  rejected_count: 0,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <StylistPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.getAiStatus.mockResolvedValue(AI_CONFIGURED);
  mocked.getSettings.mockResolvedValue(makeSettings());
  mocked.getWeather.mockResolvedValue({ available: true, weather });
  mocked.getRecommendationHistory.mockResolvedValue([]);
});

describe("StylistPage", () => {
  it("shows the no-key banner and disables generating when Gemini is not configured", async () => {
    mocked.getAiStatus.mockResolvedValue({ configured: false, model: "gemini-2.5-flash", provider: "gemini" });
    renderPage();

    expect(
      await screen.findByText(/The AI stylist needs a Google Gemini API key/)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open settings/ })).toHaveAttribute("href", "/settings");
    expect(screen.getByRole("button", { name: "Style my outfits" })).toBeDisabled();
  });

  it("prefills the default location from settings", async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByLabelText(/Location/)).toHaveValue("Bengaluru");
    });
  });

  it("submits the brief, renders recommended looks and saves one as an outfit", async () => {
    mocked.generateRecommendations.mockResolvedValue(recommendation);
    mocked.createOutfit.mockResolvedValue(makeOutfit(1, "Smart Lunch", { source: "ai" }));
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByLabelText(/Location/)).toHaveValue("Bengaluru");
    });

    const form = screen.getByRole("button", { name: "Style my outfits" }).closest("form") as HTMLElement;
    await user.click(within(form).getByRole("radio", { name: "5 looks" }));
    await user.type(within(form).getByLabelText(/Additional instructions/), "Keep it relaxed");

    await user.click(screen.getByRole("button", { name: "Style my outfits" }));

    await waitFor(() => {
      expect(mocked.generateRecommendations).toHaveBeenCalledWith({
        occasion: "Casual outing",
        custom_occasion: null,
        location: "Bengaluru",
        weather_mode: "auto",
        manual_weather: null,
        group_type: "Friends",
        custom_group: null,
        dress_preference: "Smart casual",
        additional_instructions: "Keep it relaxed",
        count: 5,
        exclude_outfit_names: undefined,
      });
    });

    // One look returned and the card shows its explanation
    expect(await screen.findByText("1 look from your wardrobe")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Smart Lunch" })).toBeInTheDocument();
    expect(screen.getByText("Clean basics with a sharp jacket.")).toBeInTheDocument();

    // Save the recommendation as a real outfit
    await user.click(screen.getByRole("button", { name: "Save this outfit" }));
    await waitFor(() => {
      expect(mocked.createOutfit).toHaveBeenCalledWith({
        name: "Smart Lunch",
        description:
          "Clean basics with a sharp jacket.\n\nNavy and blue with a crisp white finish.",
        occasion: "Office",
        tags: ["Office", "AI styled"],
        source: "ai",
        is_favourite: false,
        items: [
          { clothing_item_id: ITEMS.blazer.id, role: "upper" },
          { clothing_item_id: ITEMS.jeans.id, role: "bottom" },
          { clothing_item_id: ITEMS.sneakers.id, role: "footwear" },
          { clothing_item_id: ITEMS.belt.id, role: "accessory" },
        ],
      });
    });
    expect(await screen.findByRole("button", { name: "Saved to outfits" })).toBeDisabled();
  });

  it("requests fresh looks excluding the current outfit names", async () => {
    mocked.generateRecommendations
      .mockResolvedValueOnce(recommendation)
      .mockResolvedValueOnce({ ...recommendation, history_id: 8, outfits: [makeRecommendedOutfit({ name: "Second Look" })] });
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Style my outfits" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Style my outfits" }));
    await screen.findByRole("button", { name: "Generate fresh looks" });

    await user.click(screen.getByRole("button", { name: "Generate fresh looks" }));
    await waitFor(() => {
      expect(mocked.generateRecommendations).toHaveBeenLastCalledWith(
        expect.objectContaining({ exclude_outfit_names: ["Smart Lunch"] })
      );
    });
    expect(await screen.findByRole("heading", { name: "Second Look" })).toBeInTheDocument();
  });

  it("surfaces generation errors with a retry", async () => {
    mocked.generateRecommendations
      .mockRejectedValueOnce(new Error("Gemini is taking a short break."))
      .mockResolvedValueOnce(recommendation);
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Style my outfits" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Style my outfits" }));

    const errorPanel = (await screen.findByText("The stylist couldn't finish that")).closest(".surface") as HTMLElement;
    expect(within(errorPanel).getByText("Gemini is taking a short break.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("1 look from your wardrobe")).toBeInTheDocument();
  });

  it("loads recent sessions and opens a stored recommendation", async () => {
    mocked.getRecommendationHistory.mockResolvedValue([
      {
        id: 12,
        occasion: "Wedding",
        location: "Jaipur",
        weather_context: weather,
        group_type: "Family",
        user_preferences: "Smart casual",
        recommendation_json: { outfits: [makeRecommendedOutfit({ name: "Past Look" })] },
        created_at: "2026-01-05T10:00:00Z",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    const historyButton = await screen.findByRole("button", { name: /Wedding/ });
    await user.click(historyButton);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Past Look" })).toBeInTheDocument();
  });
});
