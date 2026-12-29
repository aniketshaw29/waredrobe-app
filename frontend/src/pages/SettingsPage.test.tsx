import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsPage } from "@/pages/SettingsPage";
import { makeSettings } from "@/test/fixtures";

vi.mock("@/services/api", () => ({
  api: {
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
  },
  exportUrls: {
    backup: () => "/api/export/backup",
    wardrobeJson: () => "/api/export/wardrobe?format=json",
    wardrobeCsv: () => "/api/export/wardrobe?format=csv",
  },
  ApiError: class ApiError extends Error {},
}));

import { api } from "@/services/api";

const mocked = vi.mocked(api);

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.getSettings.mockResolvedValue(makeSettings());
});

describe("SettingsPage", () => {
  it("renders loaded settings, app info and export links", async () => {
    renderPage();

    expect(await screen.findByLabelText(/Default location/)).toHaveValue("Bengaluru");
    expect(screen.getByText("Not configured")).toBeInTheDocument();
    expect(screen.getByText("Vestiaire 1.0.0")).toBeInTheDocument();
    expect(screen.getByText("/data/wardrobe.db")).toBeInTheDocument();
    expect(screen.getByText("/data/uploads")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Download database backup/ })).toHaveAttribute(
      "href",
      "/api/export/backup"
    );
    expect(screen.getByRole("link", { name: /Export wardrobe as JSON/ })).toHaveAttribute(
      "href",
      "/api/export/wardrobe?format=json"
    );
    expect(screen.getByRole("link", { name: /Export wardrobe as CSV/ })).toHaveAttribute(
      "href",
      "/api/export/wardrobe?format=csv"
    );
  });

  it("shows a masked configured key without exposing the secret and can remove it", async () => {
    const configured = makeSettings({
      gemini_api_key_configured: true,
      gemini_api_key_masked: "••••••••9876",
      gemini_key_source: "settings",
    });
    mocked.getSettings.mockResolvedValue(configured);
    mocked.updateSettings.mockResolvedValue(
      makeSettings({ gemini_api_key_configured: false, gemini_api_key_masked: null, gemini_key_source: "none" })
    );
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("••••••••9876")).toBeInTheDocument();
    expect(screen.getByText("Stored in Vestiaire settings")).toBeInTheDocument();
    expect(screen.getByText("Configured")).toBeInTheDocument();
    // The key input is empty and never prefilled with the stored secret
    expect(screen.getByLabelText(/Replace API key/)).toHaveValue("");

    await user.click(screen.getByRole("button", { name: "Remove key" }));
    expect(mocked.updateSettings).toHaveBeenCalledWith({ clear_gemini_api_key: true });
    await waitFor(() => {
      expect(screen.getByText("Not configured")).toBeInTheDocument();
    });
  });

  it("shows key source for environment keys and does not offer removal", async () => {
    mocked.getSettings.mockResolvedValue(
      makeSettings({
        gemini_api_key_configured: true,
        gemini_api_key_masked: "••••••••1234",
        gemini_key_source: "env",
      })
    );
    renderPage();

    expect(await screen.findByText("••••••••1234")).toBeInTheDocument();
    expect(screen.getByText("From GEMINI_API_KEY environment variable")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove key" })).not.toBeInTheDocument();
  });

  it("sends only changed fields plus a new API key and enables save only when dirty", async () => {
    const updated = makeSettings({
      default_location: "Pune",
      temperature_unit: "fahrenheit",
      gemini_api_key_configured: true,
      gemini_api_key_masked: "••••••••WXYZ",
      gemini_key_source: "settings",
    });
    mocked.updateSettings.mockResolvedValue(updated);
    const user = userEvent.setup();
    renderPage();

    await screen.findByLabelText(/Default location/);
    const saveButtons = () => screen.getAllByRole("button", { name: "Save changes" });
    expect(saveButtons().every((button) => button.hasAttribute("disabled"))).toBe(true);

    const location = screen.getByLabelText(/Default location/);
    await user.clear(location);
    await user.type(location, "  Pune ");
    await user.click(screen.getByLabelText(/Temperature unit/));
    await user.click(await screen.findByRole("option", { name: "Fahrenheit (°F)" }));
    await user.type(screen.getByLabelText(/Gemini API key/), "AIzaNEWKEYWXYZ");

    expect(saveButtons().every((button) => !button.hasAttribute("disabled"))).toBe(true);
    await user.click(saveButtons()[0]);

    await waitFor(() => {
      expect(mocked.updateSettings).toHaveBeenCalledWith({
        default_location: "Pune",
        temperature_unit: "fahrenheit",
        gemini_api_key: "AIzaNEWKEYWXYZ",
      });
    });
    // After saving, the typed key is cleared from the field and the new mask is shown
    await waitFor(() => {
      expect(screen.getByLabelText(/Replace API key/)).toHaveValue("");
    });
    expect(await screen.findByText("••••••••WXYZ")).toBeInTheDocument();
  });

  it("validates upload limits before calling the API", async () => {
    const user = userEvent.setup();
    renderPage();

    const maxUpload = await screen.findByLabelText(/Maximum upload size/);
    await user.clear(maxUpload);
    await user.type(maxUpload, "99");
    await user.click(screen.getAllByRole("button", { name: "Save changes" })[0]);

    expect(await screen.findByText(/whole number between 1 and 50 MB/)).toBeInTheDocument();
    expect(mocked.updateSettings).not.toHaveBeenCalled();
  });

  it("resets dirty edits back to the saved values", async () => {
    const user = userEvent.setup();
    renderPage();

    const location = await screen.findByLabelText(/Default location/);
    await user.clear(location);
    await user.type(location, "Delhi");
    expect(screen.getByText("You have unsaved changes.")).toBeInTheDocument();

    const resetButtons = screen.getAllByRole("button", { name: "Reset" });
    await user.click(resetButtons[0]);
    expect(location).toHaveValue("Bengaluru");
    expect(screen.queryByText("You have unsaved changes.")).not.toBeInTheDocument();
  });

  it("shows an error state and retries when loading fails", async () => {
    mocked.getSettings.mockRejectedValueOnce(new Error("Settings unavailable")).mockResolvedValueOnce(makeSettings());
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("We couldn't load settings")).toBeInTheDocument();
    expect(screen.getByText("Settings unavailable")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText(/Default location/)).toHaveValue("Bengaluru");
  });

  it("shows the configured Gemini model in the model selector", async () => {
    renderPage();
    const modelTrigger = await screen.findByLabelText(/Gemini model/);
    expect(modelTrigger).toHaveTextContent("gemini-2.5-flash");
    expect(within(modelTrigger).getByText("gemini-2.5-flash")).toBeInTheDocument();
  });
});
