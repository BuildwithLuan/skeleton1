import { makeFinding } from "../model/index.js";
import { traversalOrder, blockIds } from "./graph.js";
import { factsUsedBy } from "./facts.js";

/** L3: every fact used in an expression / conflict check is declared by an Ask_Fact. */
export function checkL3(flow) {
  const declared = blockIds(flow).filter((id) => flow.blocks[id].type === "Ask_Fact").map((id) => flow.blocks[id].id);
  const out = [];
  for (const id of traversalOrder(flow).order) {
    for (const f of factsUsedBy(flow.blocks[id])) {
      if (!declared.includes(f)) {
        out.push(makeFinding("L3", id, `Block "${id}" uses fact "${f}" but no Ask fact block declares it.`,
          `Add an Ask fact block with id "${f}" before "${id}", or correct the fact id.`));
      }
    }
  }
  return out;
}
