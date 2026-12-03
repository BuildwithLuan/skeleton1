import { run } from "../../core/engine/index.js";

/** Run a flow on the given facts for one app pack. @returns {{flow:object, result:object}} */
export const startCase = (flow, pack, facts = {}, inputRevision = 0) => ({ flow, result: run(flow, facts, { ...pack, inputRevision }) });
