
// =========================================================
// "Auflegen rückgängig": löscht den letzten Hör-Eintrag,
// z. B. wenn du aus Versehen auf Auflegen getippt hast.
// Der Button ist nur zu sehen, solange eine Platte "läuft".
// =========================================================

document.getElementById("laeuft-rueckgaengig").addEventListener("click", async (event) => {
  const knopf = event.currentTarget;
  knopf.disabled = true;

  // Den neuesten Hör-Eintrag finden …
  const { data, error } = await db
    .from("hoerungen")
    .select("id")
    .order("gehoert_am", { ascending: false })
    .limit(1);

  // … und löschen
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
  } else if (data.length > 0) {
    const antwort = await db.from("hoerungen").delete().eq("id", data[0].id);
    if (antwort.error) ausgabe.textContent = "Fehler: " + antwort.error.message;
  }

  knopf.disabled = false;
  ladePlatten(); // aktualisiert Zähler, "Läuft gerade" und Recap
});
