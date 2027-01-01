import type { ReaderPassage } from "./types";

/** A number from a text, always the same one. */
function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1)
    value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  // The last characters alone decide the lowest bits until they are mixed in.
  value = Math.imul(value ^ (value >>> 15), 2246822507);
  return (value ^ (value >>> 13)) >>> 0;
}

/**
 * The order in which the options of a question are shown. Records keep the place an option has
 * in the text, so only the page changes. `round` is how often the question has been answered:
 * leaving and coming back keeps the order, and answering it again moves the right option.
 */
export function optionOrder(
  passage: Pick<ReaderPassage, "id" | "questions">,
  index: number,
  round = 0,
): number[] {
  const { options, answer } = passage.questions[index];
  const size = options.length;
  const key = `lq:${passage.id}:${index}`;
  let place = hash(key) % size;
  const turns = Math.min(Math.max(round, 0), 99);
  for (let i = 1; i <= turns; i += 1)
    place = (place + 1 + (hash(`${key}:${i}`) % (size - 1))) % size;
  const rest = options
    .map((_, option) => option)
    .filter((option) => option !== answer)
    .sort(
      (a, b) =>
        hash(`${key}:${turns}:${a}`) - hash(`${key}:${turns}:${b}`) || a - b,
    );
  return [...rest.slice(0, place), answer, ...rest.slice(place)];
}
