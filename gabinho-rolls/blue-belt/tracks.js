const main = document.querySelector("main");
const form = main.querySelector("form");
const custom = document.querySelector("#custom");
const cue = document.querySelector("#cue");
const status = document.querySelector("#status");
const copy = document.querySelector("#copy");
const customOption = form.querySelector('[value="custom"]');
function updateRequired() {
  custom.required = customOption.checked;
  custom.setCustomValidity(custom.required && !custom.value.trim() ? "Vul je track in." : "");
}
form.addEventListener("change", updateRequired);
custom.addEventListener("input", () => {
  if (custom.value.trim()) customOption.checked = true;
  updateRequired();
});
function choice() {
  const values = new FormData(form);
  const track = values.get("track") === "custom" ? custom.value.trim() : values.get("track");
  return [`Blue belt — ${main.dataset.athlete}`, track, values.get("version"), cue.value.trim()].filter(Boolean).join("\n");
}
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const subject = `Blue belt — ${main.dataset.athlete}`;
  window.location.href = `mailto:gabriel@corvus.gent?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(choice())}`;
  status.textContent = "Tik op Verstuur in je mailapp. Je kunt je keuze ook kopiëren en via DM sturen.";
});
copy.addEventListener("click", async () => {
  if (!form.reportValidity()) return;
  try {
    await navigator.clipboard.writeText(choice());
    status.textContent = "Gekopieerd. Plak je keuze in een DM aan Gabe.";
  } catch {
    status.textContent = "Kopiëren is hier niet beschikbaar. Gebruik de mailknop.";
  }
});
