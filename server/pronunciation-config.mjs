function limit(value, fallback, max) {
  const number = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max)
    throw new Error("Invalid pronunciation usage limit.");
  return number;
}

export function readPronunciationConfig(env) {
  if (
    ![undefined, "false", "true"].includes(env.LINGOQUEST_PRONUNCIATION_ENABLED)
  )
    throw new Error("Invalid pronunciation enable setting.");
  const enabled = env.LINGOQUEST_PRONUNCIATION_ENABLED === "true";
  const provider = env.LINGOQUEST_PRONUNCIATION_PROVIDER ?? "azure";
  if (!["azure", "local"].includes(provider))
    throw new Error("Invalid pronunciation provider.");
  const monthlySeconds = limit(
    env.LINGOQUEST_PRONUNCIATION_MONTHLY_SECONDS,
    14400,
    14400,
  );
  const userDailyRequests = limit(
    env.LINGOQUEST_PRONUNCIATION_USER_DAILY_REQUESTS,
    60,
    60,
  );
  if (!enabled || provider === "local")
    return { enabled, provider, monthlySeconds, userDailyRequests };
  const resourceName = env.LINGOQUEST_SPEECH_RESOURCE_NAME ?? "";
  const key = env.LINGOQUEST_SPEECH_KEY ?? "";
  if (
    env.LINGOQUEST_SPEECH_F0_CONFIRMED !== "true" ||
    !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(resourceName) ||
    !/^[A-Za-z0-9_-]{20,256}$/.test(key)
  )
    throw new Error(
      "Pronunciation requires a verified F0 resource and complete server credentials.",
    );
  return {
    enabled,
    provider,
    resourceName,
    key,
    monthlySeconds,
    userDailyRequests,
  };
}
