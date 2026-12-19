// =========================================================
// Songs & Texte der Platte, die gerade läuft
//
// Unter "Läuft gerade" klappt ein Button die Songliste auf.
// Tippst du auf einen Song, holen wir den Liedtext von LRCLIB
// (lrclib.net – freie Liedtext-Datenbank, ohne Anmeldung).
// =========================================================

const texteKnopf = document.getElementById("texte-knopf");
const texteBox = document.getElementById("laeuft-texte");
const texteSpeicher = new Map(); // "Künstler|Song" → Text (damit nichts doppelt geladen wird)

texteKnopf.addEventListener("click", async () => {
  if (!texteBox.hidden) {
    schliesseTexte();
    return;
  }
  texteBox.hidden = false;
  texteKnopf.textContent = "Songs & Texte ausblenden";
  texteBox.textContent = "Lade Songs …";

  // Die zuletzt aufgelegte Platte holen (wie bei "Läuft gerade"), diesmal mit Songs
  const { data, error } = await db
    .from("hoerungen")
    .select("platten(titel, kuenstler, songs)")
    .order("gehoert_am", { ascending: false })
    .limit(1);
  if (error || !data.length || !data[0].platten) {
    texteBox.textContent = "Keine Platte gefunden.";
    return;
  }
  zeigeSongliste(data[0].platten);
});

function schliesseTexte() {
  texteBox.hidden = true;
  texteBox.innerHTML = "";
  texteKnopf.textContent = "Songs & Texte";
}

// Wird eine andere Platte aufgelegt, klappen wir die alte Liste zu
new MutationObserver(schliesseTexte).observe(document.getElementById("laeuft-titel"), {
  childList: true, characterData: true, subtree: true,
});

function zeigeSongliste(platte) {
  texteBox.innerHTML = "";
  const songs = platte.songs || [];
  if (songs.length === 0) {
    texteBox.textContent = "Für diese Platte sind keine Songs gespeichert.";
    return;
  }
  const liste = document.createElement("ol");
  liste.className = "texte-liste";
  for (const song of songs) {
    const eintrag = document.createElement("li");
    const knopf = document.createElement("button");
    knopf.className = "texte-song";
    knopf.textContent = song.titel;
    const text = document.createElement("div");
    text.className = "liedtext";
    text.hidden = true;
    knopf.addEventListener("click", () => zeigeLiedtext(platte, song, text));
    eintrag.append(knopf, text);
    liste.append(eintrag);
  }
  texteBox.append(liste);
}

async function zeigeLiedtext(platte, song, feld) {
  if (!feld.hidden) {
    feld.hidden = true; // nochmal antippen = zuklappen
    return;
  }
  feld.hidden = false;
  feld.textContent = "Suche Liedtext …";
  try {
    feld.textContent = await holeLiedtext(platte.kuenstler, song.titel, platte.titel);
  } catch (fehler) {
    console.warn(fehler.message);
    feld.textContent = "Liedtexte sind gerade nicht erreichbar.";
  }
}

async function holeLiedtext(kuenstler, songtitel, album) {
  const schluessel = kuenstler + "|" + songtitel;
  if (texteSpeicher.has(schluessel)) return texteSpeicher.get(schluessel);

  // 1. Genau passender Eintrag (Künstler + Song + Album)
  let treffer = await lrclib("get", { artist_name: kuenstler, track_name: songtitel, album_name: album });
  // 2. Sonst: suchen und den ersten Treffer mit Text nehmen
  if (!treffer) {
    const liste = await lrclib("search", { artist_name: kuenstler, track_name: songtitel });
    treffer = (liste || []).find((t) => t.plainLyrics || t.syncedLyrics || t.instrumental) || null;
  }

  let text;
  if (treffer?.instrumental) text = "♪ Instrumental – ohne Text";
  else if (treffer?.plainLyrics) text = treffer.plainLyrics.trim();
  else if (treffer?.syncedLyrics) text = treffer.syncedLyrics.replace(/\[[^\]]*\]\s?/g, "").trim();
  else text = "Kein Text gefunden.";

  texteSpeicher.set(schluessel, text);
  return text;
}

// Anfrage an LRCLIB. Gibt null zurück, wenn nichts gefunden wurde (404).
async function lrclib(art, parameter, versuch = 1) {
  const url = "https://lrclib.net/api/" + art + "?" + new URLSearchParams(parameter);
  const antwort = await fetch(url);
  if (antwort.status === 404) return null;
  if (antwort.status === 503 && versuch < 3) {
    // Überlastet: kurz warten und nochmal
    await new Promise((weiter) => setTimeout(weiter, 1000 * versuch));
    return lrclib(art, parameter, versuch + 1);
  }
  if (!antwort.ok) throw new Error("LRCLIB-Fehler " + antwort.status);
  return antwort.json();
}
