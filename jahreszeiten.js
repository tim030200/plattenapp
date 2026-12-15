
// ---------- Jahreszeiten: Schnee, Blüten, Glühwürmchen und Blätter ----------
// Über die "Läuft gerade"-Karte rieselt je nach Jahreszeit etwas.
// Am Anfang einer Jahreszeit wenig, in der Mitte am meisten, zum Wechsel hin wieder weniger.
//
// Zum Testen ein Datum an die Adresse hängen, z. B.  index.html?datum=2027-01-15

const JAHRESZEITEN = {
  winter:    { start: 12, max: 90 }, // Dezember – Februar: Schnee
  fruehling: { start: 3,  max: 28 }, // März – Mai: Kirschblüten
  sommer:    { start: 6,  max: 30 }, // Juni – August: Glühwürmchen
  herbst:    { start: 9,  max: 24 }, // September – November: Blätter
};

const BLUETEN_FARBEN = ["#ffe4ec", "#ffd1dc", "#ffc2d4", "#fff0f5"];
const BLATT_FARBEN = ["#f6c453", "#f4a259", "#ffdd87", "#c8763a"];

// Heute – oder das Test-Datum aus der Adresse
function heute() {
  const test = new URLSearchParams(location.search).get("datum");
  return test ? new Date(test + "T12:00:00") : new Date();
}

// Welche Jahreszeit ist gerade, und wie stark (0,15 bis 1)?
function jahreszeitFuer(datum) {
  const monat = datum.getMonth() + 1; // 1 bis 12
  const startMonat = monat === 12 || monat <= 2 ? 12 : Math.floor(monat / 3) * 3;
  const name = Object.keys(JAHRESZEITEN).find((n) => JAHRESZEITEN[n].start === startMonat);

  // Anfang und Ende der Jahreszeit (der Winter beginnt im Dezember des Vorjahres)
  const jahr = startMonat === 12 && monat <= 2 ? datum.getFullYear() - 1 : datum.getFullYear();
  const anfang = new Date(jahr, startMonat - 1, 1);
  const ende = new Date(jahr, startMonat - 1 + 3, 1);
  const fortschritt = (datum - anfang) / (ende - anfang); // 0 = Anfang, 1 = Ende

  // Ein Bogen wie ein Hügel: wenig – viel – wenig
  const staerke = 0.15 + 0.85 * Math.sin(Math.PI * fortschritt);
  return { name, anzahl: Math.round(JAHRESZEITEN[name].max * staerke) };
}

// Ein einzelnes Teilchen (Schneeflocke, Blüte, Glühwürmchen oder Blatt)
function neuesTeilchen(art, breite, hoehe, irgendwo) {
  const t = {
    x: Math.random() * breite,
    y: irgendwo ? Math.random() * hoehe : -12,
    phase: Math.random() * Math.PI * 2, // für das Hin- und Herschaukeln
    drehung: Math.random() * Math.PI * 2,
    dreh: (Math.random() - 0.5) * 2.4,  // wie schnell es sich dreht
  };
  if (art === "winter") {
    t.r = 1 + Math.random() * 2.2;
    t.vy = 16 + t.r * 14; // große Flocken fallen schneller
    t.wind = 12;
    t.alpha = 0.45 + Math.random() * 0.5;
  } else if (art === "fruehling") {
    t.r = 3.5 + Math.random() * 3;
    t.vy = 14 + Math.random() * 14;
    t.wind = 24;
    t.farbe = BLUETEN_FARBEN[Math.floor(Math.random() * BLUETEN_FARBEN.length)];
  } else if (art === "herbst") {
    t.r = 7 + Math.random() * 4;
    t.vy = 20 + Math.random() * 18;
    t.wind = 30;
    t.farbe = BLATT_FARBEN[Math.floor(Math.random() * BLATT_FARBEN.length)];
  } else {
    // Sommer: Glühwürmchen schweben langsam nach oben
    t.r = 1.6 + Math.random() * 1.6;
    t.vy = -(4 + Math.random() * 9);
    t.wind = 14;
    if (!irgendwo) t.y = hoehe + 12;
  }
  return t;
}

// Leuchtpunkt für Glühwürmchen einmal vorzeichnen (spart Rechenzeit)
function leuchtpunkt() {
  const bild = document.createElement("canvas");
  bild.width = bild.height = 32;
  const c = bild.getContext("2d");
  const verlauf = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  verlauf.addColorStop(0, "rgba(255, 245, 180, 1)");
  verlauf.addColorStop(0.25, "rgba(255, 220, 90, 0.85)");
  verlauf.addColorStop(1, "rgba(255, 200, 60, 0)");
  c.fillStyle = verlauf;
  c.fillRect(0, 0, 32, 32);
  return bild;
}

function maleTeilchen(ctx, art, t, glanz) {
  if (art === "winter") {
    ctx.globalAlpha = t.alpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (art === "sommer") {
    ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t.phase * 2.2)); // pulsiert
    const g = t.r * 5;
    ctx.drawImage(glanz, t.x - g, t.y - g, g * 2, g * 2);
    return;
  }
  // Blüten und Blätter: gedreht und leicht "kippend", als würden sie flattern
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.drehung);
  const kippen = 0.55 + 0.45 * Math.cos(t.phase * 1.3);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = t.farbe;
  ctx.beginPath();
  if (art === "fruehling") {
    ctx.scale(1, kippen);
    ctx.ellipse(0, 0, t.r, t.r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Blatt: zwei Bögen mit Spitzen oben und unten, dazu eine Mittelader
    ctx.scale(kippen, 1);
    ctx.moveTo(0, -t.r);
    ctx.quadraticCurveTo(t.r * 0.95, 0, 0, t.r);
    ctx.quadraticCurveTo(-t.r * 0.95, 0, 0, -t.r);
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 60, 20, 0.45)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -t.r * 0.8);
    ctx.lineTo(0, t.r * 1.25); // Ader läuft unten als Stiel raus
    ctx.stroke();
  }
  ctx.restore();
}

function starteJahreszeit() {
  // Wer am iPhone "Bewegung reduzieren" eingeschaltet hat, bekommt nichts
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const laeuft = document.getElementById("laeuft");
  const canvas = document.createElement("canvas");
  canvas.className = "jahreszeit";
  canvas.setAttribute("aria-hidden", "true");
  laeuft.append(canvas);

  const ctx = canvas.getContext("2d");
  const { name: art, anzahl } = jahreszeitFuer(heute());
  const glanz = leuchtpunkt();
  let teilchen = [];
  let breite = 0;
  let hoehe = 0;

  // Canvas immer so groß wie die Karte halten (scharf auf Retina-Bildschirmen)
  new ResizeObserver(() => {
    const pixel = window.devicePixelRatio || 1;
    breite = canvas.clientWidth;
    hoehe = canvas.clientHeight;
    canvas.width = breite * pixel;
    canvas.height = hoehe * pixel;
    ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
    if (teilchen.length === 0 && breite > 0) {
      teilchen = Array.from({ length: anzahl }, () => neuesTeilchen(art, breite, hoehe, true));
    }
  }).observe(canvas);

  let vorher = performance.now();
  function bild(jetzt) {
    const dt = Math.min((jetzt - vorher) / 1000, 0.05); // Sekunden seit dem letzten Bild
    vorher = jetzt;
    requestAnimationFrame(bild);
    if (breite === 0) return; // Karte gerade unsichtbar: nichts malen

    ctx.clearRect(0, 0, breite, hoehe);
    teilchen.forEach((t, i) => {
      t.phase += dt;
      t.y += t.vy * dt;
      t.x += Math.sin(t.phase) * t.wind * dt;
      t.drehung += t.dreh * dt;

      // Unten raus (oder beim Sommer oben raus)? Dann kommt ein neues nach
      const draussen = t.vy > 0 ? t.y > hoehe + 12 : t.y < -12;
      if (draussen || t.x < -20 || t.x > breite + 20) {
        teilchen[i] = neuesTeilchen(art, breite, hoehe, false);
        return;
      }
      maleTeilchen(ctx, art, t, glanz);
    });
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(bild);
}

starteJahreszeit();
