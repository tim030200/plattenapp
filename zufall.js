
// =========================================================
// "Was lege ich heute auf?" – Zufallsvorschlag aus deiner Sammlung.
// Platten, die du lange nicht gehört hast, kommen öfter dran.
// =========================================================

let letzteWahl = null; // damit "Nochmal" nicht direkt dieselbe Platte zeigt

const zufallKnopf = document.getElementById("zufall-knopf");

// Der Button schaltet um: zu → Platte aussuchen, offen → wieder schließen
zufallKnopf.addEventListener("click", () => {
  if (document.getElementById("zufall").hidden) {
    waehleZufallsplatte();
  } else {
    schliesseZufall();
  }
});

function schliesseZufall() {
  document.getElementById("zufall").hidden = true;
  zufallKnopf.textContent = "Was lege ich heute auf?";
}

async function waehleZufallsplatte() {
  const box = document.getElementById("zufall");
  box.hidden = false;
  zufallKnopf.textContent = "Schließen";
  box.textContent = "Ich such was raus …";

  // Alle Platten mit allen Zeitpunkten, an denen sie liefen
  const { data, error } = await db.from("platten").select("*, hoerungen(gehoert_am)");
  if (error) {
    box.textContent = "Fehler: " + error.message;
    return;
  }
  if (data.length === 0) {
    box.textContent = "Deine Sammlung ist noch leer.";
    return;
  }

  // Gewicht pro Platte: je länger nicht gehört, desto größer die Chance
  const jetzt = Date.now();
  const kandidaten = data.map((platte) => {
    const zeiten = platte.hoerungen.map((h) => new Date(h.gehoert_am).getTime());
    const zuletzt = zeiten.length > 0 ? Math.max(...zeiten) : null;
    const tage = zuletzt ? (jetzt - zuletzt) / 86400000 : null; // 86.400.000 ms = 1 Tag

    let gewicht = tage === null ? 90 : Math.min(tage, 60); // nie gehört: extra große Chance
    if (platte.id === letzteWahl && data.length > 1) gewicht = 0;
    return { platte: platte, tage: tage, gewicht: gewicht };
  });

  // Gewichtete Zufallsauswahl – wie ein Glücksrad mit unterschiedlich großen Feldern
  const summe = kandidaten.reduce((zwischensumme, k) => zwischensumme + k.gewicht, 0);
  let wurf = Math.random() * summe;
  let gewaehlt = kandidaten[kandidaten.length - 1];
  for (const k of kandidaten) {
    wurf -= k.gewicht;
    if (wurf <= 0) {
      gewaehlt = k;
      break;
    }
  }

  letzteWahl = gewaehlt.platte.id;
  zeigeZufallsplatte(gewaehlt.platte, gewaehlt.tage);
}

function zeigeZufallsplatte(platte, tage) {
  const box = document.getElementById("zufall");
  box.innerHTML = "";

  if (platte.mbid) {
    const cover = document.createElement("img");
    cover.src = "https://coverartarchive.org/release/" + platte.mbid + "/front-250";
    cover.onerror = () => cover.remove();
    box.append(cover);
  }

  const titel = document.createElement("strong");
  titel.textContent = platte.titel;
  const kuenstler = document.createElement("span");
  kuenstler.textContent = platte.kuenstler;

  const info = document.createElement("small");
  if (tage === null) {
    info.textContent = "Noch nie gehört";
  } else if (tage < 1) {
    info.textContent = "Heute schon gehört";
  } else {
    const ganzeTage = Math.floor(tage);
    info.textContent = "Zuletzt vor " + ganzeTage + (ganzeTage === 1 ? " Tag" : " Tagen");
  }

  const auflegen = document.createElement("button");
  auflegen.textContent = "▶ Auflegen";
  auflegen.addEventListener("click", async () => {
    await legeAuf(platte); // die Funktion aus app.js
    schliesseZufall();
    window.scrollTo(0, 0);
  });

  const nochmal = document.createElement("button");
  nochmal.textContent = "Nochmal";
  nochmal.className = "zweitrangig";
  nochmal.addEventListener("click", waehleZufallsplatte);

  const knoepfe = document.createElement("div");
  knoepfe.className = "zufall-knoepfe";
  knoepfe.append(auflegen, nochmal);

  const text = document.createElement("div");
  text.append(titel, kuenstler, info, knoepfe);
  box.append(text);
}
