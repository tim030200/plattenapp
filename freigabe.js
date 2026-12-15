
// =========================================================
// Sammlung teilen: ein Link, über den Freunde deine Sammlung
// ansehen können – nur ansehen, nichts ändern.
// Der Link enthält einen geheimen Zufallsschlüssel und kann ablaufen.
// "Neuen Link erstellen" tauscht den Schlüssel aus: Der alte Link geht dann nicht mehr.
// =========================================================

const teilenKnopf = document.getElementById("teilen-knopf");
const teilenDialog = document.getElementById("teilen-dialog");
const teilenLink = document.getElementById("teilen-link");
const gueltigText = document.getElementById("teilen-gueltig");
const dauerAuswahl = document.getElementById("teilen-dauer");

const STANDARD_STUNDEN = 168; // neuer Link: 7 Tage gültig

let freigabe = null; // { user_id, schluessel, gueltig_bis }

// Teilen-Symbol oben rechts: Fenster "Sammlung teilen" öffnen
teilenKnopf.addEventListener("click", async () => {
  teilenKnopf.disabled = true;
  freigabe = await holeFreigabe();
  teilenKnopf.disabled = false;
  if (!freigabe) return;
  zeigeFreigabe();
  teilenDialog.showModal();
});

// Schließen – per Knopf oder Tipp auf den dunklen Hintergrund
document.getElementById("teilen-zu").addEventListener("click", () => teilenDialog.close());
teilenDialog.addEventListener("click", (event) => {
  if (event.target === teilenDialog) teilenDialog.close();
});

// Vorhandenen Link laden – oder beim ersten Mal einen neuen anlegen
async function holeFreigabe() {
  let { data, error } = await db
    .from("freigaben")
    .select("user_id, schluessel, gueltig_bis")
    .maybeSingle();
  if (!error && !data) {
    ({ data, error } = await db
      .from("freigaben")
      .insert({ schluessel: crypto.randomUUID(), gueltig_bis: ablaufNach(STANDARD_STUNDEN) })
      .select("user_id, schluessel, gueltig_bis")
      .single());
  }
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return null;
  }
  return data;
}

// Zeitpunkt "jetzt + X Stunden" – oder null für "unbegrenzt"
function ablaufNach(stunden) {
  return stunden ? new Date(Date.now() + stunden * 3600000).toISOString() : null;
}

// Der Link zeigt immer auf die Online-Version bei GitHub Pages –
// auch wenn du die App gerade am Mac mit Live Server testest
const OEFFENTLICHE_ADRESSE = "https://tim030200.github.io/plattenapp/";

function linkFuer(schluessel) {
  return OEFFENTLICHE_ADRESSE + "teilen.html?t=" + schluessel;
}

// Link und "Gültig bis …" anzeigen
function zeigeFreigabe() {
  teilenLink.textContent = linkFuer(freigabe.schluessel);

  const ablauf = freigabe.gueltig_bis ? new Date(freigabe.gueltig_bis) : null;
  const abgelaufen = ablauf !== null && ablauf < new Date();
  teilenLink.classList.toggle("abgelaufen", abgelaufen);

  if (!ablauf) {
    gueltigText.textContent = "Unbegrenzt gültig";
  } else if (abgelaufen) {
    gueltigText.textContent = "Abgelaufen. Wähle unten eine neue Gültigkeit oder erstell einen neuen Link.";
  } else {
    gueltigText.textContent = "Gültig bis "
      + ablauf.toLocaleString("de-DE", {
        weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
      })
      + " Uhr";
  }
}

// Gültigkeit ändern: gilt ab jetzt für den aktuellen Link
dauerAuswahl.addEventListener("change", async () => {
  if (!freigabe) return;
  const stunden = Number(dauerAuswahl.value) || null; // "" = unbegrenzt
  const gueltigBis = ablaufNach(stunden);
  dauerAuswahl.value = "aendern"; // Auswahl wieder auf "Gültigkeit ändern …" zurückstellen

  const { error } = await db
    .from("freigaben")
    .update({ gueltig_bis: gueltigBis })
    .eq("user_id", freigabe.user_id);
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return;
  }
  freigabe.gueltig_bis = gueltigBis;
  zeigeFreigabe();
});

// Link kopieren
document.getElementById("teilen-kopieren").addEventListener("click", async (event) => {
  const knopf = event.currentTarget;
  try {
    await navigator.clipboard.writeText(teilenLink.textContent);
    knopf.textContent = "Kopiert ✓";
  } catch (fehler) {
    knopf.textContent = "Bitte von Hand kopieren";
  }
  setTimeout(() => { knopf.textContent = "Link kopieren"; }, 2000);
});

// Über das Teilen-Menü des iPhones verschicken (WhatsApp, Nachrichten, …)
const sendenKnopf = document.getElementById("teilen-senden");
if (!navigator.share) sendenKnopf.hidden = true;
sendenKnopf.addEventListener("click", async () => {
  try {
    await navigator.share({ title: "Meine Plattensammlung", url: teilenLink.textContent });
  } catch (fehler) {
    // Teilen abgebrochen – nichts zu tun
  }
});

// Neuen Schlüssel erzeugen: Der alte Link funktioniert danach nicht mehr.
// Der neue Link ist wieder 7 Tage gültig.
document.getElementById("teilen-erneuern").addEventListener("click", async () => {
  if (!freigabe) return;
  const sicher = confirm("Der bisherige Link funktioniert danach nicht mehr. Neuen Link erstellen?");
  if (!sicher) return;

  const neu = { schluessel: crypto.randomUUID(), gueltig_bis: ablaufNach(STANDARD_STUNDEN) };
  const { error } = await db.from("freigaben").update(neu).eq("user_id", freigabe.user_id);
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return;
  }
  freigabe.schluessel = neu.schluessel;
  freigabe.gueltig_bis = neu.gueltig_bis;
  zeigeFreigabe();
});
