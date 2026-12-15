
// =========================================================
// Geteilte Sammlung: Nur-Lese-Ansicht für Freunde
// Zeigt Cover, Album, Künstler, Jahr und Songs – sonst nichts.
// Die Daten kommen über die Datenbank-Funktion oeffentliche_sammlung,
// und die gibt nur etwas heraus, wenn der Schlüssel im Link stimmt.
// =========================================================

const db = supabase.createClient(
  "https://zirboqrqjwmvnxumhvsw.supabase.co",
  "sb_publishable_yI_C0wGapD53bbDtzY66Wg_tzZw1R5g"
);

const info = document.getElementById("teilen-info");
const regal = document.getElementById("regal");
const suchfeld = document.getElementById("teilen-suche");
const dialog = document.getElementById("platte-dialog");

let sammlung = [];

ladeSammlung();
suchfeld.addEventListener("input", zeigeRegal);

async function ladeSammlung() {
  // Der Schlüssel steht im Link hinter "?t="
  const schluessel = new URLSearchParams(location.search).get("t");
  if (!schluessel) {
    info.textContent = "Dieser Link ist unvollständig.";
    return;
  }

  const { data, error } = await db.rpc("oeffentliche_sammlung", { schluessel_eingabe: schluessel });
  if (error || data.length === 0) {
    info.textContent = "Dieser Link ist nicht (mehr) gültig.";
    return;
  }

  sammlung = data;
  info.textContent = data.length + (data.length === 1 ? " Platte" : " Platten");
  suchfeld.hidden = false;
  zeigeRegal();
}

// Alle Platten als Cover-Raster – wie ein Blick ins Plattenregal
function zeigeRegal() {
  const begriff = suchfeld.value.trim().toLowerCase();
  regal.innerHTML = "";

  for (const platte of sammlung) {
    const songtitel = (platte.songs || []).map((song) => song.titel).join(" ");
    const durchsuchbar = (platte.titel + " " + platte.kuenstler + " " + songtitel).toLowerCase();
    if (begriff && !durchsuchbar.includes(begriff)) continue;

    const karte = document.createElement("button");
    karte.className = "regal-platte";
    karte.append(coverBild(platte, 250));

    const titel = document.createElement("strong");
    titel.textContent = platte.titel;
    const kuenstler = document.createElement("span");
    kuenstler.textContent = platte.kuenstler + (platte.jahr ? " · " + platte.jahr : "");
    karte.append(titel, kuenstler);

    karte.addEventListener("click", () => oeffnePlatte(platte));
    regal.append(karte);
  }

  if (regal.children.length === 0) regal.textContent = "Keine Platte gefunden.";
}

// Cover – oder eine gemalte Schallplatte, wenn es keins gibt
function coverBild(platte, groesse) {
  const platzhalter = document.createElement("div");
  platzhalter.className = "regal-cover";
  if (!platte.mbid) return platzhalter;

  const bild = document.createElement("img");
  bild.className = "regal-cover";
  bild.alt = "";
  bild.src = "https://coverartarchive.org/release/" + platte.mbid + "/front-" + groesse;
  bild.onerror = () => bild.replaceWith(platzhalter);
  return bild;
}

// Detailansicht mit großem Cover und allen Songs
function oeffnePlatte(platte) {
  const cover = document.getElementById("dialog-cover");
  if (platte.mbid) {
    cover.hidden = false;
    cover.src = "https://coverartarchive.org/release/" + platte.mbid + "/front-500";
    cover.onerror = () => { cover.hidden = true; };
  } else {
    cover.hidden = true;
  }

  document.getElementById("dialog-titel").textContent = platte.titel;
  document.getElementById("dialog-kuenstler").textContent =
    platte.kuenstler + (platte.jahr ? " · " + platte.jahr : "");

  const songs = document.getElementById("dialog-songs");
  songs.innerHTML = "";
  for (const song of platte.songs || []) {
    const zeile = document.createElement("li");
    zeile.textContent = (song.nr || "") + "  " + song.titel + "  " + dauer(song.laenge);
    songs.append(zeile);
  }

  dialog.showModal();
}

document.getElementById("dialog-zu").addEventListener("click", () => dialog.close());

// Tipp auf den dunklen Hintergrund schließt die Detailansicht ebenfalls
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});

// Macht aus Millisekunden "3:45"
function dauer(ms) {
  if (!ms) return "";
  const sekunden = Math.round(ms / 1000);
  return Math.floor(sekunden / 60) + ":" + String(sekunden % 60).padStart(2, "0");
}
