
// =========================================================
// Entdecken: Album-Vorschläge über ListenBrainz
// Zwei Listen: "Beliebt" (bekannte Künstler) und "Geheimtipps"
// (kostenlos, braucht einen User-Token – von den Machern von MusicBrainz)
// =========================================================

let vorschlaegeGeladen = false;

// Kachel "Entdecken" antippen: Vorschläge laden (nur beim ersten Mal)
document.querySelector('[data-ziel="bereich-entdecken"]').addEventListener("click", () => {
  if (!vorschlaegeGeladen) ladeVorschlaege();
});

// Die zwei Arten von Vorschlägen:
// "easy" = naheliegende Künstler, "hard" = weiter weg und weniger bekannt
const ARTEN = [
  { id: "beliebt", modus: "easy", popVon: 0, popBis: 100 },
  { id: "geheim", modus: "hard", popVon: 0, popBis: 50 },
];
const PRO_KUENSTLER = 2; // Vorschläge pro Lieblingskünstler und Art

// Kurz warten (MusicBrainz erlaubt nur ca. 1 Anfrage pro Sekunde)
function warte(ms) {
  return new Promise((fertig) => setTimeout(fertig, ms));
}

async function holeJson(url, optionen) {
  let antwort = await fetch(url, optionen);
  if (antwort.status === 503 || antwort.status === 429) {
    // Zu viele Anfragen: kurz warten und einmal neu versuchen
    await warte(2500);
    antwort = await fetch(url, optionen);
  }
  if (!antwort.ok) {
    const dienst = url.includes("listenbrainz") ? "ListenBrainz" : "MusicBrainz";
    throw new Error(dienst + " meldet Fehler " + antwort.status);
  }
  return antwort.json();
}

async function ladeVorschlaege() {
  const status = document.getElementById("vorschlaege-status");
  for (const art of ARTEN) document.getElementById("vorschlaege-" + art.id).innerHTML = "";
  status.textContent = "Suche Alben, die dir gefallen könnten …";

  // 1. Deine Platten, sortiert nach "wie oft gehört"
  const { data, error } = await db
    .from("platten")
    .select("kuenstler, mbid, hoerungen(count)")
    .not("mbid", "is", null);
  if (error) {
    status.textContent = "Fehler: " + error.message;
    return;
  }
  data.sort((a, b) => (b.hoerungen[0]?.count || 0) - (a.hoerungen[0]?.count || 0));

  // Deine Top-3-Künstler (jeder nur einmal)
  const startKuenstler = [];
  for (const platte of data) {
    if (startKuenstler.some((k) => k.name === platte.kuenstler)) continue;
    startKuenstler.push({ name: platte.kuenstler, releaseMbid: platte.mbid });
    if (startKuenstler.length === 3) break;
  }
  if (startKuenstler.length === 0) {
    status.textContent = "Füg erst ein paar Platten über die Suche hinzu.";
    return;
  }

  // 2. ListenBrainz-Token aus deinen Einstellungen in Supabase holen.
  //    So steht er nicht im öffentlichen Code auf GitHub.
  const einstellungen = await db.from("einstellungen").select("listenbrainz_token").maybeSingle();
  const token = einstellungen.data?.listenbrainz_token;
  if (!token) {
    status.textContent = "Kein ListenBrainz-Token gefunden. Trag ihn in Supabase in die Tabelle einstellungen ein.";
    return;
  }
  const listenbrainz = { headers: { Authorization: "Token " + token.trim() } };

  const pruefung = await fetch("https://api.listenbrainz.org/1/validate-token", listenbrainz)
    .then((antwort) => antwort.json())
    .catch(() => null);
  if (!pruefung || !pruefung.valid) {
    status.textContent = "ListenBrainz akzeptiert deinen Token nicht. Kopier ihn nochmal von listenbrainz.org/settings.";
    return;
  }

  const eigeneKuenstler = new Set(data.map((p) => p.kuenstler.toLowerCase()));
  const schonDabei = new Set();
  const vorschlaege = { beliebt: [], geheim: [] };

  for (let i = 0; i < startKuenstler.length; i++) {
    const start = startKuenstler[i];
    status.textContent = "Suche Vorschläge … (" + (i + 1) + " von " + startKuenstler.length + ")";

    // 3. Künstler-ID über die gespeicherte Platten-ID holen (MusicBrainz)
    let kuenstlerId;
    try {
      const release = await holeJson(
        "https://musicbrainz.org/ws/2/release/" + start.releaseMbid + "?inc=artist-credits&fmt=json"
      );
      kuenstlerId = release["artist-credit"][0].artist.id;
    } catch (fehler) {
      console.warn(start.name, fehler.message);
      continue; // diesen Künstler überspringen, mit dem nächsten weitermachen
    }
    await warte(1100);

    // 4. Für jede Art ähnliche Künstler suchen (ListenBrainz)
    for (const art of ARTEN) {
      try {
        const aehnlich = await holeJson(
          "https://api.listenbrainz.org/1/lb-radio/artist/" + kuenstlerId
          + "?mode=" + art.modus
          + "&max_similar_artists=10&max_recordings_per_artist=1"
          + "&pop_begin=" + art.popVon + "&pop_end=" + art.popBis,
          listenbrainz
        );
        const aufnahmen = (Array.isArray(aehnlich) ? aehnlich : Object.values(aehnlich)).flat();

        let gefunden = 0;
        for (const aufnahme of aufnahmen) {
          const id = aufnahme.similar_artist_mbid;
          const name = aufnahme.similar_artist_name;
          if (!id || !name || id === kuenstlerId) continue;          // der Künstler selbst
          if (eigeneKuenstler.has(name.toLowerCase())) continue;     // hast du schon
          if (schonDabei.has(id)) continue;                          // schon vorgeschlagen
          schonDabei.add(id);

          // 5. Das beliebteste Album dieses Künstlers
          const antwort = await holeJson(
            "https://api.listenbrainz.org/1/popularity/top-release-groups-for-artist/" + id,
            listenbrainz
          );
          const alben = Array.isArray(antwort) ? antwort : (antwort.payload || antwort.release_groups || []);
          const album = alben.find((a) => a.release_group?.type === "Album") || alben[0];
          if (!album) continue;

          vorschlaege[art.id].push({ album: album, kuenstler: name, weil: start.name });
          gefunden++;
          if (gefunden === PRO_KUENSTLER) break;
        }
      } catch (fehler) {
        // Klappt eine Art nicht, läuft die andere trotzdem weiter
        console.warn(art.id, fehler.message);
      }
    }
  }

  if (vorschlaege.beliebt.length + vorschlaege.geheim.length === 0) {
    status.textContent = "Gerade keine Vorschläge gefunden. Versuch es in ein paar Minuten nochmal.";
    return;
  }

  vorschlaegeGeladen = true;
  status.textContent = "Tipp auf ein Album, um in Apple Music reinzuhören.";
  for (const art of ARTEN) zeigeVorschlaege(art.id, vorschlaege[art.id]);
}

function zeigeVorschlaege(artId, liste) {
  const box = document.getElementById("vorschlaege-" + artId);
  box.innerHTML = "";

  if (liste.length === 0) {
    box.textContent = "Diesmal nichts gefunden.";
    return;
  }

  for (const v of liste) {
    const rg = v.album.release_group || v.album.release || {};

    const karte = document.createElement("a");
    karte.className = "vorschlag";
    karte.href = "https://music.apple.com/de/search?term=" + encodeURIComponent(v.kuenstler + " " + rg.name);
    karte.target = "_blank";

    if (rg.caa_id && rg.caa_release_mbid) {
      const cover = document.createElement("img");
      cover.src = "https://coverartarchive.org/release/" + rg.caa_release_mbid + "/" + rg.caa_id + "-250.jpg";
      cover.onerror = () => cover.remove();
      karte.append(cover);
    }

    const titel = document.createElement("strong");
    titel.textContent = rg.name || "Unbekanntes Album";
    const kuenstler = document.createElement("span");
    kuenstler.textContent = v.kuenstler;
    const grund = document.createElement("small");
    grund.textContent = "Weil du " + v.weil + " hörst";

    karte.append(titel, kuenstler, grund);
    box.append(karte);
  }
}
