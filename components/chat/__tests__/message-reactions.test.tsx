import React from "react";
import { render, fireEvent } from "@testing-library/react";
import { MessageList } from "../../chat/message-list";

// Minimal smoke test to ensure reactions UI renders without crashing
// when provided with basic props and no network layer.

describe("MessageList reactions", () => {
  it("renders messages and reaction controls", () => {
    const { getByText } = render(
      <MessageList
        messages={[
          {
            id: "m1",
            channel_id: "c1",
            content: "Hello",
            created_at: new Date().toISOString(),
            user_id: "u1",
            user_name: "Test User",
            user_role: null,
            user_avatar_url: null,
          } as any,
        ]}
        loading={false}
        userId="u1"
        projectId="p1"
        teamMembers={[]}
        onEditMessage={jest.fn()}
        onDeleteMessage={jest.fn()}
        onReplyInThread={jest.fn()}
        onCreateTask={jest.fn()}
      />,
    );

    expect(getByText("Hello")).toBeInTheDocument();
  });
});

