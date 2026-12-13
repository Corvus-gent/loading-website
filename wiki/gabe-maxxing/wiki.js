"use strict";

const directory = [
  ["work", [
    ["GitHub · gabe-maxxing", "https://github.com/gabe-maxxing"],
    ["$readme", "/wiki/gabe-maxxing/README.md"],
    ["Kaoly · Remontada Analysis", "https://github.com/gabe-maxxing/remontada-analysis"],
    ["Para Leo · Remontada", "https://para-leo-remontada.lithenoodle8.chatgpt.site"],
    ["Corvus Noctis", "https://github.com/gabe-maxxing/corvus-noctis"],
    ["$demo", "https://gabe-maxxing.github.io/corvus-noctis/app/"],
    ["FlowSOM", "https://github.com/gabe-maxxing/FlowSOM"],
    ["The 6 Cube", "https://corvus.gent/the6cube"],
    ["Court", "https://corvus.gent/court"],
    ["Stayawake", "https://github.com/gabe-maxxing/stayawake"],
    ["Nightjar MCP", "https://github.com/gabe-maxxing/nightjar-mcp"],
    ["AD3", "https://github.com/gabe-maxxing/AD3"],
  ]],
  ["sport", [
    ["Gabinho BJJ", "https://corvus.gent/bjj/gabe"],
    ["$archive", "https://corvus.gent/gabinho-rolls/"],
    ["$results", "https://smoothcomp.com/en/profile/1036381"],
  ]],
  ["social", [
    ["Instagram · @gabe.maxxing", "https://www.instagram.com/gabe.maxxing/"],
    ["Instagram · @gabinho_bjj", "https://www.instagram.com/gabinho_bjj/"],
    ["Instagram · @gabriellvl_", "https://www.instagram.com/gabriellvl_"],
    ["Instagram · @gabinho_breakdows", "https://www.instagram.com/gabinho_breakdows/"],
    ["TikTok · @gabe.maxxing", "https://www.tiktok.com/@gabe.maxxing"],
    ["TikTok · @gabriellvl", "https://www.tiktok.com/@gabriellvl"],
    ["TikTok · @gabinho_bjj", "https://www.tiktok.com/@gabinho_bjj"],
    ["TikTok · @gabriel_vl", "https://www.tiktok.com/@gabriel_vl"],
    ["YouTube · @gabe.maxxing", "https://www.youtube.com/@gabe.maxxing"],
    ["Twitch · gabe_maxxing", "https://www.twitch.tv/gabe_maxxing"],
    ["X · @gabe_maxxing", "https://x.com/gabe_maxxing"],
    ["LinkedIn · Gabe Maxxing", "https://www.linkedin.com/in/gabe-maxxing/"],
    ["Substack · gabe6maxxing", "https://gabe6maxxing.substack.com/"],
  ]],
  ["community", [
    ["$home", "https://corvus.gent"],
    ["$profile", "https://corvus.gent/gabe"],
    ["$cv", "https://corvus.gent/cv"],
    ["$socialcv", "https://corvus.gent/cv/social-media/"],
    ["$now", "https://corvus.gent/now/"],
    ["$hub", "https://corvus.gent/links/gabe"],
    ["Sidequests", "https://corvus.gent/sidequests/"],
    ["HackersBay", "https://corvus.gent/hackersbay"],
    ["Luma", "https://luma.com/user/usr-SAWed3lOjW3IN3u"],
    ["Fiverr · gabe_maxxing", "https://www.fiverr.com/gabe_maxxing"],
  ]],
  ["support", [
    ["Corvus", "https://corvus.gent/support"],
    ["Buy Me a Coffee", "https://buymeacoffee.com/gabe.maxxing"],
  ]],
];

const languageMenu = document.getElementById("lang");
const searchField = document.getElementById("query");
const groups = document.getElementById("groups");
const emptyMessage = document.getElementById("empty");
const languageTags = { pt: "pt-PT", zh: "zh-Hans" };
let language;
let beforeSearch = null;

function normalized(term) {
  return term.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function filterLinks() {
  const term = normalized(searchField.value);
  const sections = [...groups.children];
  if (term && !beforeSearch) beforeSearch = new Set(sections.filter(item => item.open).map(item => item.dataset.group));
  let visibleGroups = 0;
  for (const section of sections) {
    const categoryMatches = normalized(section.querySelector("summary").textContent).includes(term);
    let matches = 0;
    for (const item of section.querySelectorAll(".group-links a")) {
      const visible = categoryMatches || normalized(item.textContent + " " + item.getAttribute("href")).includes(term);
      item.hidden = !visible;
      if (visible) matches++;
    }
    section.hidden = matches === 0;
    if (matches) visibleGroups++;
    if (term && matches) section.open = true;
    if (!term && beforeSearch) section.open = beforeSearch.has(section.dataset.group);
  }
  if (!term) beforeSearch = null;
  emptyMessage.hidden = visibleGroups > 0;
}

function renderDirectory(translation) {
  const openGroups = beforeSearch || new Set([...groups.querySelectorAll("details[open]")].map(item => item.dataset.group));
  if (!groups.firstChild) openGroups.add("work");
  groups.replaceChildren();
  for (const [sectionKey, links] of directory) {
    const section = document.createElement("details");
    const heading = document.createElement("summary");
    const list = document.createElement("div");
    section.dataset.group = sectionKey;
    section.open = openGroups.has(sectionKey);
    heading.textContent = translation[sectionKey];
    list.className = "group-links";
    for (const [label, href] of links) {
      const link = document.createElement("a");
      link.textContent = label.startsWith("$") ? translation[label.slice(1)] : label;
      link.href = href;
      list.append(link);
    }
    section.append(heading, list);
    groups.append(section);
  }
  filterLinks();
}

function renderLanguage(requested) {
  const base = (requested || "").toLowerCase().split("-")[0];
  language = Object.hasOwn(locales, base) ? base : "en";
  languageMenu.value = language;
  const translation = locales[language];
  document.documentElement.lang = languageTags[language] || language;
  document.title = "Gabe Maxxing · " + translation.wiki;
  document.querySelector('meta[name="description"]').content = translation.bio;
  for (const text of document.querySelectorAll("[data-t]")) text.textContent = translation[text.dataset.t];
  searchField.placeholder = translation.search;
  renderDirectory(translation);
}

languageMenu.addEventListener("change", () => {
  const url = new URL(location.href);
  url.searchParams.set("lang", languageMenu.value);
  history.pushState(null, "", url);
  renderLanguage(languageMenu.value);
});
window.addEventListener("popstate", () => renderLanguage(new URL(location.href).searchParams.get("lang")));
searchField.addEventListener("input", filterLinks);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && document.activeElement === searchField) {
    searchField.value = "";
    filterLinks();
    searchField.blur();
  }
  if (event.key === "/" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.target.matches("input,textarea,select,[contenteditable=true]")) {
    event.preventDefault();
    searchField.focus();
  }
});
renderLanguage(new URL(location.href).searchParams.get("lang"));
