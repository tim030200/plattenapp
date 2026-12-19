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
let offenePlatte = null;           // die Platte, die gerade im Fenster angezeigt wird
const appleSongLinks = new Map();  // Zwischenspeicher für gefundene Apple-Music-Links
 
// Wo sollen Songs geöffnet werden? Das Gerät merkt sich die Wahl.
let dienst = "apple";
try {
  dienst = localStorage.getItem("musikdienst") || "apple";
} catch (fehler) {
  // Speichern im Browser nicht möglich – dann eben Apple Music
}
 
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
  const bild = coverBildElement(platte, groesse); // aus cover.js
  if (!bild) return platzhalter;
  bild.removeAttribute("width");
  bild.className = "regal-cover";
  bild.onerror = () => {
    const ersatz = coverErsatz(platte, groesse);
    if (ersatz && bild.src !== ersatz) bild.src = ersatz;
    else bild.replaceWith(platzhalter);
  };
  return bild;
}
 
// Detailansicht mit großem Cover und allen Songs
function oeffnePlatte(platte) {
  const cover = document.getElementById("dialog-cover");
  const url = coverUrl(platte, 600); // aus cover.js
  const ersatz = coverErsatz(platte, 600);
  cover.hidden = !url;
  cover.onerror = () => {
    if (ersatz && cover.src !== ersatz) cover.src = ersatz;
    else cover.hidden = true;
  };
  if (url) cover.src = url;
 
  document.getElementById("dialog-titel").textContent = platte.titel;
  document.getElementById("dialog-kuenstler").textContent =
    platte.kuenstler + (platte.jahr ? " · " + platte.jahr : "");
 
  const songs = document.getElementById("dialog-songs");
  songs.innerHTML = "";
  for (const song of platte.songs || []) {
    const link = document.createElement("a");
    link.textContent = (song.nr || "") + "  " + song.titel + "  " + dauer(song.laenge);
    const zeile = document.createElement("li");
    zeile.append(link);
    songs.append(zeile);
  }
 
  offenePlatte = platte;
  zeigeDienstWahl();
  verlinkeSongs(platte);
  dialog.showModal();
}
 
// ---------- Songs in Apple Music oder Spotify öffnen ----------
 
for (const knopf of document.querySelectorAll(".dienst-wahl button")) {
  knopf.addEventListener("click", () => {
    dienst = knopf.dataset.dienst;
    try {
      localStorage.setItem("musikdienst", dienst);
    } catch (fehler) {
      // egal, dann wird die Wahl nur nicht gemerkt
    }
    zeigeDienstWahl();
    if (offenePlatte) verlinkeSongs(offenePlatte);
  });
}
 
// Handy oder Computer? Nur auf dem Handy gibt es die Spotify-App mit "spotify:"-Links
const IST_HANDY = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
 
// iPhone oder iPad? Nur dort öffnen "music://"-Links den Song direkt in der Musik-App
const IST_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
 
// Spotify-App öffnen – und falls sie nicht installiert ist, nach 1,5 Sekunden die Webseite
function oeffneSpotify(suche, webSuche) {
  const ersatz = setTimeout(() => {
    window.location.href = webSuche;
  }, 1500);
  // Geht die App auf, verschwindet die Seite im Hintergrund: dann keine Webseite öffnen
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(ersatz);
  }, { once: true });
  window.location.href = "spotify:search:" + suche;
}
 
// Den gewählten Dienst farbig markieren
function zeigeDienstWahl() {
  for (const knopf of document.querySelectorAll(".dienst-wahl button")) {
    knopf.classList.toggle("aktiv", knopf.dataset.dienst === dienst);
  }
}
 
async function verlinkeSongs(platte) {
  const links = [...document.querySelectorAll("#dialog-songs a")];
 
  // Erst einmal überall eine Suche als Link setzen …
  links.forEach((link, i) => {
    const suche = encodeURIComponent(platte.kuenstler + " " + platte.songs[i].titel);
    link.onclick = null;
    link.removeAttribute("target");
 
    if (dienst === "spotify") {
      const webSuche = "https://open.spotify.com/search/" + suche;
      link.href = webSuche;
      if (IST_HANDY) {
        // Handy: erst die Spotify-App probieren, sonst die Webseite
        link.onclick = (event) => {
          event.preventDefault();
          oeffneSpotify(suche, webSuche);
        };
      } else {
        link.target = "_blank"; // Computer: Spotify im Browser öffnen
      }
    } else {
      link.href = "https://music.apple.com/de/search?term=" + suche;
    }
  });
  if (dienst !== "apple") return;
 
  // … und für Apple Music dann die genauen Song-Links holen (Funktion aus applemusic.js)
  const schluessel = platte.kuenstler + "|" + platte.titel;
  if (!appleSongLinks.has(schluessel)) {
    try {
      appleSongLinks.set(schluessel, await sucheAppleLinks(platte));
    } catch (fehler) {
      return; // iTunes nicht erreichbar: die Suche-Links bleiben
    }
  }
  if (offenePlatte !== platte || dienst !== "apple") return; // inzwischen etwas anderes gewählt
 
  appleSongLinks.get(schluessel).forEach((url, i) => {
    if (!url || !links[i]) return;
    // iPhone: music:// springt direkt zum Song. Andere Geräte: https, damit es überall klappt
    links[i].href = IST_IOS ? url : url.replace(/^music:\/\//, "https://");
  });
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
 