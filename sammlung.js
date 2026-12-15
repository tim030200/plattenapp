
// =========================================================
// Sammlung durchsuchen und sortieren
// =========================================================

const sammlungSuche = document.getElementById("sammlung-suche");
const sammlungSortierung = document.getElementById("sammlung-sortierung");

// Tippen: sofort filtern – ohne neue Anfrage an die Datenbank
sammlungSuche.addEventListener("input", filtereSammlung);

// Andere Sortierung gewählt: Liste neu aufbauen
sammlungSortierung.addEventListener("change", ladePlatten);

// Wird von ladePlatten() aufgerufen, bevor die Liste gebaut wird
function sortierePlatten(platten) {
  const art = sammlungSortierung.value;
  const anzahl = (platte) => platte.hoerungen[0]?.count || 0;

  if (art === "titel") {
    platten.sort((a, b) => a.titel.localeCompare(b.titel, "de"));
  } else if (art === "meistgehoert") {
    platten.sort((a, b) => anzahl(b) - anzahl(a));
  } else if (art === "neu") {
    platten.sort((a, b) => new Date(b.erstellt_am) - new Date(a.erstellt_am));
  } else {
    platten.sort((a, b) => a.kuenstler.localeCompare(b.kuenstler, "de"));
  }
}

// Blendet alle Platten aus, die nicht zum Suchbegriff oder zum gewählten Ordner passen.
// Gesucht wird in Album, Künstler und in den Songtiteln.
function filtereSammlung() {
  const begriff = sammlungSuche.value.trim().toLowerCase();
  let sichtbar = 0;

  for (const eintrag of document.querySelectorAll("#liste > li")) {
    const kopf = eintrag.querySelector("summary")?.textContent.toLowerCase() || "";
    const songs = eintrag.querySelector("ul")?.textContent.toLowerCase() || "";
    const passtOrdner = aktiverOrdner === "alle" || eintrag.dataset.ordner === aktiverOrdner;
    const passt = passtOrdner && (kopf.includes(begriff) || songs.includes(begriff));
    eintrag.hidden = !passt;
    if (passt) sichtbar++;
  }

  // "Keine Platte gefunden" nur zeigen, wenn gesucht oder gefiltert wird und nichts passt
  document.getElementById("sammlung-leer").hidden =
    sichtbar > 0 || (begriff === "" && aktiverOrdner === "alle");

  zeigeOrdnerLeiste(); // Zahlen und markierten Ordner aktualisieren
}
