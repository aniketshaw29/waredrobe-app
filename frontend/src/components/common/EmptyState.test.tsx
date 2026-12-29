import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Shirt } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

import { EmptyState } from "@/components/common/EmptyState";

describe("EmptyState", () => {
  it("renders title, description and action", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <EmptyState
        icon={Shirt}
        title="Your wardrobe is waiting"
        description="Add your first piece."
        action={<button onClick={onClick}>Add clothing</button>}
      />
    );

    expect(screen.getByRole("heading", { name: "Your wardrobe is waiting" })).toBeInTheDocument();
    expect(screen.getByText("Add your first piece.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add clothing" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders without description or action", () => {
    render(<EmptyState icon={Shirt} title="Nothing here" />);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
