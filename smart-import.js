function importQueue(){return Array.isArray(db.importQueue)?db.importQueue:[]}
function sourceURL(value,source){
 try{const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password)return '';const h=u.hostname.toLowerCase();if(source==='Facebook'&&!['facebook.com','fb.com','fb.watch'].some(d=>h===d||h.endsWith('.'+d)))return '';if(source==='Zalo'&&!['zalo.me','zaloapp.com'].some(d=>h===d||h.endsWith('.'+d)))return '';return u.href}catch{return ''}
}
function importView(){
 const queue=importQueue();
 return '<section><h2>Nhập kho thông minh</h2><p class="muted">Lưu nguồn, kiểm tra và duyệt trước khi nhập kho. Link Facebook/Zalo chưa tự đọc được nội dung riêng tư.</p><div class="import-grid">'+['Facebook','Zalo','Website BĐS'].map((s,i)=>'<div class="ai-panel"><h3>'+s+'</h3><label>Link nguồn<input id="source-'+i+'" type="url" placeholder="https://..."></label><button class="primary" onclick="queueSource('+i+')">Thêm nguồn</button></div>').join('')+'<div class="ai-panel"><h3>Đọc giấy chứng nhận và sơ đồ</h3><button onclick="openLandImageImport()">AI đọc ảnh giấy đất</button></div><div class="ai-panel"><h3>Nhập / xuất Excel</h3><button onclick="go(\'Nhập / xuất Excel\')">Mở nhập / xuất Excel</button></div></div><h2>Hàng chờ duyệt ('+queue.length+')</h2>'+ (queue.length?queue.map((p,i)=>'<div class="ai-panel"><b>'+esc(p.name||p.source)+'</b><p class="muted">'+esc(p.source)+' · '+esc(p.url||p.ward||'')+'</p><p>'+esc(p.summary||'Chưa có dữ kiện sản phẩm')+'</p><div class="toolbar">'+(p.url?'<a class="link" target="_blank" rel="noopener noreferrer" href="'+esc(p.url)+'">Mở nguồn ↗</a>':'')+'<button onclick="reviewImport('+i+')">Kiểm tra / nhập kho</button><button onclick="removeImport('+i+')">Bỏ khỏi hàng chờ</button></div></div>').join(''):'<p class="muted">Chưa có nguồn chờ duyệt.</p>')+'</section>';
}
function queueSource(i){if(!user||busy)return;const source=['Facebook','Zalo','Website BĐS'][i];const url=sourceURL($('source-'+i).value,source);if(!url)return alert('Nhập link HTTPS đúng nền tảng.');if(importQueue().some(p=>p.url===url)||db.properties.some(p=>p.sourceUrl===url))return alert('Nguồn đã tồn tại.');db.importQueue=[...importQueue(),{source,url}];save()}
function removeImport(i){if(!user||busy||!confirm('Bỏ nguồn này khỏi hàng chờ?'))return;db.importQueue=importQueue().filter((_,j)=>j!==i);save()}
function parseCSV(text){let rows=[],row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}else if(!quoted&&ch===','){row.push(cell);cell=''}else if(!quoted&&(ch==='\n'||ch==='\r')){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=ch}if(cell||row.length){row.push(cell);rows.push(row)}return rows}
async function readXlsxRows(file){
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break}if(end<0)throw Error('Excel không hợp lệ');
 let off=v.getUint32(end+16,true),entries=v.getUint16(end+10,true),parts={};const decoder=new TextDecoder();
 for(let i=0;i<entries;i++){if(v.getUint32(off,true)!==0x02014b50)throw Error('ZIP không hợp lệ');const method=v.getUint16(off+10,true),size=v.getUint32(off+20,true),plain=v.getUint32(off+24,true),n=v.getUint16(off+28,true),extra=v.getUint16(off+30,true),comment=v.getUint16(off+32,true),local=v.getUint32(off+42,true),name=decoder.decode(bytes.slice(off+46,off+46+n));off+=46+n+extra+comment;if(!/^xl\/(worksheets\/sheet1\.xml|sharedStrings\.xml)$/.test(name))continue;if(plain>12000000)throw Error('Sheet quá lớn');const start=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);let data=bytes.slice(start,start+size);if(method===8)data=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());else if(method!==0)throw Error('Định dạng nén chưa hỗ trợ');if(data.length>12000000)throw Error('Sheet quá lớn');parts[name]=decoder.decode(data)}
 const parseXml = contents => new DOMParser().parseFromString(contents, 'application/xml');
 const elements = (parent, name) => [...parent.getElementsByTagNameNS('*', name)];
 const text = parent => elements(parent, 't').map(node => node.textContent).join('');
 const sheet = parts['xl/worksheets/sheet1.xml'];
 if (!sheet) throw Error('Không tìm thấy worksheet 1');
 const strings = parts['xl/sharedStrings.xml'];
 const shared = strings ? elements(parseXml(strings), 'si').map(text) : [];
 const rows = [];
 for (const row of elements(parseXml(sheet), 'row')) {
   const num = Number(row.getAttribute('r'));
   if (!num || num > 10000) continue;
   const values = [];
   for (const cell of elements(row, 'c')) {
     const col = (cell.getAttribute('r') || '').match(/^[A-Z]+/)?.[0];
     if (!col || col.length !== 1) continue;
     const type = cell.getAttribute('t');
     const value = elements(cell, 'v')[0]?.textContent || '';
     values[col.charCodeAt(0) - 65] = type === 's' ? shared[Number(value)] || ''
       : type === 'inlineStr' ? text(cell) : value;
   }
   rows[num - 1] = values;
 }
 return rows;
}
async function importVdbsFile(){if(!user||busy)return;const f=$('vdbs-import').files[0];if(!f)return alert('Chọn file');if(f.size>10000000)return alert('File tối đa 10 MB');const unit=$('import-unit').value;try{let items=[];if(/\.txt$/i.test(f.name)){items=(await f.text()).split(/\r?\n/).map(x=>sourceURL(x,'Website BĐS')).filter(Boolean).map(url=>({source:'VDBS',url}))}else{const rows=/\.xlsx$/i.test(f.name)?await readXlsxRows(f):parseCSV((await f.text()).replace(/^\ufeff/,''));items=rows.slice(2).filter(a=>a&&String(a[8]||a[9]||'').trim()).map(a=>{const area=Number(a[5]),raw=Number(a[7]),price=raw*(unit==='Triệu/m²'?area*1e6:unit==='Triệu đồng'?1e6:unit==='Tỷ đồng'?1e9:1);return {source:'VDBS',name:String(a[8]||'').trim(),summary:String(a[9]||''),ward:String(a[3]||''),street:String(a[4]||''),area:area>0?area:'',floors:a[6]||'',priceVnd:Number.isSafeInteger(Math.round(price))&&price>0?Math.round(price):'',listingPhone:String(a[10]||''),listingPhotos:String(a[11]||''),length:a[12]||'',width:a[13]||''}})}if(!user||busy)return;const queue=importQueue().slice(),seen=new Set([...queue,...db.properties].map(p=>p.url||p.sourceUrl||[p.name,p.area,p.priceVnd].join('|')));let added=0;for(const p of items.slice(0,2000)){const k=p.url||[p.name,p.area,p.priceVnd].join('|');if(seen.has(k))continue;seen.add(k);queue.push(p);added++}if(!added)return alert('Không có dòng mới phù hợp.');db.importQueue=queue;save();alert('Đã đưa '+added+' nguồn vào hàng chờ.')}catch(e){alert('Không đọc được file: '+e.message)}}
function reviewImport(i){if(!user||busy)return;const p=importQueue()[i];if(!p)return;modal('Duyệt dữ liệu nhập kho',field('name','Tên sản phẩm',p.name||'')+sel('type','Loại BĐS',propertyTypes,'')+field('province','Tỉnh / thành phố',dongNaiCity)+field('ward','Xã / phường',p.ward||'')+field('neighborhood','KDC',p.neighborhood||'')+propertyField(p,['propertyCode','Mã BĐS'])+field('area','Diện tích (m²)',p.area||'','number')+field('priceVnd','Giá chào (VNĐ)',p.priceVnd||'','number')+'<label>Mô tả<textarea name="summary" rows="5">'+esc(p.summary||'')+'</textarea></label><p class="muted">Hồ sơ nhập từ nguồn ngoài cần xác minh; không tự đăng tin.</p>',v=>{if(!v.name.trim()){alert('Nhập tên sản phẩm');return false}if(!normalizeLocation(v))return false;if(db.properties.some(x=>(p.url&&x.sourceUrl===p.url)||(lookupKey(x.name)===lookupKey(v.name)&&String(x.area||'')===String(v.area||'')))){alert('Nghi trùng với sản phẩm hiện có. Kiểm tra kho trước.');return false}const propertyCode = propertyCodeText(v.propertyCode);
 v.neighborhood = v.neighborhood.trim();
 if (showDuplicateWarning(propertyCode)) {
   $('dlg').querySelector('[name="propertyCode"]').focus();
   return false;
 }
 const price=validVnd(v.priceVnd);db.properties.push({...p,...v,propertyCode,createdAt:new Date().toISOString(),priceVnd:price,price:price===null?'':price/1e9,id:uid(),status:'Ngừng bán',sourceUrl:p.url||'',importReview:'Chờ xác minh'});db.importQueue=importQueue().filter((_,j)=>j!==i);save()});
 const showDuplicateWarning = setupPropertyCodeWarning($('dlg').querySelector('form'));
}

function inventoryExcelColumns() {
  const fields = new Map(propertySections.flatMap(([, section]) => section).map(field => [field[0], field]));
  fields.set('propertyCode', ['propertyCode', 'Mã BĐS']);
  fields.set('province', ['province', 'Tỉnh / thành phố']);
  fields.set('ward', ['ward', 'Xã / phường']);
  fields.set('status', propertyStatusField);
  fields.set('landUse', ['landUse', 'Mục đích sử dụng đất chính']);
  fields.set('roadWidth', ['roadWidth', 'Đường trước BĐS (m)', 'number']);
  fields.set('floors', ['floors', 'Số tầng', 'number']);
  fields.set('bedrooms', ['bedrooms', 'Phòng ngủ', 'number']);
  fields.set('bathrooms', ['bathrooms', 'Phòng vệ sinh', 'number']);
  // Excel keeps its original column order when the on-screen form changes.
  const keys = ['propertyCode', 'type', 'status', 'province', 'ward', 'street', 'mapSheet', 'parcel',
    'landArea', 'floorArea', 'width', 'direction', 'legal', 'landUse', 'roadWidth', 'roadConnection',
    'floors', 'bedrooms', 'bathrooms', 'senderRole', 'owner', 'contact', 'priceVnd', 'listingContent', 'neighborhood'];
  return keys.map(key => fields.get(key));
}

function inventoryExcelRecord(property) {
  const location = savedLocation(property);
  return {
    ...property,
    propertyCode: propertyCodeText(property.propertyCode),
    province: location.province,
    ward: location.ward,
    type: propertyType(property.type) || property.type,
    legal: legalType(property.legal) || property.legal,
    senderRole: senderRoleChoice(property.senderRole) || property.senderRole,
    priceVnd: propertyPriceVnd(property),
    contact: property.contact ?? [property.phone, property.contactZalo, property.contactFacebook].filter(Boolean).join(' / '),
    listingContent: property.listingContent ?? property.summary,
  };
}

function inventoryExcelWorkbook(properties = []) {
  const fields = inventoryExcelColumns();
  const headers = fields.map(([, label]) => label);
  const columns = fields.map(([key, label]) => ({
    width: key === 'listingContent' ? 44 : Math.max(12, label.length + 4),
    text: ['propertyCode', 'mapSheet', 'parcel', 'contact'].includes(key),
  }));
  const rows = properties.map(property => {
    const record = inventoryExcelRecord(property);
    return fields.map(([key], index) => {
      const value = record[key];
      return columns[index].text && value != null ? String(value) : value;
    });
  });
  return buildXlsxWorkbook([headers, ...rows], {sheetName: 'Nhập kho', columnCount: headers.length, columns});
}

function downloadInventoryExcelTemplate() {
  downloadFile(inventoryExcelWorkbook(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Mau-nhap-kho-BDS.xlsx');
}

function downloadInventoryExcel() {
  if (!user || busy) return;
  const count = db.properties.length;
  if (!count) return alert('Kho chưa có BĐS để xuất.');
  downloadFile(inventoryExcelWorkbook(db.properties), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Kho-hang-BDS-' + today() + '.xlsx');
}

function parseInventoryExcel(rows, existing) {
  const headers = rows[0] || [];
  const currentColumns = inventoryExcelColumns();
  const columns = headers.length === currentColumns.length - 1 ? currentColumns.slice(0, -1) : currentColumns;
  if (!columns.every(([, label], i) => String(headers[i] ?? '').trim() === label)) {
    throw Error('Dòng 1 phải giữ nguyên tiêu đề và thứ tự cột của mẫu Nhập kho BĐS.');
  }

  const signatureKeys = ['type', 'province', 'ward', 'street', 'mapSheet', 'parcel', 'landArea', 'floorArea', 'width', 'priceVnd', 'listingContent'];
  const signature = item => JSON.stringify(signatureKeys.map(key => key === 'priceVnd'
    ? String(propertyPriceVnd(item) ?? '') : lookupKey(item[key])));
  const codes = new Set(existing.map(item => propertyCodeKey(item.propertyCode)).filter(Boolean));
  const signatures = new Set(existing.map(signature));
  const accepted = [], issues = [];
  let found = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row?.some(value => String(value ?? '').trim())) continue;
    if (++found > 2000) throw Error('Mỗi file nhập tối đa 2.000 BĐS. Hãy chia thành nhiều file.');
    const item = {};
    const errors = [];
    for (const [j, [key, label, kind]] of columns.entries()) {
      let value = String(row[j] ?? '').trim();
      if (value && Array.isArray(kind)) {
        const role = key === 'senderRole' ? senderRoleChoice(value) : '';
        const choice = role || kind.find(option => option && lookupKey(option) === lookupKey(value));
        if (choice) value = choice;
        else if (key !== 'senderRole' || !['dai dien', 'khac'].includes(lookupKey(value))) {
          errors.push(label + ' không đúng danh mục');
        }
      }
      if (value && kind === 'number') {
        if (key === 'priceVnd') {
          const raw = /^\d{1,3}([., ]\d{3})+$/.test(value) ? value.replace(/[., ]/g, '') : value;
          value = /^\d+$/.test(raw) ? validVnd(raw) : null;
          if (value === null) errors.push(label + ' phải là số nguyên VNĐ');
        } else {
          value = /^\d+(?:[.,]\d+)?$/.test(value) ? Number(value.replace(',', '.')) : NaN;
          if (!Number.isFinite(value)) errors.push(label + ' phải là số không âm');
        }
      }
      item[key] = key === 'propertyCode' ? propertyCodeText(value) : value;
    }

    item.province = item.province || dongNaiCity;
    if (isDongNai(item.province)) {
      const ward = dongNaiUnit(item.ward);
      if (item.ward && !ward) errors.push('Xã / phường Đồng Nai không có trong danh mục');
      item.province = dongNaiCity;
      item.ward = ward;
    }
    item.status ||= 'Đang bán';
    item.priceVnd = item.priceVnd === '' ? null : item.priceVnd;
    item.price = item.priceVnd === null ? '' : item.priceVnd / 1e9;
    item.area = (item.type === 'Chung cư' ? item.floorArea || item.landArea : item.landArea || item.floorArea) || '';
    item.name = [item.type || 'BĐS', item.ward, item.propertyCode].filter(Boolean).join(' · ');
    const code = propertyCodeKey(item.propertyCode);
    const key = signature(item);
    if (code ? codes.has(code) : signatures.has(key)) errors.push(code ? 'Mã BĐS đã có' : 'Trùng thông tin BĐS đã có');
    if (errors.length) issues.push({row: i + 1, message: errors.join(' · ')});
    else {
      if (code) codes.add(code);
      signatures.add(key);
      accepted.push({row: i + 1, item});
    }
  }
  return {accepted, issues};
}

async function previewInventoryExcel() {
  if (!user || busy) return;
  const account = user.id;
  const input = $('inventory-excel');
  const button = $('inventory-excel-preview');
  const file = input.files[0];
  if (!file || !/\.xlsx$/i.test(file.name)) return alert('Chọn file Excel .xlsx theo mẫu Nhập kho BĐS.');
  if (file.size > 10000000) return alert('File tối đa 10 MB.');
  input.disabled = button.disabled = true;
  try {
    const rows = await readXlsxRows(file);
    if (busy || user?.id !== account || !input.isConnected) return;
    const {accepted, issues} = parseInventoryExcel(rows, db.properties);
    if (!accepted.length && !issues.length) return alert('File chưa có dòng BĐS nào.');
    const errors = issues.map(problem => '<li>Dòng '+problem.row+' · '+esc(problem.message)+'</li>').join('');
    const table = accepted.map(({row, item}) => '<tr><td>'+row+'</td><td>'+esc(item.propertyCode || '—')+'</td><td>'
      +esc(item.type || '—')+'</td><td>'+esc(item.ward || '—')+'</td><td>'+esc(item.area || '—')+'</td><td>'
      +esc(item.priceVnd === null ? '—' : formatVnd(item.priceVnd))+'</td></tr>').join('');
    if ($('dlg').open) return;
    modal('Kiểm tra file nhập kho',
      '<p>'+accepted.length+' dòng có thể thêm. '+issues.length+' dòng cần kiểm tra.</p>'
      +(errors ? '<details open><summary>Dòng lỗi hoặc trùng sẽ được bỏ qua</summary><ol>'+errors+'</ol></details>' : '')
      +(table ? '<div class="scroll"><table><tr><th>Dòng</th><th>Mã BĐS</th><th>Loại</th><th>Xã / phường</th><th>Diện tích</th><th>Giá</th></tr>'+table+'</table></div>' : ''),
      () => {
        if (busy || user?.id !== account || !accepted.length) return false;
        const latest = parseInventoryExcel(rows, db.properties);
        if (latest.accepted.length !== accepted.length) {
          alert('Danh sách đủ điều kiện đã thay đổi. Kiểm tra lại file trước khi nhập.');
          $('dlg').close();
          return false;
        }
        const dlg = $('dlg');
        const controls = [...dlg.querySelectorAll('button')];
        controls.forEach(control => control.disabled = true);
        const preventClose = event => event.preventDefault();
        dlg.addEventListener('cancel', preventClose);
        const createdAt = new Date().toISOString();
        db.properties = db.properties.concat(latest.accepted.map(({item}) => ({...item, id: uid(), createdAt})));
        save().then(saved => {
          if (saved) {
            dlg.close();
            alert('Đã thêm '+latest.accepted.length+' BĐS vào kho.');
          }
        }).finally(() => {
          dlg.removeEventListener('cancel', preventClose);
          controls.forEach(control => control.disabled = false);
        });
        return false;
      }, 'Thêm '+accepted.length+' BĐS vào kho');
    if (!accepted.length) $('dlg').querySelector('button.primary').hidden = true;
  } catch (error) {
    alert('Không đọc được file nhập kho. '+error.message);
  } finally {
    input.disabled = button.disabled = false;
  }
}


const landImageLabels = {
 mapSheet:'Số tờ', parcel:'Số thửa', province:'Tỉnh / thành phố', ward:'Xã / phường',
 street:'Tên đường', addressText:'Địa chỉ thửa đất trên giấy', landArea:'Diện tích đất (m²)',
 width:'Ngang (m)', legal:'Pháp lý', landUse:'Mục đích sử dụng đất',
 floorArea:'Diện tích sàn (m²)', floors:'Số tầng',
};
const landPhotoLimit = 4;

async function prepareLandPhoto(file) {
 if(!file.type.startsWith('image/')||file.size>20*1024*1024)throw Error('Chọn ảnh dưới 20 MB. Nếu iPhone không đọc được ảnh, thử JPG hoặc chụp màn hình phần cần đọc.');
 const source=URL.createObjectURL(file);
 try{
  const image=new Image();
  await new Promise((resolve,reject)=>{
   image.onload=resolve;
   image.onerror=()=>reject(Error('Trình duyệt chưa mở được ảnh này. Hãy chọn ảnh JPG hoặc PNG.'));
   image.src=source;
  });
  const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Trình duyệt không chuẩn bị được ảnh.');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.9,.78,.65]){
   const url=canvas.toDataURL('image/jpeg',quality);
   if(url.startsWith('data:image/jpeg;base64,')&&url.length<=2100000)return url;
  }
  throw Error('Ảnh quá lớn sau khi chuẩn bị. Hãy cắt riêng phần thông tin cần đọc.');
 }finally{URL.revokeObjectURL(source);}
}

function landImageDraft(response,photos){
 const fields={...response.fields};
 const notes=[];
 if(Array.isArray(response.unreadable)&&response.unreadable.length){
  notes.push('Chưa đọc được ảnh số '+response.unreadable.join(', ')+'.');
 }
 const missing=Array.isArray(response.missing)?response.missing:[];
 if(missing.length)notes.push('Chưa đọc được: '+missing.map(key=>landImageLabels[key]).filter(Boolean).join(', ')+'.');
 const conflicts=Array.isArray(response.conflicts)?response.conflicts:[];
 for(const conflict of conflicts){
  if(!Object.hasOwn(landImageLabels,conflict.key))continue;
  const info=conflict.readings.map(reading=>'Ảnh '+reading.image+': '+reading.value).join('; ');
  notes.push(landImageLabels[conflict.key]+' khác nhau. '+info+'.');
 }
 if(fields.addressText){
  notes.push('Địa chỉ thửa đất trên giấy: '+fields.addressText+'.');
  delete fields.addressText;
 }
 if(fields.ward&&(!fields.province||isDongNai(fields.province))){
  const ward=dongNaiUnit(fields.ward);
  if(!ward)notes.push('Xã/phường ghi trên giấy: '+fields.ward+'. Chọn tên hiện hành trong form.');
  fields.ward=ward;
 }
 if(fields.landUse){
  const choice=propertyLandUseChoice(fields.landUse);
  if(!choice || lookupKey(choice)!==lookupKey(fields.landUse))notes.push('Mục đích sử dụng ghi trên giấy: '+fields.landUse+'. Chọn trong danh mục nếu phù hợp.');
  fields.landUse=choice||'';
 }
 if(fields.legal)fields.legal=legalType(fields.legal);
 if(!fields.width&&!conflicts.some(conflict=>conflict.key==='width'))notes.push('Chưa điền số ngang. Chỉ lấy khi ảnh ghi rõ ngang hoặc mặt tiền.');
 const heading='<section data-land-image-review><h3>Bản nháp AI từ ảnh</h3><p>Đối chiếu số tờ, số thửa và diện tích với ảnh trước khi bấm Lưu.</p>';
 const issues=notes.length?'<ul>'+notes.map(note=>'<li>'+esc(note)+'</li>').join('')+'</ul>':'';
 const previews=photos.map(({name,src},i)=>{
  const label='Ảnh '+(i+1)+' · '+name;
  return '<figure style="margin:12px 0"><figcaption>'+esc(label)+'</figcaption>'
   +'<img style="max-width:100%;height:auto" loading="lazy" src="'+esc(src)+'" alt="'+esc(label)+'"></figure>';
 }).join('');
 return {fields,review:heading+issues+'<details><summary>Xem ảnh để đối chiếu</summary>'+previews+'</details></section>'};
}

function openLandImageImport(){
 if(!user||busy)return;
 const account=user.id,dlg=$('dlg');
 const controller=new AbortController();
 modal('AI đọc ảnh giấy đất',
  '<label>Chọn ảnh<input id="land-photos" type="file" accept="image/*" multiple></label>'
  +'<p class="muted">Chọn tối đa '+landPhotoLimit+' ảnh giấy chứng nhận, sơ đồ hoặc các trang liên quan của cùng một thửa đất. Cắt hoặc che tên, CCCD, mã QR và chi tiết riêng không cần đọc. Ảnh được gửi tới Cloudflare Workers AI để điền bản nháp.</p>'
  +'<p id="land-image-status" role="status"></p>',
  ()=>{
   const input=$('land-photos');
   const status=$('land-image-status'),button=dlg.querySelector('form button.primary');
   const files=Array.from(input.files);
   if(!files.length||files.length>landPhotoLimit){status.textContent='Chọn từ 1 đến '+landPhotoLimit+' ảnh.';return false;}
   if(button.disabled)return false;
   input.disabled=button.disabled=true;
   status.textContent='AI đang đọc ảnh…';
   (async()=>{
    try{
     const {data,error}=await client.auth.getSession();
     if(error||!data.session||data.session.user.id!==account)throw Error('Đăng nhập lại để dùng AI.');
     const photos=[];
     for(const file of files)photos.push({name:file.name,src:await prepareLandPhoto(file)});
     if(controller.signal.aborted||user?.id!==account)return;
     const res=await fetch('/api/extract-land-images',{
      method:'POST',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},
      body:JSON.stringify({images:photos.map(photo=>photo.src)}),signal:controller.signal,
     });
     const output=await res.json();
     if(!res.ok)throw Error(output.error||'Chưa đọc được ảnh.');
     if(controller.signal.aborted||!status.isConnected||!dlg.open||user?.id!==account||busy)return;
     const {fields,review}=landImageDraft(output,photos);
     dlg.addEventListener('close',()=>{
      if(!dlg.open&&user?.id===account&&!busy)editProp(undefined,fields,review);
     },{once:true});
     dlg.close();
    }catch(error){
     if(!controller.signal.aborted&&status.isConnected)status.textContent=error.message;
    }finally{
     input.disabled=button.disabled=false;
    }
   })();
   return false;
  },'AI đọc và điền bản nháp');
 dlg.addEventListener('close',()=>controller.abort(),{once:true});
}
