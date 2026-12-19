// =========================================================
// Monats-Recap als Bild zum Teilen (Instagram-Story-Format 1080 × 1920)
// Ablauf: "Als Bild teilen" → Bild wird gemalt → Vorschau → "Teilen"
// =========================================================
 
const BREITE = 1080;
const HOEHE = 1920;
const SCHRIFT = '-apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';
 
// Stil des Bildes: "ruhig" (aufgeräumt) oder "lebhaft" (bunte Bänder, Wellen, schräge Aufkleber)
const STIL = "ruhig";
 
let recapDatei = null; // das fertige Bild als Datei
 
document.getElementById("recap-bild-knopf").addEventListener("click", erstelleRecapBild);
document.getElementById("recap-bild-teilen").addEventListener("click", teileRecapBild);
 
// Anderen Monat gewählt: altes Bild ausblenden
for (const id of ["monat-zurueck", "monat-vor"]) {
  document.getElementById(id).addEventListener("click", () => {
    document.getElementById("recap-bild").hidden = true;
    recapDatei = null;
  });
}
 
 
// ---------- Bild erstellen ----------
 
async function erstelleRecapBild() {
  const knopf = document.getElementById("recap-bild-knopf");
  const status = document.getElementById("recap-bild-status");
  knopf.disabled = true;
  knopf.textContent = "Bild wird erstellt …";
  status.textContent = "";
 
  try {
    // 1. Daten des gewählten Monats holen (wie im Recap)
    const start = new Date(recapMonat.getFullYear(), recapMonat.getMonth(), 1);
    const ende = new Date(recapMonat.getFullYear(), recapMonat.getMonth() + 1, 1);
    const { data, error } = await db
      .from("hoerungen")
      .select("platten(id, titel, kuenstler, mbid, cover_url, songs)")
      .gte("gehoert_am", start.toISOString())
      .lt("gehoert_am", ende.toISOString());
    if (error) throw new Error("Fehler: " + error.message);
    if (data.length === 0) throw new Error("In diesem Monat gibt es noch nichts zu teilen.");
 
    const zaehler = {};
    let minuten = 0;
    for (const hoerung of data) {
      const platte = hoerung.platten;
      if (!zaehler[platte.id]) zaehler[platte.id] = { platte: platte, anzahl: 0 };
      zaehler[platte.id].anzahl++;
      for (const song of platte.songs || []) minuten += (song.laenge || 0) / 60000;
    }
    const rangliste = Object.values(zaehler).sort((a, b) => b.anzahl - a.anzahl);
    const nr1 = rangliste[0].platte;
 
    // Künstler:in des Monats: alle Hörungen pro Künstler zusammenzählen
    const proKuenstler = {};
    for (const eintrag of rangliste) {
      const name = eintrag.platte.kuenstler;
      if (!proKuenstler[name]) proKuenstler[name] = { name: name, anzahl: 0, platte: eintrag.platte };
      proKuenstler[name].anzahl += eintrag.anzahl; // rangliste ist sortiert: die erste Platte ist die meistgehörte
    }
    const topKuenstler = Object.values(proKuenstler).sort((a, b) => b.anzahl - a.anzahl)[0];
 
    // 2. Cover der Top 5 laden (gleichzeitig, das geht schneller)
    const top5 = rangliste.slice(0, 5);
    //    Erst das schnelle Apple-Cover, und falls das nicht klappt, das Cover Art Archive
    const cover = await Promise.all(top5.map(async (eintrag) => {
      const url = coverUrl(eintrag.platte, 600); // aus cover.js
      const ersatz = coverErsatz(eintrag.platte, 600);
      return (url && await ladeBild(url)) || (ersatz && await ladeBild(ersatz)) || null;
    }));
 
    // 3. Malen
    const canvas = document.createElement("canvas");
    canvas.width = BREITE;
    canvas.height = HOEHE;
    maleRecap(canvas.getContext("2d"), {
      monatName: start.toLocaleDateString("de-DE", { month: "long", year: "numeric" }),
      top5: top5,
      cover: cover,
      topKuenstler: topKuenstler,
      aufgelegt: data.length,
      plattenAnzahl: rangliste.length,
      minuten: minuten,
    });
 
    // 4. Als Datei speichern und Vorschau zeigen
    const blob = await new Promise((fertig) => canvas.toBlob(fertig, "image/png"));
    recapDatei = new File([blob], "platten-recap.png", { type: "image/png" });
    document.getElementById("recap-bild-vorschau").src = URL.createObjectURL(blob);
    document.getElementById("recap-bild").hidden = false;
  } catch (fehler) {
    status.textContent = fehler.message;
  }
 
  knopf.disabled = false;
  knopf.textContent = "Als Bild teilen";
}
 
// Bild laden – "anonymous" ist nötig, damit wir das Cover ins Bild malen dürfen
function ladeBild(url) {
  return new Promise((fertig) => {
    const bild = new Image();
    bild.crossOrigin = "anonymous";
    bild.onload = () => fertig(bild);
    bild.onerror = () => fertig(null); // kein Cover: dann malen wir eine Schallplatte
    bild.src = url;
  });
}
 
 
// ---------- Teilen ----------
 
async function teileRecapBild() {
  if (!recapDatei) return;
  if (navigator.canShare && navigator.canShare({ files: [recapDatei] })) {
    try {
      await navigator.share({ files: [recapDatei] }); // öffnet das Teilen-Menü (Instagram, Fotos, …)
    } catch (fehler) {
      // Teilen abgebrochen – nichts zu tun
    }
  } else {
    // Kein Teilen-Menü (z. B. manche Browser am Mac): Bild herunterladen
    const link = document.createElement("a");
    link.href = URL.createObjectURL(recapDatei);
    link.download = recapDatei.name;
    link.click();
  }
}
 
 
// ---------- Malen ----------
 
function maleRecap(ctx, r) {
  if (STIL === "lebhaft") maleLebhaft(ctx, r);
  else maleRuhig(ctx, r);
}
 
const PINK = "#ff2d6f";
const ORANGE = "#ff8a3d";
const LILA = "#8b2fd6";
 
// Aufgeräumte Version: gerade Linien, ein einziges Farbband, klare Zahlen
function maleRuhig(ctx, r) {
  // Hintergrund: Pink → Lila → Schwarz
  const verlauf = ctx.createLinearGradient(0, 0, 0, HOEHE);
  verlauf.addColorStop(0, PINK);
  verlauf.addColorStop(0.35, "#a3124f");
  verlauf.addColorStop(0.62, "#1c0414");
  verlauf.addColorStop(1, "#000000");
  ctx.fillStyle = verlauf;
  ctx.fillRect(0, 0, BREITE, HOEHE);
 
  // Ein einziges, ruhiges Farbband für etwas Schwung
  band(ctx, 300, -0.32, 110, LILA, 0.3);
 
  // Kopf
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  schreibeText(ctx, "Dein Vinyl-Monat", 80, 150, "700 40px", 0.85);
  schreibeText(ctx, r.monatName, 80, 262, "900 100px");
 
  // Drei Zahlen nebeneinander
  const stunden = Math.floor(r.minuten / 60);
  const zahlen = [
    [stunden > 0 ? stunden + " Std." : Math.round(r.minuten) + " Min.", "Hörzeit"],
    [String(r.aufgelegt), "Mal aufgelegt"],
    [String(r.plattenAnzahl), r.plattenAnzahl === 1 ? "Platte" : "Platten"],
  ];
  ctx.textAlign = "center";
  zahlen.forEach(([wert, beschriftung], i) => {
    const x = 200 + i * 340;
    schreibeText(ctx, wert, x, 410, "800 72px");
    schreibeText(ctx, beschriftung, x, 458, "500 32px", 0.8);
  });
 
  // Künstler:in des Monats als dezente Pille
  ctx.font = "700 36px " + SCHRIFT;
  const pille = "Künstler:in des Monats: " + r.topKuenstler.name;
  const pb = Math.min(ctx.measureText(pille).width + 64, BREITE - 160);
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.beginPath();
  ctx.roundRect((BREITE - pb) / 2, 500, pb, 64, 32);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(kuerzen(ctx, pille, pb - 64), BREITE / 2, 545);
 
  maleTop5(ctx, r, 870, 0);
  maleGrossePlatte(ctx, r, 1790);
}
 
function maleLebhaft(ctx, r) {
  // ---- Hintergrund: Pink → Lila → Schwarz ----
  const verlauf = ctx.createLinearGradient(0, 0, 0, HOEHE);
  verlauf.addColorStop(0, PINK);
  verlauf.addColorStop(0.35, "#a3124f");
  verlauf.addColorStop(0.62, "#1c0414");
  verlauf.addColorStop(1, "#000000");
  ctx.fillStyle = verlauf;
  ctx.fillRect(0, 0, BREITE, HOEHE);
 
  // ---- Bewegung: schräge Farbbänder ----
  band(ctx, 470, -0.32, 150, LILA, 0.55);
  band(ctx, 520, -0.32, 70, ORANGE, 0.9);
  band(ctx, 1150, 0.22, 46, PINK, 0.5);
 
  // ---- Bewegung: Schallwellen quer übers Bild ----
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  [[600, 26, 0.28], [640, 40, 0.18], [680, 18, 0.12]].forEach(([y, hoehe, deckkraft], i) => {
    ctx.strokeStyle = "rgba(255, 255, 255, " + deckkraft + ")";
    ctx.beginPath();
    for (let x = -20; x <= BREITE + 20; x += 8) {
      const wy = y + Math.sin(x / (55 + i * 18) + i) * hoehe * Math.sin(x / 300);
      if (x === -20) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  });
 
  // ---- Kopf: Monat als schräger "Sticker" ----
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  schreibeText(ctx, "Dein Vinyl-Monat", 80, 150, "700 40px", 0.9);
  aufkleber(ctx, 80, 190, r.monatName, "900 104px", "#ffffff", "#1c0414", -0.05);
 
  // ---- Drei Zahlen-Aufkleber, leicht verdreht ----
  const stunden = Math.floor(r.minuten / 60);
  const restMinuten = Math.round(r.minuten % 60);
  const hoerzeit = stunden > 0 ? stunden + " Std. " + restMinuten + " Min." : restMinuten + " Min.";
  aufkleber(ctx, 80, 368, hoerzeit + " gehört", "800 46px", ORANGE, "#1c0414", 0.035);
  aufkleber(ctx, 110, 462, r.plattenAnzahl + (r.plattenAnzahl === 1 ? " Platte" : " Platten"), "800 42px", "#ffffff", "#a3124f", 0.05);
  aufkleber(ctx, 520, 455, r.aufgelegt + "× aufgelegt", "800 46px", "#1c0414", "#ffffff", -0.06);
  aufkleber(ctx, 170, 548, "Künstler:in des Monats: " + r.topKuenstler.name, "700 38px", "#ffffff", "#a3124f", -0.02, 840);
 
  maleTop5(ctx, r, 905, -0.035);
  maleGrossePlatte(ctx, r, 1790);
}
 
// Die Top 5 auf einer Karte (winkel = wie schräg sie liegt)
function maleTop5(ctx, r, mitteY, winkel) {
  ctx.save();
  ctx.translate(BREITE / 2, mitteY);
  ctx.rotate(winkel);
  const kb = 920;
  const kh = 90 + r.top5.length * 84;
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = "rgba(20, 4, 14, 0.82)";
  ctx.beginPath();
  ctx.roundRect(-kb / 2, -kh / 2, kb, kh, 34);
  ctx.fill();
  ctx.shadowColor = "transparent";
 
  ctx.textAlign = "left";
  ctx.fillStyle = PINK;
  schreibeText(ctx, "Deine Top 5", -kb / 2 + 44, -kh / 2 + 68, "800 44px");
  r.top5.forEach((eintrag, i) => {
    const y = -kh / 2 + 104 + i * 84;
    const x = -kb / 2 + 44;
    ctx.fillStyle = i === 0 ? ORANGE : "#ffffff";
    ctx.textAlign = "left";
    schreibeText(ctx, String(i + 1), x, y + 52, "900 50px");
    // kleines Cover
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 56, y, 68, 68, 10);
    ctx.clip();
    if (r.cover[i]) {
      ctx.drawImage(r.cover[i], x + 56, y, 68, 68);
    } else {
      ctx.fillStyle = "#2a0a1c";
      ctx.fillRect(x + 56, y, 68, 68);
    }
    ctx.restore();
    // Titel und Künstler
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 36px " + SCHRIFT;
    ctx.fillText(kuerzen(ctx, eintrag.platte.titel, 560), x + 146, y + 30);
    ctx.globalAlpha = 0.75;
    ctx.font = "500 30px " + SCHRIFT;
    ctx.fillText(kuerzen(ctx, eintrag.platte.kuenstler, 560), x + 146, y + 66);
    ctx.globalAlpha = 1;
    ctx.textAlign = "right";
    schreibeText(ctx, eintrag.anzahl + "×", kb / 2 - 44, y + 48, "800 38px");
  });
  ctx.restore();
}
 
// Unten: große Schallplatte mit dem Cover als Etikett und Schrift im Bogen
function maleGrossePlatte(ctx, r, py) {
  const px = BREITE / 2;
  const radius = 600;
 
  // Bewegungsbögen um die Platte (sieht aus, als würde sie sich drehen)
  ctx.lineCap = "round";
  [[650, 12, 0.55], [700, 8, 0.35], [750, 5, 0.2]].forEach(([rr, breite, deckkraft]) => {
    ctx.strokeStyle = "rgba(255, 255, 255, " + deckkraft + ")";
    ctx.lineWidth = breite;
    ctx.beginPath();
    ctx.arc(px, py, rr, Math.PI * 1.08, Math.PI * 1.32);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, rr, Math.PI * 1.68, Math.PI * 1.9);
    ctx.stroke();
  });
 
  // Platte
  ctx.save();
  ctx.shadowColor = "rgba(255, 45, 111, 0.45)";
  ctx.shadowBlur = 90;
  ctx.fillStyle = "#0b0b0c";
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#1f1f22";
  ctx.lineWidth = 3;
  for (let rr = radius * 0.62; rr < radius - 8; rr += 11) {
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
 
  // Großes Etikett mit dem Cover der Platte des Monats
  const etikett = radius * 0.58;
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, etikett, 0, Math.PI * 2);
  ctx.clip();
  if (r.cover[0]) {
    ctx.drawImage(r.cover[0], px - etikett, py - etikett, etikett * 2, etikett * 2);
  } else {
    ctx.fillStyle = PINK;
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(px, py, 16, 0, Math.PI * 2);
  ctx.fill();
 
  // Schrift im Schwung der Platte: innen "Platte des Monats", außen Titel und Künstler
  ctx.fillStyle = "#ffffff";
  textImBogen(ctx, "PLATTE DES MONATS", px, py, etikett + 48, -Math.PI / 2, "800 46px " + SCHRIFT, 6);
  ctx.globalAlpha = 0.85;
  const titelZeile = r.top5[0].platte.titel + "  ·  " + r.top5[0].platte.kuenstler;
  ctx.font = "600 36px " + SCHRIFT;
  textImBogen(ctx, kuerzen(ctx, titelZeile, 760), px, py, radius - 46, -Math.PI / 2, "600 36px " + SCHRIFT, 2);
  ctx.globalAlpha = 1;
}
 
// Schräges Farbband quer über das Bild
function band(ctx, y, winkel, dicke, farbe, deckkraft) {
  ctx.save();
  ctx.translate(BREITE / 2, y);
  ctx.rotate(winkel);
  ctx.globalAlpha = deckkraft;
  ctx.fillStyle = farbe;
  ctx.fillRect(-BREITE, -dicke / 2, BREITE * 2, dicke);
  ctx.restore();
}
 
// Text auf einem farbigen, leicht verdrehten Kasten – wie ein Aufkleber
function aufkleber(ctx, x, y, inhalt, schrift, hintergrund, textfarbe, winkel, maxBreite = 900) {
  ctx.save();
  ctx.font = schrift + " " + SCHRIFT;
  inhalt = kuerzen(ctx, inhalt, maxBreite);
  const groesse = parseInt(schrift.split(" ")[1], 10);
  const b = ctx.measureText(inhalt).width + groesse * 0.9;
  const h = groesse * 1.45;
  ctx.translate(x + b / 2, y + h / 2);
  ctx.rotate(winkel);
  ctx.fillStyle = hintergrund;
  ctx.beginPath();
  ctx.roundRect(-b / 2, -h / 2, b, h, h * 0.3);
  ctx.fill();
  ctx.fillStyle = textfarbe;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(inhalt, 0, groesse * 0.04);
  ctx.restore();
}
 
// Text entlang eines Kreisbogens schreiben (Buchstabe für Buchstabe)
function textImBogen(ctx, inhalt, cx, cy, radius, mitteWinkel, schrift, abstand) {
  ctx.save();
  ctx.font = schrift;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const zeichen = [...inhalt];
  const breiten = zeichen.map((z) => ctx.measureText(z).width + abstand);
  const gesamt = breiten.reduce((summe, b) => summe + b, 0) - abstand;
  let winkel = mitteWinkel - gesamt / radius / 2;
  zeichen.forEach((z, i) => {
    const a = winkel + (breiten[i] - abstand) / 2 / radius;
    ctx.save();
    ctx.translate(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(z, 0, 0);
    ctx.restore();
    winkel += breiten[i] / radius;
  });
  ctx.restore();
}
 
// Einen Text in einer bestimmten Schrift und Deckkraft schreiben
function schreibeText(ctx, inhalt, x, y, schrift, deckkraft = 1) {
  ctx.font = schrift + " " + SCHRIFT;
  ctx.globalAlpha = deckkraft;
  ctx.fillText(inhalt, x, y);
  ctx.globalAlpha = 1;
}
 
// Text mit "…" kürzen, bis er in die Breite passt
function kuerzen(ctx, inhalt, maxBreite) {
  if (ctx.measureText(inhalt).width <= maxBreite) return inhalt;
  while (inhalt.length > 1 && ctx.measureText(inhalt + "…").width > maxBreite) {
    inhalt = inhalt.slice(0, -1);
  }
  return inhalt.trim() + "…";
}
 
// Ersatz, wenn es kein Cover gibt: eine Schallplatte mit rotem Etikett
function maleSchallplatte(ctx, x, y, radius) {
  ctx.fillStyle = "#0e0e0f";
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#232325";
  ctx.lineWidth = 2;
  for (let rr = radius * 0.42; rr < radius - 6; rr += 9) {
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#fa2d48";
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0e0e0f";
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
}
 