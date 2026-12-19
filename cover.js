// =========================================================
// Schnelle Cover
//
// Bisher kamen alle Cover vom Cover Art Archive. Das liegt beim Internet
// Archive (archive.org), und das ist oft sehr langsam. Apple Music hat fast
// jedes Cover auf einem superschnellen Server (mzstatic.com).
//
// Darum sucht die App jedes Cover EINMAL bei Apple und merkt sich den Link in
// der Spalte cover_url. Ab dann lädt sie direkt von Apple.
//   cover_url = null  → noch nicht gesucht
//   cover_url = ""    → Apple kennt das Album nicht, dann Cover Art Archive
//   cover_url = Link  → Apple-Cover, die Größe setzen wir selbst ein
// =========================================================
 
// Link zum Cover einer Platte in der gewünschten Größe (in Pixeln), oder null
function coverUrl(platte, groesse = 250) {
  if (platte.cover_url) {
    // Apple-Links enden auf z. B. "100x100bb.jpg" – die Zahl tauschen wir einfach aus
    return platte.cover_url.replace(/\d+x\d+bb/, groesse + "x" + groesse + "bb");
  }
  if (platte.mbid) {
    return "https://coverartarchive.org/release/" + platte.mbid + "/front-" + (groesse > 250 ? 500 : 250);
  }
  return null;
}
 
// Ersatz, falls das Apple-Cover mal nicht lädt
function coverErsatz(platte, groesse = 250) {
  return platte.cover_url && platte.mbid
    ? "https://coverartarchive.org/release/" + platte.mbid + "/front-" + (groesse > 250 ? 500 : 250)
    : null;
}
 
// Fertiges <img> mit Cover; wenn gar nichts lädt, verschwindet es
function coverBildElement(platte, groesse, breite) {
  const url = coverUrl(platte, groesse);
  if (!url) return null;
  const bild = document.createElement("img");
  bild.alt = "";
  bild.width = breite;
  bild.loading = "lazy";    // erst laden, wenn es auf dem Bildschirm auftaucht
  bild.decoding = "async";  // Bild im Hintergrund vorbereiten, die Seite ruckelt nicht
  bild.dataset.platte = platte.id || "";
  bild.dataset.groesse = groesse;
  bild.src = url;
  bild.onerror = () => {
    const ersatz = coverErsatz(platte, groesse);
    if (ersatz && bild.src !== ersatz) bild.src = ersatz;
    else bild.remove();
  };
  return bild;
}
 
 
// ---------- Fehlende Cover bei Apple suchen ----------
 
let coverSucheLaeuft = false;
 
// Wird nach dem Laden der Sammlung aufgerufen. Sucht im Hintergrund nacheinander
// die Cover, die noch fehlen. Apple erlaubt nur etwa 20 Anfragen pro Minute,
// darum 3 Sekunden Pause dazwischen. Das passiert aber nur EINMAL pro Platte.
async function holeFehlendeCover(platten) {
  if (coverSucheLaeuft) return;
  const offen = platten.filter((p) => p.cover_url === null || p.cover_url === undefined);
  if (offen.length === 0) return;
 
  coverSucheLaeuft = true;
  let neue = 0;
  for (const platte of offen) {
    const url = await sucheAppleCover(platte);
    if (url === undefined) break; // Apple nicht erreichbar: später nochmal
    const { error } = await db.from("platten").update({ cover_url: url }).eq("id", platte.id);
    if (!error) {
      platte.cover_url = url;
      if (url) {
        neue++;
        tauscheCoverAus(platte);
      }
    }
    await new Promise((weiter) => setTimeout(weiter, 3000));
  }
  coverSucheLaeuft = false;
  if (neue > 0) ladeLaeuftGerade(); // auch die große Platte bekommt das schnelle Cover
}
 
// Gibt den Apple-Coverlink zurück, "" wenn Apple das Album nicht kennt,
// oder undefined, wenn Apple gerade nicht antwortet
async function sucheAppleCover(platte) {
  try {
    const suche = await itunes( // itunes(), vereinfache() und passtZu() stehen in applemusic.js
      "https://itunes.apple.com/search?entity=album&country=de&limit=10&term="
      + encodeURIComponent(platte.kuenstler + " " + platte.titel)
    );
    const kuenstler = vereinfache(platte.kuenstler);
    const titel = vereinfache(platte.titel);
    // Nur nehmen, wenn Künstler UND Album passen – sonst lieber kein Cover als ein falsches
    const alben = suche.results.filter((a) => passtZu(vereinfache(a.artistName), kuenstler));
    const album = alben.find((a) => vereinfache(a.collectionName) === titel)
      || alben.find((a) => passtZu(vereinfache(a.collectionName), titel));
    return album?.artworkUrl100 || "";
  } catch (fehler) {
    return undefined;
  }
}
 
// Cover einer Platte in der Sammlung sofort austauschen, ohne alles neu zu laden
function tauscheCoverAus(platte) {
  for (const bild of document.querySelectorAll('img[data-platte="' + platte.id + '"]')) {
    bild.src = coverUrl(platte, Number(bild.dataset.groesse) || 250);
  }
}
 