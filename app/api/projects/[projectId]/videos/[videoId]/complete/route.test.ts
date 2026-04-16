import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { NextRequest } from "next/server";

import { POST } from "./route";

type MockResult = { data?: unknown; error?: unknown };
type MockBuilder = {
  select: () => MockBuilder;
  update: () => MockBuilder;
  insert: (payload: Record<string, unknown>) => MockBuilder;
  eq: () => MockBuilder;
  in: () => MockBuilder;
  single: () => Promise<MockResult>;
  maybeSingle: () => Promise<MockResult>;
  then: (
    resolve: (value: MockResult) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
};

const insertedPayoutRows: Array<Record<string, unknown>> = [];

function createMockBuilder(table: string) {
  let op: "select" | "update" | "insert" = "select";
  let lastInsertPayload: Record<string, unknown> | null = null;

  const resolveAwaitResult = (): MockResult => {
    if (table === "videos" && op === "update") {
      return { error: null };
    }
    if (table === "users" && op === "select") {
      return {
        data: [
          { id: "u-1", email: "u1@test.dev", full_name: "User One" },
          { id: "u-2", email: "u2@test.dev", full_name: "User Two" },
        ],
        error: null,
      };
    }
    if (table === "member_payout_configs" && op === "select") {
      return { data: [], error: null };
    }
    return { data: [], error: null };
  };

  const builder: MockBuilder = {
    select: () => {
      op = "select";
      return builder;
    },
    update: () => {
      op = "update";
      return builder;
    },
    insert: (payload: Record<string, unknown>) => {
      op = "insert";
      lastInsertPayload = payload;
      if (table === "payout_lines") {
        insertedPayoutRows.push(payload);
      }
      return builder;
    },
    eq: () => builder,
    in: () => builder,
    single: async () => {
      if (table === "projects") {
        return { data: { user_id: "owner-1" }, error: null };
      }
      if (table === "videos" && op === "select") {
        return { data: { id: "video-1", title: "Test Video" }, error: null };
      }
      if (table === "payout_lines" && op === "insert") {
        return {
          data: {
            id: "pl-1",
            amount: Number(lastInsertPayload?.amount ?? 0),
            status: "pending_approval",
            freelancer_user_id: lastInsertPayload?.freelancer_user_id ?? null,
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
    maybeSingle: async () => {
      if (table === "project_members") {
        return { data: { id: "member-1" }, error: null };
      }
      return { data: null, error: null };
    },
    then: (resolve: (value: MockResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(resolveAwaitResult()).then(resolve, reject),
  };

  return builder;
}

const createClientMock = jest.fn(async () => ({
  auth: {
    getUser: jest.fn(async () => ({ data: { user: { id: "owner-1" } }, error: null })),
  },
  from: (table: string) => createMockBuilder(table),
}));

const createServiceClientMock = jest.fn(() => ({
  from: (table: string) => createMockBuilder(table),
}));

jest.mock("@/lib/supabase/server", () => ({
  createClient: () => createClientMock(),
  createServiceClient: () => createServiceClientMock(),
}));

describe("complete video route", () => {
  beforeEach(() => {
    insertedPayoutRows.length = 0;
    createClientMock.mockClear();
    createServiceClientMock.mockClear();
  });

  it("persists contributors[].amount when default rates are missing", async () => {
    const req = new NextRequest("http://localhost/api/projects/p-1/videos/v-1/complete", {
      method: "POST",
      body: JSON.stringify({
        contributors: [
          { user_id: "u-1", amount: 40 },
          { user_id: "u-2", amount: 50 },
        ],
      }),
    });

    const res = await POST(req, {
      params: Promise.resolve({ projectId: "p-1", videoId: "v-1" }),
    });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.payout_lines).toHaveLength(2);
    expect(insertedPayoutRows.map((row) => row.amount)).toEqual([40, 50]);
  });
});
