// Rótulo do borrifador com Metacoil Pro 3 em 1: 120 x 64 mm, só preto, sem áreas cheias.
// Uso: node marca/rotulos/gerar-metacoil.mjs  (gera os PDFs nesta pasta, com o Google Chrome)
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = join(aqui, '../..')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const fontes = [400, 500, 600, 700].map(p => {
  const b = readFileSync(join(raiz, `public/propostas/fontes/archivo-latin-${p}-normal.woff`)).toString('base64')
  return `@font-face{font-family:Archivo;font-weight:${p};src:url(data:font/woff;base64,${b}) format('woff')}`
}).join('')

// Assinatura compacta oficial em preto, sem a margem de proteção do arquivo (o rótulo já dá o respiro).
const logo = readFileSync(join(raiz, 'marca/MARV-identidade/02-assinaturas/MARV_assinatura-compacta_preto.svg'), 'utf8')
  .replace(/<\?xml.*?\?>/, '')
  .replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, 'viewBox="32 32 268.73 64" class="logo"')

const rotulo = `<div class="rotulo">
  <section class="frente">
    ${logo}
    <div>
      <h1>Metacoil Pro<br>3 em 1</h1>
      <p class="sub">Limpador para ar-condicionado</p>
      <p class="selos">Higienizador · Bactericida<br>Pronto para uso · Sem enxágue<br>Uso exclusivamente profissional</p>
    </div>
    <div class="campos">
      <p><span>Envasado em</span><i></i></p>
      <p><span>Lote</span><i></i></p>
      <p><span>Validade</span><i></i></p>
    </div>
  </section>
  <section class="verso">
    <div>
      <h2>Modo de usar</h2>
      <ol>
        <li>Desligue o aparelho da energia e retire os filtros.</li>
        <li>Escove a sujeira solta.</li>
        <li>Borrife nas colmeias (cerca de 5 borrifadas), até atingir todas as áreas internas.</li>
        <li>Ligue na temperatura mais baixa por 5 minutos.</li>
      </ol>
    </div>
    <div class="cuidado">
      <h2>Cuidado! Perigosa a ingestão</h2>
      <p>Evite inalar e o contato com olhos e pele.<br>Guarde em local fresco e arejado.</p>
    </div>
    <div>
      <h2>Primeiros socorros</h2>
      <p><b>Olhos e pele:</b> lave com água em abundância. <b>Ingestão:</b> não provoque vômito. <b>Inalação:</b> vá para local arejado. Leve este rótulo ao médico ou ligue:</p>
      <p class="fone">CEATOX 0800 110 8270</p>
    </div>
    <p class="fab">Contém álcool etoxilado. Fabricante: Gatti Química Ltda.</p>
  </section>
</div>`

// Linhas de corte finas, uma só entre rótulos vizinhos.
const corte = (cols, lins) => {
  const w = cols * 120, h = lins * 64
  let d = ''
  for (let c = 0; c <= cols; c++) d += `M${c * 120} 0V${h}`
  for (let l = 0; l <= lins; l++) d += `M0 ${l * 64}H${w}`
  return `<svg class="corte" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="none" stroke="#000" stroke-width=".12" stroke-dasharray="1 1.5"/></svg>`
}

const css = `${fontes}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:Archivo;color:#000;background:#fff}
.folha{position:relative;overflow:hidden}
.grade{position:absolute;display:grid}
.rotulo{width:120mm;height:64mm;display:flex}
.frente{width:52mm;padding:4.5mm 0 4.5mm 4.5mm;display:flex;flex-direction:column;justify-content:space-between}
.logo{width:42mm;height:10mm;display:block;overflow:visible}
.corte{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
h1{font-size:5.6mm;line-height:1.04;font-weight:600;letter-spacing:-.01em}
.sub{font-size:2.85mm;font-weight:600;margin-top:1.4mm}
.selos{font-size:2.5mm;line-height:1.35;margin-top:1mm}
.campos p{display:flex;align-items:flex-end;height:5mm;font-size:2.4mm;font-weight:500}
.campos span{width:16mm}
.campos i{flex:1;border-bottom:.2mm solid #000}
.verso{flex:1;margin:4.5mm 4.5mm 4.5mm 4mm;padding-left:4mm;border-left:.2mm solid #000;display:flex;flex-direction:column;justify-content:space-between;font-size:2.3mm;line-height:1.26}
h2{font-size:2.6mm;font-weight:700;margin-bottom:.5mm}
ol{padding-left:3mm}
li::marker{font-weight:700}
b{font-weight:600}
.cuidado{border:.3mm solid #000;border-radius:1mm;padding:1.1mm 1.5mm}
.fone{font-size:3.1mm;font-weight:700;margin-top:.5mm}
.fab{font-size:2.1mm;line-height:1.22}
.nota{position:absolute;font-size:3mm;line-height:1.5}
.regua{display:inline-block;width:50mm;height:2mm;border:.2mm solid #000;border-top:0;margin-right:2mm}`

const pagina = (w, h, corpo) => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Rótulo Metacoil Pro 3 em 1</title><style>@page{size:${w}mm ${h}mm;margin:0}${css}</style><body><div class="folha" style="width:${w}mm;height:${h}mm">${corpo}</div></body></html>`

const saidas = {
  'rotulo-metacoil-1-unidade': pagina(210, 296.9, `
    <div class="grade" style="left:45mm;top:15mm">${rotulo}${corte(1, 1)}</div>
    <p class="nota" style="left:45mm;top:84mm"><span class="regua"></span>deve medir 5 cm<br>Imprima em tamanho real (100%). Corte no tracejado: 12 x 6,4 cm.</p>`),
  'rotulo-metacoil-folha-com-6': pagina(297, 209.9, `
    <div class="grade" style="left:28.5mm;top:9mm;grid-template-columns:120mm 120mm">${rotulo.repeat(6)}${corte(2, 3)}</div>`),
}

const tmp = mkdtempSync(join(tmpdir(), 'rotulo-'))
for (const [nome, html] of Object.entries(saidas)) {
  const f = join(tmp, nome + '.html')
  writeFileSync(f, html)
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${join(tmp, 'perfil')}`, '--no-pdf-header-footer', `--print-to-pdf=${join(aqui, nome + '.pdf')}`, 'file://' + f], { stdio: 'ignore', timeout: 60000 })
  console.log(nome + '.pdf', f)
}
