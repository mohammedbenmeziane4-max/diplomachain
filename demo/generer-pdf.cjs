// Génère deux PDF de démonstration : un diplôme fictif et sa copie falsifiée
// (mention modifiée). Usage : node demo/generer-pdf.cjs
const fs = require("fs");
const path = require("path");

function pdf(lines) {
  const esc = (t) => t.replace(/[\\()]/g, "\\$&");
  const content = lines
    .map(([y, size, text]) => {
      // Centrage approximatif en Helvetica sur une page A4 paysage (842 points)
      const x = Math.round((842 - text.length * size * 0.5) / 2);
      return `BT /F1 ${size} Tf ${x} ${y} Td (${esc(text)}) Tj ET`;
    })
    .join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  ];

  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const offset = Buffer.byteLength(out, "latin1");
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const diplome = (mention) =>
  pdf([
    [520, 14, "SPÉCIMEN - DOCUMENT FICTIF DE DÉMONSTRATION"],
    [440, 36, "Diplôme d'Ingénieur"],
    [380, 16, "Université de Démonstration"],
    [310, 26, "Sara Exemple"],
    [260, 16, "Génie Informatique - Promotion 2026"],
    [220, 18, `Mention : ${mention}`]
  ]);

fs.writeFileSync(path.join(__dirname, "diplome-original.pdf"), diplome("Bien"));
fs.writeFileSync(path.join(__dirname, "diplome-falsifie.pdf"), diplome("Très Bien"));
console.log("PDF créés dans le dossier demo");
