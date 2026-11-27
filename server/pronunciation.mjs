import { HttpError } from "./errors.mjs";
import { createPronunciationStore } from "./pronunciation-store.mjs";
import { validatePronunciationRequest } from "./pronunciation-validation.mjs";
import { assessAzure } from "./pronunciation-provider.mjs";
import { assessLocal } from "./pronunciation-local-provider.mjs";

export function initializePronunciation(app, ctx) {
  const store = createPronunciationStore(ctx);
  app.get("/api/me/pronunciation/capabilities", (req) => {
    const user = ctx.auth.requireUser(req);
    return { success: true, data: store.capabilities(user.id) };
  });
  app.post(
    "/api/me/pronunciation/assess",
    { bodyLimit: 1400000 },
    async (req, reply) => {
      const user = ctx.auth.requireUser(req);
      if (!ctx.config.pronunciation?.enabled)
        throw new HttpError(
          503,
          "PRONUNCIATION_NOT_CONFIGURED",
          "发音评测尚未开通，目前可继续听示范和录音回听。",
        );
      const provider = ctx.config.pronunciation.provider ?? "azure";
      const input = validatePronunciationRequest(req.body, provider);
      const lease = store.reserve(user.id, input);
      const controller = new AbortController();
      const abort = () => controller.abort();
      const close = () => {
        if (!reply.raw.writableFinished) abort();
      };
      req.raw.once("aborted", abort);
      reply.raw.once("close", close);
      try {
        const assess = provider === "local" ? assessLocal : assessAzure;
        const result = await assess(ctx.config.pronunciation, input, {
          fetchImpl: ctx.pronunciationFetch,
          signal: controller.signal,
        });
        return { success: true, data: result };
      } finally {
        req.raw.removeListener("aborted", abort);
        reply.raw.removeListener("close", close);
        store.release(lease);
      }
    },
  );
}
