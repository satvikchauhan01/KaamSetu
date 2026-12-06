// Builds a one-page PDF that says, in plain words, it is not a real document.
// Seeded providers get one so that "Documents checked by admin" is true for
// demo data too (R8.2), without any real identity document in the repository.
export function makeDemoPdf(name) {
  const safe = name.replace(/[()\\]/g, '');
  const text = [
    'BT /F1 22 Tf 72 720 Td (KaamSetu DEMO DOCUMENT) Tj ET',
    `BT /F1 14 Tf 72 690 Td (Provider: ${safe}) Tj ET`,
    'BT /F1 14 Tf 72 666 Td (This is seed data for testing. It is NOT a real ID.) Tj ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = Buffer.byteLength(pdf);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xrefAt = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
