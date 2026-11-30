// Экспорт иконки concept-1 во все размеры Android и в 512 px для Google Play
const { chromium } = require('playwright');
const fs = require('fs');
const [,, fgPath, outRes, outStore] = process.argv;
const fg = fs.readFileSync(fgPath, 'utf8').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const BG = '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34436B"/><stop offset="1" stop-color="#1E2740"/></linearGradient></defs>';
const svg = (vb, { bg = true, clip = null } = {}) => {
  const [x, y, w] = vb;
  const clipDef = clip === 'circle' ? `<clipPath id="c"><circle cx="${x + w / 2}" cy="${y + w / 2}" r="${w / 2}"/></clipPath>`
    : clip === 'rounded' ? `<clipPath id="c"><rect x="${x}" y="${y}" width="${w}" height="${w}" rx="${w * 0.22}"/></clipPath>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${w}" width="100%" height="100%">${BG}<defs>${clipDef}</defs>
    <g ${clip ? 'clip-path="url(#c)"' : ''}>${bg ? '<rect x="0" y="0" width="108" height="108" fill="url(#bg)"/>' : ''}${fg}</g></svg>`;
};
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const shot = async (markup, size, file) => {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
    await p.screenshot({ path: file, omitBackground: true });
  };
  for (const [d, k] of Object.entries(dens)) {
    const dir = `${outRes}/mipmap-${d}`;
    await shot(svg([0, 0, 108], { bg: false }), Math.round(108 * k), `${dir}/ic_launcher_foreground.png`);
    await shot(svg([12, 12, 84], { clip: 'rounded' }), Math.round(48 * k), `${dir}/ic_launcher.png`);
    await shot(svg([12, 12, 84], { clip: 'circle' }), Math.round(48 * k), `${dir}/ic_launcher_round.png`);
  }
  await shot(svg([14, 14, 80]), 512, `${outStore}/icon-512.png`);
  await shot(svg([0, 0, 108], { clip: 'circle' }), 192, `${outStore}/icon-preview-round.png`);
  await b.close();
})();
