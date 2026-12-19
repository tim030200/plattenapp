const db = supabase.createClient(
  "https://zirboqrqjwmvnxumhvsw.supabase.co",
  "sb_publishable_yI_C0wGapD53bbDtzY66Wg_tzZw1R5g"
);

const login = document.getElementById("login");
const ausgabe = document.getElementById("ausgabe");
const app = document.getElementById("app");
const neu = document.getElementById("neu");
const liste = document.getElementById("liste");
const suche = document.getElementById("suche");
const treffer = document.getElementById("treffer");


// ---------- Login ----------

// Beim Start prüfen: Bin ich schon eingeloggt?
// (erst, wenn alle Skripte geladen sind – sonst fehlen evtl. Funktionen aus den anderen Dateien)
window.addEventListener("DOMContentLoaded", async () => {
  const { data } = await db.auth.getSession();
  if (data.session) zeigeApp();
});

login.addEventListener("submit", async (event) => {
  event.preventDefault();
  const { error } = await db.auth.signInWithPassword({
    email: document.getElementById("email").value,
    password: document.getElementById("passwort").value,
  });
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
  } else {
    zeigeApp();
  }
});

function zeigeApp() {
  login.hidden = true;
  app.hidden = false;
  ausgabe.textContent = "";
  ladePlatten();
}


// ---------- Sammlung anzeigen ----------

async function ladePlatten() {
  ladeLaeuftGerade();
  ladeRecap();

  const { data, error } = await db
    .from("platten")
    .select("*, hoerungen(count)")
    .order("kuenstler");
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return;
  }
  document.getElementById("anzahl-platten").textContent =
    data.length + (data.length === 1 ? " Platte" : " Platten");

  sortierePlatten(data);
  liste.innerHTML = "";
  for (const platte of data) {
    const karte = document.createElement("details");
    const kopf = document.createElement("summary");

    // Kopf: Cover, Name, wie oft gehört, Auflegen-Button
    const cover = coverBildElement(platte, 120, 60); // aus cover.js
    if (cover) kopf.append(cover);
    let text = platte.kuenstler + " – " + platte.titel;
    if (platte.jahr) text += " (" + platte.jahr + ")";
    const anzahl = platte.hoerungen[0]?.count || 0;
    text += " · " + anzahl + "× gehört";
    kopf.append(text);

    const auflegen = document.createElement("button");
    auflegen.textContent = "▶ Auflegen";
    auflegen.addEventListener("click", (event) => {
      event.preventDefault(); // sonst klappt das Album auf
      legeAuf(platte);
    });
    kopf.append(auflegen);
    karte.append(kopf);

    // Direkt unter dem Namen: Ordner auswählen
    karte.append(ordnerAuswahl(platte));

    // Gleich darunter: Album in Apple Music öffnen (z. B. zur Mediathek hinzufügen – für den Platten-Mix)
    const appleKnopf = document.createElement("button");
    appleKnopf.textContent = "In Apple Music öffnen";
    appleKnopf.addEventListener("click", () => oeffneAlbumInAppleMusic(platte, appleKnopf));
    karte.append(appleKnopf);

    // Songs, jeweils mit Link zu Apple Music
    const songliste = document.createElement("ul");
    for (const song of platte.songs || []) {
      const link = document.createElement("a");
      link.href = "https://music.apple.com/de/search?term="
        + encodeURIComponent(platte.kuenstler + " " + song.titel);
      link.target = "_blank";
      link.textContent = song.nr + "  " + song.titel + "  " + dauer(song.laenge);
      const zeile = document.createElement("li");
      zeile.append(link);
      songliste.append(zeile);
    }
    karte.append(songliste);
    karte.addEventListener("toggle", () => {
      if (karte.open) verlinkeAppleMusic(platte, songliste);
    });

    const loeschen = document.createElement("button");
    loeschen.textContent = "Löschen";
    loeschen.addEventListener("click", () => loeschePlatte(platte));
    karte.append(loeschen);

    const eintrag = document.createElement("li");
    eintrag.dataset.ordner = platte.ordner_id || "";
    eintrag.append(karte);
    liste.append(eintrag);
  }
  filtereSammlung();
  holeFehlendeCover(data); // fehlende schnelle Cover im Hintergrund suchen (cover.js)
}

// Sucht das Album bei Apple (iTunes-Suche aus applemusic.js) und öffnet es in der Musik-App
async function oeffneAlbumInAppleMusic(platte, knopf) {
  const vorher = knopf.textContent;
  knopf.textContent = "Suche bei Apple Music …";
  knopf.disabled = true;
  try {
    const kuenstler = vereinfache(platte.kuenstler);
    const titel = vereinfache(platte.titel);
    const suche = await itunes(
      "https://itunes.apple.com/search?entity=album&country=de&limit=10&term="
      + encodeURIComponent(platte.kuenstler + " " + platte.titel)
    );
    const alben = suche.results.filter((a) => passtZu(vereinfache(a.artistName), kuenstler));
    const album = alben.find((a) => vereinfache(a.collectionName) === titel)
      || alben.find((a) => passtZu(vereinfache(a.collectionName), titel))
      || alben[0];
    if (album) {
      knopf.textContent = vorher;
      knopf.disabled = false;
      window.location.href = zuMusicApp(album.collectionViewUrl);
      return;
    }
    knopf.textContent = "Nicht bei Apple Music gefunden";
  } catch (fehler) {
    console.warn(fehler.message);
    knopf.textContent = "Apple Music gerade nicht erreichbar";
  }
  knopf.disabled = false;
  setTimeout(() => { knopf.textContent = vorher; }, 4000);
}

// Macht aus Millisekunden "3:45"
function dauer(ms) {
  if (!ms) return "";
  const sekunden = Math.round(ms / 1000);
  return Math.floor(sekunden / 60) + ":" + String(sekunden % 60).padStart(2, "0");
}

async function legeAuf(platte) {
  const { error } = await db.from("hoerungen").insert({ platte_id: platte.id });
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return;
  }
  // Erst nach oben zum Plattenspieler scrollen, damit man die Auflege-Animation sieht
  await scrolleNachOben();
  ladePlatten();
}

// Scrollt sanft ganz nach oben und wartet, bis man oben angekommen ist (höchstens ~1 Sekunde)
function scrolleNachOben() {
  return new Promise((fertig) => {
    if (window.scrollY < 5) return fertig();
    window.scrollTo({ top: 0, behavior: "smooth" });
    const start = Date.now();
    (function pruefe() {
      if (window.scrollY < 5 || Date.now() - start > 1000) {
        window.scrollTo(0, 0);
        fertig();
      } else {
        requestAnimationFrame(pruefe);
      }
    })();
  });
}

async function loeschePlatte(platte) {
  const sicher = confirm(platte.titel + " wirklich löschen?");
  if (!sicher) return;
  const { error } = await db.from("platten").delete().eq("id", platte.id);
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return;
  }
  ladePlatten();
}


// ---------- Läuft gerade ----------

let tonarmUhr; // Timer, der jede Minute nachschaut und den Tonarm weiterbewegt
let letzteHoerung = null; // Zeitpunkt der zuletzt angezeigten Hörung (zum Erkennen von neu aufgelegt)

async function ladeLaeuftGerade() {
  clearTimeout(tonarmUhr);
  const laeuft = document.getElementById("laeuft");
  const { data, error } = await db
    .from("hoerungen")
    .select("gehoert_am, platten(id, titel, kuenstler, mbid, cover_url)")
    .order("gehoert_am", { ascending: false })
    .limit(1);
  if (error || data.length === 0) {
    laeuft.hidden = true;
    return;
  }

  const platte = data[0].platten;
  const minuten = (Date.now() - new Date(data[0].gehoert_am)) / 60000;
  const aktiv = minuten < 60;

  // Neu aufgelegt = es gibt eine neuere Hörung als beim letzten Mal (nicht beim ersten Laden)
  const zeit = new Date(data[0].gehoert_am);
  const neuAufgelegt = aktiv && letzteHoerung !== null && zeit > letzteHoerung;
  letzteHoerung = zeit;

  laeuft.hidden = false;
  laeuft.classList.toggle("aktiv", aktiv);

  // Tonarm: wandert in 60 Minuten von außen nach innen (0 = Anfang, 1 = Ende)
  laeuft.style.setProperty("--fortschritt", Math.min(minuten / 60, 1));
  // Solange etwas läuft: in einer Minute nochmal nachschauen.
  // Nach 60 Minuten schwenkt der Arm so von allein zurück.
  if (aktiv) tonarmUhr = setTimeout(ladeLaeuftGerade, 60000);
  document.getElementById("laeuft-status").textContent = aktiv ? "Läuft gerade" : "Zuletzt gehört";
  document.getElementById("laeuft-titel").textContent = platte.titel;
  document.getElementById("laeuft-kuenstler").textContent = platte.kuenstler;

  // Cover als Etikett auf die Platte legen
  const cover = document.getElementById("laeuft-cover");
  const url = coverUrl(platte, 600); // aus cover.js
  const ersatz = coverErsatz(platte, 600);
  cover.onerror = () => {
    if (ersatz && cover.src !== ersatz) cover.src = ersatz; // Apple klappt nicht: Cover Art Archive
    else cover.hidden = true; // gar kein Cover: rotes Etikett bleibt
  };
  cover.hidden = !url;
  if (url && cover.src !== url) cover.src = url;

  if (neuAufgelegt) packeAus();
}

// Platte aus der Hülle ziehen: Hülle erscheint, Platte gleitet raus, Hülle verschwindet.
// Danach dreht sich die Platte und der Tonarm senkt sich (das macht das CSS).
function packeAus() {
  const laeuft = document.getElementById("laeuft");
  const cover = document.getElementById("laeuft-cover");
  const huelle = laeuft.querySelector(".huelle");

  // Das Cover kommt auf die Hülle (ohne Cover: schlichte dunkle Hülle)
  huelle.style.backgroundImage = cover.hidden ? "" : 'url("' + cover.src + '")';

  laeuft.classList.remove("auspacken");
  void laeuft.offsetWidth; // Trick: so startet die Animation auch beim zweiten Mal von vorn
  laeuft.classList.add("auspacken");

  clearTimeout(packeAus.uhr);
  packeAus.uhr = setTimeout(() => laeuft.classList.remove("auspacken"), 1600);
}


// ---------- Platte von Hand hinzufügen ----------

neu.addEventListener("submit", async (event) => {
  event.preventDefault();
  const jahr = document.getElementById("jahr").value;
  const { error } = await db.from("platten").insert({
    titel: document.getElementById("titel").value,
    kuenstler: document.getElementById("kuenstler").value,
    jahr: jahr ? Number(jahr) : null,
    ordner_id: zielOrdner(),
  });
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return;
  }
  neu.reset();
  ladePlatten();
});


// ---------- Suche bei MusicBrainz ----------

// "Noah Kahan" → "Noah AND Kahan": Treffer müssen ALLE Wörter enthalten.
// Ohne AND reicht MusicBrainz schon ein Wort, und dann kommt jeder "Noah".
// Sonderzeichen wie : ( ) / bekommen einen \ davor, sonst versteht MusicBrainz sie als Befehl.
function alleWoerter(text) {
  return text
    .trim()
    .split(/\s+/)
    .filter((wort) => /[\p{L}\p{N}]/u.test(wort)) // nur Wörter mit Buchstaben oder Ziffern, ein einzelnes "-" fliegt raus
    .map((wort) => wort.replace(/[+\-&|!(){}\[\]^"~*?:\\\/]/g, "\\$&"))
    .join(" AND ");
}

// MusicBrainz erlaubt nur etwa eine Anfrage pro Sekunde, und abends ist es oft
// überlastet. Dann antwortet es mit Fehler 503. Darum laufen ALLE Anfragen über
// diese Funktion: Sie hält mindestens 1,1 Sekunden Abstand und versucht es bei 503
// bis zu 7-mal von selbst noch einmal, mit immer längerer Pause (insgesamt bis
// etwa 40 Sekunden). Wenn du ein Element mitgibst, steht darin, was gerade passiert.
let mbLetzteAnfrage = 0;
const mbPause = (ms) => new Promise((weiter) => setTimeout(weiter, ms));

async function musicbrainz(url, statusFeld) {
  const text = statusFeld?.textContent;
  for (let versuch = 1; ; versuch++) {
    const abstand = mbLetzteAnfrage + 1100 - Date.now();
    mbLetzteAnfrage = Date.now() + Math.max(abstand, 0); // Platz in der Warteschlange reservieren
    if (abstand > 0) await mbPause(abstand);

    const antwort = await fetch(url, { cache: "no-store" });
    if (antwort.status !== 503 || versuch === 7) {
      if (statusFeld && statusFeld.textContent !== text && antwort.ok) statusFeld.textContent = text;
      return antwort;
    }
    const sekunden = Math.min(2 * versuch, 10); // 2 s, 4 s, 6 s, 8 s, 10 s …
    if (statusFeld) {
      statusFeld.textContent = "MusicBrainz ist gerade überlastet. Neuer Versuch " + (versuch + 1)
        + " von 7 in " + sekunden + " Sekunden …";
    }
    await mbPause(sekunden * 1000);
  }
}

suche.addEventListener("submit", async (event) => {
  event.preventDefault();
  const album = document.getElementById("such-album").value;
  const kuenstler = document.getElementById("such-kuenstler").value;

  const teile = [];
  if (album) teile.push("release:(" + alleWoerter(album) + ")");
  if (kuenstler) teile.push("artist:(" + alleWoerter(kuenstler) + ")");
  if (teile.length === 0) return; // beide Felder leer: nichts tun
  teile.push("primarytype:album"); // nur Alben, keine Singles
  const anfrage = teile.join(" AND ");
  const url = "https://musicbrainz.org/ws/2/release/?fmt=json&limit=100&query="
    + encodeURIComponent(anfrage);

  treffer.textContent = "Suche läuft …";
  const antwort = await musicbrainz(url, treffer);
  if (!antwort.ok) {
    treffer.textContent = "MusicBrainz-Fehler " + antwort.status + ". Versuch es gleich nochmal.";
    return;
  }
  const daten = await antwort.json();
  if (daten.releases.length === 0) {
    treffer.textContent = "Nichts gefunden.";
    return;
  }

  treffer.innerHTML = "";

  // Pro Album nur eine Ausgabe zeigen – am liebsten die Vinyl-Version
  const alben = new Map();
  for (const release of daten.releases) {
    const albumId = release["release-group"]?.id || release.id;
    const istVinyl = (release.media || []).some((m) => (m.format || "").includes("Vinyl"));
    if (!alben.has(albumId) || (istVinyl && !alben.get(albumId).istVinyl)) {
      alben.set(albumId, { release: release, istVinyl: istVinyl });
    }
  }

  for (const { release } of alben.values()) {
    const cover = document.createElement("img");
    cover.src = "https://coverartarchive.org/release/" + release.id + "/front-250";
    cover.width = 60;
    cover.onerror = () => cover.remove(); // kein Cover vorhanden

    const formate = (release.media || []).map((m) => m.format || "?").join(" + ");
    const jahr = (release.date || "????").slice(0, 4);
    const text = document.createElement("span");
    text.textContent = release["artist-credit"][0].name + " – " + release.title
      + " (" + jahr + ", " + formate + ")";

    const knopf = document.createElement("button");
    knopf.textContent = "Hinzufügen";
    knopf.addEventListener("click", () => fuegeHinzu(release, knopf));

    const eintrag = document.createElement("li");
    eintrag.append(cover, text, knopf);
    treffer.appendChild(eintrag);
  }
});

async function fuegeHinzu(release, knopf) {
  knopf.disabled = true;
  knopf.textContent = "Lädt …";

  // Songs der gewählten Ausgabe bei MusicBrainz holen
  const url = "https://musicbrainz.org/ws/2/release/" + release.id + "?inc=recordings&fmt=json";
  const antwort = await musicbrainz(url);
  if (!antwort.ok) {
    knopf.disabled = false;
    knopf.textContent = "Nochmal versuchen";
    return;
  }
  const details = await antwort.json();

  const songs = [];
  for (const medium of details.media) {
    for (const track of medium.tracks) {
      songs.push({ nr: track.number, titel: track.title, laenge: track.length });
    }
  }

  const jahr = parseInt(release.date); // aus "2026-03-13" wird 2026
  const { error } = await db.from("platten").insert({
    titel: release.title,
    kuenstler: release["artist-credit"][0].name,
    jahr: jahr || null,
    mbid: release.id,
    songs: songs,
    ordner_id: zielOrdner(),
  });
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    knopf.disabled = false;
    knopf.textContent = "Hinzufügen";
    return;
  }
  knopf.textContent = "✓ In deiner Sammlung";
  ladePlatten();
}


// ---------- Monats-Recap ----------

const recapMonat = new Date();
recapMonat.setDate(1); // immer der 1. des Monats

document.getElementById("monat-zurueck").addEventListener("click", () => {
  recapMonat.setMonth(recapMonat.getMonth() - 1);
  ladeRecap();
});
document.getElementById("monat-vor").addEventListener("click", () => {
  recapMonat.setMonth(recapMonat.getMonth() + 1);
  ladeRecap();
});

async function ladeRecap() {
  const start = new Date(recapMonat.getFullYear(), recapMonat.getMonth(), 1);
  const ende = new Date(recapMonat.getFullYear(), recapMonat.getMonth() + 1, 1);
  document.getElementById("monat-name").textContent =
    start.toLocaleDateString("de-DE", { month: "long", year: "numeric" });

  const recap = document.getElementById("recap");
  const { data, error } = await db
    .from("hoerungen")
    .select("platten(id, titel, kuenstler, mbid, cover_url, songs)")
    .gte("gehoert_am", start.toISOString())
    .lt("gehoert_am", ende.toISOString());
  if (error) {
    recap.textContent = "Fehler: " + error.message;
    return;
  }
  if (data.length === 0) {
    recap.textContent = "In diesem Monat hast du noch keine Platte aufgelegt.";
    return;
  }

  // Für jede Platte zählen, wie oft sie lief
  const zaehler = {};
  for (const hoerung of data) {
    const platte = hoerung.platten;
    if (!zaehler[platte.id]) zaehler[platte.id] = { platte: platte, anzahl: 0 };
    zaehler[platte.id].anzahl++;
  }
  const rangliste = Object.values(zaehler).sort((a, b) => b.anzahl - a.anzahl);

  recap.innerHTML = "";

  // Platte des Monats mit großem Cover
  const nr1 = rangliste[0];
  const ueberschrift = document.createElement("h3");
  ueberschrift.textContent = "Deine Platte des Monats";
  recap.append(ueberschrift);
  const nr1Cover = coverBildElement(nr1.platte, 400, 200);
  if (nr1Cover) recap.append(nr1Cover);
  const nr1Text = document.createElement("p");
  nr1Text.textContent = nr1.platte.kuenstler + " – " + nr1.platte.titel + " · " + nr1.anzahl + "×";
  recap.append(nr1Text);

  // Hörzeit: Länge aller Songs jeder aufgelegten Platte zusammenzählen
  let minuten = 0;
  for (const hoerung of data) {
    for (const song of hoerung.platten.songs || []) {
      minuten += (song.laenge || 0) / 60000;
    }
  }
  const stunden = Math.floor(minuten / 60);
  const restMinuten = Math.round(minuten % 60);

  const zahlen = document.createElement("p");
  zahlen.textContent = data.length + "× aufgelegt · " + rangliste.length
    + " verschiedene Platten · ca. " + stunden + " Std. " + restMinuten + " Min. Hörzeit";
  recap.append(zahlen);

  const top5 = document.createElement("ol");
  for (const eintrag of rangliste.slice(0, 5)) {
    const zeile = document.createElement("li");
    zeile.textContent = eintrag.platte.kuenstler + " – " + eintrag.platte.titel
      + " · " + eintrag.anzahl + "×";
    top5.append(zeile);
  }
  recap.append(top5);
}


// ---------- Navigation ----------

const menue = document.getElementById("menue");

// Kachel antippen: Startseite ausblenden, Bereich einblenden
for (const kachel of menue.querySelectorAll("button")) {
  kachel.addEventListener("click", () => {
    menue.hidden = true;
    document.getElementById(kachel.dataset.ziel).hidden = false;
    window.scrollTo(0, 0);
  });
}

// Zurück: Bereich ausblenden, Startseite einblenden
for (const knopf of document.querySelectorAll(".zurueck")) {
  knopf.addEventListener("click", () => {
    knopf.parentElement.hidden = true;
    menue.hidden = false;
    window.scrollTo(0, 0);
  });
}
