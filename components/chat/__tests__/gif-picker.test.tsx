import React from "react";
import { render, screen } from "@testing-library/react";
import { GifPicker } from "../gif-picker";

jest.mock("@/lib/api-client", () => ({
  apiFetch: jest.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ gifs: [] }),
    } as any),
  ),
}));

describe("GifPicker", () => {
  it("renders without crashing and shows empty state", async () => {
    render(
      <GifPicker
        projectId="project-1"
        onSelect={jest.fn()}
      />,
    );

    expect(
      await screen.findByText(/No GIFs found/i),
    ).toBeInTheDocument();
  });
});

