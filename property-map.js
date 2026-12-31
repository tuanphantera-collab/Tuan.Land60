const inventoryMapCenter = [10.96, 106.87];
let leafletPromise;
let removeInventoryMap;

function mapCoordinates(lat, lng) {
  if (!String(lat ?? '').trim() || !String(lng ?? '').trim()) return null;
  const point = {lat:Number(lat), lng:Number(lng)};
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 ? point : null;
}

function propertyGoogleMapsHref(location) {
  const point=mapCoordinates(location?.lat,location?.lng);
  return point?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(point.lat+','+point.lng):'';
}

function googleMapUrl(text) {
  try {
    const url = new URL(text.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (['google.com','www.google.com','maps.google.com','google.com.vn','www.google.com.vn','maps.google.com.vn'].includes(url.hostname) &&
      (url.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/.test(url.pathname))) return url;
    if (url.hostname === 'maps.app.goo.gl' && /^\/[a-z\d_-]{4,130}\/?$/i.test(url.pathname)) return url;
    if (url.hostname === 'goo.gl' && /^\/maps\/[a-z\d_-]{4,130}\/?$/i.test(url.pathname)) return url;
  } catch {}
  return null;
}

function googleMapPoint(url) {
  const pair = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
  const params = url.searchParams;
  // An explicit pin is more precise than the position of the map camera.
  for (const name of ['query','q','destination']) {
    const match = (params.get(name) || '').replace(/^loc:/i,'').trim().match(pair);
    if (match) return {point:mapCoordinates(match[1],match[2]), exact:true};
  }
  let path = url.pathname;
  try {path=decodeURIComponent(path);} catch {}
  const pins = [...path.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)]
    .map(match=>mapCoordinates(match[1],match[2])).filter(Boolean);
  if (pins.length && pins.every(pin=>pin.lat===pins[0].lat&&pin.lng===pins[0].lng)) {
    return {point:pins[0],exact:true};
  }
  const camera = path.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ||
    (params.get('center') || params.get('ll') || '').trim().match(pair);
  return camera ? {point:mapCoordinates(camera[1],camera[2]),exact:false} : null;
}

function loadPropertyLeaflet() {
  if (window.L?.map) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve,reject)=>{
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
    css.crossOrigin = 'anonymous';
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    script.crossOrigin = 'anonymous';
    const fail = () => {css.remove();script.remove();reject(Error('Chưa tải được bản đồ.'))};
    Promise.all([css,script].map(element=>new Promise((loaded,failed)=>{
      element.addEventListener('load',loaded,{once:true});
      element.addEventListener('error',failed,{once:true});
    }))).then(()=>window.L?.map?resolve(window.L):fail(),fail);
    document.head.append(css,script);
  }).catch(error=>{leafletPromise=null;throw error;});
  return leafletPromise;
}

function createPropertyLeaflet(L, canvas, status) {
  const map = L.map(canvas,{maxZoom:19,scrollWheelZoom:false}).setView(inventoryMapCenter,11);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).on('tileerror',()=>{
    status.textContent='Một số ô bản đồ nền chưa tải được.';
  }).addTo(map);
  return map;
}

function propertyMapEditorMarkup() {
  return '<fieldset class="property-map-editor"><legend>Vị trí bản đồ</legend>'+
    '<label>Link Google Maps hoặc tọa độ<input data-map-url type="text" inputmode="url" placeholder="10.93184, 106.82969" autocomplete="off"></label>'+
    '<div class="toolbar"><button type="button" data-map-read>Đọc vị trí</button><button type="button" data-map-pick>Ghim trên bản đồ</button><button type="button" data-map-clear hidden>Bỏ vị trí</button></div>'+
    '<p class="muted" data-map-point role="status"></p><p class="muted" data-map-status role="status"></p>'+
    '<div data-map-picker hidden><p>Bấm vào bản đồ để chọn vị trí hoặc kéo ghim để chỉnh.</p><div class="property-map-picker-canvas" data-map-canvas aria-label="Bản đồ chọn vị trí"></div><p data-map-tile-status class="muted" role="status"></p></div></fieldset>';
}

function setupPropertyMapEditor(form, property) {
  const input = form.querySelector('[data-map-url]');
  const status = form.querySelector('[data-map-status]');
  const summary = form.querySelector('[data-map-point]');
  const picker = form.querySelector('[data-map-picker]');
  const canvas = form.querySelector('[data-map-canvas]');
  const clear = form.querySelector('[data-map-clear]');
  const pick = form.querySelector('[data-map-pick]');
  const read = form.querySelector('[data-map-read]');
  const dialog = form.closest('dialog');
  let point = mapCoordinates(property?.mapLocation?.lat,property?.mapLocation?.lng);
  let map, pin, pending = false, changed = false, disposed = false, needsReview = false;

  function showPoint() {
    summary.textContent = point ? 'Đã ghim ' + point.lat.toFixed(6) + ', ' + point.lng.toFixed(6) : 'Chưa ghim vị trí.';
    clear.hidden = !point && !needsReview;
    if (!map) return;
    if (pin) pin.remove();
    if (point) {
      // Use a custom icon so the marker has no separate image dependency.
      const icon = window.L.divIcon({className:'inventory-map-picker-pin', iconSize:[24,24],iconAnchor:[12,12]});
      pin = window.L.marker(point,{icon,draggable:true,alt:'Vị trí BĐS'}).addTo(map);
      pin.on('dragend',()=>choose(pin.getLatLng()));
    }
  }

  function choose(location) {
    point = mapCoordinates(location.lat,location.lng);
    changed = true;
    needsReview = false;
    input.value = '';
    status.textContent = '';
    showPoint();
  }

  async function openPicker(center) {
    picker.hidden = false;
    pick.textContent = 'Ẩn bản đồ';
    try {
      const L = await loadPropertyLeaflet();
      if (disposed || picker.hidden) return;
      if (!map) {
        map = createPropertyLeaflet(L,canvas,form.querySelector('[data-map-tile-status]'));
        map.on('click',event=>choose(event.latlng));
        showPoint();
      }
      map.invalidateSize({pan:false});
      if (center) map.setView(center,16);
    } catch (error) {
      if (!disposed) status.textContent=error.message;
    }
  }

  pick.onclick = () => {
    if (picker.hidden) openPicker(point);
    else {
      picker.hidden=true;
      pick.textContent='Ghim trên bản đồ';
    }
  };

  clear.onclick = () => {
    point=null;
    needsReview=false;
    changed=true;
    input.value='';
    status.textContent='';
    showPoint();
  };

  read.onclick = async () => {
    const entered = input.value.trim();
    const raw=entered.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    const exact=raw&&mapCoordinates(raw[1],raw[2]);
    if (exact) {
      choose(exact);
      status.textContent='Đã nhận tọa độ.';
      openPicker(exact);
      return;
    }
    let url=googleMapUrl(entered);
    if (!url) {
      status.textContent='Dán link Google Maps, nhập vĩ độ và kinh độ hoặc chọn Ghim trên bản đồ.';
      return;
    }
    pending=true;
    read.disabled=true;
    status.textContent='Đang đọc link…';
    try {
      if (url.hostname==='maps.app.goo.gl'||url.hostname==='goo.gl') {
        const {data} = await client.auth.getSession();
        if (!data?.session?.access_token) throw Error('Đăng nhập lại để đọc link rút gọn.');
        const response=await fetch('/api/expand-map-link',{
          method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},
          body:JSON.stringify({url:url.href}),
        });
        const result=await response.json();
        if (!response.ok) throw Error(result.error||'Không mở rộng được link Google Maps.');
        url=googleMapUrl(result.url||'');
        if (!url) throw Error('Không xác định được link Google Maps đầy đủ.');
      }
      if (disposed || input.value.trim()!==entered) return;
      const found=googleMapPoint(url);
      if (found?.point && found.exact) {
        choose(found.point);
        status.textContent='Đã lấy tọa độ từ link Google Maps.';
        openPicker(found.point);
      } else {
        needsReview=true;
        showPoint();
        status.textContent=found?.point?'Link chỉ có tâm bản đồ. Bấm đúng vị trí BĐS để ghim.':'Link chưa có tọa độ ghim. Hãy chọn vị trí trực tiếp trên bản đồ.';
        openPicker(found?.point||point);
      }
    } catch (error) {
      if (!disposed) status.textContent=error.message||'Không đọc được link Google Maps.';
    } finally {
      pending=false;
      read.disabled=false;
    }
  };

  input.addEventListener('keydown',event=>{
    if (event.key!=='Enter') return;
    event.preventDefault();
    if (!pending) read.click();
  });
  dialog.addEventListener('close',()=>{disposed=true;map?.remove();},{once:true});
  showPoint();

  return values => {
    if (pending || needsReview || input.value.trim()) {
      status.textContent=pending?'Chờ đọc link xong rồi lưu.':needsReview?'Chọn điểm trên bản đồ hoặc bấm Bỏ vị trí trước khi lưu.':'Bấm Đọc vị trí để xác nhận hoặc xóa nội dung ô nhập.';
      status.scrollIntoView({block:'nearest'});
      return false;
    }
    if (changed) values.mapLocation=point;
    return true;
  };
}

function priceMapAverages(rows) {
  const groups=new Map();
  for(const row of rows) {
    if(row.unit===null) continue;
    const key=row.type+' · m² '+row.size.label;
    if(!groups.has(key)) groups.set(key,{label:key,total:0,count:0});
    const group=groups.get(key);
    group.total+=row.unit;
    group.count++;
  }
  return [...groups.values()].map(group=>({...group,average:Math.round(group.total/group.count)}));
}

const priceMapFilterNormalizers = {street:normalizeInventoryStreet, neighborhood:normalizeInventoryNeighborhood};

function priceMapFilterOptions(values, normalize = lookupKey) {
  const unique=new Map();
  for (const value of values) {
    const text=String(value??'').trim();
    const key=normalize(text);
    if (key&&!unique.has(key)) unique.set(key,text);
  }
  return [...unique].sort((a,b)=>a[1].localeCompare(b[1],'vi'));
}

function propertyPriceMapMarkup() {
  return '<section class="inventory-price-map"><h2>Bản đồ giá</h2>'+
    '<form data-price-map-filters class="price-map-filters">'+
    '<label>Tỉnh / Thành phố<select name="province"></select></label><label>Xã / Phường<select name="ward"></select></label>'+
    '<label>Loại BĐS<select name="type"></select></label><label>Trục đường<select name="street"></select></label>'+
    '<label>KDC<select name="neighborhood"></select></label>'+
    '<label>Giá từ (VNĐ)<input name="min" inputmode="numeric" placeholder="Ví dụ 2.000.000.000"></label>'+
    '<label>Giá đến (VNĐ)<input name="max" inputmode="numeric"></label>'+
    '<button type="reset">Xóa lọc</button></form>'+
    '<p class="muted" data-price-map-status role="status"></p>'+
    '<div class="toolbar">'+
    '<label data-mymaps-part-picker hidden>Phần xuất <select data-mymaps-part></select></label>'+
    '<button type="button" data-mymaps-export disabled>Xuất CSV cho Google My Maps</button>'+
    '<a href="https://www.google.com/mymaps" target="_blank" rel="noopener noreferrer">Mở Google My Maps</a></div>'+
    '<section class="price-map-average" aria-label="Đơn giá trung bình"><h3>Đơn giá trung bình</h3><ul data-price-map-averages></ul><p class="muted" data-price-map-no-average hidden>Chưa có BĐS đã ghim đủ giá và diện tích trong kết quả lọc.</p></section>'+
    '<div class="price-map-layout"><div><div class="price-map-canvas" aria-label="Bản đồ giá bất động sản" data-price-map-canvas></div>'+
    '<p class="muted" data-price-map-error role="status"></p></div>'+
    '<div class="price-map-results"><ul data-price-map-results></ul><details><summary data-price-map-unpinned></summary><ul data-price-map-missing></ul></details></div></div></section>';
}

function priceMapMatches(row, filters) {
  for (const key of ['province','ward','type','street','neighborhood']) {
    const normalize=priceMapFilterNormalizers[key]||lookupKey;
    if (filters[key] && normalize(row[key])!==filters[key]) return false;
  }
  return (filters.min===null||row.price>0&&row.price>=filters.min) &&
    (filters.max===null||row.price>0&&row.price<=filters.max);
}

// Leave one of the 2,000 rows allowed by My Maps for the column headers.
const myMapsRowsPerFile = 1999;

function priceMapCsv(rows) {
  const header = ['Tên ghim', 'Mã BĐS', 'Vĩ độ', 'Kinh độ', 'Loại BĐS', 'Tỉnh / Thành phố',
    'Xã / Phường', 'Trục đường', 'KDC', 'Giá bán (VNĐ)', 'Đơn giá (VNĐ/m²)',
    'Diện tích tính đơn giá (m²)', 'Loại diện tích', 'Bề ngang (m)', 'Pháp lý'];
  const records = rows.map(row => {
    const property = row.property;
    const unit = row.unit === null ? null : Math.round(row.unit);
    const title = [property.propertyCode, row.type, unit === null ? null : formatVnd(unit) + '/m²']
      .filter(Boolean).join(' · ');
    const width = Number(String(property.width ?? '').replace(',', '.'));
    return [title, property.propertyCode, row.point.lat, row.point.lng, row.type, row.province,
      row.ward, row.street, row.neighborhood, row.price > 0 ? row.price : null, unit,
      row.size?.area, row.size?.label, Number.isFinite(width) && width > 0 ? width : null,
      legalType(property.legal) || property.legal];
  });
  function cell(value) {
    if (value == null) return '';
    if (typeof value === 'number') return String(value);
    const text = String(value);
    // Keep inventory text from being evaluated as a formula in spreadsheets.
    const safe = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  }
  return '\uFEFF' + [header, ...records].map(record => record.map(cell).join(',')).join('\r\n') + '\r\n';
}

function mountPropertyPriceMap(properties) {
  const canvas=document.querySelector('[data-price-map-canvas]');
  const form=document.querySelector('[data-price-map-filters]');
  const status=document.querySelector('[data-price-map-status]');
  const mapStatus=document.querySelector('[data-price-map-error]');
  const listed=document.querySelector('[data-price-map-results]');
  const missing=document.querySelector('[data-price-map-missing]');
  const unpinned=document.querySelector('[data-price-map-unpinned]');
  const averageList=document.querySelector('[data-price-map-averages]');
  const noAverage=document.querySelector('[data-price-map-no-average]');
  const exportButton=document.querySelector('[data-mymaps-export]');
  const partSelect=document.querySelector('[data-mymaps-part]');
  const partPicker=document.querySelector('[data-mymaps-part-picker]');
  let exportRows=[];
  exportButton.onclick=()=>{
    const part=Number(partSelect.value) || 0;
    const start=part*myMapsRowsPerFile;
    const batch=exportRows.slice(start,start+myMapsRowsPerFile);
    if (!batch.length) return;
    const suffix=exportRows.length>myMapsRowsPerFile?'-phan-'+(part+1):'';
    downloadFile([priceMapCsv(batch)],'text/csv;charset=utf-8','Tuan-Land60-Ban-do-gia'+suffix+'.csv');
  };
  const rows=properties.map(property=>{
    const location=savedLocation(property);
    const size=propertyUnitArea(property);
    const price=propertyPriceVnd(property);
    return {property,province:location.province,ward:location.ward,type:propertyType(property.type)||'Chưa phân loại',
      street:property.street,neighborhood:property.neighborhood,price,size,unit:propertyUnitPrice(price,size),
      point:mapCoordinates(property.mapLocation?.lat,property.mapLocation?.lng)};
  });
  for (const key of ['province','ward','type','street','neighborhood']) {
    const select=form.elements.namedItem(key);
    select.append(new Option('Tất cả',''));
    for (const [value,label] of priceMapFilterOptions(rows.map(row=>row[key]),priceMapFilterNormalizers[key])) select.append(new Option(label,value));
  }
  let map, markers, L, stopped=false;
  const openProperty = (id, edit=false) => {
    const index=db.properties.findIndex(property=>property.id===id);
    if (index<0) return;
    if (edit) editProp(id);
    else viewPropertyDescription(index);
  };
  function rowText(row) {
    const price=row.price>0?formatVnd(row.price):'Chưa có giá';
    const unit=unitText(row);
    return [price,unit].filter(Boolean).join(' · ');
  }
  function unitText(row) {
    return row.unit===null?'':formatVnd(Math.round(row.unit))+'/m² '+row.size.label;
  }
  function areaText(row) {
    return row.size?vndFormatter.format(row.size.area)+' m² '+row.size.label:'Chưa có diện tích';
  }

  function addResult(row, target, activate) {
    const li=document.createElement('li');
    const button=document.createElement('button');
    button.type='button';
    const title=document.createElement('strong');
    title.textContent=row.property.propertyCode||row.type;
    const location=document.createElement('span');
    location.textContent=[row.type,areaText(row),row.ward,row.street,row.neighborhood].filter(Boolean).join(' · ');
    const price=document.createElement('span');
    price.textContent=rowText(row);
    button.append(title,price,location);
    button.onclick=activate;
    li.append(button);
    target.append(li);
  }

  function applyFilters() {
    const filters=Object.fromEntries(new FormData(form));
    const numbers=[filters.min,filters.max].map(value=>value.trim().replace(/\./g,''));
    const parsed=numbers.map(value=>value?validVnd(value):null);
    const invalid=numbers.some((value,index)=>value&&(!/^\d+$/.test(value)||parsed[index]===null));
    const [min,max]=parsed;
    if (invalid || min!==null&&max!==null&&min>max) {
      status.textContent='Kiểm tra lại khoảng giá. Nhập số nguyên VNĐ và giá từ không lớn hơn giá đến.';
      exportButton.disabled=true;
      exportRows=[];
      partPicker.hidden=true;
      return;
    }
    const shown=rows.filter(row=>priceMapMatches(row,{...filters,min,max}));
    const pinned=shown.filter(row=>row.point);
    const absent=shown.filter(row=>!row.point);
    exportRows=pinned;
    exportButton.disabled=!pinned.length;
    const parts=Math.ceil(pinned.length/myMapsRowsPerFile);
    partPicker.hidden=parts<2;
    const selectedPart=Number(partSelect.value);
    partSelect.replaceChildren(...Array.from({length:parts},(_,part)=>new Option(
      (part+1)+' / '+parts,String(part))));
    if (selectedPart<parts) partSelect.value=String(selectedPart);
    listed.replaceChildren();
    missing.replaceChildren();
    markers?.clearLayers();
    status.textContent=pinned.length+' BĐS trên bản đồ · '+absent.length+' BĐS chưa ghim.';
    const averages=priceMapAverages(pinned);
    averageList.replaceChildren();
    noAverage.hidden=!!averages.length;
    for(const group of averages) {
      const item=document.createElement('li');
      const label=document.createElement('span');
      label.textContent=group.label+' · '+group.count+' BĐS';
      const price=document.createElement('strong');
      price.textContent=formatVnd(group.average)+'/m²';
      item.append(label,price);
      averageList.append(item);
    }
    unpinned.textContent='Chưa ghim vị trí ('+absent.length+')';
    unpinned.parentElement.hidden=!absent.length;
    for (const row of absent) addResult(row,missing,()=>openProperty(row.property.id,true));
    for (const row of pinned) {
      let marker;
      if (map) {
        const badge=document.createElement('span');
        const name=document.createElement('strong');
        name.textContent=row.type+' · '+areaText(row);
        const unit=document.createElement('small');
        unit.textContent=unitText(row)||'Chưa có đơn giá';
        badge.append(name,unit);
        const icon=L.divIcon({className:'inventory-map-price-pin',html:badge,iconSize:[22,22],iconAnchor:[11,11]});
        marker=L.marker(row.point,{icon,title:[row.property.propertyCode,name.textContent,unit.textContent].filter(Boolean).join(' · ')}).addTo(markers);
        const popup=document.createElement('div');
        const title=document.createElement('strong');
        title.textContent=[row.property.propertyCode,row.type,row.ward].filter(Boolean).join(' · ');
        const priceText=document.createElement('p');
        priceText.textContent=rowText(row);
        const area=document.createElement('p');
        area.textContent=areaText(row);
        const open=document.createElement('button');
        open.type='button';
        open.textContent='Thông tin BĐS';
        open.onclick=()=>openProperty(row.property.id);
        const maps=document.createElement('a');
        maps.href=propertyGoogleMapsHref(row.point);
        maps.target='_blank';
        maps.rel='noopener noreferrer';
        maps.textContent='Google Maps';
        const actions=document.createElement('div');
        actions.className='toolbar';
        actions.append(open,maps);
        popup.append(title,priceText,area,actions);
        marker.bindPopup(popup);
      }
      addResult(row,listed,()=>{
        if (!marker) return openProperty(row.property.id);
        map.setView(row.point,Math.max(map.getZoom(),16));
        marker.openPopup();
      });
    }
    if (!map || !pinned.length) return;
    if (pinned.length===1) map.setView(pinned[0].point,15);
    else map.fitBounds(pinned.map(({point})=>[point.lat,point.lng]),{padding:[40,40],maxZoom:16});
  }
  form.onsubmit=event=>{event.preventDefault();applyFilters();};
  form.oninput=applyFilters;
  form.onreset=()=>queueMicrotask(applyFilters);
  applyFilters();
  mapStatus.textContent='Đang tải bản đồ…';
  loadPropertyLeaflet().then(api=>{
    if (stopped||!canvas.isConnected) return;
    L=api;
    mapStatus.textContent='';
    map=createPropertyLeaflet(L,canvas,mapStatus);
    markers=L.layerGroup().addTo(map);
    const updateLabels=()=>canvas.classList.toggle('price-map-near',map.getZoom()>=15);
    map.on('zoomend',updateLabels);
    applyFilters();
    updateLabels();
  }).catch(error=>{if(!stopped)mapStatus.textContent=error.message;});
  return ()=>{stopped=true;map?.remove();};
}
