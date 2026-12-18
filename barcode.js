// =========================================================
// Barcode scannen: Kamera auf den Strichcode der Plattenhülle halten,
// die App sucht genau diese Pressung bei MusicBrainz.
// =========================================================
 
const scanKnopf = document.getElementById("scan-knopf");
const scanner = document.getElementById("scanner");
const scanVideo = document.getElementById("scan-video");
const scanStatus = document.getElementById("scan-status");
const scanFormular = document.getElementById("scan-eingabe");
 
let scanStream = null;   // die laufende Kamera
let scanLaeuft = false;  // true, solange wir nach einem Barcode suchen
let scanErkenner = null; // der BarcodeDetector (einmal anlegen reicht)
let scanFehler = 0;      // wie oft das Erkennen hintereinander schiefging
 
// Diese Strichcode-Arten stehen auf Plattenhüllen
const FORMATE = ["ean_13", "upc_a", "ean_8", "upc_e"];
 
scanKnopf.addEventListener("click", () => {
  if (scanLaeuft) stoppeScanner();
  else starteScanner();
});
document.getElementById("scan-abbrechen").addEventListener("click", stoppeScanner);
 
// Wer den Bereich mit "‹ Zurück" verlässt, soll keine laufende Kamera zurücklassen
document.querySelector("#bereich-hinzufuegen .zurueck").addEventListener("click", stoppeScanner);
 
// Falls die Kamera nicht will: Nummer unter dem Strichcode von Hand eintippen
scanFormular.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = scanFormular.querySelector("input").value.replace(/\D/g, "");
  if (code.length < 8) {
    scanStatus.textContent = "Ein Barcode hat 8 bis 13 Ziffern.";
    return;
  }
  stoppeScanner();
  sucheBarcode(code);
});
 
async function starteScanner() {
  if (!("BarcodeDetector" in window)) {
    zeigeScanFehler("Der Barcode-Leser konnte nicht geladen werden. Tipp die Nummer unter dem Strichcode einfach ein.");
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    zeigeScanFehler("Dieser Browser kann nicht auf die Kamera zugreifen. Tipp die Nummer einfach ein.");
    return;
  }
 
  scanner.hidden = false;
  scanVideo.hidden = false;
  scanKnopf.textContent = "Scannen beenden";
  scanStatus.textContent = "Kamera startet …";
  treffer.innerHTML = "";
 
  try {
    // "environment" = die Kamera auf der Rückseite
    scanStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (fehler) {
    zeigeScanFehler(fehler.name === "NotAllowedError"
      ? "Die App darf die Kamera nicht benutzen. Erlaub es in den iPhone-Einstellungen unter Safari → Kamera, oder tipp die Nummer ein."
      : "Kamera nicht verfügbar (" + fehler.name + "). Tipp die Nummer einfach ein.");
    return;
  }
 
  scanVideo.srcObject = scanStream;
  await scanVideo.play();
 
  scanErkenner ||= new BarcodeDetector({ formats: FORMATE });
  scanLaeuft = true;
  scanFehler = 0;
  scanStatus.textContent = "Halt den Strichcode auf der Rückseite der Hülle in den Rahmen.";
  sucheImBild();
}
 
// Schaut sich immer wieder das aktuelle Kamerabild an, bis ein Barcode drin ist
async function sucheImBild() {
  if (!scanLaeuft) return;
  try {
    const gefunden = await scanErkenner.detect(scanVideo);
    if (gefunden.length > 0 && scanLaeuft) {
      const code = gefunden[0].rawValue;
      if (navigator.vibrate) navigator.vibrate(80); // kurzes Brummen (nur Android)
      stoppeScanner();
      sucheBarcode(code);
      return;
    }
    scanFehler = 0;
  } catch (fehler) {
    // Ein einzelnes kaputtes Bild ist egal. Klappt es aber ein paar Sekunden lang
    // gar nicht, ist der Barcode-Leser kaputt (z. B. nicht fertig geladen).
    scanFehler++;
    if (scanFehler > 20) {
      console.error("Barcode-Leser:", fehler);
      zeigeScanFehler("Der Barcode-Leser funktioniert gerade nicht. Tipp die Nummer unter dem Strichcode einfach ein.");
      return;
    }
  }
  setTimeout(sucheImBild, 150); // gut 6 Bilder pro Sekunde reichen locker
}
 
function stoppeScanner() {
  scanLaeuft = false;
  if (scanStream) {
    for (const spur of scanStream.getTracks()) spur.stop(); // Kamera wirklich ausschalten
    scanStream = null;
  }
  scanVideo.srcObject = null;
  scanner.hidden = true;
  scanKnopf.textContent = "📷 Barcode scannen";
}
 
function zeigeScanFehler(text) {
  stoppeScanner();
  scanner.hidden = false;
  scanVideo.hidden = true; // nur Fehlertext und Eingabefeld zeigen
  scanStatus.textContent = text;
}
 
// ---------- Barcode bei MusicBrainz nachschlagen ----------
 
async function sucheBarcode(code) {
  treffer.textContent = "Suche Barcode " + code + " …";
 
  // Amerikanische Platten haben 12 Ziffern (UPC), europäische 13 (EAN).
  // Ein UPC steckt im EAN mit einer 0 davor – darum suchen wir beide Schreibweisen.
  const varianten = new Set([code]);
  if (code.length === 12) varianten.add("0" + code);
  if (code.length === 13 && code.startsWith("0")) varianten.add(code.slice(1));
  const anfrage = [...varianten].map((v) => "barcode:" + v).join(" OR ");
  const url = "https://musicbrainz.org/ws/2/release/?fmt=json&limit=10&query=" + encodeURIComponent(anfrage);
 
  let daten;
  try {
    const antwort = await musicbrainz(url, treffer); // aus app.js, wartet bei Bedarf
    if (!antwort.ok) throw new Error("MusicBrainz-Fehler " + antwort.status);
    daten = await antwort.json();
  } catch (fehler) {
    treffer.textContent = fehler.message + ". Versuch es gleich nochmal.";
    return;
  }
 
  // Nur echte Treffer (die Suche liefert sonst auch ähnliche Nummern)
  const releases = daten.releases.filter((r) => varianten.has(r.barcode));
  if (releases.length === 0) {
    // MusicBrainz kennt die Nummer nicht. Dann fragen wir andere Dienste,
    // WELCHES Album das ist, und suchen es danach ganz normal bei MusicBrainz.
    treffer.textContent = "MusicBrainz kennt " + code + " nicht, frage Apple Music und Discogs …";
    const album = (await fragAppleMusic([...varianten])) || (await fragDiscogs(code));
    if (album) {
      document.getElementById("such-kuenstler").value = album.kuenstler;
      document.getElementById("such-album").value = album.titel;
      suche.requestSubmit(); // die normale Suche aus app.js
      return;
    }
    treffer.innerHTML = "";
    const hinweis = document.createElement("li");
    hinweis.textContent = "Barcode " + code + " kennt leider keiner der Dienste."
      + (discogsOhneToken ? " Mit einem Discogs-Token findet die App viel mehr Platten." : "")
      + " Such die Platte oben über Künstler und Album.";
    treffer.append(hinweis);
    zeigeWeiterScannen();
    return;
  }
 
  // Welche Platten hast du schon? Dann gibt's keinen doppelten Eintrag.
  const { data: vorhanden } = await db
    .from("platten")
    .select("mbid")
    .in("mbid", releases.map((r) => r.id));
  const schonDa = new Set((vorhanden || []).map((p) => p.mbid));
 
  treffer.innerHTML = "";
  for (const release of releases) {
    const cover = document.createElement("img");
    cover.src = "https://coverartarchive.org/release/" + release.id + "/front-250";
    cover.width = 60;
    cover.onerror = () => cover.remove();
 
    const formate = (release.media || []).map((m) => m.format || "?").join(" + ");
    const jahr = (release.date || "????").slice(0, 4);
    const text = document.createElement("span");
    text.textContent = release["artist-credit"][0].name + " – " + release.title
      + " (" + jahr + (formate ? ", " + formate : "") + ")";
 
    const knopf = document.createElement("button");
    if (schonDa.has(release.id)) {
      knopf.textContent = "✓ Schon in deiner Sammlung";
      knopf.disabled = true;
    } else {
      knopf.textContent = "Hinzufügen";
      knopf.addEventListener("click", () => fuegeHinzu(release, knopf)); // aus app.js
    }
 
    const eintrag = document.createElement("li");
    eintrag.append(cover, text, knopf);
    treffer.append(eintrag);
  }
  zeigeWeiterScannen();
}
 
// Praktisch bei einem ganzen Stapel neuer Platten
function zeigeWeiterScannen() {
  const zeile = document.createElement("li");
  zeile.className = "scan-weiter";
  const knopf = document.createElement("button");
  knopf.className = "zweitrangig";
  knopf.textContent = "📷 Nächste Platte scannen";
  knopf.addEventListener("click", starteScanner);
  zeile.append(knopf);
  treffer.append(zeile);
}
 
 
// ---------- Plan B: Wer kennt den Barcode sonst? ----------
 
// Apple Music kennt die Barcodes vieler Alben (kostenlos, ohne Anmeldung).
// itunes() kommt aus applemusic.js.
async function fragAppleMusic(varianten) {
  for (const v of varianten) {
    try {
      const daten = await itunes("https://itunes.apple.com/lookup?country=de&entity=album&upc=" + v);
      const album = daten.results.find((r) => r.collectionName);
      if (album) {
        return { kuenstler: album.artistName, titel: aufraeumen(album.collectionName) };
      }
    } catch (fehler) {
      // Apple nicht erreichbar: weiter mit Discogs
    }
  }
  return null;
}
 
// Discogs ist DIE Datenbank für Vinyl und kennt fast jede Pressung.
// Dafür braucht es einen kostenlosen Token (steht in der Tabelle einstellungen).
let discogsOhneToken = false;
 
async function fragDiscogs(code) {
  const { data, error } = await db.from("einstellungen").select("discogs_token").maybeSingle();
  const token = data?.discogs_token;
  discogsOhneToken = !!error || !token;
  if (discogsOhneToken) return null;
 
  try {
    const url = "https://api.discogs.com/database/search?type=release&per_page=5&barcode="
      + encodeURIComponent(code) + "&token=" + encodeURIComponent(token.trim());
    const antwort = await fetch(url);
    if (!antwort.ok) return null;
    const daten = await antwort.json();
    const release = daten.results?.[0];
    if (!release) return null;
    // Discogs schreibt "Künstler - Album", manchmal mit "(2)" oder "*" am Künstler
    const [kuenstler, ...rest] = release.title.split(" - ");
    return {
      kuenstler: kuenstler.replace(/\s*\(\d+\)$/, "").replace(/\*$/, ""),
      titel: aufraeumen(rest.join(" - ")),
    };
  } catch (fehler) {
    return null;
  }
}
 
// "Stick Season (Deluxe Edition)" → "Stick Season", damit MusicBrainz es sicher findet
function aufraeumen(titel) {
  return titel.replace(/\s*[\(\[].*?[\)\]]\s*/g, " ").replace(/\s*-\s*(Single|EP)$/i, "").trim();
}
 