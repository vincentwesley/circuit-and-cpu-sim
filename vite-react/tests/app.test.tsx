import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../src/App";
import { cn } from "../src/lib/utils";

describe("App", () => {
  it("counts and toggles the theme", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Add one" }));
    expect(document.querySelector("#count")?.textContent).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Light theme" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});

describe("cn", () => {
  it("merges conflicting Tailwind classes", () => {
    expect(cn("p-2", undefined, "p-4")).toBe("p-4");
  });
});
