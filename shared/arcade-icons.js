// Small solid pixel icons, laid out on a fixed grid like the arcade artwork.
const pixels = {
  alien: ['00100000100','00010001000','00111111100','01101110110','11111111111','10111111101','10100000101','00011011000'],
  pad: ['001111111100','011111111110','111011111011','110001110101','111011111011','111111111111','111000000111','110000000011'],
  heart: ['01100110','11111111','11111111','11111111','01111110','00111100','00011000'],
  trophy: ['001111111100','111111111111','101111111101','110111111011','011011110110','000011110000','000001100000','000001100000','000111111000'],
  grid: ['1110111','1110111','1110111','0000000','1110111','1110111','1110111'],
  search: ['00111000','01000100','10000010','10000010','10000010','01000100','00111010','00000001'],
  dice: ['011111110','110000011','100000001','101100001','100010001','100001101','100000001','110000011','011111110'],
  people: ['0011001100','0111111110','0111111110','0011001100','0000000000','0111101110','1111111111','1111111111'],
  arrow: ['0001000','0000100','0000010','1111111','0000010','0000100','0001000'],
  book: ['111101111','100111001','100010001','100010001','100010001','111101111'],
};
export function icon(name) {
  const rows = pixels[name];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 ' + rows[0].length + ' ' + rows.length);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'pixel-icon');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', rows.flatMap((row, y) => [...row].map((v, x) => v === '1' ? 'M' + x + ' ' + y + 'h1v1h-1z' : '')).join(''));
  svg.append(path);
  return svg;
}
export function mountIcons(root = document) {
  for (const node of root.querySelectorAll('[data-icon]')) node.replaceChildren(icon(node.dataset.icon));
}
