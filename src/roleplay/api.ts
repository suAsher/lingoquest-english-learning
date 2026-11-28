import type { ApiCall } from "../account/api";
import { normalizeCards, parseRoleplaySession } from "./model";
import type {
  CardDeck,
  RoleplayCapabilities,
  RoleplayScenarioId,
  RoleplaySession,
  RoleplaySource,
  RoleplaySummary,
} from "./types";

/** Thin typed wrapper; every server response is re-validated before use. */
export function createRoleplayApi(api: ApiCall) {
  const session = async (promise: Promise<unknown>) =>
    parseRoleplaySession(await promise);
  return {
    capabilities: (): Promise<RoleplayCapabilities> =>
      api("/api/me/roleplay/capabilities"),
    list: async (): Promise<RoleplaySummary[]> =>
      (await api("/api/me/roleplay/sessions")).items,
    get: (id: string): Promise<RoleplaySession> =>
      session(api(`/api/me/roleplay/sessions/${encodeURIComponent(id)}`)),
    create: (
      requestId: string,
      scenarioId: RoleplayScenarioId,
      consentVersion: string,
    ): Promise<RoleplaySession> =>
      session(
        api("/api/me/roleplay/sessions", {
          method: "POST",
          body: { requestId, scenarioId, consentVersion },
        }),
      ),
    turn: (
      id: string,
      input: {
        requestId: string;
        expectedRevision: number;
        text: string;
        source: RoleplaySource;
      },
      signal?: AbortSignal,
    ): Promise<RoleplaySession> =>
      session(
        api(`/api/me/roleplay/sessions/${encodeURIComponent(id)}/turns`, {
          method: "POST",
          body: input,
          signal,
        }),
      ),
    finish: (
      id: string,
      input: { requestId: string; expectedRevision: number },
    ): Promise<RoleplaySession> =>
      session(
        api(`/api/me/roleplay/sessions/${encodeURIComponent(id)}/finish`, {
          method: "POST",
          body: input,
        }),
      ),
    remove: async (id: string): Promise<void> => {
      await api(`/api/me/roleplay/sessions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    },
    cards: async (): Promise<CardDeck> => {
      const deck = await api("/api/me/roleplay/cards");
      return { cards: normalizeCards(deck.cards), revision: deck.revision };
    },
    saveCards: async (deck: CardDeck): Promise<CardDeck> => {
      const saved = await api("/api/me/roleplay/cards", {
        method: "PUT",
        body: { expectedRevision: deck.revision, cards: deck.cards },
      });
      return { cards: normalizeCards(saved.cards), revision: saved.revision };
    },
  };
}

export type RoleplayApi = ReturnType<typeof createRoleplayApi>;
