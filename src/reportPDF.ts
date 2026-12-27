import type { Branding } from './contracts/contracts'

// Render with the browser's fonts so currency symbols and names survive PDF export.
// One JPEG per A4 page, embedded directly in a PDF 1.4 document.
function pages(images: Uint8Array[]) {
  const chunks: BlobPart[] = [],
    offsets: number[] = []
  let offset = 0
  function push(part: string | Uint8Array) {
    const bytes = typeof part === 'string' ? new TextEncoder().encode(part) : part
    chunks.push(new Uint8Array(bytes))
    offset += bytes.length
  }
  function object(id: number, body: string) {
    offsets[id] = offset
    push(id + ' 0 obj\n' + body + '\nendobj\n')
  }
  push('%PDF-1.4\n')
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(
    2,
    '<< /Type /Pages /Count ' +
      images.length +
      ' /Kids [' +
      images.map((_, i) => 3 + 3 * i + ' 0 R').join(' ') +
      '] >>'
  )
  images.forEach((img, i) => {
    const id = 3 + 3 * i
    object(
      id,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage ' +
        (id + 2) +
        ' 0 R >> >> /Contents ' +
        (id + 1) +
        ' 0 R >>'
    )
    const draw = 'q 595 0 0 842 0 0 cm /PageImage Do Q'
    object(id + 1, '<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream')
    offsets[id + 2] = offset
    push(
      id +
        2 +
        ' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        img.length +
        ' >>\nstream\n'
    )
    push(img)
    push('\nendstream\nendobj\n')
  })
  const start = offset
  push('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (const n of offsets.slice(1)) push(String(n).padStart(10, '0') + ' 00000 n \n')
  push('trailer\n<< /Root 1 0 R /Size ' + offsets.length + ' >>\nstartxref\n' + start + '\n%%EOF\n')
  return new Blob(chunks, { type: 'application/pdf' })
}
export async function reportPDF(
  brand: Branding,
  title: string,
  rows: Record<string, string | number>,
  batch = false
) {
  const canvas = document.createElement('canvas')
  canvas.width = 1190
  canvas.height = 1684
  const ctx = canvas.getContext('2d')!
  const logo = new Image()
  if (brand.logo) {
    logo.src = brand.logo
    await logo.decode().catch(() => {})
  }
  const images: Uint8Array[] = []
  let y = 0
  function begin() {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 1190, 1684)
    ctx.fillStyle = '#101a2d'
    ctx.fillRect(0, 0, 1190, 210)
    ctx.fillStyle = brand.primary
    ctx.fillRect(0, 210, 1190, 10)
    if (logo.naturalWidth) {
      const scale = Math.min(135 / logo.naturalWidth, 90 / logo.naturalHeight)
      ctx.drawImage(logo, 970, 50, scale * logo.naturalWidth, scale * logo.naturalHeight)
    }
    ctx.fillStyle = '#c3d8fa'
    ctx.font = 'bold 26px Arial'
    ctx.fillText(brand.name, 75, 74, 865)
    ctx.fillStyle = 'white'
    ctx.font = 'bold 42px Arial'
    ctx.fillText(title, 75, 153, 1040)
    ctx.fillStyle = '#60728b'
    ctx.font = '22px Arial'
    ctx.fillText(
      (batch
        ? 'SIMULATED TRADING   /   BATCH REPORT                                     '
        : 'SIMULATED TRADING   /   EXAMINATION REPORT                                     ') +
        (images.length + 1),
      75,
      1620
    )
    y = 280
  }
  function finish() {
    images.push(
      Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.94).split(',')[1]), (c) => c.charCodeAt(0))
    )
  }
  begin()
  for (const [key, val] of Object.entries(rows)) {
    let first = true,
      line = ''
    function draw() {
      if (y > 1550) {
        finish()
        begin()
      }
      ctx.font = '24px Arial'
      ctx.fillStyle = '#526177'
      if (first) ctx.fillText(key, 75, y, 335)
      ctx.font = 'bold 24px Arial'
      ctx.fillStyle = '#172339'
      ctx.fillText(line, 430, y, 680)
      y += 39
      first = false
      line = ''
    }
    ctx.font = 'bold 24px Arial'
    for (const ch of String(val)) {
      if (ch === '\n' || ctx.measureText(line + ch).width > 680) draw()
      if (ch !== '\n') line += ch
    }
    draw()
    ctx.fillStyle = '#d8e1ee'
    ctx.fillRect(75, y - 21, 1040, 1)
    y += 13
  }
  finish()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(pages(images))
  link.download = batch ? 'batch-report.pdf' : 'examination-report.pdf'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 3000)
}
