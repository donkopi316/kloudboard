import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { VideoCompletionModal } from "../video-completion-modal";

jest.mock("@/lib/api-client", () => ({
  apiFetch: jest.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ payout_lines: [] }),
    })
  ),
}));

describe("VideoCompletionModal", () => {
  it("calls onComplete after successful completion", async () => {
    const onComplete = jest.fn();

    render(
      <VideoCompletionModal
        open
        onOpenChange={() => {}}
        projectId="proj1"
        videoId="vid1"
        videoTitle="Test video"
        currentAssignees={[]}
        onComplete={onComplete}
      />
    );

    const completeButton = await screen.findByRole("button", {
      name: /complete/i,
    });
    fireEvent.click(completeButton);

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });
  });
});
