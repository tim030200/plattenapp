// =========================================================
// "Läuft gerade"-Karte in der Farbe des Covers
//
// Sobald das Cover im Plattenspieler geladen ist, lesen wir es
// verkleinert in ein unsichtbares Canvas ein, suchen die
// kräftigste häufige Farbe und färben damit den Verlauf der Karte.
// Klappt das nicht (z. B. Bild darf nicht ausgelesen werden),
// bleibt einfach das normale Rot.
// =========================================================

const farbCover = document.getElementById("laeuft-cover");
const farbKarte = document.getElementById("laeuft");

farbCover.addEventListener("load", () => faerbeKarte(farbCover.src));
farbCover.addEventListener("error", setzeKartenfarbe);

function faerbeKarte(url) {
  if (!url || farbCover.hidden) return setzeKartenfarbe();
  // Eigene Kopie mit crossOrigin laden – nur so darf man die Pixel auslesen
  const bild = new Image();
  bild.crossOrigin = "anonymous";
  bild.onload = () => {
    if (farbCover.src !== url) return; // inzwischen andere Platte
    try {
      setzeKartenfarbe(hauptfarbe(bild));
    } catch (fehler) {
      console.warn("Coverfarbe nicht lesbar:", fehler.message);
      setzeKartenfarbe();
    }
  };
  bild.onerror = () => setzeKartenfarbe();
  bild.src = url + (url.includes("?") ? "&" : "?") + "farbe=1"; // eigener Cache-Eintrag mit Freigabe
}

// Ohne Farbe = zurück zum Standard-Rot aus dem CSS
function setzeKartenfarbe(hsl) {
  if (!hsl) {
    farbKarte.style.removeProperty("--cover-farbe");
    farbKarte.style.removeProperty("--cover-farbe-dunkel");
    return;
  }
  const [h, s, l] = hsl;
  farbKarte.style.setProperty("--cover-farbe", `hsl(${h} ${s}% ${l}%)`);
  farbKarte.style.setProperty("--cover-farbe-dunkel", `hsl(${h} ${Math.min(s, 70)}% ${Math.max(l - 28, 10)}%)`);
}

// Liefert [Farbton, Sättigung, Helligkeit] der "schönsten" Farbe im Bild
function hauptfarbe(bild) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bild, 0, 0, 32, 32);
  const pixel = ctx.getImageData(0, 0, 32, 32).data; // wirft Fehler, wenn nicht erlaubt

  // Farben in 24 Farbton-Töpfe sortieren; kräftige Pixel zählen mehr
  const toepfe = Array.from({ length: 24 }, () => ({ gewicht: 0, s: 0, l: 0 }));
  let graue = 0;
  for (let i = 0; i < pixel.length; i += 4) {
    const [h, s, l] = zuHsl(pixel[i], pixel[i + 1], pixel[i + 2]);
    if (s < 18 || l < 12 || l > 90) { graue++; continue; } // grau, fast schwarz oder fast weiß
    const topf = toepfe[Math.floor(h / 15) % 24];
    const gewicht = s / 100;
    topf.gewicht += gewicht;
    topf.s += s * gewicht;
    topf.l += l * gewicht;
    topf.h = (topf.h ?? 0) + h * gewicht;
  }
  const bester = toepfe.reduce((a, b) => (b.gewicht > a.gewicht ? b : a));
  // Kaum Farbe im Cover (z. B. Schwarz-Weiß): dunkles Grau statt Rot
  if (bester.gewicht < 8) return [0, 0, 32];

  const h = Math.round(bester.h / bester.gewicht);
  const s = Math.round(bester.s / bester.gewicht);
  const l = Math.round(bester.l / bester.gewicht);
  // Weiße Schrift muss lesbar bleiben: nicht zu hell, nicht zu blass
  return [h, Math.max(45, Math.min(s, 85)), Math.max(32, Math.min(l, 48))];
}

function zuHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}
