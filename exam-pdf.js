// A4 page rendered with the browser's Unicode fonts. ActualText preserves the
// text of each line for PDF readers, including characters outside Latin-1.
const width = 595, height = 842;
const bytes = new TextEncoder();

function pdfFile(picture, imageWidth, imageHeight, lines) {
  const parts = [], offsets = [0];
  let size = 0;
  function write(value) {
    const chunk = typeof value === 'string' ? bytes.encode(value) : value;
    parts.push(chunk);
    size += chunk.byteLength;
  }
  function object(id, body, stream) {
    offsets[id] = size;
    write(id + ' 0 obj\n' + body);
    if (stream) { write('\nstream\n'); write(stream); write('\nendstream'); }
    write('\nendobj\n');
  }
  write('%PDF-1.4\n%âãÏÓ\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R /Lang (ru-RU) >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sheet 4 0 R >> /Font << /F1 6 0 R >> >> /Contents 5 0 R >>');
  object(4, '<< /Type /XObject /Subtype /Image /Width ' + imageWidth + ' /Height ' + imageHeight +
    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + picture.length + ' >>', picture);
  let content = 'q 595 0 0 842 0 0 cm /Sheet Do Q\n';
  for (const {text, x, y, fontSize, length} of lines) {
    let hex = 'FEFF';
    for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).padStart(4, '0');
    // Stretch an invisible glyph across the rendered line for text selection.
    const scale = (100 * length / (0.556 * fontSize)).toFixed(2);
    content += '/Span << /ActualText <' + hex + '> >> BDC\nBT /F1 ' + fontSize + ' Tf 3 Tr ' + scale +
      ' Tz ' + x + ' ' + (height - y) + ' Td (x) Tj ET\nEMC\n';
  }
  const stream = bytes.encode(content);
  object(5, '<< /Length ' + stream.length + ' >>', stream);
  object(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const start = size;
  write('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10, '0') + ' 00000 n \n');
  write('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
  return new Blob(parts, {type: 'application/pdf'});
}

export async function examPdf(rows) {
  const canvas = document.createElement('canvas'), scale = 3;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d', {alpha: false});
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  const left = 42, right = width - left, lines = [];
  function line(text, x, y, fontSize, bold = false, color = '#172b22') {
    ctx.font = (bold ? 'bold ' : '') + fontSize + 'px Arial, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    lines.push({text, x, y, fontSize, length: ctx.measureText(text).width});
  }
  function rule(y) {
    ctx.fillStyle = '#cbd6ce';
    ctx.fillRect(left, y, right - left, 0.75);
  }
  line('Лаборатория · aDlnOcOM', left, 58, 12, true, '#245c42');
  line('Заявка на зачёт / экзамен', left, 102, 26, true);
  rule(122);
  let y = 156;
  for (const [label, value] of rows) {
    line(label, left, y, 11, true, '#465c51');
    y += 21;
    const text = String(value).trim();
    ctx.font = '15px Arial, sans-serif';
    let current = '';
    for (const word of text.split(/\s+/u)) {
      const next = current ? current + ' ' + word : word;
      if (ctx.measureText(next).width <= right - left) { current = next; continue; }
      if (current) { line(current, left, y, 15); y += 20; current = ''; }
      for (const ch of word) {
        if (current && ctx.measureText(current + ch).width > right - left) { line(current, left, y, 15); y += 20; current = ''; }
        current += ch;
      }
    }
    line(current, left, y, 15);
    rule(y + 10);
    y += 35;
  }
  line('Учебная заявка. Для регистрации в университете обратитесь к преподавателю.', left, 795, 10, false, '#465c51');
  const image = await new Promise((resolve, reject) => canvas.toBlob(blob =>
    blob ? resolve(blob) : reject(new Error('PDF image unavailable')), 'image/jpeg', 0.96));
  return pdfFile(new Uint8Array(await image.arrayBuffer()), canvas.width, canvas.height, lines);
}
