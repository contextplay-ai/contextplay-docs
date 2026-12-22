"use strict";

const byId = (id) => document.getElementById(id);
const scopeChoices = document.querySelectorAll('input[name="scope"]');
const instruction = byId("instruction");

// The offline fixture: the research step finds the fact, and the stand-in model
// puts the answer step's instruction in front of it.
const fact = "Orbit opens at 10:30 in Hall B.";
const baselineInstruction = "Visitor information: ";

function updateWalkthrough() {
  const full = document.querySelector('input[name="scope"]:checked').value === "workflow";
  const edit = instruction.value;
  byId("source-node").classList.toggle("active-node", full);
  byId("source-status").textContent = full ? "Ran. Found: " + fact : "Did not run. Its output was supplied.";
  byId("baseline-result").textContent = baselineInstruction + fact;
  byId("candidate-instruction").textContent = edit;
  byId("demo-result").textContent = edit + fact;
  byId("demo-summary").textContent = (full
    ? "Workflow scope · ran research, then answer"
    : "Prompt scope · ran answer · research did not run") +
    (edit === baselineInstruction ? " · your instruction matches the baseline, so the answers match" : "");
}
const replayMotion = matchMedia("(prefers-reduced-motion: no-preference)");
function highlightExecutedSteps() {
  updateWalkthrough();
  for (const stage of document.querySelectorAll(".play-node")) {
    for (const animation of stage.getAnimations()) animation.cancel();
  }
  if (!replayMotion.matches) return;
  for (const [index, stage] of document.querySelectorAll(".play-node.active-node").entries()) {
    stage.animate([{ backgroundColor: "#e0d1fb" }, { backgroundColor: "#f3eefc" }],
      { duration: 320, delay: index * 100, easing: "ease-out" });
  }
}
for (const choice of scopeChoices) choice.addEventListener("change", highlightExecutedSteps);
byId("edit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  highlightExecutedSteps();
});

const nav = byId("docs-nav");
const navButton = byId("toggle-nav");
const navLinks = nav.querySelectorAll("a");
function setMenu(open) {
  nav.classList.toggle("open", open);
  navButton.setAttribute("aria-expanded", String(open));
}
navButton.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
for (const link of navLinks) link.addEventListener("click", () => setMenu(false));
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !nav.classList.contains("open")) return;
  setMenu(false);
  navButton.focus();
});
function markLocation() {
  const locationHash = window.location.hash || "#overview";
  for (const link of navLinks) {
    if (link.hash === locationHash) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
markLocation();
window.addEventListener("hashchange", markLocation);
