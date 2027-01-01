function limit(value, fallback, max) {
  const number = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max)
    throw new Error("Invalid role-play usage limit.");
  return number;
}

/** The sentence page shares the service, its key and the monthly budget. Its daily number is its own. */
export function readSentenceConfig(env) {
  if (![undefined, "false", "true"].includes(env.LINGOQUEST_SENTENCE_ENABLED))
    throw new Error("Invalid sentence analysis enable setting.");
  const model = env.LINGOQUEST_SENTENCE_MODEL ?? "";
  if (model && !/^[A-Za-z0-9._:/@-]{1,200}$/.test(model))
    throw new Error("Sentence analysis requires a valid model name.");
  return {
    enabled: env.LINGOQUEST_SENTENCE_ENABLED !== "false",
    userDaily: limit(env.LINGOQUEST_SENTENCE_USER_DAILY, 20, 500),
    ...(model ? { model } : {}),
  };
}

/** OpenAI-compatible chat completions; any compatible inference service works. */
export function readRoleplayConfig(env, production) {
  if (![undefined, "false", "true"].includes(env.LINGOQUEST_LLM_ENABLED))
    throw new Error("Invalid role-play enable setting.");
  const enabled = env.LINGOQUEST_LLM_ENABLED === "true";
  const userDailyTurns = limit(env.LINGOQUEST_LLM_USER_DAILY_TURNS, 30, 1000);
  const monthlyTokens = limit(
    env.LINGOQUEST_LLM_MONTHLY_TOKENS,
    2_000_000,
    1_000_000_000,
  );
  if (![undefined, "false", "true"].includes(env.LINGOQUEST_LLM_JSON_MODE))
    throw new Error("Invalid role-play JSON mode setting.");
  const jsonMode = env.LINGOQUEST_LLM_JSON_MODE !== "false";
  // Reasoning ("thinking") models spend the small reply budget on hidden reasoning and return
  // an empty answer. "off" sends DeepSeek's switch to turn it off; "default" sends nothing,
  // for providers that reject the field. Unset: off for api.deepseek.com, default elsewhere.
  if (![undefined, "off", "default"].includes(env.LINGOQUEST_LLM_THINKING))
    throw new Error("LINGOQUEST_LLM_THINKING must be off or default.");
  if (!enabled) return { enabled, userDailyTurns, monthlyTokens, jsonMode };
  let url;
  try {
    url = new URL(env.LINGOQUEST_LLM_BASE_URL ?? "");
  } catch {
    throw new Error("LINGOQUEST_LLM_BASE_URL must be an absolute URL.");
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !["https:", "http:"].includes(url.protocol) ||
    (production && url.protocol !== "https:")
  )
    throw new Error(
      "Role-play base URL must be a plain HTTP(S) URL; production requires HTTPS.",
    );
  const apiKey = env.LINGOQUEST_LLM_API_KEY ?? "";
  const model = env.LINGOQUEST_LLM_MODEL ?? "";
  if (!/^[\x21-\x7e]{8,512}$/.test(apiKey))
    throw new Error("Role-play requires a server-side API key.");
  if (!/^[A-Za-z0-9._:/@-]{1,200}$/.test(model))
    throw new Error("Role-play requires a valid model name.");
  const thinkingOff =
    env.LINGOQUEST_LLM_THINKING === "off" ||
    (env.LINGOQUEST_LLM_THINKING === undefined &&
      url.hostname === "api.deepseek.com");
  return {
    enabled,
    thinkingOff,
    baseUrl: url.href.replace(/\/+$/, ""),
    apiKey,
    model,
    jsonMode,
    userDailyTurns,
    monthlyTokens,
  };
}
