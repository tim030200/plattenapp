// =========================================================
// Zufalls-Playlist: mischt Songs von deinen Platten und lässt
// den Kurzbefehl "Platten-Mix" daraus eine Apple-Music-Playlist bauen.
//
// Warum ein Kurzbefehl? Eine Web-App darf keine Playlists in Apple Music
// anlegen (dafür bräuchte man ein Entwicklerkonto für 99 € im Jahr).
// Ein Kurzbefehl auf deinem iPhone darf das aber.
// =========================================================

const KURZBEFEHL = "Platten-Mix"; // so muss der Kurzbefehl in der Kurzbefehle-App heißen
const MAX_PRO_PLATTE = 2;         // höchstens 2 Songs von derselben Platte

let playlistPlatten = []; // alle Platten mit Songs
let playlistAuswahl = []; // die gerade gemischten Songs

const playlistInfo = document.getElementById("playlist-info");
const playlistListe = document.getElementById("playlist-songs");
const playlistAnzahl = document.getElementById("playlist-anzahl");
const playlistOrdner = document.getElementById("playlist-ordner");

// Wenn der Bereich geöffnet wird: Platten laden und gleich einmal mischen
document.querySelector('[data-ziel="bereich-playlist"]').addEventListener("click", async () => {
  playlistInfo.textContent = "Lade deine Platten …";
  playlistListe.innerHTML = "";

  const { data, error } = await db.from("platten").select("id, titel, kuenstler, mbid, cover_url, songs, ordner_id");
  if (error) {
    playlistInfo.textContent = "Fehler: " + error.message;
    return;
  }
  playlistPlatten = data.filter((p) => (p.songs || []).length > 0);

  // Ordner-Auswahl füllen (alleOrdner und ladeOrdner() kommen aus ordner.js)
  await ladeOrdner();
  const gewaehlt = playlistOrdner.value;
  playlistOrdner.innerHTML = "";
  playlistOrdner.append(new Option("Allen Platten", ""));
  for (const ordner of alleOrdner) playlistOrdner.append(new Option(ordner.name, ordner.id));
  playlistOrdner.value = gewaehlt;

  mischePlaylist();
});

playlistAnzahl.addEventListener("change", mischePlaylist);
playlistOrdner.addEventListener("change", mischePlaylist);
document.getElementById("playlist-mischen").addEventListener("click", mischePlaylist);
document.getElementById("playlist-anlegen").addEventListener("click", legePlaylistAn);

function mischePlaylist() {
  const ordner = playlistOrdner.value;
  const platten = playlistPlatten.filter((p) => !ordner || p.ordner_id === ordner);

  // Alle Songs in einen großen Topf – Vinyl-Seite und Nummer brauchen wir nicht
  const topf = [];
  for (const platte of platten) {
    for (const song of platte.songs) {
      if (song.titel) topf.push({ titel: song.titel, platte: platte });
    }
  }
  mischeListe(topf);

  // Der Reihe nach rausnehmen, aber höchstens 2 Songs pro Platte,
  // damit die Playlist schön abwechslungsreich wird
  const anzahl = Number(playlistAnzahl.value);
  const proPlatte = {};
  playlistAuswahl = [];
  for (const song of topf) {
    if (playlistAuswahl.length >= anzahl) break;
    const schon = proPlatte[song.platte.id] || 0;
    if (schon >= MAX_PRO_PLATTE) continue;
    proPlatte[song.platte.id] = schon + 1;
    playlistAuswahl.push(song);
  }
  // Reicht das nicht (kleiner Ordner), füllen wir mit weiteren Songs auf
  for (const song of topf) {
    if (playlistAuswahl.length >= anzahl) break;
    if (!playlistAuswahl.includes(song)) playlistAuswahl.push(song);
  }
  mischeListe(playlistAuswahl); // sonst stehen die aufgefüllten Songs alle am Ende

  zeigePlaylist(platten.length);
}

// Fisher-Yates: jede Reihenfolge ist gleich wahrscheinlich (wie in entdecken.js)
function mischeListe(liste) {
  for (let i = liste.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
}

function zeigePlaylist(plattenAnzahl) {
  playlistListe.innerHTML = "";
  if (playlistAuswahl.length === 0) {
    playlistInfo.textContent = "Hier gibt es noch keine Platten mit Songs.";
    return;
  }

  const wunsch = Number(playlistAnzahl.value);
  const platten = new Set(playlistAuswahl.map((s) => s.platte.id)).size;
  playlistInfo.textContent = playlistAuswahl.length + " Songs von " + platten
    + (platten === 1 ? " Platte" : " Platten")
    + (playlistAuswahl.length < wunsch ? " – mehr Songs gibt es hier nicht" : "");

  for (const song of playlistAuswahl) {
    const zeile = document.createElement("li");
    const cover = coverBildElement(song.platte, 120, 40); // aus cover.js
    if (cover) zeile.append(cover);

    const text = document.createElement("div");
    text.className = "song-text";
    const titel = document.createElement("strong");
    titel.textContent = song.titel;
    const kuenstler = document.createElement("span");
    kuenstler.textContent = song.platte.kuenstler + " · " + song.platte.titel;
    text.append(titel, kuenstler);

    zeile.append(text);
    playlistListe.append(zeile);
  }
}

// Übergibt die Songs an den Kurzbefehl – eine Zeile pro Song: "Songtitel|Künstler".
// Der Kurzbefehl trennt am "|" und sucht in der Apple-Music-Mediathek
// nach Titel enthält … UND Künstler:in enthält … ("Musik suchen").
function sauber(text) {
  return String(text || "").replace(/\|/g, " ").replace(/\s+/g, " ").trim();
}

function legePlaylistAn() {
  if (playlistAuswahl.length === 0) return;
  const text = playlistAuswahl
    .map((song) => sauber(song.titel) + "|" + sauber(song.platte.kuenstler))
    .join("\n");
  window.location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent(KURZBEFEHL)
    + "&input=text&text=" + encodeURIComponent(text);
}
