const $ = id => document.getElementById(id);
const products = new Map();
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const money = cents => 'S/ ' + (cents / 100).toFixed(2);
const decodeMoney = value => {
  const cleaned = value.trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(cleaned) ? Math.round(Number(cleaned) * 100) : null;
};
let limit = 24;
let basket = {};
try {
  const stored = JSON.parse(localStorage.getItem('petlam-list') ?? '{}');
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) basket = stored;
} catch { /* A blocked storage setting still allows a session list. */ }

export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && input[i+1] === '\n') i++;
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = []; field = '';
    } else field += char;
  }
  if (quoted) throw Error('Una celda del CSV tiene comillas sin cerrar.');
  if (row.length || field) rows.push([...row, field]);
  const keys = rows.shift();
  const required = ['id','sku','nombre','precio','precio_regular','disponibilidad','categorias','marcas','foto','descripcion'];
  if (!keys || !required.every(key => keys.includes(key))) throw Error('Faltan columnas en productos.csv.');
  return rows.map((values,i) => {
    if (values.length !== keys.length) throw Error('Revisar la fila ' + (i+2) + ' del CSV.');
    return Object.fromEntries(keys.map((key,j) => [key,values[j]]));
  });
}
function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  if (className) result.className = className;
  return result;
}
function button(label, handler, className = 'quiet') {
  const element = node('button', label, className);
  element.type = 'button';
  element.addEventListener('click', handler);
  return element;
}
function image(product, className = 'photo') {
  const element = node('div', '', className);
  if (!product.foto) return element;
  try {
    const url = new URL(product.foto, location.href);
    if (!['http:','https:'].includes(url.protocol)) return element;
    const picture = node('img', '', className);
    picture.alt = product.nombre;
    picture.loading = 'lazy';
    picture.src = url.href;
    return picture;
  } catch { return element; }
}
function price(product) {
  const element = node('p', product.cents === null ? 'Consultar precio' : money(product.cents), 'price');
  if (product.regular > product.cents && product.cents !== null) element.append(node('del',money(product.regular)));
  return element;
}
function add(product) {
  change(product.id, Number(basket[product.id] ?? 0) + 1);
  $('status').textContent = product.nombre + ' se añadió a tu lista.';
}
function details(product) {
  $('detail-title').textContent = product.nombre;
  const addButton = button('Añadir a mi lista', () => { add(product); $('details').close(); }, 'primary');
  addButton.disabled = product.disponibilidad === 'Agotado';
  $('detail-body').replaceChildren(image(product, 'photo detail-photo'), price(product),
    node('p',product.disponibilidad,'meta'),node('p',product.descripcion,'description'),addButton);
  $('details').showModal();
}
function render() {
  const query = normalize($('search').value.trim()).split(/\s+/).filter(Boolean);
  const list = [...products.values()].filter(p => query.every(term => p.search.includes(term)) &&
    (!$('category').value || p.categories.includes($('category').value)) &&
    (!$('brand').value || p.brands.includes($('brand').value)));
  const order = $('sort').value;
  if (order) list.sort((a,b) => a.cents === null ? (b.cents === null ? 0 : 1) : b.cents === null ? -1 : (a.cents-b.cents)*(order==='low'?1:-1));
  $('status').textContent = list.length ? list.length + ' productos' : 'No encontramos productos con estos filtros.';
  $('products').replaceChildren(...list.slice(0,limit).map(product => {
    const card = node('article','','card');
    const actions = node('div','','actions');
    const addButton = button('Añadir', () => add(product), 'primary');
    addButton.disabled = product.disponibilidad === 'Agotado';
    addButton.setAttribute('aria-label','Añadir ' + product.nombre);
    actions.append(button('Ver ficha',() => details(product)),addButton);
    card.append(image(product),node('p',product.marcas || product.categories[0],'meta'),
      node('h3',product.nombre),price(product),node('p',product.disponibilidad,'meta'),actions);
    return card;
  }));
  $('more').hidden = list.length <= limit;
}
function change(id, qty) {
  if (!products.has(id)) return;
  if (qty < 1) delete basket[id];
  else basket[id] = Math.min(qty, 99);
  try { localStorage.setItem('petlam-list',JSON.stringify(basket)); } catch { /* Keep in memory. */ }
  renderOrder();
}
function renderOrder() {
  const entries = Object.entries(basket).filter(([id,qty]) =>
    products.has(id) && products.get(id).disponibilidad !== 'Agotado' && Number.isInteger(qty) && qty > 0 && qty <= 99);
  $('count').textContent = entries.reduce((sum,[,qty]) => sum+qty,0);
  let total = 0, unpriced = false;
  const lines = [];
  const rows = entries.map(([id,qty]) => {
    const p = products.get(id);
    if (p.cents === null) unpriced = true;
    else total += p.cents*qty;
    lines.push(qty + ' × ' + p.nombre + ' [' + (p.sku || 'ID ' + p.id) + ']');
    const row = node('div','','order-row');
    const controls = node('div','','order-controls');
    const minus = button('−',() => change(id,qty-1));
    const plus = button('+',() => change(id,qty+1));
    minus.setAttribute('aria-label','Quitar una unidad de '+p.nombre);
    plus.setAttribute('aria-label','Añadir una unidad de '+p.nombre);
    controls.append(minus,node('span',String(qty)),plus,button('Quitar',() => change(id,0)));
    row.append(node('strong',p.nombre), controls);
    return row;
  });
  $('order-items').replaceChildren(...(rows.length ? rows : [node('p','Tu lista está vacía.')]));
  $('subtotal').textContent = rows.length ? 'Subtotal ' + money(total) + (unpriced ? ' + productos por cotizar' : '') : '';
  const delivery = $('delivery').value;
  $('district-label').hidden = delivery !== 'delivery';
  const district = $('district').value.trim();
  const method = delivery === 'delivery' ? 'Delivery' + (district ? ' a ' + district : '') : delivery;
  const text = ['Hola, Petland. Quisiera consultar disponibilidad para este pedido:',...lines,
    'Subtotal de referencia: '+money(total)+(unpriced?' + productos por cotizar':''),
    ...(method?['Entrega: '+method]:[])].join('\n');
  // Use the business number from Petland's public contact page. Opening the link does not send a message.
  $('send').href = 'https://wa.me/51998305933?text=' + encodeURIComponent(text);
  $('send').hidden = !entries.length;
}
async function start() {
  $('open-order').addEventListener('click',() => { renderOrder(); $('order').showModal(); });
  $('delivery').addEventListener('change',renderOrder);
  $('district').addEventListener('input',renderOrder);
  try {
    const response = await fetch('./productos.csv',{cache:'no-cache'});
    if (!response.ok) throw Error('No se pudo cargar productos.csv.');
    const rows = parseCsv(await response.text());
    const split = value => value.split('|').map(x => x.trim()).filter(Boolean);
    const staged = new Map();
    for (const row of rows) {
      if (!/^\d+$/.test(row.id) || !row.nombre.trim() || staged.has(row.id)) throw Error('Hay un ID duplicado o un producto sin identificar.');
      const categories = split(row.categorias), brands = split(row.marcas);
      staged.set(row.id,{...row,categories,brands,cents:decodeMoney(row.precio),regular:decodeMoney(row.precio_regular),
        search:normalize([row.nombre,row.sku,row.id,...categories,...brands].join(' '))});
    }
    for (const [id,p] of staged) products.set(id,p);
    for (const [id,key] of [['category','categories'],['brand','brands']]) {
      const values = [...new Set([...products.values()].flatMap(product => product[key]))].sort((a,b)=>a.localeCompare(b,'es'));
      for (const value of values) $(id).append(new Option(value,value));
    }
    for (const id of ['category','brand','sort','search']) $(id).addEventListener(id==='search'?'input':'change',() => { limit=24; render(); });
    $('more').addEventListener('click',() => { limit+=24; render(); });
    render();
    renderOrder();
  } catch (error) {
    $('status').textContent = 'No se pudo mostrar el catálogo. ' + error.message;
  }
}
if (typeof document !== 'undefined') start();
