// SVG connector overlay drawn inside the Blockly block canvas, so lines pan and
// zoom with the blocks. Colours: yes green, no red, unknown grey dashed + ghost.
import { BLOCK_SPECS, BLOCKLY_TO_FLOW, EXIT_KIND, GHOST, exitFieldName } from "../blocks/specs.js";
import { flowBlocks, idOf } from "../blocks/definitions.js";
import { edgeKey } from "./edges.js";

const NS = "http://www.w3.org/2000/svg";
const mk = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

/** y offset of an exit row inside its block (falls back to the block's middle). */
function rowY(block, exit) {
  const root = block.getField(exitFieldName(exit))?.getSvgRoot?.();
  const m = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)/.exec(root?.getAttribute("transform") ?? "");
  return m ? Number(m[2]) + 10 : block.getHeightWidth().height / 2;
}

export function createOverlay(ws) {
  const layer = mk("g", { class: "branch-connectors", "pointer-events": "none" });
  const canvas = ws.getCanvas();
  canvas.insertBefore(layer, canvas.firstChild);
  let taken = new Set();
  let frame = 0;

  function draw() {
    frame = 0;
    layer.replaceChildren();
    const blocks = flowBlocks(ws);
    const byId = new Map(blocks.map((b) => [idOf(b), b]));
    for (const src of blocks) {
      const type = BLOCKLY_TO_FLOW[src.type];
      for (const exit of BLOCK_SPECS[type].exits) {
        const target = byId.get(src.getFieldValue(exitFieldName(exit)));
        if (!target || target === src) continue;
        const kind = EXIT_KIND[exit];
        const s = src.getRelativeToSurfaceXY();
        const t = target.getRelativeToSurfaceXY();
        const sx = s.x + src.getHeightWidth().width, sy = s.y + rowY(src, exit);
        const tx = t.x + target.getHeightWidth().width / 2, ty = t.y;
        const dx = 60, dy = Math.max(40, Math.abs(ty - sy) / 2);
        const hit = taken.has(edgeKey(idOf(src), exit));
        const g = mk("g", { class: `conn conn-${kind}${hit ? " conn-hit" : ""}`, "data-from": idOf(src), "data-exit": exit, "data-to": idOf(target) });
        g.append(mk("path", { d: `M${sx},${sy} C${sx + dx},${sy} ${tx},${ty - dy} ${tx},${ty}`, fill: "none" }));
        g.append(mk("circle", { cx: tx, cy: ty, r: hit ? 7 : 5 }));
        if (kind === "unknown") {
          const label = mk("text", { x: (sx + tx) / 2, y: (sy + ty) / 2 - 4, "text-anchor": "middle", class: "conn-ghost" });
          label.textContent = GHOST;
          g.append(label);
        }
        layer.append(g);
      }
    }
  }

  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
  ws.addChangeListener(redraw);
  return {
    redraw,
    drawNow: () => { if (frame) cancelAnimationFrame(frame); draw(); },
    /** @param {Iterable<string>} keys edge keys from takenEdgeKeys */
    setTaken(keys) { taken = new Set(keys); this.drawNow(); },
  };
}
