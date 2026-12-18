import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { parse } from "csv-parse/sync";
import { projectSchemaFactProperties } from "../../shared/project-schema-facts.mjs";
import { projectBuyerGuide } from "../../shared/project-buyer-guide.mjs";

const slugs = ["mr-c", "olara", "south-flagler-house", "ritz-carlton-wpb", "maison-dor", "shorecrest", "banyan-tree", "edgeworth", "mandarin-oriental"];
const readJson = async path => JSON.parse(await fs.readFile(path, "utf8"));
const model = (await readJson("src/generated/projectModelPublic.json")).projects;
const overrides = (await readJson("content/overrides/project-fact-overrides.json")).projects;
const copies = await readJson("content/project-copy-package.json");
const safeProjects = (await readJson("src/generated/projectSchemaSafe.json")).projects;
const rows = parse(await fs.readFile("content/wpb_new_construction_building_database_cleaned.csv", "utf8"), { columns: true });
const privateReference = /referenceFacts|dated-reference|Sep 21 reference|year unspecified|supplied reference|Brooke supplied a table|\$175M presold|85%\+ sold|16 of 27 floors|\$200M loan/i;

test("November 12 agenda context and scoped headline facts preserve schema holds", async () => {
  const flagler = copies.find(p => p.slug === "2085-north-flagler");
  const arkona = copies.find(p => p.slug === "201-arkona-court");
  assert.match(flagler.overview, /historical reported concept, not confirmed inventory/);
  assert.match(flagler.overview, /November 12, 2026 PPRC agenda.*SP-26070093.*two proposed 30-story towers with 218 multifamily units and ground-floor commercial/);
  assert.match(flagler.overview, /does not establish an approval, permit, construction or sales launch/);
  assert.match(flagler.overview, /Currie Park Towers identity remains retired and merged/);
  assert.equal(flagler.quickFacts.find(f => f.label === "Residences").value, "218 proposed in Nov 12, 2026 PPRC request; final program unconfirmed");
  assert.equal(flagler.quickFacts.find(f => f.label === "Floors").value, "30 stories per proposed tower (Nov 12, 2026 PPRC request)");
  assert.match(arkona.overview, /November 12, 2026 PPRC agenda.*PD-26070124.*rezoning request.*16 multifamily dwelling units and a 2,310-square-foot restaurant/);
  assert.match(arkona.overview, /November agenda states no height and does not reaffirm.*historical June 25 agenda/);
  assert.match(arkona.overview, /does not identify a restaurant floor/);
  assert.match(arkona.overview, /not an approval, permit, construction or sales launch/);
  assert.match(arkona.overview, /212-26.*212-16.*unresolved/);
  for (const copy of [flagler, arkona]) {
    assert.equal(copy.overview, copy.showcase.intro);
    const project = model.find(p => p.publicSlug === copy.slug);
    assert.equal(project.status, "Announced / Planning");
    assert.equal(project.price, "Not publicly released");
    const safe = safeProjects.find(p => p.identity.slug === copy.slug).safeFields;
    for (const field of ["status", "delivery", "residenceCount"]) assert.equal(safe[field], undefined);
    const html = await fs.readFile(`dist/projects/${copy.slug}/index.html`, "utf8");
    assert.match(html, /November 12, 2026 PPRC agenda/);
    const entity = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []).find(n => n["@id"]?.endsWith("#project"));
    assert.doesNotMatch(JSON.stringify(entity), /218|2310|2,310|SP-26070093|PD-26070124|"(?:numberOfAccommodationUnits|offers|availability|completionDate)"|Development status|Delivery guidance/);
  }
});


test("2085 keeps proposed facts and park-side location qualified across public projections", async () => {
  const copy = copies.find(p => p.slug === "2085-north-flagler");
  const project = model.find(p => p.publicSlug === copy.slug);
  assert.equal(project.residences, "218 proposed in Nov 12, 2026 PPRC request; final program unconfirmed");
  assert.equal(project.facts.stories, "30 stories per proposed tower (Nov 12, 2026 PPRC request)");
  assert.equal(overrides[copy.slug].residenceCount.schemaSafe, false);
  assert.match(project.presentation.summary, /across North Flagler Drive from Currie Park/);
  const currentCopy = JSON.stringify([
    project.presentation.summary, copy.heroSubheadline, copy.location,
    copy.locationNarrative, copy.signatureFeatures, copy.showcase.heroBlurb,
    copy.showcase.neighborhoodHeadline
  ]);
  assert.doesNotMatch(currentCopy, /direct(?:ly)? (?:on (?:the )?)?Intracoastal|waterfront proposal/i);
  assert.match(copy.showcase.heroBlurb, /Undated concept illustration/);
  assert.match(copy.showcase.heroBlurb, /geometry and site boundaries are unverified/);
  const safe = safeProjects.find(p => p.identity.slug === copy.slug).safeFields;
  for (const field of ["residenceCount", "status", "delivery", "address"]) {
    assert.equal(safe[field], undefined);
  }
  const html = await fs.readFile("dist/projects/2085-north-flagler/index.html", "utf8");
  const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  assert.match(visible, /218 proposed in Nov 12, 2026 PPRC request/);
  assert.match(visible, /30 stories per proposed tower/);
  assert.match(visible, /Undated concept illustration/);
  const directory = await fs.readFile("dist/buildings/index.html", "utf8");
  assert.match(directory, /Planning watch across North Flagler Drive from Currie Park/);
  const compare = await fs.readFile("dist/compare/index.html", "utf8");
  const row = [...compare.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)]
    .find(m => m[1].includes("/projects/2085-north-flagler/"))?.[1];
  assert.ok(row, "2085 Compare row");
  assert.match(row, /Planning watcher across from Currie Park/);
});

test("Compare presentation retains Arkona's cultural-quarter scope and Apogee's approved planning count", async () => {
  const apogee = model.find(p => p.publicSlug === "apogee-residences-wpb");
  assert.match(apogee.presentation.summary, /City-approved 2025 planning program of 39 units/);
  assert.match(apogee.presentation.summary, /earlier application and divergent City map show 46/);
  assert.equal(overrides[apogee.publicSlug].residenceCount.value, "39 units in City-approved 2025 planning program; final offering unconfirmed");
  assert.equal(overrides[apogee.publicSlug].residenceCount.schemaSafe, false);
  assert.match(overrides[apogee.publicSlug].residenceCount.note, /Ordinance 5125-25 and Resolution 51-25/);
  assert.ok((await fs.readFile("src/main.ts", "utf8")).includes('if (projectId === "apogee-residences-wpb") return value;'));
  const compare = await fs.readFile("dist/compare/index.html", "utf8");
  const row = slug => [...compare.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].find(m => m[1].includes(`/projects/${slug}/`))?.[1];
  assert.match(row("201-arkona-court"), /Cultural-quarter planning watcher/);
  assert.doesNotMatch(row("201-arkona-court"), /Waterfront buyer/);
  assert.match(row(apogee.publicSlug), /City-approved 2025 planning program of 39 units/);
  for (const slug of ["201-arkona-court", apogee.publicSlug]) {
    const safe = safeProjects.find(p => p.identity.slug === slug).safeFields;
    assert.equal(safe.residenceCount, undefined);
    const html = await fs.readFile(`dist/projects/${slug}/index.html`, "utf8");
    const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
    const entity = graph.find(n => n["@id"]?.endsWith("#project"));
    assert.equal(entity.numberOfAccommodationUnits, undefined);
    assert.equal(entity.offers, undefined);
  }
});

test("Rybovich financing stays dated reporting without changing project schema or approval scope", async () => {
  const project = model.find(p => p.publicSlug === "rybovich-marina-redevelopment");
  const copy = copies.find(p => p.repoProjectId === project.publicSlug);
  assert.match(copy.overview, /Historical financing context: Commercial Observer reported on August 31, 2026.*Tyko Capital.*\$322 million acquisition and construction loan.*Integra.*quoting Integra’s confirmation/);
  assert.match(copy.overview, /Financing does not establish a residential sales launch, final project program, building permit or construction start/);
  assert.match(copy.overview, /15-acre transaction description does not replace the 19-acre concept.*current loan terms and site boundaries remain unverified/);
  assert.equal(copy.showcase.intro, copy.overview);
  assert.match(project.residences, /Up to 660 planned across four towers; phase counts to confirm/);
  assert.equal(overrides[project.publicSlug].status.schemaSafe, false);
  assert.equal(overrides[project.publicSlug].residenceCount.schemaSafe, false);
  const safe = safeProjects.find(p => p.identity.slug === project.publicSlug).safeFields;
  for (const field of ["residenceCount", "status", "delivery", "address"]) assert.equal(safe[field], undefined);
  const html = await fs.readFile("dist/projects/rybovich-marina-redevelopment/index.html", "utf8");
  assert.match(html, /Commercial Observer reported on August 31, 2026/);
  assert.match(html, /\$322 million acquisition and construction loan/);
  const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
  const entity = graph.find(n => n["@id"]?.endsWith("#project"));
  assert.doesNotMatch(JSON.stringify(entity), /322|Tyko|LoanOrCredit|FinancialProduct|"(?:numberOfAccommodationUnits|offers|availability|completionDate|numberOfAvailableAccommodationUnits)"|Development status|Delivery guidance/);
});

test("NORA DAC transcript context keeps the site-plan and TDR cases separate and schema held", async () => {
  const project = model.find(p => p.publicSlug === "nora-house");
  const copy = copies.find(p => p.repoProjectId === "nora-house");
  assert.match(project.residences, /117 marketed residences.*City staff report: 117.*applicant attachment: 122/);
  assert.equal(project.residences, overrides["nora-house"].residenceCount.value);
  assert.equal(project.residences, rows.find(p => p.project_id === "nora-house-wpb").residence_count);
  assert.equal(overrides["nora-house"].residenceCount.schemaSafe, false);
  assert.match(copy.overview, /automatic transcript.*recording titled November 10, 2026/);
  assert.match(copy.overview, /motion carried to continue.*site-plan review \(Case 25-03\) to December 9/);
  assert.match(copy.overview, /separate motion.*TDR Case 26-09.*The George and proposed NORA House.*carried/);
  assert.match(copy.overview, /does not establish NORA House site-plan approval, completed transfer or recordation, fulfilled conditions, building permits or construction commencement/);
  assert.equal(copy.overview, copy.introDek);
  assert.equal(copy.overview, copy.showcase.intro);
  assert.match(copy.brookeTake, /recording title and staff report use November 10, 2026.*transcript and packet agenda say November 11.*date discrepancy remains unresolved/);
  assert.match(copy.brookeTake, /no independent audio review or signed minutes were obtained/);
  assert.match(copy.brookeTake, /does not establish an executed agreement or compliance/);
  assert.ok(copy.sourceNotes.some(note => /November 7.*staff.*recommend.*four variances/i.test(note)));
  assert.ok(copy.sourceNotes.some(note => /One member recused.*334,591.*both receiving properties, 456 11th Street and 1105 N Dixie Highway/.test(note)));
  assert.ok(copy.sourceNotes.some(note => /25-03 \(DMP-000330-2025\).*26-09 \(DMP-000567-2026/.test(note)));
  assert.ok(copy.sourceUrls.includes("https://www.youtube.com/watch?v=_c-mP6I2_kA"));
  assert.ok(project.sourceUrls.includes("https://www.youtube.com/watch?v=_c-mP6I2_kA"));
  const safe = safeProjects.find(p => p.identity.slug === "nora-house").safeFields;
  for (const field of ["residenceCount", "status", "delivery", "address"]) assert.equal(safe[field], undefined);
  const html = await fs.readFile("dist/projects/nora-house/index.html", "utf8");
  assert.match(html, /City staff report: 117; applicant attachment: 122/);
  assert.match(html, /automatic transcript/);
  assert.match(html, /TDR Case 26-09/);
  assert.match(html, /date discrepancy remains unresolved/);
  const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
  const entity = graph.find(n => n["@id"]?.endsWith("#project"));
  assert.equal(entity.numberOfAccommodationUnits, undefined);
  assert.doesNotMatch(JSON.stringify(entity), /"(?:offers|availability|completionDate|numberOfAvailableAccommodationUnits)"|Development status|Delivery guidance/);
  const faq = (await readJson("public/data/answer-engine-faq.json")).find(item => item.id === "stories-and-residence-counts");
  assert.match(faq.answer, /NORA House.*117 units in the November 2026 City staff report.*applicant attachment lists 122/);
});

test("Olara starting guidance is sponsor-advertised $2M without promoting a price Offer", async () => {
  const project=model.find(p=>p.publicSlug==="olara"),copy=copies.find(p=>p.repoProjectId==="olara");
  assert.match(project.price,/From \$2M.*sponsor-advertised.*verify current availability.*residence-specific terms/);
  assert.equal(project.price,overrides.olara.priceDisplay.value);assert.equal(overrides.olara.priceDisplay.schemaSafe,false);
  assert.doesNotMatch(JSON.stringify([copy.overview,copy.quickFacts,copy.showcase]),/\$1\.7M/);
  assert.match(copy.showcase.residenceCollections[0].price,/From \$2M.*verify current availability/);
  assert.equal(safeProjects.find(p=>p.identity.slug==="olara").safeFields.price,undefined);
  const costAnswer=(await readJson("public/data/answer-engine-faq.json")).find(item=>item.id==="what-will-it-cost");
  assert.match(costAnswer.answer,/Olara.*sponsor.*\$2M.*current availability.*residence-specific terms/);
  assert.doesNotMatch(costAnswer.answer,/\$1\.7M/);
  assert.doesNotMatch(await fs.readFile("dist/answers/index.html","utf8"),/Olara from roughly \$1\.7M/);
  const html=await fs.readFile(`dist${project.publicRoute}index.html`,"utf8");
  const entity=[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m=>JSON.parse(m[1])["@graph"]||[]).find(n=>n["@id"]?.endsWith("#project"));
  assert.doesNotMatch(JSON.stringify(entity),/"(?:price|offers|availability|numberOfAvailableAccommodationUnits)"|\$2M/);
  assert.match(JSON.stringify(entity),/275 condominium residences \(project offering\)/);
});

test("November source review replaces stale reviewed guidance while preserving sponsor and proposal scope", () => {
  assert.match(overrides["ritz-carlton-wpb"].deliveryTiming.value, /Q2 2028 BH Group expected completion.*confirm/);
  assert.equal(safeProjects.find(p=>p.identity.slug==="ritz-carlton-wpb").safeFields.delivery, overrides["ritz-carlton-wpb"].deliveryTiming.value);
  const rosewood=copies.find(p=>p.repoProjectId==="rosewood");
  assert.match(rosewood.overview,/BH Group.*90.*3,300.*2001 N\. Flagler/);
  assert.match(rosewood.overview,/currently selling.*Independent confirmation from Rosewood.*inventory.*construction stage/);
  const arkona=model.find(p=>p.publicSlug==="201-arkona-court");
  assert.match(arkona.residences,/16 multifamily.*June 25, 2026 pre-application.*current program to confirm/);
  assert.match(arkona.facts.stories,/25-story mixed-use proposal.*June 25, 2026/);
  for (const slug of ["rosewood-residences-west-palm-beach","201-arkona-court"]) {
    const safe=safeProjects.find(p=>p.identity.slug===slug).safeFields;
    for(const field of ["status","delivery","residenceCount"]) assert.equal(safe[field],undefined);
  }
  assert.match(copies.find(p=>p.repoProjectId==="201-arkona-court").overview,/sidewalk.*not establish.*tower approval.*212-26.*212-16/);
});

test("operator leasing correction separates the residential address and program total from occupancy and availability", async () => {
  const sound = model.find(p => p.publicSlug === "the-sound-west-palm-beach");
  assert.match(sound.status, /Open \/ Leasing.*operator-reported/);
  assert.match(sound.facts.projectAddress, /^520 Gregory Road/);
  assert.match(sound.facts.planningParcelAddress, /8111.*older construction\/retail/);
  assert.ok(sound.facts.residenceFeatures.some(value => /Studios through 3 bedrooms/.test(value)));
  assert.equal(sound.residences, "358");
  const html = await fs.readFile(`dist${sound.publicRoute}index.html`, "utf8");
  const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(b => JSON.parse(b[1])["@graph"] || []);
  const entity = graph.find(n => n["@id"]?.endsWith("#project"));
  assert.equal(entity.address.streetAddress, "520 Gregory Road");
  assert.equal(entity.numberOfAccommodationUnits.value, 358);
  assert.match(JSON.stringify(entity.additionalProperty), /operator-reported/);
  assert.doesNotMatch(JSON.stringify(entity), /8111|Under Construction|"(?:offers|availability|completionDate|numberOfAvailableAccommodationUnits)"/);
});

test("inquiry choices and completion reports cannot become price bands or available inventory", () => {
  const olin = copies.find(p => p.repoProjectId === "olin-palm-beach");
  for (const value of [olin.localTake, olin.brookeTake, olin.buyerComparisonNotes, olin.confidenceNote]) {
    assert.doesNotMatch(value, /Pricing bands|under \$20M to over \$40M|bands under \$20M/i);
  }
  assert.equal(safeProjects.find(p => p.identity.slug === "olin-palm-beach").safeFields.price, undefined);
  for (const slug of ["alba-palm-beach", "forte-on-flagler"]) {
    const copy = copies.find(p => p.repoProjectId === slug);
    assert.doesNotMatch(copy.localTake, /resale-driven|removes the timing risk|95%.*sold/i);
    assert.match(copy.localTake, /developer.*resale|developer offerings or resales/i);
    assert.match(copy.localTake, /occupancy/i);
  }
});

test("partial municipal decisions and conflicting design or brand records retain their scopes", () => {
  const rybovich = copies.find(p => p.repoProjectId === "rybovich-marina-redevelopment");
  assert.match(rybovich.overview, /November 10.*259-unit.*4, 8, 9 and 10/);
  assert.match(rybovich.overview, /does not confirm approval of the full 660.*291/i);
  for (const field of ["status", "residenceCount"]) assert.equal(overrides["rybovich-marina-redevelopment"][field].schemaSafe, false);
  const banyan = model.find(p => p.publicSlug === "banyan-tree");
  assert.match(banyan.facts.stories, /26 marketed.*municipal.*25/);
  const apogee = model.find(p => p.publicSlug === "apogee-residences-wpb");
  assert.match(apogee.facts.stories, /Sep 29, 2025.*current plan to confirm/);
  assert.match(apogee.facts.projectTeam.join(" "), /unresolved.*Sieger Suarez.*Arquitectonica/);
  const rosewood = model.find(p => p.publicSlug === "rosewood-residences-west-palm-beach");
  assert.match(rosewood.displayName, /Rosewood Residences per BH Group/);
  assert.match(JSON.stringify(rosewood), /Sales underway per BH Group; public offering details unverified/);
  assert.match(rows.find(r => r.project_id === rosewood.compareDatabaseId).display_name, /per BH Group/);
  assert.equal(safeProjects.find(p => p.identity.slug === rosewood.publicSlug).safeFields.status, undefined);
});

test("schema uses total QuantitativeValue and qualified PropertyValues without availability or exact dates", () => {
  const fields = projectSchemaFactProperties({ residenceCount: "184", status: "Priority List Open / Preconstruction", delivery: "2029 projected; confirm current schedule" });
  assert.deepEqual(fields.numberOfAccommodationUnits, { "@type": "QuantitativeValue", value: 184, unitText: "residences" });
  assert.equal(fields.additionalProperty[1].value, "2029 projected; confirm current schedule");
  assert.doesNotMatch(JSON.stringify(fields), /"(?:offers|availability|numberOfAvailableAccommodationUnits|status|dateCreated|completionDate)"/);
  for (const residenceCount of ["", "0", "105 on project site; 108 on Related Ross", "98 in earlier sources; 100 on Related Ross", "about 190"]) {
    assert.equal(projectSchemaFactProperties({ residenceCount }).numberOfAccommodationUnits, undefined);
  }
  assert.equal(projectSchemaFactProperties({ residenceCount: "146" }, [], "Place").numberOfAccommodationUnits, undefined);
  const held = projectSchemaFactProperties({}, [{name:"Proposed layouts",value:"194 residences with two- to four-bedroom plans"},{name:"Site area",value:"2.64 acres"}]);
  assert.deepEqual(held.additionalProperty, [{"@type":"PropertyValue",name:"Site area",value:"2.64 acres"}]);
  assert.equal(projectSchemaFactProperties({residenceCount:"193"},[{name:"Older layouts",value:"194 residences"}]).additionalProperty, undefined);
});

test("private reference comparisons are excluded from public data projections", async () => {
  for (const path of ["public/data/project-copy-package.json", "src/generated/projectModelPublic.json", "src/generated/projectSchemaSafe.json", "src/generated/buildingDatabasePublic.ts", "src/generated/siteData.ts"]) {
    assert.doesNotMatch(await fs.readFile(path, "utf8"), privateReference, path);
  }
  const report = await fs.readFile("docs/BUILDING_REFERENCE_2026_10_08.md", "utf8");
  assert.match(report, /Status \(Sep 21\)/);
  assert.match(report, /85%\+ sold/);
  assert.match(report, /\$175M presold/);
});

test("qualified facts agree across generated model, authored quick facts and compare source", () => {
  const fields = { status: ["status", "Status", "status_badge"], deliveryTiming: ["delivery", "Delivery", "completion_or_delivery"], residenceCount: ["residences", "Residences", "residence_count"], priceDisplay: ["price", "Price Range", "price_display"] };
  for (const slug of [...slugs, "berkeley", "forte-on-flagler", "la-clara"]) {
    const project = model.find(p => p.publicSlug === slug);
    const copy = copies.find(p => p.repoProjectId === slug);
    const row = rows.find(p => p.project_id === project.compareDatabaseId);
    assert.equal(copy.referenceFacts, undefined, slug);
    for (const [field, [modelField, label, csvField]] of Object.entries(fields)) {
      const expected = overrides[slug]?.[field]?.value || project[modelField];
      assert.equal(project[modelField], expected, `${slug}: model ${field}`);
      assert.equal(copy.quickFacts.find(f => f.label === label).value, expected, `${slug}: copy ${field}`);
      assert.equal(row[csvField], expected, `${slug}: compare ${field}`);
      const feature = copy.signatureFeatures?.find(f => f.startsWith(`${label}: `));
      if (feature) assert.equal(feature, `${label}: ${expected}`, `${slug}: secondary copy ${field}`);
    }
  }
});

test("built pages omit private comparisons while retaining safe JSON-LD and SEO behavior", async () => {
  for (const slug of slugs) {
    const html = await fs.readFile(`dist/projects/${slug}/index.html`, "utf8");
    assert.doesNotMatch(html, privateReference, slug);
    const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(block => JSON.parse(block[1])["@graph"] || []);
    const entity = graph.find(p => p["@id"] === `https://www.wpbnewconstruction.com/projects/${slug}/#project`);
    assert.ok(entity, slug);
    assert.equal(graph.some(p => p.offers || p["@type"] === "Offer"), false, slug);
    assert.equal(entity.status, undefined, slug);
    assert.equal(entity.numberOfAvailableAccommodationUnits, undefined, slug);
    const safeCount = safeProjects.find(p => p.identity.slug === slug).safeFields.residenceCount;
    if (safeCount && /^\d+$/.test(safeCount)) assert.equal(entity.numberOfAccommodationUnits.value, Number(safeCount), slug);
    else assert.equal(entity.numberOfAccommodationUnits, undefined, slug);
    if (["mr-c", "south-flagler-house", "banyan-tree", "mandarin-oriental", "edgeworth"].includes(slug)) {
      assert.equal(entity.additionalProperty?.some(p => p.name === "Delivery guidance") || false, Boolean(safeProjects.find(p => p.identity.slug === slug).safeFields.delivery), `${slug}: delivery follows supported schema decision`);
    }
  }
});

test("official Edgeworth facts replace stale data and table-only mutable fields remain held", () => {
  const p = slug => model.find(p => p.publicSlug === slug);
  assert.match(p("edgeworth").residences, /184 marketed residences.*182 units.*unconfirmed/);
  assert.match(p("edgeworth").price, /From \$5\.5M/);
  assert.equal(p("edgeworth").status, "Preconstruction sales by private appointment (per sponsor)");
  const points = rows.find(r => r.project_id === "edgeworth-wpb").strongest_compare_points;
  assert.match(points, /184 marketed residences/);
  assert.doesNotMatch(points, /168|one.to.five|\$2\.5M|\$35\.5M/i);
  assert.match(p("shorecrest").residences, /98.*Apr 2026.*100.*municipal/);
  assert.match(p("shorecrest").price, /From \$3\.5M.*Apr 2026.*request current pricing/);
  assert.match(p("south-flagler-house").residences, /105 marketed.*municipal count differs/);
  assert.match(p("olara").delivery, /^2028 scheduled completion.*confirm current schedule$/);
  assert.equal(p("mr-c").price, "Request current pricing");
  assert.equal(p("banyan-tree").delivery, "Request current delivery guidance");
  assert.doesNotMatch(p("mandarin-oriental").delivery, /2030/);
  assert.equal(p("mandarin-oriental").price, "Request current pricing");
});

test("broader source review excludes marketing Offers and disputed numeric totals across every project", async () => {
  assert.equal(model.length, 24);
  for (const project of model) {
    const html = await fs.readFile(`dist${project.publicRoute}index.html`, "utf8");
    const graphs = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(block => JSON.parse(block[1]));
    assert.doesNotMatch(JSON.stringify(graphs), /"(?:offers|availability|numberOfAvailableAccommodationUnits)"|"@type":"Offer"/, project.publicSlug);
    const entity = graphs.flatMap(g => g["@graph"] || []).find(p => p["@id"] === `https://www.wpbnewconstruction.com${project.publicRoute}#project`);
    if (["alba-reserve", "forte-on-flagler", "olara", "mr-c", "shorecrest", "south-flagler-house", "edgeworth", "nora-house", "banyan-tree", "la-clara", "mandarin-oriental", "fern-and-gardenia-related-ross-fern-street", "rosewood-residences-west-palm-beach", "apogee-residences-wpb", "201-arkona-court", "2085-north-flagler"].includes(project.publicSlug)) assert.equal(entity.numberOfAccommodationUnits, undefined, project.publicSlug);
  }
  assert.match(model.find(p => p.publicSlug === "mandarin-oriental").delivery, /^2031 anticipated opening.*confirm current schedule$/);
  assert.match(model.find(p => p.publicSlug === "ritz-carlton-wpb").price, /^From \$3M.*request current pricing$/);
  for (const slug of ["rosewood-residences-west-palm-beach", "3031-s-ocean-palm-beach"]) {
    assert.equal(safeProjects.find(p => p.identity.slug === slug).safeFields.delivery, undefined, `${slug}: alignment is not schema authorization`);
  }
  assert.equal(safeProjects.find(p => p.identity.slug === "rosewood-residences-west-palm-beach").safeFields.status, undefined);
  const edge = copies.find(p => p.repoProjectId === "edgeworth").showcase.residenceCollections;
  assert.match(JSON.stringify(edge), /\$5\.5M/);
  assert.doesNotMatch(JSON.stringify(edge), /\$2\.5M|1-3 bedrooms|4-5 bedrooms|9 penthouses/);
  const olin = copies.find(p => p.repoProjectId === "olin-palm-beach");
  assert.equal(olin.quickFacts.find(f => f.label === "Pricing").value, "From $15M (project-wide launch guidance); confirm residence pricing");
  assert.match(olin.overview, /Sales launched December 1, 2026/);
  assert.match(olin.overview, /No direct-oceanfront starting price/);
  for (const project of model) {
    const row = rows.find(r => r.project_id === project.compareDatabaseId);
    if (!row) continue;
    assert.equal(row.price_display, project.price, `${project.publicSlug}: Compare price qualification`);
    assert.equal(row.completion_or_delivery, project.delivery, `${project.publicSlug}: Compare timing qualification`);
    assert.equal(row.status_badge, project.status, `${project.publicSlug}: Compare reviewed status`);
  }
});


test("municipal program differences stay qualified across all public summary surfaces", () => {
  for (const project of model) {
    const copy = copies.find(p => p.repoProjectId === project.publicSlug || p.slug === project.publicSlug || project.lookupAliases.includes(p.repoProjectId));
    if (copy) for (const [field, labels] of Object.entries({status:["Status"], residences:["Residences"], delivery:["Delivery"], price:["Price Range","Pricing"], address:["Address"]})) {
      const fact = copy.quickFacts.find(f => labels.includes(f.label));
      if (fact) assert.equal(fact.value, field === "address" ? project.facts.projectAddress : project[field], `${project.publicSlug}: ${field}`);
    }
    const row = rows.find(r => r.project_id === project.compareDatabaseId);
    if (row) assert.equal(row.residence_count, project.residences, `${project.publicSlug}: Compare count scope`);
  }
  for (const slug of ["maison-dor","201-arkona-court","the-sound-west-palm-beach"]) {
    assert.doesNotMatch(model.find(p=>p.publicSlug===slug).delivery, /20\d{2}/, `${slug}: unsupported delivery target`);
  }
  for (const slug of ["berkeley","nora-house","maison-dor"]) {
    assert.equal(safeProjects.find(p=>p.identity.slug===slug).safeFields.address, undefined, `${slug}: marketing address is not legal-address approval`);
  }
  assert.match(model.find(p=>p.publicSlug==="forte-on-flagler").price, /developer and resale/);
  assert.doesNotMatch(JSON.stringify(copies.find(p=>p.repoProjectId==="rybovich-marina-redevelopment")), /initial approvals? cover.*259|initial phase covering 259/i);
});

test("buyer-guide supplements cannot revive obsolete price, address, availability or timing claims", async () => {
  const supplements = await readJson("public/data/project-seo-batch4.json");
  for (const record of supplements) {
    const copy = copies.find(p => p.repoProjectId === record.projectId);
    const current = projectBuyerGuide(record, copy);
    assert.equal(current.eyebrow, copy.quickFacts.find(f=>f.label==="Status").value);
    assert.equal(current.opening, copy.overview);
    assert.equal(current.status.construction.includes(copy.quickFacts.find(f=>f.label==="Delivery").value), true);
    assert.doesNotMatch(current.status.availability, /No developer inventory|resale-driven|95%/i);
    const core = JSON.stringify([current.opening,current.location,current.status,current.verifiedFacts,current.residences]);
    if (record.projectId === "olin-palm-beach") assert.doesNotMatch(core, /\$(?:20|30|40)M|inquiry.*bands/i);
    if (record.projectId === "maison-dor") {
      const scoped = core.replace("The offering survey retains 3705 South Flagler Drive as the property reference.", "");
      assert.doesNotMatch(scoped, /3705 South Flagler Drive|late 2028|4Q 2028/i);
    }
    if (record.projectId === "rosewood") assert.doesNotMatch(current.opening, /is an approved|approved 90-residence/i);
  }
  const record = {opening:"fixture"};
  assert.equal(projectBuyerGuide(record, undefined), record);
});

test("complete project schemas cannot revive unsupported descriptive details or exact coordinates", async () => {
  const allowed = new Set(["Published residence offering guidance", "Development status", "Delivery guidance"]);
  for (const project of model) {
    const html = await fs.readFile(`dist${project.publicRoute}index.html`, "utf8");
    const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(b => JSON.parse(b[1])["@graph"] || []);
    const entity = graph.find(n => n["@id"]?.endsWith("#project"));
    assert.equal(entity.latitude, undefined, project.publicSlug);
    assert.equal(entity.longitude, undefined, project.publicSlug);
    assert.equal(entity.amenityFeature, undefined, project.publicSlug);
    for (const p of entity.additionalProperty || []) assert.ok(allowed.has(p.name), `${project.publicSlug}: unreviewed detail ${p.name}`);
    if (project.publicSlug === "fern-and-gardenia-related-ross-fern-street") assert.doesNotMatch(JSON.stringify(graph), /194|486|4,343|316 feet|55 million/);
    if (project.publicSlug === "maison-dor") assert.doesNotMatch(JSON.stringify(graph), /late.2028/i);
    if (project.publicSlug === "rosewood-residences-west-palm-beach") {assert.equal(entity["@type"], "Place");assert.match(entity.name, /per BH Group/);}
    if (project.publicSlug === "3031-s-ocean-palm-beach") assert.equal(entity.numberOfAccommodationUnits, undefined);
  }
});

test("floorplan schema descriptions withhold unverified physical dimensions and bedroom counts", async () => {
  const { floorplanSchemaDescription, auditedFaqItems } = await import("../../shared/project-schema-facts.mjs");
  const text = floorplanSchemaDescription("Residence 05", "Banyan Tree WPB");
  assert.doesNotMatch(text, /sq ft|bedroom|current availability/i);
  assert.match(text, /Confirm the latest developer drawing/);
  assert.deepEqual(auditedFaqItems([{answer:"Maison targets late 2028"},{answer:"Forté has resale-only inventory"},{answer:"Ask for current estimated monthly costs, reserves, parking/storage details, deposit schedule, and what services are included."}]), [{answer:"Ask for current estimated monthly costs, reserves, parking/storage details, deposit schedule, and what services are included."}]);
  assert.deepEqual(auditedFaqItems([{answer:"Ask for current estimated monthly costs, reserves, parking/storage details, deposit schedule, and what services are included. Fees are $800 monthly."}]), []);
});

test("secondary presentation and Compare explanations retain the reviewed fact scopes", async () => {
  const overlays = (await readJson("content/project-page-overlays.json")).projects;
  const presentation = slug => overlays.find(p => p.publicSlug === slug);
  const copy = slug => copies.find(p => p.repoProjectId === slug);
  const project = slug => model.find(p => p.publicSlug === slug);
  assert.doesNotMatch(presentation("maison-dor").summary, /2028/);
  assert.equal(presentation("maison-dor").deliveryYear, 0);
  assert.equal(presentation("maison-dor").approvedFallback.delivery, project("maison-dor").delivery);

  assert.match(project("3031-s-ocean-palm-beach").status, /Council approved Apr 15, 2026.*conditions to confirm/);
  assert.match(copy("3031-s-ocean-palm-beach").heroSubheadline, /conditional Town Council.*April 15, 2026/);
  assert.match(copy("3031-s-ocean-palm-beach").overview, /Architectural Commission minutes record approval/);
  assert.match(copy("3031-s-ocean-palm-beach").overview, /Town Council approved the special exception\/site plan and variances.*two 5–0 votes on April 15, 2026/);
  assert.match(copy("3031-s-ocean-palm-beach").showcase.intro, /agreeable construction-management agreement.*prior version.*staff-level approval/);
  for (const value of [copy("3031-s-ocean-palm-beach").overview, copy("3031-s-ocean-palm-beach").showcase.intro]) {
    assert.match(value, /Confirm the construction-management agreement, permits, construction timing and sales stage/);
    assert.doesNotMatch(value, /Final Town Council zoning approval.*not independently verified|construction-ready/i);
  }
  assert.equal(overrides["3031-s-ocean-palm-beach"].status.schemaSafe, false);

  for (const text of [presentation("berkeley").summary, copy("berkeley").overview, copy("berkeley").location]) {
    assert.match(text, /550 S\. Australian/);
    assert.match(text, /500 S\. Australian/);
    assert.doesNotMatch(text, /601[-–]621/);
  }
  assert.match(copy("berkeley").location, /Municipal.*parcel address/);
  const shorecrest = rows.find(r => r.project_id === "shorecrest-wpb");
  assert.doesNotMatch(shorecrest.tradeoffs, /still pre-construction/i);
  assert.match(shorecrest.tradeoffs, /under construction.*anticipated 2027/);
  const olara = rows.find(r => r.project_id === "olara-wpb");
  assert.match(olara.landscape_architect, /EDSA.*official March 2026/);
  assert.match(olara.storage_summary, /5-by-5-foot climate-controlled/);
  assert.match(olara.storage_summary, /allocation.*ownership or use rights/);
  assert.equal(copy("mandarin-oriental").showcase.heroTags.find(t => t.label === "Delivery").value, project("mandarin-oriental").delivery);
  assert.match(project("mandarin-oriental").delivery, /^2031 anticipated opening.*brand target/);
});

test("current Ritz comparison guides and captions match the reviewed sponsor timing target", async () => {
  const { readTsArray } = await import("./article-market-note-utils.mjs");
  const notes = readTsArray(await fs.readFile("src/data/marketNotes.ts", "utf8"), "marketNotes");
  const target = model.find(p => p.publicSlug === "ritz-carlton-wpb").delivery.match(/Q[1-4] 20\d{2}/)?.[0];
  assert.ok(target, "reviewed Ritz sponsor target is available");
  for (const slug of ["shorecrest-vs-ritz-carlton-west-palm-beach", "olara-vs-ritz-carlton-west-palm-beach"]) {
    const note = notes.find(n => n.slug === slug);
    assert.equal(note.routeBase, "/answers/");
    assert.equal(note.datePublished, "2026-10-06", "original publication date stays intact");
    const guidance = note.sections.map(s => s.body).join("\n");
    assert.ok(guidance.includes(target), `${slug}: current reviewed target`);
    assert.doesNotMatch(guidance + note.image.caption, /first[- ]quarter(?: of)? 2028|\bQ1\s*2028\b/i);
    assert.match(guidance, /sponsor target|development targets/);
    if (slug.startsWith("olara")) assert.ok(note.image.caption.includes(target), "Ritz hero caption stays aligned");
    const html = await fs.readFile(`dist/answers/${slug}/index.html`, "utf8");
    assert.ok(html.includes(target), `${slug}: prerendered target`);
    assert.doesNotMatch(html, /first[- ]quarter(?: of)? 2028|\bQ1\s*2028\b/i);
    const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
    const article = graph.find(n => n["@id"] === `https://www.wpbnewconstruction.com/answers/${slug}/#article`);
    assert.equal(article.datePublished, note.datePublished);
    assert.equal(article.dateModified, note.dateModified);
    assert.equal(article.offers, undefined);
  }
});


test("Forté separates its 1333 site from the historical 1309 RPD name without promoting schema", async () => {
  const project = model.find(p => p.publicSlug === "forte-on-flagler");
  const copy = copies.find(p => p.slug === project.publicSlug);
  const address = "1333 S Flagler Drive, West Palm Beach, FL 33401";
  assert.equal(project.reviewedFields.address, address);
  assert.equal(project.facts.projectAddress, address);
  assert.equal(copy.quickFacts.find(f => f.label === "Address").value, address);
  assert.equal(rows.find(p => p.project_id === project.publicSlug).public_address, address);
  assert.match(copy.location, /November 19, 2024 Planning Board agenda.*PB 1799D \/ PD-24060033/);
  assert.match(copy.location, /1309 is a historical planning name\/reference, not the residence address/);
  assert.match(project.presentation.summary, /at 1333 S Flagler Drive/);
  assert.equal(project.presentation.longitude, -80.0509);
  assert.equal(project.presentation.latitude, 26.7019);
  assert.equal(project.residences, "41 marketed residences; total to confirm");
  assert.equal(project.delivery, "Completed per developer; confirm residence-specific occupancy");
  assert.equal(overrides[project.publicSlug].address.schemaSafe, false);
  const safe = safeProjects.find(p => p.identity.slug === project.publicSlug);
  assert.equal(safe.safeFields.address, undefined);
  assert.equal(safe.safeFields.residenceCount, undefined);
  assert.ok(safe.omittedFields.includes("address"));
  const html = await fs.readFile(`dist${project.publicRoute}index.html`, "utf8");
  assert.match(html, /Project address<\/dt>\s*<dd>1333 S Flagler Drive/);
  assert.match(html, /1309 is a historical planning name\/reference/);
  for (const suffix of ["planning-board/2024-pb-agendas/pb-agenda-2024.11.19.pdf", "plans-amp-plats-review-committee/2024-pprc-agendas/20240711-pprc-agenda_new.pdf"]) {
    assert.ok(html.includes(`href="https://www.wpb.org/files/assets/city/v/1/development-services/documents/${suffix}"`), suffix);
  }
  const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
  const entity = graph.find(n => n["@id"]?.endsWith("#project"));
  for (const key of ["address", "numberOfAccommodationUnits", "offers", "availability"]) assert.equal(entity[key], undefined);
});


test("Maison per-plan delivery follows reviewed guidance without changing layout facts or schema", async () => {
  const { readTsArray } = await import("./article-market-note-utils.mjs");
  const cached = readTsArray(await fs.readFile("src/data/floorplanPlanPages.ts", "utf8"), "floorplanPlanPages");
  const generated = readTsArray(await fs.readFile("src/generated/siteData.ts", "utf8"), "floorplanPlanPages");
  const maison = model.find(p => p.publicSlug === "maison-dor");
  assert.equal(maison.delivery, "Request current delivery guidance");
  assert.equal(overrides[maison.publicSlug].deliveryTiming.schemaSafe, false);
  const safe = safeProjects.find(p => p.identity.slug === maison.publicSlug).safeFields;
  assert.equal(safe.delivery, undefined);
  assert.equal(generated.length, cached.length);
  assert.equal(generated.filter(p => p.projectId === maison.publicSlug).length, 10);
  for (const page of generated) {
    const source = cached.find(p => p.projectId === page.projectId && p.planSlug === page.planSlug);
    assert.ok(source);
    if (page.projectId !== maison.publicSlug) {
      if (page.projectId !== "south-flagler-house") assert.deepEqual(page, source);
      continue;
    }
    assert.deepEqual(page, { ...source, delivery: maison.delivery });
    const html = await fs.readFile(`dist/floorplans/maison-dor/${page.planSlug}/index.html`, "utf8");
    assert.match(html, /currently pre-construction sales/);
    assert.match(html, /Request current delivery guidance/);
    assert.doesNotMatch(html, /late.2028|4Q.2028|Q4.2028/i);
    const graphs = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    assert.doesNotMatch(JSON.stringify(graphs), /2028|completionDate|Delivery guidance|"offers"|"availability"/);
  }
});


test("Berkeley carries its canonical landscape credit once and retains the correct marketed bedroom range", async () => {
  const project = model.find(p => p.publicSlug === "berkeley");
  const copy = copies.find(p => p.repoProjectId === project.publicSlug);
  assert.deepEqual(project.facts.projectTeam.filter(x => /EDSA/.test(x)), ["EDSA (landscape architecture)"]);
  assert.equal(copy.showcase.projectTeam.filter(x => x.value === "EDSA").length, 1);
  assert.equal(copy.quickFacts.find(x => x.label === "Bedrooms").value, "2-5");
  assert.equal(copy.showcase.residenceCollections.find(x => x.title === "Estate Collection").beds, "2-4 bedrooms");
  const html = await fs.readFile("dist/projects/berkeley/index.html", "utf8");
  const facts = html.match(/<dt>Project team<\/dt><dd>([^]*?)<\/dd>/)?.[1];
  const team = html.match(/<section data-project-section="team">([^]*?)<\/section>/)?.[1];
  for (const value of [facts, team]) {
    assert.ok(value);
    assert.equal((value.match(/EDSA/g) || []).length, 1);
    assert.match(value, /EDSA \(landscape architecture\)/);
  }
  const graphs = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  assert.doesNotMatch(JSON.stringify(graphs), /"offers"|"availability"|landscapeArchitect|numberOfBedrooms/);
});


test("South Flagler House completion guidance separates construction, occupancy and café timing", async () => {
  const project = model.find(p => p.publicSlug === "south-flagler-house");
  const copy = copies.find(p => p.repoProjectId === project.publicSlug);
  const guidance = "Early 2027 expected construction completion (Related Ross, Sep 21, 2026); occupancy and handover unconfirmed";
  assert.equal(project.delivery, guidance);
  assert.equal(copy.quickFacts.find(p => p.label === "Delivery").value, guidance);
  assert.equal(overrides[project.publicSlug].deliveryTiming.schemaSafe, true);
  assert.equal(safeProjects.find(p => p.identity.slug === project.publicSlug).safeFields.delivery, guidance);
  assert.equal(project.residences, "105 marketed residences; municipal count differs");
  assert.equal(project.facts.projectAddress, "1355 S Flagler Drive, West Palm Beach, FL 33401");
  assert.equal(project.facts.salesGalleryAddress, "615 S Rosemary Avenue, West Palm Beach, FL 33401; by appointment");
  assert.equal(project.price, "Signature residences advertised from $7.98M; request current project pricing");
  assert.match(copy.overview, /September 21, 2026 announcement expects construction completion in early 2027/);
  assert.match(copy.overview, /does not confirm residence occupancy or handover/);
  assert.match(copy.overview, /separately targets Tutto Caffe for fall 2027/);
  assert.equal(copy.showcase.intro, copy.overview);
  const { readTsArray } = await import("./article-market-note-utils.mjs");
  const cached = readTsArray(await fs.readFile("src/data/floorplanPlanPages.ts", "utf8"), "floorplanPlanPages");
  const pages = readTsArray(await fs.readFile("src/generated/siteData.ts", "utf8"), "floorplanPlanPages").filter(p => p.projectId === project.publicSlug);
  assert.equal(pages.length, 8);
  for (const page of pages) {
    const source = cached.find(p => p.projectId === page.projectId && p.planSlug === page.planSlug);
    assert.deepEqual(page, { ...source, delivery: guidance });
    const html = await fs.readFile(`dist/floorplans/${page.projectId}/${page.planSlug}/index.html`, "utf8");
    assert.ok(html.includes(guidance));
    assert.doesNotMatch(html, /2027 scheduled delivery \(Jun 2025/);
  }
  const html = await fs.readFile("dist/projects/south-flagler-house/index.html", "utf8");
  const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
  const entity = graph.find(n => n["@id"]?.endsWith("#project"));
  assert.equal(entity.additionalProperty.find(p => p.name === "Delivery guidance").value, guidance);
  for (const key of ["completionDate", "occupancyDate", "offers", "availability", "numberOfAvailableAccommodationUnits"]) assert.equal(entity[key], undefined);
  const faq = await readJson("public/data/answer-engine-faq.json");
  assert.match(JSON.stringify(faq), /South Flagler House construction completion in early 2027; occupancy and handover are unconfirmed/);
});

test("Berkeley publishes its attributed construction target without making a delivery schema claim", async () => {
  const project = model.find(p => p.publicSlug === "berkeley");
  const copy = copies.find(p => p.repoProjectId === project.publicSlug);
  const guidance = "2029 anticipated construction completion (Nov 16, 2026 project announcement); closings and move-ins unconfirmed";
  assert.equal(project.delivery, guidance);
  assert.equal(copy.quickFacts.find(f => f.label === "Delivery").value, guidance);
  assert.equal(rows.find(r => r.slug === "the-berkeley-west-palm-beach").completion_or_delivery, guidance);
  assert.equal(overrides.berkeley.deliveryTiming.schemaSafe, false);
  assert.equal(safeProjects.find(p => p.identity.slug === "berkeley").safeFields.delivery, undefined);
  const html = await fs.readFile("dist/projects/berkeley/index.html", "utf8");
  assert.match(html, /2029 anticipated construction completion/);
  assert.match(html, /closings and move-ins unconfirmed/);
  const docs = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  const entity = docs.flatMap(d => d["@graph"] || []).find(n => n["@id"]?.endsWith("#project"));
  assert.ok(entity);
  assert.doesNotMatch(JSON.stringify(entity), /2029|Delivery guidance|completionDate|occupancyDate|"offers"|"availability"/);
});

test("Maison offering address, developer and timing stay scoped in buyer entry points", async () => {
  const project = model.find(p => p.publicSlug === "maison-dor");
  const copy = copies.find(p => p.repoProjectId === project.publicSlug);
  const canonical = (await readJson("research/source-material-review/wpb-projects-canonical-v3-planning-update.json")).projects.find(p => p.project_id === project.publicSlug);
  const row = rows.find(p => p.project_id === project.compareDatabaseId);
  assert.match(project.facts.projectAddress, /^Approximately 3773 South Flagler Drive.*offering/i);
  assert.equal(row.public_address, project.facts.projectAddress);
  assert.match(project.facts.planningParcelAddress, /3705.*survey.*legacy/i);
  assert.equal(project.facts.salesGalleryAddress, "3014 S Dixie Highway, West Palm Beach, FL 33405");
  assert.ok(project.facts.projectTeam.includes("PK Flagler House LLC (legal developer/seller)"));
  assert.ok(project.facts.projectTeam.includes("Kolter Urban (marketed project team)"));
  assert.ok(project.facts.projectTeam.includes("Perko Development Partners (marketed project team)"));
  assert.equal(canonical.delivery_display, "Request current delivery guidance");
  assert.equal(project.delivery, canonical.delivery_display);
  assert.equal(project.residences, "39");
  assert.match(copy.residences, /39 residential and two commercial/);
  assert.match(copy.confidenceNote, /contact page.*Avenue/);
  assert.match(copy.faqs.find(f => /developing/.test(f.question)).answer, /PK Flagler House LLC.*legal developer\/seller/);
  assert.match(copy.faqs.find(f => /completed/.test(f.question)).answer, /purchase agreement.*Section 7.*December 31, 2028.*not a guaranteed/);
  assert.equal(row.price_display, "From $5.7M (official project guidance); request current pricing");
  for (const field of ["address", "deliveryTiming"]) assert.equal(overrides[project.publicSlug][field].schemaSafe, false);
  const safe = safeProjects.find(p => p.identity.slug === project.publicSlug);
  assert.equal(safe.safeFields.residenceCount, "39");
  for (const field of ["status", "delivery", "address"]) {
    assert.equal(safe.safeFields[field], undefined);
    assert.ok(safe.omittedFields.includes(field));
  }
  const template = (await readJson("public/data/project-seo-batch4.json")).find(p => p.projectId === project.publicSlug);
  assert.doesNotMatch(JSON.stringify(template), /late.?2028|4Q.?2028|PK Flagler LLC/i);
  assert.match(template.status.construction, /sample purchase agreement.*December 31, 2028/);
  const guide = projectBuyerGuide(template, copy);
  assert.match(guide.opening, /PK Flagler House LLC.*legal developer\/seller/);
  assert.match(guide.status.marketing, /^Pre-Construction Sales/);
  assert.match(guide.status.construction, /^Groundbreaking confirmed/);
  assert.equal(row.construction_status, canonical.construction_status);
  assert.equal(canonical.construction_status_source.source_date, "2026-12-10");
  assert.equal(canonical.construction_status_source.event_date, null);
  assert.match(template.status.construction, /City’s December 10, 2026 bulletin reports a groundbreaking ceremony that week/);
  assert.match(template.status.construction, /PK Flagler House LLC reports that a foundation permit was issued.*November 2026/);
  assert.match(template.status.construction, /Q4 2027.*Q4 2028/);
  assert.ok(template.sources.some(s => s.url === "https://www.3773southflagler.com/"));
  assert.equal(canonical.developer_timeline.exact_event_date, null);
  const html = await fs.readFile("dist/projects/maison-dor/index.html", "utf8");
  assert.match(html, /Approximately 3773 South Flagler Drive/);
  assert.match(html, /survey retains 3705 South Flagler Drive as the property reference/i);
  assert.match(html, /Groundbreaking confirmed/);
  assert.match(html, /39 residential and two commercial/);
  assert.match(html, /Section 7/);
  assert.doesNotMatch(html, /(?:delivery|completion)(?: targeted)?(?: for| in)? late.?2028|PK Flagler LLC/i);
  const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
  const entity = graph.find(n => n["@id"]?.endsWith("#project"));
  assert.ok(entity);
  for (const key of ["address", "offers", "availability", "completionDate", "startDate"]) assert.equal(entity[key], undefined);
  assert.ok((entity.additionalProperty || []).every(p => !["Development status", "Delivery guidance"].includes(p.name)));
  for (const route of ["south-flagler-new-condos-compared", "west-palm-beach-new-condo-delivery-timeline"]) {
    const answer = await fs.readFile("dist/answers/" + route + "/index.html", "utf8");
    assert.doesNotMatch(answer, /Maison d(?:&#0?39;|&apos;|'|’| Or| Or).*?(?:late.?2028|4Q.?2028)/i);
  }
});

test("Alba Reserve resubmittal and Shorecrest marketed range preserve proposal and schema scope", async () => {
  const alba = model.find(p => p.publicSlug === "alba-reserve");
  const shore = model.find(p => p.publicSlug === "shorecrest");
  const albaCopy = copies.find(p => p.repoProjectId === alba.publicSlug);
  const shoreCopy = copies.find(p => p.repoProjectId === shore.publicSlug);
  assert.match(alba.residences, /^71 proposed.*Nov 12, 2026.*87.*earlier/);
  assert.match(alba.facts.stories, /^31 proposed.*Nov 12, 2026/);
  assert.equal(alba.status, "Reported / Proposed");
  assert.equal(alba.delivery, "Pipeline watch");
  assert.equal(alba.presentation.deliveryYear, 0);
  assert.equal(alba.compareDatabaseId, "");
  assert.ok(!rows.some(r => /alba-reserve/.test(r.project_id)));
  assert.equal(overrides[alba.publicSlug].residenceCount.schemaSafe, false);
  assert.match(albaCopy.overview, /PB 2035.*PD-24120054/);
  assert.match(albaCopy.overview, /not an approval, permit, sales launch or construction start/);
  const cardSource = await fs.readFile("src/data/projectCardData.ts", "utf8");
  const card = cardSource.split("\n").find(line => line.includes('["alba-reserve",'));
  assert.match(card, /Timing to confirm/);
  assert.doesNotMatch(card, /2029/);
  assert.deepEqual(shore.facts.projectTeam.filter(s => /DS Boca/.test(s)), ["DS Boca (landscape architecture)"]);
  assert.match(shoreCopy.quickFacts.find(f => f.label === "Bedrooms").value, /2–4 marketed.*2–3.*released plans/);
  const row = rows.find(r => r.project_id === shore.compareDatabaseId);
  assert.match(row.bedroom_range_display, /2–4 marketed.*2–3.*released plans/);
  assert.match(row.landscape_architect, /DS Boca/);
  assert.equal(shore.residences, "98 in Apr 2026 release; 100 in municipal map");
  assert.equal(shore.facts.projectAddress, "1901 N Flagler Drive, West Palm Beach, FL 33407");
  assert.equal(shore.delivery, "2027 anticipated completion (Apr 2026 developer target); confirm current schedule");
  for (const project of [alba, shore]) {
    const safe = safeProjects.find(p => p.identity.slug === project.publicSlug);
    assert.equal(safe.safeFields.residenceCount, undefined);
    assert.equal(safe.safeFields.address, undefined);
    const html = await fs.readFile("dist" + project.publicRoute + "index.html", "utf8");
    const graph = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []);
    const entity = graph.find(n => n["@id"]?.endsWith("#project"));
    assert.ok(entity);
    for (const key of ["numberOfAccommodationUnits", "numberOfBedrooms", "landscapeArchitect", "offers", "availability", "address"]) assert.equal(entity[key], undefined);
    if (project === alba) {
      assert.equal(safe.safeFields.status, undefined);
      assert.equal(safe.safeFields.delivery, undefined);
      assert.match(html, /71 proposed/);
      assert.match(html, /PD-24120054/);
    } else {
      assert.equal(safe.safeFields.status, shore.status);
      assert.equal(safe.safeFields.delivery, shore.delivery);
      assert.match(html, /DS Boca \(landscape architecture\)/);
      assert.match(html, /two- to four-bedroom.*reviewed released plans.*two and three bedrooms/i);
    }
  }
  const { readTsArray } = await import("./article-market-note-utils.mjs");
  const sourcePlans = readTsArray(await fs.readFile("src/data/floorplanPlanPages.ts", "utf8"), "floorplanPlanPages").filter(p => p.projectId === "shorecrest");
  const servedPlans = readTsArray(await fs.readFile("src/generated/siteData.ts", "utf8"), "floorplanPlanPages").filter(p => p.projectId === "shorecrest");
  assert.equal(sourcePlans.length, 4);
  assert.deepEqual(servedPlans, sourcePlans);
  assert.ok(servedPlans.every(p => ["2", "3"].includes(p.bedrooms)));
});

test("Edgeworth separates its sales gallery from the project and preserves schema holds", async () => {
  const project = model.find(p => p.publicSlug === "edgeworth");
  assert.equal(project.projectType, "condo-active-sales");
  assert.equal(project.facts.projectAddress, "1155 S Flagler Drive, West Palm Beach, FL");
  assert.equal(project.facts.salesGalleryAddress, "616 Hibiscus St, West Palm Beach, FL 33401");
  assert.match(project.delivery, /2030 sponsor completion target.*unconfirmed/);
  const html = await fs.readFile("dist/projects/edgeworth/index.html", "utf8");
  assert.match(html, /184 marketed residences.*182 units/);
  assert.match(html, /Tara Bernerd/);
  const showcase = copies.find(p => p.repoProjectId === "edgeworth").showcase;
  assert.match(showcase.intro, /2030.*not confirmed/);
  assert.ok(showcase.projectTeam.some(p => p.label === "Lobby and amenity interiors" && p.value === "Tara Bernerd & Partners"));
  assert.match(html, /616 Hibiscus St/);
  const entity = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []).find(n => n["@id"]?.endsWith("#project"));
  assert.ok(entity);
  const schema = JSON.stringify(entity);
  assert.match(schema, /Preconstruction sales by private appointment \(per sponsor\)/);
  assert.doesNotMatch(schema, /616 Hibiscus|numberOfAccommodationUnits|"offers"|"availability"|completionDate|Delivery guidance|Offering guidance|184 marketed|182 units/);
});

test("La Clara distinguishes project address from county unit lookup on public surfaces", async () => {
  const project = model.find(p => p.publicSlug === "la-clara");
  const copy = copies.find(p => p.repoProjectId === "la-clara");
  assert.match(copy.quickFacts.find(f => f.label === "Address").value, /^1515 S Flagler Drive/);
  assert.match(project.presentation.summary, /200 Arkona Court/);
  assert.equal(copy.quickFacts.find(f => f.label === "County residence address").value, "200 Arkona Court, West Palm Beach, FL 33401");
  assert.match(copy.locationNarrative, /County condominium records list residences at 200 Arkona Court in 1515 Flagler Condo/);
  const row = rows.find(p => p.project_id === "la-clara-wpb");
  assert.equal(row.public_address, "200 Arkona Court, West Palm Beach, FL 33401");
  assert.match(row.source_notes_public, /Use 200 Arkona Court and the unit number/);
  const html = await fs.readFile("dist/projects/la-clara/index.html", "utf8");
  assert.match(html, /1515 S(?:outh)? Flagler Drive/);
  assert.match(html, /200 Arkona Court/);
  const entity = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])["@graph"] || []).find(node => node["@id"]?.endsWith("#project"));
  assert.ok(entity);
  assert.equal(entity.address, undefined);
  assert.equal(entity.numberOfAccommodationUnits, undefined);
  assert.equal(entity.offers, undefined);
});
