import { RULES } from "./rules.mjs";
import { chooseVariantMove } from "./bot.mjs";
self.onmessage = event => {
  const { state, difficulty, request } = event.data;
  try {
    const result = chooseVariantMove(state, RULES[state.mode], difficulty);
    self.postMessage({ request, ...result });
  } catch (error) {
    self.postMessage({ request, error: String(error) });
  }
};
