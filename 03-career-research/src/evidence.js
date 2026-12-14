export function extractText(message) {
  if (typeof message?.content === "string") return message.content.trim();
  if (!Array.isArray(message?.content)) return "";
  return message.content
    .filter((block) => block?.type === "text" && typeof block.text === "string" && block.thought !== true)
    .map((block) => block.text)
    .join("\n")
    .trim();
}

export function canonicalUrl(value) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

export function readSearchResults(output) {
  if (output?.status === "error") throw new Error("Search tool returned an error");
  let data = output?.artifact ?? output?.content ?? output;
  if (Array.isArray(data)) data = extractText({ content: data });
  if (typeof data === "string") data = JSON.parse(data);
  if (!data || data.error || !Array.isArray(data.results)) {
    throw new Error("Search tool returned no usable result structure");
  }
  return data.results
    .filter((result) => canonicalUrl(result?.url) && typeof result.content === "string" && result.content.trim())
    .map((result) => ({
      title: typeof result.title === "string" ? result.title : "Untitled result",
      url: result.url,
      content: result.content,
    }));
}

export function validateResearch(response, sources) {
  const labels = ["Market requirements", "Existing strengths", "Skill gaps and priorities", "Four-week roadmap", "Project recommendations", "Sources"];
  const headings = [...response.matchAll(/^(Market requirements|Existing strengths|Skill gaps and priorities|Four-week roadmap|Project recommendations|Sources):[ \t]*/gm)];
  if (headings.length !== labels.length || headings[0]?.index !== 0) {
    throw new Error("Incomplete research format");
  }
  const sections = {};
  for (const [index, heading] of headings.entries()) {
    const content = response.slice(heading.index + heading[0].length, headings[index + 1]?.index).trim();
    if (heading[1] !== labels[index] || !content) throw new Error("Missing research section");
    sections[heading[1]] = content;
  }
  for (let week = 1; week <= 4; week += 1) {
    if (!new RegExp(`\\bWeek\\s+${week}\\b`, "i").test(sections["Four-week roadmap"])) {
      throw new Error("Incomplete four-week roadmap");
    }
  }
  const sourceUrls = new Set(sources.map((source) => canonicalUrl(source.url)).filter(Boolean));
  const urlsIn = (text) => [...text.matchAll(/https?:\/\/[^\s<>"`]+/g)].map(([url]) => url.replace(/[.,;!\])}]+$/, ""));
  if (!urlsIn(sections.Sources).length) throw new Error("No source URLs in final answer");
  for (const url of urlsIn(response)) {
    if (!sourceUrls.has(canonicalUrl(url))) throw new Error("Final answer contains a URL not retrieved by search");
  }
  if (!/^Evidence limits:[ \t]*\S.+/m.test(sections["Market requirements"])) {
    throw new Error("Missing evidence limitations");
  }
  const references = new Map();
  const listedUrls = new Set();
  for (const line of sections.Sources.split(/\r?\n/).filter((value) => value.trim())) {
    const entry = line.match(/^\[([1-9]\d*)\]\s+(.+)$/);
    const urls = urlsIn(line);
    if (!entry || urls.length !== 1 || references.has(entry[1])) throw new Error("Invalid or duplicate source reference");
    const url = canonicalUrl(urls[0]);
    if (listedUrls.has(url)) throw new Error("Duplicate source URL");
    references.set(entry[1], url);
    listedUrls.add(url);
  }
  for (const [label, content] of Object.entries(sections)) {
    if (label === "Sources") continue;
    const citations = [...content.matchAll(/\[([^\]\n]+)\]/g)];
    if (label === "Market requirements" && !citations.length) throw new Error("Market observations need source references");
    for (const [, citation] of citations) {
      if (!/^[1-9]\d*(?:,\s*[1-9]\d*)*$/.test(citation)) throw new Error("Invalid inline source reference");
      if (citation.split(/,\s*/).some((number) => !references.has(number))) throw new Error("Inline reference has no matching source");
    }
  }
  return response;
}
