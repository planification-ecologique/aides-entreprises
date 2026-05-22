import { parseCSV } from "./src/lib/data.js";
import { findDuplicates } from "./src/lib/duplicates.js";
import { readFileSync } from "node:fs";
const aides = parseCSV(readFileSync("../output/dispositifs-aide-professionnels.csv","utf-8"));
for (const th of [0.6,0.85]) {
  const t=Date.now();
  const g = findDuplicates(aides, th);
  const sizes = g.map(x=>x.members.length);
  console.log(`@${th}: ${g.length} groups, max size ${Math.max(...sizes)}, total members ${sizes.reduce((a,b)=>a+b,0)}, in ${Date.now()-t}ms`);
  console.log("  largest 3 groups:");
  for (const grp of [...g].sort((a,b)=>b.members.length-a.members.length).slice(0,3))
    console.log(`    n=${grp.members.length} score=${grp.score.toFixed(2)} sameTitle=${grp.sameTitle} :: ${grp.members.slice(0,4).map(m=>m.titre.slice(0,35)).join(" | ")}`);
}
