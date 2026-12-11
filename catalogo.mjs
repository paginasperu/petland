const $ = id => document.getElementById(id);
const products = new Map();
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const money = cents => 'S/ ' + (cents / 100).toFixed(2);
const decodeMoney = value => {
  const cleaned = value.trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(cleaned) ? Math.round(Number(cleaned) * 100) : null;
};
const here = new URL('./', import.meta.url);
const queryParams = new URLSearchParams(location.search);
const view = document.body.dataset.view;
const selected = document.body.dataset.selected;
const pageSize = 50;
let page = Math.max(1, Number.parseInt(queryParams.get('pagina') ?? location.pathname.match(/\/page\/(\d+)\/?$/)?.[1],10)||1);
const productUrl = product => new URL(product.route ? 'producto/'+product.route+'/' : 'producto/?id='+encodeURIComponent(product.id),here);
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
    const url = new URL(product.foto, here);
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
let feedbackTimer;
function hideFeedback() {
  clearTimeout(feedbackTimer);
  $('order-feedback').hidden = true;
}
function add(product, qty=1) {
  const previous = Number(basket[product.id] ?? 0);
  const added = Math.min(qty, 99 - previous);
  if (added > 0) change(product.id, previous + added);
  const feedback = $('order-feedback');
  feedback.querySelector('strong').textContent = added > 0 ? '✓ Añadido a tu lista' : 'Límite de 99 unidades';
  feedback.hidden = false;
  $('feedback-product').textContent = (added > 0 ? added + ' × ' : '') + product.nombre;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    if (!feedback.contains(document.activeElement)) hideFeedback();
  }, 6500);
}
function anchor(url,text,className) {
  const link=node('a',text,className);
  link.href=url;
  return link;
}
function purchase(product) {
  if (product.disponibilidad === 'Agotado') return anchor(productUrl(product),'Leer más','primary purchase');
  const controls=node('div','','purchase');
  let quantity=1;
  const amount=node('span','1','quantity');
  const select=node('div','','quantity-controls');
  const step = delta => {
    quantity = Math.max(1,Math.min(99,quantity+delta));
    amount.textContent=quantity;
  };
  const less=button('−',()=>step(-1),'step');
  const plus=button('+',()=>step(1),'step');
  less.setAttribute('aria-label','Reducir cantidad');
  plus.setAttribute('aria-label','Aumentar cantidad');
  select.append(less,amount,plus);
  controls.append(select,button('Añadir a la lista',()=>add(product,quantity),'primary'));
  return controls;
}
function card(product) {
  const element=node('article','','card');
  const link=anchor(productUrl(product),'','photo-link');
  link.setAttribute('aria-label',product.nombre);
  link.append(image(product));
  if (product.cents!==null && product.regular>product.cents) {
    link.append(node('span','−'+Math.round((1-product.cents/product.regular)*100)+'%','sale'));
  } else if (product.disponibilidad==='Agotado') link.append(node('span','Sin stock','sold-out'));
  const title=node('h3');
  title.append(anchor(productUrl(product),product.nombre));
  element.append(link,title,node('p',product.categorias.replaceAll(' | ', ', '),'meta'));
  if (product.marcas) element.append(node('p',product.marcas,'meta'));
  element.append(price(product),purchase(product));
  return element;
}
function productDetail(product) {
  const target=$('product-detail');
  if (!product) {
    target.replaceChildren(node('h1','Producto no encontrado'),anchor(new URL('productos/',here),'Volver a productos'));
    return;
  }
  document.title=product.nombre+' – Petland';
  const panel=node('div','','product-panel');
  const path=node('p','','breadcrumb');
  path.append(anchor(here,'Inicio'),document.createTextNode(' / '),anchor(new URL('productos/',here),'Productos'),document.createTextNode(' / '+product.nombre));
  panel.append(path,node('h1',product.nombre),price(product),node('p',product.descripcion,'description'),
    node('p',product.disponibilidad,'stock'),purchase(product),node('hr'),node('p','SKU: '+(product.sku || product.id),'meta'),
    node('p','Categorías: '+product.categorias.replaceAll(' | ', ', '),'meta'));
  const gallery=node('div','','detail-gallery');
  const main=image(product,'photo detail-photo');
  const photos=[product.foto,...product.photos].filter(Boolean);
  if (main.tagName==='IMG') {
    const enlarge=node('a','','detail-large');
    enlarge.href=main.src;
    enlarge.target='_blank';
    enlarge.rel='noopener';
    enlarge.setAttribute('aria-label','Ampliar foto');
    enlarge.append(main);
    gallery.append(enlarge);
    if (photos.length > 1) {
      const thumbs=node('div','','thumbnails');
      let index=0;
      const buttons=[];
      const show=next=>{
        index=(next+photos.length)%photos.length;
        main.src=new URL(photos[index],here);
        enlarge.href=main.src;
        buttons.forEach((control,i)=>control.setAttribute('aria-pressed',String(i===index)));
      };
      photos.forEach((foto,i)=>{
        const thumb=button('',()=>show(i),'thumb');
        thumb.setAttribute('aria-label','Mostrar foto '+(i+1));
        thumb.append(image({...product,foto}));
        buttons.push(thumb);
        thumbs.append(thumb);
      });
      gallery.append(thumbs);
      const previous=button('‹',()=>show(index-1),'gallery-prev');
      const next=button('›',()=>show(index+1),'gallery-next');
      previous.setAttribute('aria-label','Foto anterior');
      next.setAttribute('aria-label','Foto siguiente');
      gallery.append(previous,next);
      show(0);
    }
  } else gallery.append(main);
  target.replaceChildren(gallery,panel);
}
function render() {
  if (view === 'home') {
    const featured=$('products').dataset.featured.split(',');
    const byRoute=new Map([...products.values()].map(p=>[p.route,p]));
    $('products').replaceChildren(...featured.map(slug=>byRoute.get(slug)).filter(Boolean).map(card));
    return;
  }
  if (view === 'product') {
    productDetail([...products.values()].find(p=>selected?p.route===selected:p.id===queryParams.get('id')));
    return;
  }
  if (view !== 'catalog') return;
  const query = normalize($('search').value.trim()).split(/\s+/).filter(Boolean);
  const cap=$('max-price').value ? Number($('max-price').value)*100 : Infinity;
  const list = [...products.values()].filter(p => query.every(term => p.search.includes(term)) &&
    (!selected || p.categorySlugs.includes(selected) || p.categories.includes(selected)) &&
    (cap===Infinity || p.cents!==null&&p.cents<=cap) &&
    (!$('brand').value || p.brands.includes($('brand').value)));
  const order = $('sort').value;
  list.sort(order ? (a,b) => a.cents === null ? (b.cents === null ? 0 : 1) : b.cents === null ? -1 : (a.cents-b.cents)*(order==='low'?1:-1) : (a,b)=>a.order-b.order);
  $('status').textContent = list.length ? list.length + ' productos' : 'No encontramos productos con estos filtros.';
  const pages=Math.ceil(list.length/pageSize);
  page=Math.max(1,Math.min(page,pages));
  $('products').replaceChildren(...list.slice((page-1)*pageSize,page*pageSize).map(card));
  const buttons=[];
  for(let i=1;i<=pages;i++){
    const item=button(String(i),()=>{
      page=i;
      const url=new URL(location.href);
      if (page>1) url.searchParams.set('pagina',page);
      else url.searchParams.delete('pagina');
      history.replaceState(null,'',url);
      render();
      document.querySelector('.catalog').scrollIntoView();
    });
    if(i===page)item.setAttribute('aria-current','page');
    buttons.push(item);
  }
  $('pagination').replaceChildren(...buttons);
}
function change(id, qty) {
  if (!products.has(id)) return;
  if (qty < 1) delete basket[id];
  else basket[id] = Math.min(qty, 99);
  try { localStorage.setItem('petlam-list',JSON.stringify(basket)); } catch { /* Keep in memory. */ }
  const focus = document.activeElement?.dataset.orderControl;
  renderOrder();
  if (focus) {
    const replacement = [...$('order-items').querySelectorAll('[data-order-control]')].find(control=>control.dataset.orderControl===focus);
    (replacement || $('order-items').querySelector('button, a') || $('order').querySelector('button')).focus();
  }
}
function renderOrder(updateItems = true) {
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
    const picture = image(p,'order-photo');
    const summary = node('div','','order-item-summary');
    const controls = node('div','','order-controls');
    const minus = button('−',() => change(id,qty-1));
    const plus = button('+',() => change(id,qty+1));
    minus.setAttribute('aria-label','Quitar una unidad de '+p.nombre);
    plus.setAttribute('aria-label','Añadir una unidad de '+p.nombre);
    const remove = button('Quitar',() => change(id,0));
    for (const [action,control] of [['minus',minus],['plus',plus],['remove',remove]]) control.dataset.orderControl=id+':'+action;
    controls.append(minus,node('span',String(qty)),plus,remove);
    summary.append(node('strong',p.nombre),node('p',p.cents===null?'Consultar precio':money(p.cents*qty),'order-line-total'),controls);
    row.append(picture,summary);
    return row;
  });
  if (updateItems) {
    const empty = node('div','','order-empty');
    empty.append(node('h3','Tu lista está vacía'),node('p','Añade los productos que quieres consultar en tu pedido.'));
    empty.append(view === 'order' ? anchor(new URL('productos/',here),'Ver productos','primary') :
      button('Seguir viendo productos',()=> $('order').close(),'primary'));
    $('order-items').replaceChildren(...(rows.length ? rows : [empty]));
  }
  $('order-options').hidden = !rows.length;
  $('header-total').textContent=money(total);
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
  const needsDistrict = delivery === 'delivery' && !district;
  $('send').hidden = !entries.length;
  $('send').setAttribute('aria-disabled',String(needsDistrict));
  if (needsDistrict) $('send').removeAttribute('href');
  $('delivery-note').textContent = needsDistrict ? 'Escribe tu distrito para continuar. Se incluirá en el mensaje.' :
    'Los datos se guardan en este navegador. Petland confirma stock, envío y total por WhatsApp.';
}
async function start() {
  const openOrder=()=>{
    hideFeedback();
    renderOrder();
    if (!$('order').open) $('order').showModal();
  };
  $('feedback-open').addEventListener('click',openOrder);
  $('feedback-close').addEventListener('click',hideFeedback);
  $('open-order').addEventListener('click',openOrder);
  document.querySelector('[data-open-order]').addEventListener('click',openOrder);
  document.querySelector('[data-open-menu]').addEventListener('click',()=>{
    const mobile=document.querySelector('.menu-mobile');
    mobile.open=!mobile.open;
    if(mobile.open) mobile.scrollIntoView({block:'start'});
  });
  const categories=document.querySelector('.category-nav');
  if(categories && matchMedia('(min-width:801px)').matches) categories.open=true;
  try {
    const saved = JSON.parse(localStorage.getItem('petlam-delivery') || '{}');
    if ([...$('delivery').options].some(option=>option.value===saved.method)) $('delivery').value=saved.method;
    if (typeof saved.district === 'string') $('district').value=saved.district.slice(0,80);
  } catch { /* Keep the default fields when storage is unavailable. */ }
  const updateDelivery=()=>{
    try {
      localStorage.setItem('petlam-delivery',JSON.stringify({method:$('delivery').value,district:$('district').value}));
    } catch { /* The fields still work in this session. */ }
    renderOrder(false);
  };
  $('delivery').addEventListener('change',updateDelivery);
  $('district').addEventListener('input',updateDelivery);
  const toggle=document.querySelector('.dropdown button');
  toggle.addEventListener('click',()=>{
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded')!=='true'));
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && toggle.getAttribute('aria-expanded')==='true') {
      toggle.setAttribute('aria-expanded','false');
      toggle.focus();
    }
  });
  document.addEventListener('click',event=>{
    if(!event.target.closest('.dropdown')) toggle.setAttribute('aria-expanded','false');
  });
  for (const control of document.querySelectorAll('[data-slide]')) {
    control.addEventListener('click',()=>{
      const slider=$('services-slider');
      const item=slider.children[Number(control.dataset.slide)];
      slider.scrollTo({left:item.offsetLeft-slider.offsetLeft,behavior:'smooth'});
    });
  }
  try {
    const [response,routeResponse] = await Promise.all([fetch(new URL('productos.csv',here),{cache:'no-cache'}),fetch(new URL('rutas.json',here))]);
    if (!response.ok || !routeResponse.ok) throw Error('No se pudo cargar el catálogo.');
    const [csv,routes]=await Promise.all([response.text(),routeResponse.json()]);
    const rows = parseCsv(csv);
    const split = value => value.split('|').map(x => x.trim()).filter(Boolean);
    const staged = new Map();
    for (const row of rows) {
      if (!/^\d+$/.test(row.id) || !row.nombre.trim() || staged.has(row.id)) throw Error('Hay un ID duplicado o un producto sin identificar.');
      const categories=split(row.categorias),brands=split(row.marcas);
      const slug = row.url_original?.split('/').filter(Boolean).at(-1);
      const metadata=slug && Object.hasOwn(routes,slug) ? routes[slug] : null;
      staged.set(row.id,{...row,categories,brands,cents:decodeMoney(row.precio),regular:decodeMoney(row.precio_regular),
        photos:metadata?.photos ?? [], route:metadata?slug:'',categorySlugs:metadata?.categories ?? [],order:metadata?.order ?? Infinity,
        search:normalize([row.nombre,row.sku,row.id,...categories,...brands].join(' '))});
    }
    for (const [id,p] of staged) products.set(id,p);
    for (const el of document.querySelectorAll('[data-category-count]')) {
      el.textContent=[...products.values()].filter(p=>p.categorySlugs.includes(el.dataset.categoryCount)).length+' productos';
    }
    if (view === 'catalog') {
      $('search').value=queryParams.get('q') ?? '';
      const brands=[...new Set([...products.values()].flatMap(product=>product.brands))].sort((a,b)=>a.localeCompare(b,'es'));
      for (const brand of brands) $('brand').append(new Option(brand,brand));
      for (const id of ['sort','brand','max-price','search']) $(id).addEventListener('change',()=>{
        page=1;
        const url=new URL(location.href);
        url.searchParams.delete('pagina');
        history.replaceState(null,'',url);
        render();
      });
      if ($('search').value) $('status').classList.remove('sr');
    }
    render();
    renderOrder();
    if(view==='order') openOrder();
  } catch (error) {
    const target=$('status') || $('product-detail');
    if (target) {
      target.classList.remove('sr');
      target.textContent='No se pudo mostrar el catálogo. '+error.message;
    }
  }
}
start();
