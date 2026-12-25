import test from "node:test";
import assert from "node:assert/strict";
import { formatSection, plain } from "./liquipedia.js";

// Trimmed from Liquipedia's VCT/2026/Champions page.
const WIKI = `===Format===
* '''Group Stage:''' ''September 24th - October 4th, 2026''
** Four Double-Elimination Format (GSL) Groups
*** All matches are {{Abbr/Bo3}}
** {{Bgcolortext|up|Top 2 teams}} from each group advance to the '''Playoffs'''
*** <span class="mw-customtoggle-GroupStage-Draw">''Click here for details''</span>
<div class="table-responsive">
<div class="toccolours mw-collapsible">
* 16 Teams are divided into 4 pools, e.g. {{Team|LOUD}}
</div>
</div>
* '''Playoffs:''' [[Double-Elimination|Double elimination]] bracket
===Prize Pool===
* not part of the format`;

test("Liquipedia format sections become clean nested bullets", () => {
  assert.equal(plain("{{player|Tonello|flag=br}} and [[Team Liquid|Liquid]] '''win'''"), "Tonello and Liquid win");
  assert.deepEqual(formatSection(WIKI), [
    { depth: 1, text: "Group Stage: September 24th - October 4th, 2026" },
    { depth: 2, text: "Four Double-Elimination Format (GSL) Groups" },
    { depth: 3, text: "All matches are Bo3" },
    { depth: 2, text: "Top 2 teams from each group advance to the Playoffs" },
    { depth: 1, text: "Playoffs: Double elimination bracket" },
  ]);
  assert.deepEqual(formatSection("no format here"), []);
});
