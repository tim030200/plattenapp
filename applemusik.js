
// =========================================================
// Songs und Alben direkt in Apple Music öffnen
//
// Problem: Apple-Music-Suchlinks öffnen auf dem iPhone zwar die
// Musik-App, suchen dort aber nicht. Darum holen wir uns über die
// iTunes-Suche den GENAUEN Link zum Song und öffnen ihn mit
// music://, das führt direkt in die Musik-App.
// =========================================================

const appleLinks = new Map(); // Zwischenspeicher: Platten-ID → Song-Links

// iTunes erlaubt keine normalen fetch-Anfragen aus dem Browser (kein CORS).
// Es bietet aber JSONP an: Die Antwort kommt als kleines Skript zurück,
// das eine Funktion von uns mit den Daten aufruft.
function itunes(url) {
  return new Promise((fertig, fehler) => {
    const name = "itunesAntwort" + Math.random().toString(36).slice(2);
    const skript = document.createElement("script");
    const aufraeumen = () => {
      delete window[name];
      skript.remove();
    };
    window[name] = (daten) => {
      aufraeumen();
      fertig(daten);
    };
    skript.onerror = () => {
      aufraeumen();
      fehler(new Error("iTunes ist gerade nicht erreichbar"));
    };
    skript.src = url + "&callback=" + name;
    document.head.append(skript);
  });
}

// Titel vergleichbar machen: klein, ohne Klammern, ohne Sonderzeichen
// Aus "Stick Season (Forever)" wird "stickseason"
function vereinfache(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, "")
    .replace(/[^a-z0-9äöüß]/g, "");
}

// Gleich oder fängt mit dem anderen an?
function passtZu(a, b) {
  if (!a || !b) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

// https://music.apple.com/… → music://music.apple.com/… öffnet direkt die Musik-App
function zuMusicApp(url) {
  return url.replace(/^https:\/\//, "music://").replace(/[?&]uo=\d+/, "");
}


// ---------- Songs einer Platte ----------

// Wird aufgerufen, wenn du ein Album in deiner Sammlung aufklappst
async function verlinkeAppleMusic(platte, songliste) {
  if (!appleLinks.has(platte.id)) {
    try {
      appleLinks.set(platte.id, await sucheAppleLinks(platte));
    } catch (fehler) {
      console.warn(fehler.message);
      appleLinks.set(platte.id, []);
    }
  }
  const gefunden = appleLinks.get(platte.id);

  songliste.querySelectorAll("a").forEach((link, i) => {
    if (gefunden[i]) {
      link.href = gefunden[i];
      link.removeAttribute("target");
    } else {
      // Nicht im Album gefunden: beim Antippen einzeln suchen
      link.onclick = (event) => {
        event.preventDefault();
        oeffneSong(platte.kuenstler, platte.songs[i].titel, link);
      };
    }
  });
}

async function sucheAppleLinks(platte) {
  const songs = platte.songs || [];
  const kuenstler = vereinfache(platte.kuenstler);
  const titel = vereinfache(platte.titel);

  // 1. Das Album bei iTunes finden
  const suche = await itunes(
    "https://itunes.apple.com/search?entity=album&country=de&limit=10&term="
    + encodeURIComponent(platte.kuenstler + " " + platte.titel)
  );
  const alben = suche.results.filter((a) => passtZu(vereinfache(a.artistName), kuenstler));
  const album = alben.find((a) => vereinfache(a.collectionName) === titel)
    || alben.find((a) => passtZu(vereinfache(a.collectionName), titel))
    || alben[0];
  if (!album) return songs.map(() => null);

  // 2. Alle Songs dieses Albums holen
  const antwort = await itunes(
    "https://itunes.apple.com/lookup?entity=song&country=de&id=" + album.collectionId
  );
  const tracks = antwort.results.filter((r) => r.wrapperType === "track");

  // 3. Jedem Song deiner Platte den passenden Apple-Music-Song zuordnen
  return songs.map((song) => {
    const name = vereinfache(song.titel);
    const treffer = tracks.find((t) => vereinfache(t.trackName) === name)
      || tracks.find((t) => passtZu(vereinfache(t.trackName), name));
    return treffer ? zuMusicApp(treffer.trackViewUrl) : null;
  });
}

// Einzelnen Song suchen und direkt öffnen
async function oeffneSong(kuenstler, songtitel, link) {
  try {
    const suche = await itunes(
      "https://itunes.apple.com/search?entity=song&country=de&limit=1&term="
      + encodeURIComponent(kuenstler + " " + songtitel)
    );
    if (suche.results.length > 0) {
      window.location.href = zuMusicApp(suche.results[0].trackViewUrl);
      return;
    }
  } catch (fehler) {
    console.warn(fehler.message);
  }
  if (!link.dataset.nichtGefunden) {
    link.dataset.nichtGefunden = "ja";
    link.append(" – nicht bei Apple Music gefunden");
  }
}


// ---------- Alben bei "Entdecken" ----------

// Ein Klick-Wächter für alle Vorschlags-Karten, auch für die, die erst später erscheinen
document.addEventListener("click", async (event) => {
  const karte = event.target.closest(".vorschlag");
  if (!karte) return;
  event.preventDefault();

  const begriff = new URL(karte.href).searchParams.get("term");
  try {
    const suche = await itunes(
      "https://itunes.apple.com/search?entity=album&country=de&limit=1&term=" + encodeURIComponent(begriff)
    );
    if (suche.results.length > 0) {
      window.location.href = zuMusicApp(suche.results[0].collectionViewUrl);
      return;
    }
  } catch (fehler) {
    console.warn(fehler.message);
  }
  karte.querySelector("small").textContent = "Nicht bei Apple Music gefunden";
});
