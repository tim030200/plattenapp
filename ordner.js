
// =========================================================
// Ordner für deine Sammlung, z. B. "Selbst gekauft" und "Von Papa"
// Jede Platte kann in genau einem Ordner liegen (oder in keinem).
// =========================================================

let alleOrdner = [];         // [{ id, name }, …]
let aktiverOrdner = "alle";  // "alle" oder die ID eines Ordners
let ordnerAnfrage = null;    // merkt sich die Ladeanfrage, damit wir nur einmal laden

// Ordner einmal aus der Datenbank holen
function ladeOrdner() {
  if (!ordnerAnfrage) {
    ordnerAnfrage = db
      .from("ordner")
      .select("id, name")
      .order("name")
      .then(({ data, error }) => {
        if (error) {
          ausgabe.textContent = "Fehler: " + error.message;
          return [];
        }
        alleOrdner = data;
        zeigeOrdnerLeiste();
        fuelleZielOrdner();
        return data;
      });
  }
  return ordnerAnfrage;
}

// Die Leiste mit den Ordner-Knöpfen über deiner Sammlung
function zeigeOrdnerLeiste() {
  const leiste = document.getElementById("ordner-leiste");
  leiste.innerHTML = "";
  const eintraege = [...document.querySelectorAll("#liste > li")];
  const anzahl = (id) => eintraege.filter((e) => id === "alle" || e.dataset.ordner === id).length;

  const knopf = (id, name) => {
    const k = document.createElement("button");
    k.className = "ordner-chip" + (aktiverOrdner === id ? " aktiv" : "");
    k.textContent = name + " · " + anzahl(id);
    k.addEventListener("click", () => {
      aktiverOrdner = id;
      filtereSammlung(); // zeigt nur noch die Platten aus diesem Ordner
    });
    leiste.append(k);
  };

  knopf("alle", "Alle");
  for (const ordner of alleOrdner) knopf(ordner.id, ordner.name);

  const plus = document.createElement("button");
  plus.className = "ordner-chip neu";
  plus.textContent = "+ Ordner";
  plus.addEventListener("click", () => {
    const formular = document.getElementById("ordner-neu");
    formular.hidden = !formular.hidden;
    if (!formular.hidden) formular.querySelector("input").focus();
  });
  leiste.append(plus);
}

// Auswahlfeld "Ordner: …" im aufgeklappten Album (wird von ladePlatten() aufgerufen)
function ordnerAuswahl(platte) {
  const auswahl = document.createElement("select");

  const fuelle = () => {
    auswahl.innerHTML = "";
    auswahl.append(new Option("Kein Ordner", ""));
    for (const ordner of alleOrdner) auswahl.append(new Option(ordner.name, ordner.id));
    auswahl.value = platte.ordner_id || "";
  };
  fuelle();
  ladeOrdner().then(fuelle); // sobald die Ordner geladen sind, Liste auffüllen

  // Anderen Ordner gewählt: in der Datenbank speichern
  auswahl.addEventListener("change", async () => {
    const neuerOrdner = auswahl.value || null;
    const { error } = await db.from("platten").update({ ordner_id: neuerOrdner }).eq("id", platte.id);
    if (error) {
      ausgabe.textContent = "Fehler: " + error.message;
      auswahl.value = platte.ordner_id || "";
      return;
    }
    platte.ordner_id = neuerOrdner;
    auswahl.closest("li").dataset.ordner = neuerOrdner || "";
    filtereSammlung(); // Zahlen in der Leiste aktualisieren
  });

  const feld = document.createElement("label");
  feld.className = "ordner-feld";
  feld.append("Ordner", auswahl);
  return feld;
}

// Neuen Ordner anlegen
document.getElementById("ordner-neu").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formular = event.target;
  const name = formular.querySelector("input").value.trim();
  if (!name) return;

  const { data, error } = await db.from("ordner").insert({ name: name }).select().single();
  if (error) {
    ausgabe.textContent = "Fehler: " + error.message;
    return;
  }
  formular.reset();
  formular.hidden = true;

  ordnerAnfrage = null;     // Ordnerliste neu laden …
  await ladeOrdner();
  aktiverOrdner = data.id;  // … und direkt in den neuen Ordner wechseln
  ladePlatten();            // Auswahlfelder mit dem neuen Ordner neu aufbauen
});


// ---------- "Neue Platten in …" beim Hinzufügen ----------

const zielAuswahl = document.getElementById("ziel-ordner");

// Liste mit allen Ordnern füllen; die letzte Wahl merkt sich das Gerät
function fuelleZielOrdner() {
  let gemerkt = "";
  try {
    gemerkt = localStorage.getItem("zielOrdner") || "";
  } catch (fehler) {
    // Speichern im Browser nicht möglich – dann eben ohne Merken
  }
  zielAuswahl.innerHTML = "";
  zielAuswahl.append(new Option("Kein Ordner", ""));
  for (const ordner of alleOrdner) zielAuswahl.append(new Option(ordner.name, ordner.id));
  zielAuswahl.value = alleOrdner.some((o) => o.id === gemerkt) ? gemerkt : "";
}

zielAuswahl.addEventListener("change", () => {
  try {
    localStorage.setItem("zielOrdner", zielAuswahl.value);
  } catch (fehler) {
    // egal, dann wird die Wahl nur nicht gemerkt
  }
});

// Wird von app.js beim Hinzufügen aufgerufen: ID des gewählten Ordners oder null
function zielOrdner() {
  return zielAuswahl.value || null;
}

