// Składa wersję demo na GitHub Pages: strony z public/ i API działające w przeglądarce.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SCRIPT = '<script src="js/i18n.js"></script>';
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
  + "font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'";

function replaceOnce(html, search, replacement, file) {
  if (html.split(search).length !== 2) throw new Error(`${file}: expected exactly one "${search}"`);
  return html.replace(search, () => replacement);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });
for (const dir of ['core', 'demo']) fs.cpSync(path.join(ROOT, dir), path.join(DIST, dir), { recursive: true });

for (const file of fs.readdirSync(DIST).filter(name => name.endsWith('.html'))) {
  const target = path.join(DIST, file);
  let html = fs.readFileSync(target, 'utf8');
  html = replaceOnce(html, '<meta charset="UTF-8">',
    `<meta charset="UTF-8">\n    <meta http-equiv="Content-Security-Policy" content="${CSP}">`, file);
  html = replaceOnce(html, '</head>', '    <link rel="stylesheet" href="demo/demo.css">\n</head>', file);
  html = html.replace(/ *<script src="js\/shared\.js"><\/script>\r?\n/, '');
  html = replaceOnce(html, SCRIPT, [SCRIPT, ...['js/shared.js', 'core/handlers.js', 'demo/api.js', 'demo/demo.js']
    .map(src => `    <script src="${src}"></script>`)].join('\n'), file);
  fs.writeFileSync(target, html);
}

console.log('Demo gotowe w katalogu dist/');
