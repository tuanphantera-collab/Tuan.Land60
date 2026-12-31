const propertyAiWritingPaused = true;

const propertyStatusField = ['status', 'Giao dịch', ['Đang bán', 'Đã cọc', 'Đã bán', 'Ngừng bán']];

const propertyStructures = ['Nhà cấp 4', 'Nhà gác lửng', 'Biệt thự', 'Nhà vườn', 'Nhà 1 trệt 1 lầu', 'Nhà 1 trệt 2 lầu', 'Nhà 1 trệt 3 lầu', 'Khác'];
const propertyYesNo = ['', 'Có', 'Không'];

const propertyLandUses = ['', 'Đất ở', 'Nông nghiệp', 'Đất ở + Nông nghiệp'];
const propertyRoadAccess = ['', 'Xe hơi né nhau', 'Xe hơi né xe máy', 'Ba gác', 'Xe máy'];
const propertyLocationFields = [['province', 'Tỉnh / thành phố'], ['ward', 'Xã / phường']];
const propertyRoomFields = [['bedrooms', 'Phòng ngủ'], ['bathrooms', 'WC']];
const propertyLayoutChoices = [
  ['hasCarYard', 'Sân xe hơi'], ['hasMotorbikeYard', 'Sân xe máy'],
  ['hasRoofTerrace', 'Sân thượng'],
];

const propertySections = [
  ['Thông tin chung', [
    ['propertyCode', 'Mã BĐS'], ['type', 'Loại bất động sản', propertyTypes],
  ]],
  ['Địa chỉ', [
    ['neighborhood', 'KDC'], ['street', 'Tên đường'],
  ]],
  ['Thửa đất và diện tích', [
    ['mapSheet', 'Số tờ'], ['parcel', 'Số thửa'],
    ['landArea', 'Diện tích đất (m²)', 'number'],
    ['width', 'Ngang (m)', 'number'],
    ['direction', 'Hướng', ['', 'Đông', 'Tây', 'Nam', 'Bắc', 'Đông Bắc', 'Đông Nam', 'Tây Bắc', 'Tây Nam']],
  ]],
  ['Pháp lý', [
    ['legal', 'Pháp lý', legalTypes], ['landUse', 'Mục đích sử dụng', propertyLandUses], ['constructionCompletion', 'Hoàn công nhà', propertyYesNo],
  ]],
  ['Nhà ở', [
    ['structure', 'Kết cấu'], ['condition', 'Tình trạng nhà', ['', 'Nhà mới', 'Đang hoàn thiện', 'Nhà đã qua sử dụng']],
    ['floorArea', 'Diện tích sàn (m²)', 'number'],
    ['layoutFeatures', 'Công năng'], ['furnishing', 'Nội thất', ['', 'Đầy đủ', 'Cơ bản', 'Không']],
  ]],
  ['Đường', [
    ['roadAccess', 'Đường trước nhà', propertyRoadAccess],
    ['roadWidth', 'Chiều rộng đường (m)', 'number'],
    ['roadConnection', 'Loại đường', ['', 'Thông', 'Cụt']],
  ]],
  ['Người gửi và liên hệ nội bộ', [
    ['senderRole', 'Vai trò người gửi', ['', 'Chủ', 'Môi giới']],
    ['owner', 'Họ tên người gửi'], ['contact', 'Liên hệ (SĐT / Email / Zalo / Facebook)'],
    ['receivedAt', 'Thời điểm nhận', 'date'],
  ]],
  ['Giá bán', [
    ['priceVnd', 'Giá bán (VNĐ)', 'number'],
  ]],
  ['Chi tiết dùng để đăng tin', [
    ['publicAmenities', 'Vị trí - Tiện ích', 'textarea'],
  ]],
  ['Thông tin cần chú ý', [
    ['drawbacks', 'Thông tin cần chú ý', 'textarea'],
  ]],
  ['Bài viết mô tả', [
    ['listingContent', 'Bài viết mô tả', 'textarea'],
  ]],
];

function propertyReceivedDate(value) {
  const parts = String(value ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/);
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : String(value ?? '').trim();
}

function parsePropertyReceivedDate(value) {
  const parts = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!parts || parts[3] === '0000') return '';
  const date = `${parts[3]}-${parts[2]}-${parts[1]}`;
  const utc = new Date(date + 'T00:00:00Z');
  return Number.isFinite(+utc) && utc.toISOString().slice(0, 10) === date ? date : '';
}

function senderRoleChoice(value) {
  const key = lookupKey(value).replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/');
  if (['chu', 'chinh chu', 'chu nha', 'chu dat', 'chu nha/chu dat', 'chu dat/chu nha', 'chu nha/dat', 'chu dat/nha'].includes(key)) return 'Chủ';
  if (key === 'moi gioi') return 'Môi giới';
  return '';
}

function normalizeInventorySenderRoles(inventory) {
  for (const property of inventory.properties) {
    const role = senderRoleChoice(property.senderRole);
    if (role) property.senderRole = role;
  }
}

function hasDuplicatePropertyCode(value, properties, editorId) {
  const code = propertyCodeKey(value);
  return !!code && properties.some(property => property.id !== editorId && propertyCodeKey(property.propertyCode) === code);
}

function duplicatePropertyCodeKeys(properties) {
  const seen = new Set();
  const duplicates = new Set();
  for (const property of properties) {
    const code = propertyCodeKey(property.propertyCode);
    if (!code) continue;
    if (seen.has(code)) duplicates.add(code);
    seen.add(code);
  }
  return duplicates;
}

function inventoryCodeCell(value, duplicates) {
  const code = esc(propertyCodeText(value) || 'Chưa đặt mã');
  return duplicates.has(propertyCodeKey(value))
    ? '<span class="duplicate-property-code"><b>' + code + '</b><small>Trùng mã</small></span>'
    : '<b>' + code + '</b>';
}

const inventoryUpdateFields = [
  ['mapSheet', 'Số tờ'], ['parcel', 'Số thửa'],
  ['landArea', 'Diện tích đất'], ['width', 'Ngang'], ['legal', 'Pháp lý'],
  ['floorArea', 'Diện tích sàn', {houseOnly:true}], ['owner', 'Người gửi'],
  ['priceVnd', 'Giá bán'],
];

function inventoryMissingFields(property, type = propertyType(property.type)) {
  const values = {
    ...property,
    priceVnd: propertyPriceVnd(property),
  };
  const missing = inventoryUpdateFields.filter(([key, , options]) =>
    (type !== 'Đất' || !options?.houseOnly) && (key==='priceVnd'
      ? !(values.priceVnd>0)
      : !String(values[key] ?? '').trim()))
    .map(([, label]) => label);
  if (!type) missing.unshift('Loại bất động sản');
  if (!mapCoordinates(property.mapLocation?.lat,property.mapLocation?.lng)) {
    missing.push('Chưa ghim Google Maps');
  } else if (!propertyUnitPrice(values.priceVnd,propertyUnitArea(property))) {
    missing.push('Chưa đủ giá hoặc diện tích để tính đơn giá trên bản đồ');
  }
  return missing;
}

let inventoryUpdatesOpen = false;
const inventoryMediaCheckRuns = new WeakMap();

function inventoryUpdateItems(properties, media = new Map()) {
  return properties.map(property=>{
    const missing = inventoryMissingFields(property);
    if (media.get(property.id)===false) missing.push('Chưa có ảnh/video');
    return {property, missing};
  }).filter(({missing})=>missing.length);
}

function inventoryUpdateList(items) {
  return items.length ? '<ul>'+items.map(({property, missing}) => `
    <li>
      <div><strong>${esc(property.propertyCode || property.name || 'BĐS chưa đặt mã')}</strong>
      <p>${missing.join(', ')}</p></div>
      <button type="button" data-property-id="${esc(property.id)}" onclick="editProp(this.dataset.propertyId)">Bổ sung</button>
    </li>`).join('')+'</ul>' : '';
}

function inventoryOverview(properties) {
  const counts = new Map([['Nhà', 0], ['Đất', 0], ['Kho xưởng', 0], ['Chung cư', 0], ['Chưa phân loại', 0]]);
  for (const property of properties) {
    const group = propertyType(property.type) || 'Chưa phân loại';
    counts.set(group, counts.get(group) + 1);
  }
  const cards = [['Tổng số BĐS', properties.length], ...counts].map(([label, value]) =>
    '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('');
  const items=inventoryUpdateItems(properties);
  return `<dl class="inventory-stats" aria-label="Thống kê BĐS">${cards}</dl>
    <details class="inventory-updates" id="inventory-updates" ${inventoryUpdatesOpen ? 'open' : ''} ontoggle="toggleInventoryUpdates(this)">
      <summary>Nhắc cập nhật thông tin <span class="inventory-update-count">${items.length} BĐS</span></summary>
      <p class="muted" data-inventory-media-status role="status">${properties.length?'':'Chưa có BĐS trong kho.'}</p>
      <div data-inventory-update-items>${inventoryUpdateList(items)}</div>
    </details>`;
}

function toggleInventoryUpdates(details) {
  inventoryUpdatesOpen=details.open;
  if (details.open) refreshInventoryMediaReminders(details);
  else inventoryMediaCheckRuns.delete(details);
}

async function refreshInventoryMediaReminders(details = $('inventory-updates')) {
  if (!details?.open || !user || !db.properties.length) return;
  const account=user.id;
  const job={};
  inventoryMediaCheckRuns.set(details,job);
  const status=details.querySelector('[data-inventory-media-status]');
  status.textContent='Đang kiểm tra thư mục ảnh/video…';
  const properties=[...db.properties];
  const storage=client.storage.from(mediaBucket);
  const media=new Map();
  const active=()=>details.isConnected && details.open && user?.id===account && inventoryMediaCheckRuns.get(details)===job;
  let next=0;
  async function check() {
    while(active() && next<properties.length) {
      const {id}=properties[next++];
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) continue;
      try {
        const files=await listAlbumFiles(storage,account+'/'+id+'/marketing');
        media.set(id,files.some(file=>/^(image|video)\//i.test(file.metadata?.mimetype||'') ||
          ['image','video'].includes(propertyStoredPreviewKind(file))));
      } catch {}
    }
  }
  await Promise.all(Array.from({length:Math.min(5,properties.length)},check));
  if (!active()) return;
  const items = inventoryUpdateItems(properties,media);
  details.querySelector('.inventory-update-count').textContent=items.length+' BĐS';
  details.querySelector('[data-inventory-update-items]').innerHTML=inventoryUpdateList(items);
  const unchecked=properties.length-media.size;
  status.textContent=unchecked?'Chưa kiểm tra được ảnh/video của '+unchecked+' BĐS. Mở lại mục này để thử lại.'
    :items.length?'':'Đã đủ thông tin và có ảnh/video.';
}

function propertyLandUseChoice(value) {
  const key = lookupKey(value).trim();
  const exact = propertyLandUses.find(option => lookupKey(option) === key);
  if (exact !== undefined) return exact;
  const codes = key.match(/\b[a-z]{3}\b/g) || [];
  const residential = codes.some(code => ['odt', 'ont'].includes(code)) ||
    /\b(?:dat o|tho cu)\b/.test(key);
  const agricultural = codes.some(code => ['cln', 'hnk', 'luc', 'luk', 'nts', 'rsx', 'rph', 'rdd', 'cnt', 'lmu', 'nkh', 'bhk'].includes(code)) ||
    /\b(?:nong nghiep|dat trong cay|dat chuyen trong lua|dat nuoi trong thuy san|dat rung|dat lam muoi|dat chan nuoi)\b/.test(key);
  if (residential && agricultural) return 'Đất ở + Nông nghiệp';
  if (residential) return 'Đất ở';
  return agricultural ? 'Nông nghiệp' : '';
}

function propertyEditorData(values) {
  if (propertyType(values.type) !== 'Đất') {
    values.layoutOptions = propertyLayoutChoices.filter(([name]) => values[name] === 'on').map(([name]) => name);
  }
  for (const [name] of propertyLayoutChoices) delete values[name];
  const structureCustom=String(values.structureCustom??'').trim();
  if (values.structure==='Khác' && structureCustom) values.structure=structureCustom;
  delete values.structureCustom;
  values.priceVnd = String(values.priceVnd ?? '').replace(/\./g, '');
  return values;
}

function propertyField(property, [key, label, kind]) {
  const value = property[key] ?? '';
  if (key === 'propertyCode') {
    return `<div><label>${label}<input name="propertyCode" value="${esc(propertyCodeText(value))}" aria-describedby="property-code-warning" placeholder="Nhập mã BĐS của bạn" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><small id="property-code-warning" class="property-code-warning" role="status"></small></div>`;
  }
  if (key === 'neighborhood') {
    return `<div class="property-neighborhood"><label>${label}<input name="neighborhood" value="${esc(value)}" placeholder="Gõ hoặc chọn tên khu dân cư" autocomplete="off"></label><div id="property-neighborhood-options" class="property-neighborhood-suggestions" aria-label="KDC đã lưu" hidden></div></div>`;
  }
  if (key === 'receivedAt') {
    return `<label class="property-received-at">${label}<input name="${key}" inputmode="numeric" placeholder="dd/mm/yyyy" value="${esc(propertyReceivedDate(value))}"></label>`;
  }
  if (key === 'constructionCompletion') {
    return '<div data-house-only>'+sel(key, label, kind, value)+'</div>';
  }
  if (key === 'structure') {
    const custom = value && !propertyStructures.includes(value) ? value : '';
    return '<div>'+sel(key,label,['',...propertyStructures],custom?'Khác':value)+
      `<label data-custom-structure hidden>Kết cấu khác<input name="structureCustom" value="${esc(custom)}" placeholder="Nhập nếu cần"></label></div>`;
  }
  if (key === 'layoutFeatures') {
    const choices = propertyLayoutChoices.map(([name, text]) =>
      `<label style="display:flex;gap:8px;align-items:center"><input style="width:auto" type="checkbox" name="${name}" ${property.layoutOptions?.includes(name) ? 'checked' : ''}>${text}</label>`).join('');
    const rooms = propertyRoomFields.map(([name, text]) =>
      `<label>${text} (số phòng)<input type="number" name="${name}" min="0" step="1" value="${esc(property[name] ?? '')}"></label>`).join('');
    const previous = value ? `<small style="grid-column:1/-1" class="muted">Công năng đã lưu: ${esc(value)}</small>` : '';
    return `<fieldset class="property-fields" style="grid-column:1/-1"><legend>${label}</legend>${choices}${rooms}${previous}</fieldset>`;
  }
  if (key === 'width') return field(key, label, value, kind).replace('<label>', '<label style="grid-column:1">');
  if (key === 'senderRole') {
    const selected = senderRoleChoice(value);
    const options = kind.map(option => '<option value="'+esc(option)+'"'+(option === selected ? ' selected' : '')+'>'+esc(option || 'Chọn vai trò')+'</option>').join('');
    const previous = value && !selected ? '<small class="muted">Vai trò đã lưu: '+esc(value)+'</small>' : '';
    return '<label>'+label+'<select name="senderRole">'+options+'</select>'+previous+'</label>';
  }
  if(key==='priceVnd') return `<label>Giá bán (VNĐ)<input name="priceVnd" inputmode="numeric" value="${esc(value===''?'':formatVnd(validVnd(value)).replace(' VNĐ',''))}" oninput="this.value=this.value.replace(/[^0-9]/g,'').replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.')" placeholder="4.950.000.000"></label>`;
  if (['landUse', 'roadAccess', 'roadConnection'].includes(key)) {
    const selected = key === 'landUse' ? propertyLandUseChoice(value)
      : key === 'roadConnection' ? String(value).replace(/^Đường /i, '') : value;
    const previous = value && !kind.includes(selected) ? `<small class="muted">Đã lưu: ${esc(value)}</small>` : '';
    return `<label>${label}<select name="${key}">${kind.map(option =>
      `<option value="${esc(option)}"${option === selected ? ' selected' : ''}>${esc(option || 'Chưa xác định')}</option>`
    ).join('')}</select>${previous}</label>`;
  }
  if (Array.isArray(kind)) {
    const options = value && !kind.includes(value) ? [...kind, value] : kind;
    return `<label>${label}<select name="${key}">${options.map(option =>
      `<option value="${esc(option)}"${option === value ? ' selected' : ''}>${esc(option || 'Chưa xác định')}</option>`
    ).join('')}</select></label>`;
  }
  if (kind === 'textarea') {
    return `<label>${label}<textarea name="${key}" rows="3">${esc(value)}</textarea></label>`;
  }
  return field(key, key === 'contact' ? 'Liên hệ (SĐT / Email / Zalo / Facebook)' : label, value, kind);
}

function editProp(id, imported=null, review='') {
  if (!user || busy) return;
  const property = db.properties.find(item => item.id === id);
  const values = property ? {...property, type: propertyType(property.type), legal: legalType(property.legal),
    priceVnd: propertyPriceVnd(property), minimumPriceVnd: propertyPriceVnd(property, 'minimumPrice')}
    : {status: 'Đang bán', ...(imported||{})};
  values.contact = (imported?.contact || property?.contact) ??
    [imported?.phone || property?.phone, property?.contactZalo, property?.contactFacebook].filter(Boolean).join(' / ');
  values.listingContent = imported?.listingContent ?? property?.listingContent ?? property?.summary ?? '';
  const groups = propertySections.map(([title, fields]) => {
    const address = title === 'Địa chỉ' ? locationFields(values) : '';
    const contact = title === 'Người gửi và liên hệ nội bộ' ? senderDirectoryPanel() : '';
    const inputs = fields.map(spec => propertyField(values, spec)).join('');
    const fieldLayout = title === 'Địa chỉ' ? '<div class="property-street-row">'+inputs+'</div>'+propertyMapEditorMarkup() : inputs;
    const draftActions = !propertyAiWritingPaused && title === 'Bài viết mô tả' ? '<div class="property-writing-actions"><button type="button" id="property-write-gpt">Viết bằng ChatGPT</button><p id="property-write-status" role="status"></p></div>' : '';
    const houseOnly = title === 'Nhà ở' ? ' data-house-only' : '';
    const section = `<fieldset class="property-fields"${houseOnly}><legend>${title}</legend>${address}${fieldLayout}${contact}${draftActions}</fieldset>`;
    return title === 'Chi tiết dùng để đăng tin' ? '<details><summary>Vị trí - Tiện ích</summary>' + section + '</details>' : section;
  }).join('');
  const editorId = property?.id || uid();
  let media, readMapLocation, draftCover;
  const editorCover = {
    current: () => draftCover ?? db.properties.find(item => item.id === editorId)?.coverImage,
    choose: name => { draftCover = name; return 'Đã chọn. Bấm Lưu trong form để lưu ảnh đại diện.'; },
  };
  modal('Thông tin bất động sản', `<div class="property-editor-body">` + review + groups + `
    <fieldset>
      <legend>Ảnh/Video</legend>
      <label>Thêm ảnh hoặc video<input id="inline-media" type="file" accept="image/*,video/*" multiple></label>
      <div id="inline-media-drop" tabindex="0" role="region" aria-label="Vùng kéo thả ảnh hoặc video" style="border:2px dashed #8da99a;border-radius:10px;padding:20px;text-align:center;margin-top:8px">Kéo thả ảnh hoặc video vào đây, hoặc sao chép ảnh rồi bấm Ctrl + V tại đây.</div>
      <p>Nếu Zalo hoặc Messenger không gửi tệp ảnh khi kéo, hãy thử sao chép ảnh và dán vào đây.</p>
      <p class="muted">Tối đa 50 MB/tệp.</p>
      <p id="inline-media-status" role="status"></p>
      <ul id="inline-media-uploaded" hidden></ul>
      <div class="toolbar">
        <button type="button" id="inline-media-retry" hidden>Thử tải lại</button>
        <button type="button" id="inline-media-skip" hidden>Bỏ tệp tải lỗi</button>
      </div>
      <div id="property-album-preview" class="property-detail-media"></div>
    </fieldset>
    <fieldset>
      <legend>Giấy tờ nội bộ</legend>
      <label>Tải tài liệu<input id="inline-documents" type="file" accept="${internalDocumentAccept}" multiple></label>
      <p class="muted">Word, Excel, PDF và các định dạng tài liệu thông dụng. Tối đa 50 MB/tệp.</p>
      <p id="inline-documents-status" role="status"></p>
      <ul id="inline-documents-uploaded" hidden></ul>
      <div class="toolbar"><button type="button" id="inline-documents-retry" hidden>Thử tải lại</button>
      <button type="button" id="inline-documents-skip" hidden>Bỏ tệp tải lỗi</button></div>
      ${property?'<button type="button" id="editor-receive-paper">Nhận tệp từ Zalo / Facebook</button>':''}
      <div id="property-documents"></div>
    </fieldset>
    <fieldset><legend>Trạng thái</legend>${propertyField(values, propertyStatusField)}</fieldset>
    </div>`, values => {
    if (busy || !user || !media.canSave()) return false;
    const stored = db.properties.find(item => item.id === editorId);
    if (property && !stored) {alert('Không tìm thấy BĐS để lưu.'); return false;}
    propertyEditorData(values);
    values.receivedAt = values.receivedAt.trim();
    if (values.receivedAt === propertyReceivedDate(stored?.receivedAt ?? imported?.receivedAt)) {
      if (stored) delete values.receivedAt;
      else values.receivedAt = imported?.receivedAt ?? '';
    } else {
      values.receivedAt = parsePropertyReceivedDate(values.receivedAt);
    }
    if (draftCover !== undefined) values.coverImage = draftCover;
    if (values.layoutOptions && stored?.layoutOptions?.includes('hasLivingRoom')) values.layoutOptions.push('hasLivingRoom');
    if (!values.landUse && stored?.landUse && !propertyLandUseChoice(stored.landUse)) delete values.landUse;
    if (!values.roadAccess && stored?.roadAccess && !propertyRoadAccess.includes(stored.roadAccess)) delete values.roadAccess;
    if (!values.roadConnection && stored?.roadConnection && !['Thông', 'Cụt'].includes(String(stored.roadConnection).replace(/^Đường /i, ''))) delete values.roadConnection;
    const priceVnd = validVnd(values.priceVnd);
    if (String(values.priceVnd??'').trim() && priceVnd===null) {alert('Giá bán phải là số nguyên VNĐ.');return false;}
    if (!normalizeLocation(values) || !readMapLocation(values)) return false;
    values.propertyCode = propertyCodeText(values.propertyCode);
    values.neighborhood = values.neighborhood.trim();
    if (showDuplicateWarning(values.propertyCode)) {
      propertyCode.focus();
      return false;
    }
    values.name = [values.type || 'BĐS', values.ward, values.propertyCode].filter(Boolean).join(' · ');
    values.area = Number(values.type==='Chung cư'?values.floorArea:values.landArea)>0 ? (values.type==='Chung cư'?values.floorArea:values.landArea) : (values.landArea || values.floorArea || property?.area || '');

    if (property?.ward && values.ward !== property.ward && !property.legacyWard) values.legacyWard = property.ward;
    if (!values.type && property?.type && !propertyType(property.type)) delete values.type;
    if (!values.legal && property?.legal && !legalType(property.legal)) delete values.legal;
    if (!values.senderRole && stored?.senderRole && !senderRoleChoice(stored.senderRole)) delete values.senderRole;
    else if (!stored && !values.senderRole && imported?.senderRole && !senderRoleChoice(imported.senderRole)) values.senderRole = imported.senderRole;
    // Keep the former billion-denominated keys readable by an older installation.
    const updatedAt = new Date().toISOString();
    Object.assign(values, {priceVnd, price: priceVnd===null?'':priceVnd/1e9, updatedAt});
    media.setSaving(true);
    if (stored) Object.assign(stored, values);
    else db.properties.push({
      ...(imported?.length != null ? {length: imported.length} : {}),
      ...(imported?.phone ? {phone: imported.phone} : {}),
      ...(imported?.floors != null ? {floors: imported.floors} : {}),
      ...values,
      id: editorId,
      createdAt: updatedAt,
    });
    save().then(saved => {
      if (!saved) return;
      media.keep();
      $('dlg').close();
    }).finally(() => media.setSaving(false));
    return false;
  });
  if (review) {
    const reviewPanel = $('dlg').querySelector('[data-land-image-review]');
    $('dlg').addEventListener('close', () => reviewPanel?.remove(), {once:true});
  }
  const form = $('dlg').querySelector('form');
  const receivedDate = form.elements.namedItem('receivedAt');
  receivedDate.addEventListener('input', () => {
    if (/^[\d/]*$/.test(receivedDate.value)) {
      const digits = receivedDate.value.replaceAll('/', '');
      if (digits.length <= 8) receivedDate.value = [digits.slice(0,2),digits.slice(2,4),digits.slice(4)].filter(Boolean).join('/');
    }
    const value = receivedDate.value.trim();
    receivedDate.setCustomValidity(value && !parsePropertyReceivedDate(value) ? 'Nhập ngày hợp lệ theo dd/mm/yyyy.' : '');
  });
  const propertyCode = form.elements.namedItem('propertyCode');
  const showDuplicateWarning = setupPropertyCodeWarning(form, editorId);
  setupPropertyHouseFields(form);
  setupCustomPropertyStructure(form);
  setupNeighborhoodSuggestions(form);
  readMapLocation = setupPropertyMapEditor(form, property);
  if (!propertyAiWritingPaused) setupPropertyChatGPT(form);
  const dialog = $('dlg');
  const viewport = window.visualViewport;
  if (viewport) {
    const fitEditor = () => {
      dialog.style.setProperty('--editor-viewport-height', viewport.height + 'px');
      dialog.style.setProperty('--editor-viewport-top', viewport.offsetTop + 'px');
    };
    fitEditor();
    viewport.addEventListener('resize', fitEditor);
    viewport.addEventListener('scroll', fitEditor);
    dialog.addEventListener('close', () => {
      viewport.removeEventListener('resize', fitEditor);
      viewport.removeEventListener('scroll', fitEditor);
      dialog.style.removeProperty('--editor-viewport-height');
      dialog.style.removeProperty('--editor-viewport-top');
    }, {once:true});
  }
  setupSenderDirectory(form, editorId);
  media = setupInlinePropertyMedia(editorId, editorCover);
  previewPropertyAlbum(property, media.canLeave, false, editorCover);
  const papers = $('property-documents');
  const receive = $('editor-receive-paper');
  if (receive) receive.onclick = () => openPhoneFileReceiver(property, 'private', () => previewInternalDocuments(property, papers));
  previewInternalDocuments(property, papers);
}



function setupPropertyHouseFields(form) {
  const type = form.elements.namedItem('type');
  const sections = form.querySelectorAll('[data-house-only]');
  const update = () => {
    const hide = propertyType(type.value) === 'Đất';
    for (const section of sections) {
      section.hidden = hide;
      for (const control of section.querySelectorAll('input, select, textarea')) control.disabled = hide;
    }
  };
  type.addEventListener('change', update);
  update();
}

function setupCustomPropertyStructure(form) {
  const type=form.elements.namedItem('type');
  const select=form.elements.namedItem('structure');
  const input=form.elements.namedItem('structureCustom');
  const label=input.closest('label');
  const update=()=>{
    label.hidden=select.value!=='Khác';
    input.disabled=label.hidden || propertyType(type.value)==='Đất';
  };
  select.addEventListener('change',update);
  type.addEventListener('change',update);
  update();
}

const publicPropertyContact = '0911.616.171 – Tuấn Phan';

function buildPropertySocialDraft(property, includeContact = true) {
  const clean = value => String(value ?? '').trim();
  const type = propertyType(property.type);
  const area = value => Number(value) > 0 ? clean(value) + ' m²' : '';
  const width = value => Number(value) > 0 ? clean(value) + ' m' : '';
  const count = value => Number(value) > 0 ? clean(value) : '';
  const label = (name, value) => clean(value) ? name + ': ' + clean(value) : '';
  const addressParts = uniquePropertyText([property.neighborhood, property.street, property.ward, property.province]);
  const location = addressParts.join(', ');
  const extraFields = [['Vị trí - Tiện ích', property.publicAmenities],
    ['Thông tin cần chú ý', property.drawbacks]];
  const uniqueExtras = new Set(uniquePropertyText(extraFields.map(([, value]) => value), [...addressParts, location]));
  const price = propertyPriceVnd(property);
  const layout = propertyLayoutChoices.filter(([name]) => property.layoutOptions?.includes(name))
    .map(([, text]) => text).join(', ');
  const lead = property.status === 'Đang bán' && type ? 'Bán ' + type.toLocaleLowerCase('vi') : type;
  const headline = lead || 'Bất động sản';
  const facts = [
    label('Vị trí', location),
    ...extraFields.filter(([, value]) => uniqueExtras.delete(clean(value))).map(([name, value]) => label(name, value)),
    [label('Diện tích đất', area(property.landArea)), label('Ngang', width(property.width)), label('Diện tích sàn', area(property.floorArea))].filter(Boolean).join(' · '),
    [label('Kết cấu', property.structure), label('Tình trạng', property.condition), label('Hướng', property.direction)].filter(Boolean).join(' · '),
    [label('Công năng', layout), label('Phòng ngủ', count(property.bedrooms)), label('WC', count(property.bathrooms))].filter(Boolean).join(' · '),
    label('Nội thất', property.furnishing),
    label('Đường trước BĐS', [width(property.roadWidth), clean(property.roadConnection), clean(property.roadAccess)].filter(Boolean).join(' · ')),
    label('Pháp lý', legalType(property.legal) || property.legal),
    label('Mục đích sử dụng', propertyLandUseChoice(property.landUse) || property.landUse),
    property.constructionCompletion === 'Có' ? 'Có hoàn công nhà.' : property.constructionCompletion === 'Không' ? 'Chưa hoàn công nhà.' : '',
    price > 0 ? 'Giá bán: ' + formatVnd(price) : '',
  ].filter(Boolean);
  // Chỉ tạo khi có thông tin công khai ngoài tỉnh/thành mặc định.
  const hasDetails = facts.some(line => !line.startsWith('Vị trí:'));
  if (!hasDetails && ![property.neighborhood, property.street, property.ward].some(clean)) return '';
  return [headline, facts.join('\n'), includeContact && 'Liên hệ: ' + publicPropertyContact].filter(Boolean).join('\n\n');
}

function propertyTextKey(value) {
  return lookupKey(value).replace(/[\s,.;:–—-]+/g, ' ').trim();
}

function uniquePropertyText(values, existing = []) {
  const seen = new Set(existing.map(propertyTextKey));
  return values.map(value => String(value ?? '').trim()).filter(value => {
    const key = propertyTextKey(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function propertyFormSections() {
  return [
    ...propertySections.map(([title, fields]) => [title, fields.flatMap(field => {
      if (field[0] === 'layoutFeatures') return [field, ...propertyRoomFields];
      return [field];
    })]).map(([title, fields]) => [title, title === 'Địa chỉ' ? [...propertyLocationFields, ...fields] : fields]),
    ['Giao dịch', [propertyStatusField]],
  ];
}

function synchronizePropertyForms(properties) {
  const keys = propertyFormSections().flatMap(([, fields]) => fields.map(([key]) => key));
  let generated = 0, skipped = 0, filled = 0;
  const updated = properties.map(property => {
    const next = {...property};
    const {province, ward} = savedLocation(property);
    if (ward) next.ward = ward;
    if ((property.province || property.oldProvince || ward) && province) next.province = province;
    if (!String(property.contact ?? '').trim()) {
      next.contact = uniquePropertyText([property.phone, property.contactZalo, property.contactFacebook]).join(' / ');
    }
    const price = propertyPriceVnd(property);
    if (price !== null) next.priceVnd = price;
    const connection = lookupKey(property.roadConnection).replace(/^duong\s+/, '');
    if (connection === 'thong' || connection === 'cut') next.roadConnection = connection === 'thong' ? 'Thông' : 'Cụt';
    const type = propertyType(property.type), legal = legalType(property.legal), role = senderRoleChoice(property.senderRole);
    if (type) next.type = type;
    if (legal) next.legal = legal;
    if (role) next.senderRole = role;
    if (!Array.isArray(property.layoutOptions)) {
      const legacyOptions = String(property.layoutFeatures ?? '').split(/[,;\n·]+/).map(propertyTextKey);
      next.layoutOptions = propertyLayoutChoices.filter(([, label]) => legacyOptions.includes(propertyTextKey(label))).map(([name]) => name);
    }
    for (const key of keys) if (next[key] == null) next[key] = '';
    for (const key of [...keys, 'layoutOptions']) {
      if (!String(property[key] ?? '').trim() && String(next[key] ?? '').trim() && key !== 'listingContent') filled++;
    }
    const article = buildPropertySocialDraft(next);
    const previous = String(property.listingContent ?? property.summary ?? '');
    if (previous.trim() && previous !== article && previous !== property.listingContentBeforeUpdate) {
      next.listingContentBeforeFormSync = previous;
    }
    next.listingContent = article;
    if (article) generated++;
    else skipped++;
    return next;
  });
  return {properties:updated, total:properties.length, generated, skipped, filled};
}

async function syncLatestPropertyForm() {
  if (!user || busy || db.propertyFormSync || !db.properties.length) return;
  const {properties, ...result} = synchronizePropertyForms(db.properties);
  db.properties = properties;
  db.propertyFormSync = result;
  await save();
}

function propertyChatGPTFacts(property) {
  const fields = propertyDescriptionSections(property, true).flatMap(([, items]) =>
    items.filter(({key, value}) => value && publicShareField(key)));
  if (!fields.some(({key}) => key !== 'province' && key !== 'status')) return '';
  return buildPropertyListingPost(fields, property.status, false);
}

function setupPropertyChatGPT(form) {
  const article = form.elements.namedItem('listingContent');
  const status = form.querySelector('#property-write-status');
  const write = form.querySelector('#property-write-gpt');
  const readFacts = () => propertyChatGPTFacts(propertyEditorData(Object.fromEntries(new FormData(form))));
  write.onclick = async () => {
    const facts = readFacts();
    if (!facts) {
      status.textContent = 'Nhập thông tin BĐS để ChatGPT viết bài.';
      return;
    }
    const previous = article.value;
    if (previous.trim() && !confirm('Thay bài viết hiện tại bằng bài mới của ChatGPT?')) return;
    const request = new AbortController();
    const dialog = form.closest('dialog');
    const cancel = () => request.abort();
    dialog.addEventListener('close', cancel, {once:true});
    write.disabled = true;
    status.textContent = 'ChatGPT đang viết bài…';
    try {
      const {data} = await client.auth.getSession();
      if (!data?.session) throw Error('Phiên đăng nhập đã hết hạn.');
      const response = await fetch('/api/marketing', {
        method:'POST',
        headers:{'Content-Type':'application/json', Authorization:'Bearer '+data.session.access_token},
        body:JSON.stringify({mode:'property-form',facts}),
        signal:request.signal,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'ChatGPT chưa viết được bài.');
      if (typeof result.text !== 'string' || !result.text.trim()) throw Error('ChatGPT chưa trả nội dung.');
      if (request.signal.aborted || !form.isConnected || !dialog.open) return;
      if (article.value !== previous || readFacts() !== facts) {
        status.textContent = 'Thông tin vừa thay đổi. Bấm Viết bằng ChatGPT lần nữa để dùng dữ liệu mới.';
        return;
      }
      article.value = result.text.trim() + '\n\nLiên hệ: ' + publicPropertyContact;
      status.textContent = 'Đã viết xong. Bạn có thể chỉnh bài trước khi lưu.';
    } catch (error) {
      if (error.name !== 'AbortError' && form.isConnected) status.textContent = error.message || 'ChatGPT chưa viết được bài.';
    } finally {
      dialog.removeEventListener('close', cancel);
      write.disabled = false;
    }
  };
}

function setupPropertyCodeWarning(form, editorId) {
  const propertyCode = form.elements.namedItem('propertyCode');
  const codeWarning = form.querySelector('#property-code-warning');
  const showDuplicateWarning = code => {
    const duplicate = hasDuplicatePropertyCode(code, db.properties, editorId);
    propertyCode.setAttribute('aria-invalid', String(duplicate));
    const message = duplicate ? 'Mã BĐS ' + code + ' đã tồn tại. Nhập mã khác.' : '';
    if (codeWarning.textContent !== message) codeWarning.textContent = message;
    return duplicate;
  };
  const checkCode = () => {
    if (propertyCode.value.includes('.')) {
      const end = propertyCode.selectionStart ?? propertyCode.value.length;
      const position = end - (propertyCode.value.slice(0, end).match(/\./g) || []).length;
      propertyCode.value = propertyCode.value.replace(/\./g, '');
      propertyCode.setSelectionRange(position, position);
    }
    showDuplicateWarning(propertyCode.value);
  };
  propertyCode.addEventListener('input', checkCode);
  propertyCode.addEventListener('change', checkCode);
  checkCode();
  return showDuplicateWarning;
}

function setupSavedNameSuggestions(input, list, key, normalize, onInput, showOnFocus = false) {
  const names = new Map();
  for (const property of db.properties) {
    const name = String(property[key] ?? '').trim();
    const normalized = normalize(name);
    if (normalized && !names.has(normalized)) names.set(normalized, name);
  }

  const group = list.parentElement;
  const scope = input.closest('form, .inventory-search-compact');

  function hide() {
    list.replaceChildren();
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  }

  function show() {
    const query = normalize(input.value);
    hide();
    if (!showOnFocus && !query) return;
    for (const [normalized, name] of names) {
      if (!normalized.includes(query) || (normalized === query && name === input.value.trim())) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.onclick = event => {
        input.value = name;
        if (event.detail === 0) input.focus();
        hide();
        onInput(name);
      };
      list.append(button);
      if (list.childElementCount === 6) break;
    }
    list.hidden = !list.childElementCount;
    input.setAttribute('aria-expanded', String(!list.hidden));
  }

  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');
  // Keep the button in place if Safari blurs the input when the user taps an option.
  list.addEventListener('mousedown', event => {
    if (event.target.closest('button')) event.preventDefault();
  });
  group.addEventListener('focusout', event => {
    if (event.relatedTarget && !group.contains(event.relatedTarget)) hide();
  });
  scope?.addEventListener('pointerdown', event => {
    if (!group.contains(event.target)) hide();
  });
  input.addEventListener('focus', show);
  input.addEventListener('input', () => {
    onInput(input.value);
    show();
  });
  group.addEventListener('keydown', event => {
    if (list.hidden) return;
    if (event.key === 'ArrowDown' && event.target === input) {
      event.preventDefault();
      list.querySelector('button')?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (event.target !== input) input.focus();
      hide();
    }
  });
}

function setupNeighborhoodSuggestions(form) {
  setupSavedNameSuggestions(form.elements.namedItem('neighborhood'), form.querySelector('.property-neighborhood-suggestions'),
    'neighborhood', normalizeInventoryNeighborhood, () => {}, true);
}

function setupQuickInventorySuggestions() {
  setupSavedNameSuggestions($('quick-neighborhood'), $('quick-neighborhood-options'), 'neighborhood',
    normalizeInventoryNeighborhood, value => { neighborhoodFilter = value; rows(); });
  setupSavedNameSuggestions($('quick-street'), $('quick-street-options'), 'street',
    normalizeInventoryStreet, value => { streetFilter = value; rows(); });
}

const supportedPropertyMedia = /^(image\/(jpeg|png|webp|gif|heic|heif|avif)|video\/(mp4|quicktime|webm|x-m4v))$/i;
const propertyMediaLimit = 50 * 1024 * 1024;
const documentMimeByExtension = {
  doc:'application/msword', docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel', xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf:'application/pdf', txt:'text/plain', csv:'text/csv', rtf:'application/rtf',
  odt:'application/vnd.oasis.opendocument.text', ods:'application/vnd.oasis.opendocument.spreadsheet',
  ppt:'application/vnd.ms-powerpoint', pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const marketingMediaAccept = 'image/*,video/*';
const internalDocumentAccept = [...Object.keys(documentMimeByExtension).map(extension => '.'+extension),marketingMediaAccept].join(',');
const propertyMediaExtension = name => String(name ?? '').split('.').at(-1).toLowerCase();
const propertyStoredFileName = name => name.replace(/^[a-f0-9-]+__/i,'');
function propertyUploadMime(file, group) {
  const extension = propertyMediaExtension(file.name);
  if (group === 'private' && Object.hasOwn(documentMimeByExtension,extension)) return documentMimeByExtension[extension];
  return supportedPropertyMedia.test(file.type) ? file.type : '';
}
const phoneFileSuffix = '__tu-dien-thoai';
const phoneMediaExtensions = {
  'image/jpeg':'jpg', 'image/png':'png', 'image/gif':'gif', 'image/webp':'webp',
  'image/avif':'avif', 'image/heic':'heic', 'image/heif':'heif',
  'video/mp4':'mp4', 'video/quicktime':'mov', 'video/webm':'webm', 'video/x-m4v':'m4v',
};
function propertyStoredExtension(file) {
  const mime = file.metadata?.mimetype;
  if (!file.name.endsWith(phoneFileSuffix)) return propertyMediaExtension(file.name);
  return phoneMediaExtensions[mime] || Object.keys(documentMimeByExtension).find(ext => documentMimeByExtension[ext]===mime) || '';
}
function propertyDownloadName(file) {
  if (!file.name.endsWith(phoneFileSuffix)) return propertyStoredFileName(file.name);
  const extension = propertyStoredExtension(file);
  return file.originalName || ('Tệp từ điện thoại'+(extension?'.'+extension:''));
}
async function readPhoneFileName(storage,path,file) {
  if (file.name.endsWith(phoneFileSuffix) && !file.originalName) {
    try {
      const {data} = await storage.info(path);
      const name = data?.userMetadata?.originalName ?? data?.user_metadata?.originalName;
      if (typeof name==='string' && name) file.originalName=name;
    } catch {}
  }
  return propertyDownloadName(file);
}
function propertyStoredPreviewKind(file) {
  const extension = propertyStoredExtension(file);
  if (['jpg','jpeg','png','webp','gif','avif','heic','heif'].includes(extension)) return 'image';
  if (['mp4','mov','webm','m4v'].includes(extension)) return 'video';
  return ['pdf','docx','xlsx','txt','csv'].includes(extension) ? extension : '';
}

async function listAlbumFiles(storage, folder) {
  const files = [];
  for (let offset = 0; ; offset += 100) {
    const {data, error} = await storage.list(folder, {limit: 100, offset, sortBy: {column: 'name', order: 'asc'}});
    if (error) throw error;
    files.push(...(data || []).filter(file => file.id));
    if (!data || data.length < 100) return files;
  }
}

function albumFileSize(file) {
  const size = file.metadata?.size;
  return size != null && size !== '' && Number.isSafeInteger(Number(size)) && Number(size) >= 0 ? Number(size) : null;
}

async function mediaFingerprint(blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return blob.size + ':' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function albumFingerprint(storage, folder, file) {
  const {data, error} = await storage.download(folder + '/' + file.name);
  if (error) throw error;
  if (!data) throw Error('Không đọc được nội dung tệp ' + file.name);
  return mediaFingerprint(data);
}

async function prepareAlbumUpload(storage, folder) {
  const existing = await listAlbumFiles(storage, folder);
  const fingerprints = new Set();
  const checked = new Map();
  return async (file, type = file.type) => {
    const fingerprint = await mediaFingerprint(file);
    if (fingerprints.has(fingerprint)) return null;
    for (const candidate of existing) {
      const size = albumFileSize(candidate);
      if (size !== null && size !== file.size) continue;
      let candidateFingerprint = checked.get(candidate.name);
      if (!candidateFingerprint) {
        candidateFingerprint = await albumFingerprint(storage, folder, candidate);
        checked.set(candidate.name, candidateFingerprint);
        fingerprints.add(candidateFingerprint);
      }
      if (candidateFingerprint === fingerprint) return null;
    }
    const name = crypto.randomUUID() + '__' + file.name.normalize('NFD').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
    const path = folder + '/' + name;
    const {error} = await storage.upload(path, file, {contentType: type, upsert: false});
    if (error) throw error;
    fingerprints.add(fingerprint);
    return path;
  };
}

async function findAlbumDuplicates(storage, folder, report) {
  const files = await listAlbumFiles(storage, folder);
  const counts = new Map();
  for (const file of files) {
    const size = albumFileSize(file);
    counts.set(size, (counts.get(size) || 0) + 1);
  }
  const candidates = counts.has(null) ? files : files.filter(file => counts.get(albumFileSize(file)) > 1);
  candidates.sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) || a.name.localeCompare(b.name));
  const kept = new Map();
  const duplicates = [];
  for (const [i, file] of candidates.entries()) {
    report(i + 1, candidates.length);
    const fingerprint = await albumFingerprint(storage, folder, file);
    const newer = kept.get(fingerprint);
    if (newer) duplicates.push({file, kept: newer});
    else kept.set(fingerprint, file);
  }
  return duplicates;
}

function setupInlinePropertyMedia(id, coverSelection) {
  const dlg = $('dlg');
  const saveButton = dlg.querySelector('form button.primary');
  const cancelButton = saveButton.parentElement.querySelector('button[type="button"]');
  const pickers = {marketing:$('inline-media'),private:$('inline-documents')};
  const dropZone = $('inline-media-drop');
  const statuses = {marketing:$('inline-media-status'),private:$('inline-documents-status')};
  const lists = {marketing:$('inline-media-uploaded'),private:$('inline-documents-uploaded')};
  const retries = [$('inline-media-retry'),$('inline-documents-retry')];
  const skips = [$('inline-media-skip'),$('inline-documents-skip')];
  let lastGroup = 'marketing';
  const root = user.id + '/' + id;
  const storage = client.storage.from(mediaBucket);
  const uploaded = [];
  const skipped = new Set();
  let failures = [];
  let uploading = false;
  let saving = false;
  let kept = false;

  function updateControls() {
    const locked = uploading || saving;
    for (const input of Object.values(pickers)) input.disabled = locked;
    cancelButton.disabled = locked;
    saveButton.disabled = locked || failures.length > 0;
    for (const [i,group] of ['marketing','private'].entries()) {
      const errors = failures.filter(entry=>entry.group===group);
      retries[i].hidden = !errors.some(entry=>entry.retryable);
      skips[i].hidden = errors.length===0;
      retries[i].disabled = skips[i].disabled = locked;
    }
  }

  function showResult() {
    const result = [];
    if (uploaded.length) result.push('Đã tải ' + uploaded.length + ' tệp.');
    if (skipped.size) result.push('Bỏ qua ' + skipped.size + ' tệp trùng nội dung.');
    if (failures.length) result.push(failures.map(entry => entry.file.name + ': ' + entry.reason).join(' | '));
    else if (result.length) result.push('Có thể bấm Lưu.');
    statuses[lastGroup].textContent = result.join(' ');
    updateControls();
  }

  async function uploadFiles(files, retainedFailures = []) {
    if (!files.length || uploading || saving) return;
    uploading = true;
    failures = [...retainedFailures];
    updateControls();
    const uploads = new Map();
    for (const [index, entry] of files.entries()) {
      const {file,group} = entry;
      lastGroup = group;
      const status = statuses[group];
      const mime = propertyUploadMime(file,group);
      status.textContent = 'Đang kiểm tra và tải ' + (index + 1) + '/' + files.length + ' tệp…';
      if (!mime || file.size > propertyMediaLimit) {
        failures.push({...entry, retryable: false, reason: 'Định dạng không hỗ trợ hoặc quá 50 MB.'});
        continue;
      }
      try {
        if (!uploads.has(group)) uploads.set(group,await prepareAlbumUpload(storage,root+'/'+group));
        const path = await uploads.get(group)(file,mime);
        if (!path) {
          skipped.add(file);
          continue;
        }
        uploaded.push(path);
        const item = document.createElement('li');
        const view = document.createElement('button');
        view.type = 'button';
        view.textContent = file.name;
        view.onclick = () => openStoredPropertyFile(storage,path,{name:file.name},group==='marketing'?coverSelection:undefined);
        item.append(view);
        lists[group].append(item);
        lists[group].hidden = false;
      } catch (error) {
        failures.push({...entry, retryable: true, reason: error.message || 'Tải lên thất bại.'});
      }
    }
    uploading = false;
    showResult();
  }

  for (const [group,input] of Object.entries(pickers)) input.onchange = () => {
    const files = Array.from(input.files,file=>({file,group}));
    input.value = '';
    if (files.length) return uploadFiles([...failures.filter(entry=>entry.retryable), ...files],
      failures.filter(entry=>!entry.retryable));
  };
  function receiveDroppedFiles(fileList) {
    if (uploading || saving) return;
    const files = Array.from(fileList || [], file => ({file, group: 'marketing'}));
    if (!files.length) {
      statuses.marketing.textContent = 'Không nhận được tệp ảnh. Hãy thử sao chép ảnh rồi dán vào vùng này hoặc chọn tệp.';
      return;
    }
    return uploadFiles([...failures.filter(entry => entry.retryable), ...files], failures.filter(entry => !entry.retryable));
  }
  dropZone.addEventListener('dragover', event => {
    event.preventDefault();
    event.dataTransfer.dropEffect = uploading || saving ? 'none' : 'copy';
  });
  dropZone.addEventListener('drop', event => {
    event.preventDefault();
    receiveDroppedFiles(event.dataTransfer.files);
  });
  dropZone.addEventListener('paste', event => {
    const files = Array.from(event.clipboardData?.items || [], item => item.kind === 'file' ? item.getAsFile() : null).filter(Boolean);
    if (files.length) event.preventDefault();
    receiveDroppedFiles(files);
  });
  for(const [i,group] of ['marketing','private'].entries()){
    retries[i].onclick = () => uploadFiles(failures.filter(entry=>entry.group===group&&entry.retryable),
      failures.filter(entry=>entry.group!==group||!entry.retryable));
    skips[i].onclick = () => {
      lastGroup=group;
      failures=failures.filter(entry=>entry.group!==group);
      showResult();
    };
  }
  const cancel = event => {if (uploading || saving) event.preventDefault();};
  dlg.addEventListener('cancel', cancel);
  dlg.addEventListener('close', async () => {
    dlg.removeEventListener('cancel', cancel);
    if (kept || !uploaded.length) return;
    try {
      const {error} = await storage.remove(uploaded);
      if (error) throw error;
    } catch {
      alert('Chưa dọn được tệp tải lên của phiên chỉnh sửa đã hủy.');
    }
  }, {once: true});

  return {
    canSave: () => !uploading && !saving && failures.length === 0,
    canLeave: () => !uploading && !saving,
    setSaving(value) {saving = value; updateControls();},
    keep() {kept = true;},
  };
}

function contactActions(nameKey, phoneKey) {
  if (typeof navigator.contacts?.select !== 'function') return '';
  return `<div class="toolbar" style="grid-column:1 / -1">
    <button type="button" onclick="pickPhoneContact(this.form, '${nameKey}', '${phoneKey}')">Chọn từ danh bạ</button>
  </div>`;
}

function senderDirectoryEntries(properties, owners, customers, editorId) {
  const unique = new Map();
  function add(name, source, values) {
    name = String(name ?? '').trim().replace(/\s+/g, ' ');
    const nameKey = lookupKey(name);
    if (!nameKey) return;
    const channels = new Map();
    for (const value of values) {
      if (typeof value !== 'string') continue;
      for (const part of value.split(/\s+\/\s+|\r?\n/)) {
        const contact = part.trim();
        if (contact) channels.set(contactPhone(contact) || contact.toLowerCase(), contact);
      }
    }
    const exactName = name.normalize('NFC').toLowerCase();
    const key = JSON.stringify([exactName, [...channels.keys()].sort()]);
    if (!unique.has(key)) unique.set(key, {name, nameKey, exactName, contact: [...channels.values()].join(' / '), source});
  }
  for (const [source, people] of [['Đầu nguồn', owners], ['Khách hàng', customers]]) {
    for (const person of people) {
      add(person.name, source, [person.phone, person.contact, person.email, person.contactEmail,
        person.contactZalo, person.contactFacebook, person.facebook]);
    }
  }
  for (const property of properties) {
    if (property.id === editorId) continue;
    const stored = property.contact == null
      ? [property.phone, property.email, property.contactEmail, property.contactZalo, property.contactFacebook]
      : [property.contact];
    add(property.owner, 'Nguồn hàng', stored);
  }
  return [...unique.values()];
}

function matchSenderDirectory(entries, name) {
  const exactName = String(name ?? '').trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase();
  const key = lookupKey(exactName);
  if (!key) return {exact: [], suggestions: []};
  const literal = entries.filter(entry => entry.exactName === exactName);
  const exact = literal.length ? literal : entries.filter(entry => entry.nameKey === key);
  const words = key.split(/\s+/);
  const exactEntries = new Set(exact);
  const suggestions = [...exact, ...entries.filter(entry => !exactEntries.has(entry)
    && words.every(word => entry.nameKey.split(/\s+/).some(part => part.startsWith(word))))];
  return {exact, suggestions};
}

function setupSenderDirectory(form, editorId) {
  const owner = form.elements.namedItem('owner');
  const contact = form.elements.namedItem('contact');
  const list = form.querySelector('[data-sender-directory]');
  const status = form.querySelector('[data-sender-directory-status]');
  const entries = senderDirectoryEntries(db.properties, crmList('owners'), crmList('customers'), editorId);
  let auto = null;
  let manualContact = false;

  owner.autocomplete = 'off';
  toggleSuggestions([]);
  function toggleSuggestions(entries) {
    list.replaceChildren();
    list.hidden = !entries.length;
    for (const entry of entries.slice(0, 8)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = entry.name + ' · ' + (entry.contact || 'Chưa có liên hệ') + ' (' + entry.source + ')';
      button.onclick = () => {
        owner.value = entry.name;
        auto = {previous: auto?.previous ?? contact.value, value: entry.contact};
        contact.value = entry.contact;
        manualContact = false;
        toggleSuggestions([]);
        status.textContent = entry.contact ? 'Đã điền liên hệ từ Danh bạ Kho hàng.' : 'Người này chưa có thông tin liên hệ.';
      };
      list.append(button);
    }
  }

  owner.addEventListener('input', () => {
    if (auto) {
      if (contact.value === auto.value) contact.value = auto.previous;
      else manualContact = true;
      auto = null;
    }
    const {exact, suggestions} = matchSenderDirectory(entries, owner.value);
    if (exact.length === 1 && exact[0].contact && !manualContact) {
      auto = {previous: contact.value, value: exact[0].contact};
      contact.value = auto.value;
      toggleSuggestions([]);
      status.textContent = 'Đã điền liên hệ từ Danh bạ Kho hàng.';
      return;
    }
    toggleSuggestions(suggestions);
    status.textContent = exact.length > 1 ? 'Có người trùng tên. Chọn đúng liên hệ bên dưới.'
      : exact.length === 1 && !exact[0].contact ? 'Người này chưa có thông tin liên hệ.'
      : suggestions.length ? 'Chọn một liên hệ trong Danh bạ Kho hàng.' : '';
  });
  contact.addEventListener('input', () => {
    auto = null;
    manualContact = Boolean(contact.value.trim());
  });
}

function senderDirectoryPanel() {
  return '<div class="sender-directory-panel"><div class="toolbar" data-sender-directory hidden aria-label="Gợi ý liên hệ"></div>'+
    '<p class="muted" data-sender-directory-status aria-live="polite"></p></div>';
}

function contactPhone(value) {
  const phone = String(value ?? '').trim().replace(/^tel:/i, '').replace(/[\s.()-]/g, '');
  return /^\+?\d{3,15}$/.test(phone) ? phone : '';
}

async function pickPhoneContact(form, nameKey, phoneKey) {
  try {
    const [contact] = await navigator.contacts.select(['name', 'tel'], {multiple: false});
    if (!contact || !form.isConnected) return;
    if (contact.name?.[0]) form.elements.namedItem(nameKey).value = contact.name[0];
    if (contact.tel?.[0]) form.elements.namedItem(phoneKey).value = contact.tel[0];
  } catch (error) {
    if (error.name !== 'AbortError' && form.isConnected) alert('Chưa mở được danh bạ. Bạn có thể nhập tên và số điện thoại.');
  }
}

function normalizeInventoryNeighborhood(value) {
  return lookupKey(value).replace(/\bkhu\s+dan\s+cu\b|\bk\.?\s*d\.?\s*c\b\.?/g, 'kdc').replace(/\s+/g, ' ');
}

function normalizeInventoryStreet(value) {
  return lookupKey(value).replace(/\s+/g, ' ').replace(/^(?:truc )?duong\s+/, '');
}

function quickInventoryLocationMatch(property, neighborhood, street) {
  return normalizeInventoryNeighborhood(property.neighborhood).includes(normalizeInventoryNeighborhood(neighborhood))
    && normalizeInventoryStreet(property.street).includes(normalizeInventoryStreet(street));
}

function searchProperty(property, query) {
  const keys = ['id', 'propertyCode', 'name', 'address', 'neighborhood', 'street', 'summary', 'listingContent', 'contact', 'owner', 'phone', 'contactZalo', 'contactFacebook'];
  const text = lookupKey([...keys.map(key => property[key]), propertyLocation(property)].join(' '));
  const code = propertyCodeKey(property.propertyCode);
  return lookupKey(query).split(/\s+/).every(word => {
    const term = propertyCodeKey(word);
    return text.includes(word) || (term && code.includes(term));
  });
}

function propertyLastUpdate(property) {
  return Date.parse(property.updatedAt || '') || Date.parse(property.createdAt || '') || 0;
}

function inventoryHotProperties(properties) {
  const candidates = [];
  for (const property of properties) {
    if (property.status !== 'Đang bán' || !['Nhà', 'Đất'].includes(propertyType(property.type))) continue;
    const size = propertyUnitArea(property);
    const unit = propertyUnitPrice(propertyPriceVnd(property), size);
    if (unit !== null) candidates.push([property, {unit, label:size.label}]);
  }
  candidates.sort(([,a], [,b]) => a.unit - b.unit);
  return new Map(candidates.slice(0, 5));
}

function propertyCard(property, index, duplicates, {inDescription = false, hot} = {}) {
  const price = formatVnd(propertyPriceVnd(property)) || 'Chưa có giá';
  const type = propertyType(property.type) || property.type || 'Chưa phân loại';
  const ward = savedLocation(property).ward || property.ward || '—';
  const thumb = '<button type="button" class="media-thumb" data-media-id="'+esc(property.id)+'" '+
    (inDescription ? 'id="description-cover"' : 'onclick="openPropertyCover('+index+')"')+
    ' aria-label="'+'Mở ảnh đại diện'+'">Chưa có ảnh</button>';
  return '<div class="inventory-product-card"><div class="inventory-product-cover">'+thumb+
    inventoryCodeCell(property.propertyCode,duplicates)+'</div><div class="inventory-product-info"><div class="inventory-product-price-row"><strong class="inventory-product-price">'+esc(price)+'</strong>'+
    (hot ? '<span class="inventory-hot-badge">HOT</span></div><small class="muted">'+esc(formatVnd(Math.round(hot.unit)))+'/m² '+esc(hot.label)+'</small>' : '</div>')+
    '<span>Loại SP <b>'+esc(type)+'</b></span><span>Xã/Phường <b>'+esc(ward)+'</b></span>'+
    (inDescription ? '' : '<div class="inventory-product-actions"><button type="button" onclick="viewPropertyDescription('+index+')">Thông tin BĐS</button></div>')+
    '</div></div>';
}

function compareInventoryPrices(first, second, direction) {
  const a = propertyPriceVnd(first), b = propertyPriceVnd(second);
  if (!(a > 0)) return b > 0 ? 1 : 0;
  if (!(b > 0)) return -1;
  return direction === 'asc' ? a - b : b - a;
}

function inventoryRoadMatches(property, criteria) {
  const connection = lookupKey(property.roadConnection).replace(/^duong\s+/, '');
  const access = lookupKey(property.roadAccess).replace(/^duong\s+/, '');
  const minimum = Number(criteria.width);
  const width = Number(String(property.roadWidth ?? '').replace(',', '.'));
  return (!criteria.access || access === lookupKey(criteria.access).replace(/^duong\s+/, '')) &&
    (!criteria.connection || connection === lookupKey(criteria.connection)) &&
    (!(minimum > 0) || width >= minimum);
}

function inventoryProductRows() {
  const duplicates = duplicatePropertyCodeKeys(db.properties);
  const hot = inventoryHotProperties(db.properties);
  const items = db.properties.map((p, index) => ({p, index})).filter(({p}) =>
    parcelMatch(p) && priceMatch(p) && inventoryRoadMatches(p,inventoryRoadFilters) && quickInventoryLocationMatch(p, neighborhoodFilter, streetFilter) &&
    searchProperty(p,q) && (!filter || p.status === filter) &&
    (!typeFilter || (propertyType(p.type) || 'Chưa phân loại') === typeFilter));
  items.sort((first,second) =>
    (priceSort ? compareInventoryPrices(first.p,second.p,priceSort) : 0) ||
    propertyLastUpdate(second.p)-propertyLastUpdate(first.p));
  return '<div class="inventory-product-list">'+items.map(({p,index}) => propertyCard(p,index,duplicates,{hot:hot.get(p)})).join('')+'</div>';
}

function propertyDescriptionSections(property, allFields = false) {
  const location = savedLocation(property);
  const layout = propertyLayoutChoices.filter(([name]) => property.layoutOptions?.includes(name))
    .map(([, label]) => label).join(', ');
  const values = {
    ...property,
    type: propertyType(property.type) || property.type,
    legal: legalType(property.legal) || property.legal,
    province: property.province || property.oldProvince ? location.province : '',
    ward: location.ward || property.ward,
    layoutFeatures: layout,
    senderRole: senderRoleChoice(property.senderRole) || property.senderRole,
    contact: property.contact || uniquePropertyText([property.phone, property.contactZalo, property.contactFacebook]).join(' / '),
    receivedAt: propertyReceivedDate(property.receivedAt),
    priceVnd: formatVnd(propertyPriceVnd(property)),
    listingContent: property.listingContent ?? property.summary,
    landUse: propertyLandUseChoice(property.landUse) || property.landUse,
  };
  if (allFields) {
    return propertyFormSections().map(([title, fields]) => [title, fields.flatMap(([key, label]) =>
      key === 'layoutFeatures'
        ? propertyLayoutChoices.map(([name, text]) => ({key:name, label:text, value:property.layoutOptions?.includes(name) ? text : ''}))
        : [{key, label, value:String(values[key] ?? '').trim()}])]);
  }
  const address = [values.neighborhood, values.street, values.ward, values.province];
  const known = new Set([...address, uniquePropertyText(address).join(', ')].map(propertyTextKey));
  for (const key of ['publicAmenities', 'drawbacks']) {
    const normalized = propertyTextKey(values[key]);
    if (known.has(normalized)) values[key] = '';
    else known.add(normalized);
  }
  return propertyFormSections().map(([title, fields]) => [title, fields
    .map(([key, label]) => ({key, label, value: String(values[key] ?? '').trim()}))
    .filter(field => field.value)]);
}

function switchPropertyDialog(dialog, openNext) {
  dialog.addEventListener('close', openNext, {once:true});
  dialog.close();
}

function compactPropertyFacts(property) {
  const fields = new Map(propertyDescriptionSections(property).flatMap(([, items]) =>
    items.map(field => [field.key, field.value])));
  const area = [
    ['Tên đường', fields.get('street')],
    ['KDC', fields.get('neighborhood')],
    ['Xã/phường', fields.get('ward')],
    ['Tỉnh/thành phố', fields.get('province')],
  ];
  const blocks = [
    ['Vị trí & thửa đất', [
      ['Hướng', fields.get('direction')],
      ['Tờ / thửa', [fields.get('mapSheet')&&'Tờ '+fields.get('mapSheet'),fields.get('parcel')&&'Thửa '+fields.get('parcel')].filter(Boolean).join(' · ')],
      ['Diện tích', [
        fields.get('landArea')&&'Đất '+fields.get('landArea')+' m²',
        fields.get('width')&&'Ngang '+fields.get('width')+' m',
        fields.get('floorArea')&&'Sàn '+fields.get('floorArea')+' m²',
      ].filter(Boolean).join(' · ')],
    ]],
    ['Đặc điểm & đường', [
      ['Nhà', uniquePropertyText(['structure','condition'].map(key=>fields.get(key))).join(' · ')],
      ['Công năng', [
        fields.get('bedrooms')&&fields.get('bedrooms')+' phòng ngủ',
        fields.get('bathrooms')&&fields.get('bathrooms')+' WC',
        fields.get('layoutFeatures'),
      ].filter(Boolean).join(' · ')],
      ['Nội thất', fields.get('furnishing')],
      ['Đường', uniquePropertyText([fields.get('roadAccess'),fields.get('roadWidth')&&fields.get('roadWidth')+' m',fields.get('roadConnection')]).join(' · ')],
    ]],
    ['Pháp lý & giao dịch', [
      ['Pháp lý', uniquePropertyText([fields.get('legal'),fields.get('landUse')]).join(' · ')],
      ['Hoàn công', fields.get('constructionCompletion')],
      ['Giao dịch', fields.get('status')],
    ]],
  ];
  const more = [
    ['Vị trí - Tiện ích', fields.get('publicAmenities')],
  ];
  const contact = [
    ['Người gửi', uniquePropertyText([fields.get('owner'),fields.get('senderRole')]).join(' · ')],
    ['Liên hệ', fields.get('contact')],
    ['Thời điểm nhận', fields.get('receivedAt')],
  ];
  let article = fields.get('listingContent') || '';
  if (article === buildPropertySocialDraft(property)) article = '';
  return {blocks,area,more,contact,article,drawbacks:fields.get('drawbacks')};
}

function compactPropertyFactList(rows, includeEmpty = false) {
  const filled = includeEmpty ? rows : rows.filter(([, value]) => value);
  if (!filled.length) return '';
  return '<dl class="property-fact-list">'+filled.map(([label,value]) =>
    '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>';
}

function viewPropertyDescription(index) {
  if (!user || busy) return;
  const property = db.properties[index];
  if (!property) return;
  const dialog = $('dlg');
  const {blocks,area,more,contact,article,drawbacks} = compactPropertyFacts(property);
  const hot = inventoryHotProperties(db.properties).get(property);
  const googleMaps=propertyGoogleMapsHref(property.mapLocation);
  const summary = blocks.map(([title,rows], index) => {
    const areaList = index === 0 ? '<div class="property-area-summary"><h4>Khu vực</h4>'+compactPropertyFactList(area,true)+'</div>' : '';
    const list = areaList+compactPropertyFactList(rows);
    return list ? '<section class="property-detail-facts property-detail-facts-'+index+'"><h3>'+esc(title)+'</h3>'+list+'</section>' : '';
  }).join('');
  const disclosure = (label, content) => content ? '<details><summary>'+esc(label)+'</summary>'+content+'</details>' : '';
  dialog.innerHTML = '<div class="property-detail compact-property-detail">'+
    '<div class="property-detail-header"><h2>Thông tin BĐS</h2></div>'+
    propertyCard(property,index,duplicatePropertyCodeKeys(db.properties),{inDescription:true,hot})+
    '<div class="property-fact-grid">'+summary+'</div>'+
    disclosure('Vị trí - Tiện ích',compactPropertyFactList(more))+
    disclosure('Thông tin cần chú ý',drawbacks?'<p class="property-description">'+esc(drawbacks)+'</p>':'')+
    (googleMaps ? '<p><a href="'+esc(googleMaps)+'" target="_blank" rel="noopener noreferrer">Mở vị trí đã ghim trên Google Maps</a></p>' : '')+
    disclosure('Liên hệ nội bộ',compactPropertyFactList(contact))+
    disclosure('Bài viết mô tả',article?'<p class="property-description">'+esc(article)+'</p>':'')+
    '<details id="description-documents"><summary>Giấy tờ nội bộ</summary><button type="button" id="desc-receive-paper">Nhận tệp từ Zalo / Facebook</button><div></div></details>'+
    '<details id="description-album"><summary>Ảnh / Video</summary><div class="toolbar"><button type="button" id="desc-open-album">Mở thư mục ảnh / video</button><button type="button" id="desc-receive-media">Nhận ảnh / video từ Zalo / Facebook</button></div><div id="property-album-preview" class="property-detail-media"></div></details>'+
    '<div class="toolbar property-detail-actions"><button type="button" id="desc-info">Sửa</button>'+
    '<button type="button" id="desc-close">Đóng</button><button type="button" id="desc-delete" class="delete-property">Xóa BĐS</button>'+
    '<button type="button" id="desc-share">Chia sẻ</button>'+
    '<button type="button" id="desc-quick-post" class="primary">Đăng nhanh</button></div></div>';
  $('desc-close').onclick = () => dialog.close();
  $('desc-share').onclick = () => switchPropertyDialog(dialog, () => sharePropertyAt(db.properties.findIndex(item => item.id === property.id)));
  $('desc-quick-post').onclick = () => switchPropertyDialog(dialog, () => sharePropertyAt(db.properties.findIndex(item => item.id === property.id), {quickPost:true}));
  $('desc-open-album').onclick = () => switchPropertyDialog(dialog, () => openPropertyMedia(db.properties.findIndex(item => item.id === property.id)));
  $('desc-info').onclick = () => switchPropertyDialog(dialog, () => editProp(property.id));
  $('desc-delete').onclick = () => {
    if (busy || !user) return;
    switchPropertyDialog(dialog, () => confirmPropertyDeletion(property.id));
  };
  const papers = $('description-documents');
  $('desc-receive-paper').onclick = () => openPhoneFileReceiver(property, 'private', () => previewInternalDocuments(property, papers.querySelector('div')));
  $('desc-receive-media').onclick = () => openPhoneFileReceiver(property, 'marketing', () => previewPropertyAlbum(property, () => true, true));
  papers.ontoggle = () => {
    if (!papers.open) return;
    papers.ontoggle = null;
    previewInternalDocuments(property,papers.querySelector('div'));
  };
  const album = $('description-album');
  album.ontoggle = () => {
    if (!album.open) return;
    album.ontoggle = null;
    previewPropertyAlbum(property, () => true, true);
  };
  $('description-cover').onclick = () => openPropertyCover(index, () => {
    album.open = true;
    album.scrollIntoView({block:'nearest'});
  });
  dialog.showModal();
  loadOneThumb($('description-cover'),user.id);
}

function propertyDeletionBlocked(propertyId) {
  const linked = db.posts.filter(post => post.pid === propertyId).length;
  if (!linked) return false;
  alert('BĐS có '+linked+' tin đăng liên kết. Chuyển sang Ngừng bán để giữ lịch sử đăng tin.');
  return true;
}

function confirmPropertyDeletion(propertyId) {
  if (!user || busy) return;
  const property = db.properties.find(item => item.id === propertyId);
  if (!property) return;
  const dialog = $('dlg');
  const label = propertyCodeText(property.propertyCode) || property.name || 'BĐS chưa đặt mã';
  const linked = db.posts.filter(post => post.pid === propertyId).length;
  dialog.innerHTML = '<h2>Xác nhận xóa BĐS</h2><p>Bạn có chắc chắn muốn xóa <strong>'+esc(label)+
    '</strong> khỏi kho?</p>'+
    (linked ? '<p>BĐS có '+linked+' tin đăng liên kết. Chuyển sang Ngừng bán để giữ lịch sử đăng tin.</p>' :
      '<p>Hồ sơ sẽ bị xóa. Ảnh/video lưu riêng vẫn còn.</p>')+
    '<div class="toolbar"><button type="button" id="cancel-property-delete" autofocus>Hủy</button>'+
    '<button type="button" id="confirm-property-delete" class="delete-property"'+(linked?' disabled':'')+'>Xác nhận xóa</button></div>';
  const cancel = $('cancel-property-delete'), confirmDelete = $('confirm-property-delete');
  cancel.onclick = () => switchPropertyDialog(dialog, () => viewPropertyDescription(db.properties.findIndex(item => item.id === propertyId)));
  confirmDelete.onclick = async () => {
    if (busy || !user || propertyDeletionBlocked(propertyId)) return;
    if (!db.properties.some(item => item.id === propertyId)) return;
    cancel.disabled = confirmDelete.disabled = true;
    db.properties = db.properties.filter(item => item.id !== propertyId);
    try {
      if (await save() && confirmDelete.isConnected && dialog.open) dialog.close();
    } finally {
      cancel.disabled = confirmDelete.disabled = false;
    }
  };
  dialog.showModal();
}

const customerPropertyKeys = new Set([
  'type', 'province', 'ward', 'neighborhood', 'street', 'landArea', 'width',
  'legal', 'landUse', 'constructionCompletion', 'structure', 'condition',
  'floorArea', 'layoutFeatures', 'bedrooms', 'bathrooms', 'furnishing', 'direction',
  'roadAccess', 'roadWidth', 'roadConnection', 'priceVnd',
  'publicAmenities', 'drawbacks', 'status',
]);

function customerFields(property) {
  return propertyDescriptionSections(property).flatMap(([, fields]) =>
    fields.filter(({key}) => customerPropertyKeys.has(key)).map(({label, value}) => [label, value]));
}

const publicShareField = key => customerPropertyKeys.has(key) || propertyLayoutChoices.some(([name]) => name === key);

function buildPropertyListingPost(fields, saleStatus, includeContact = true) {
  const values = new Map(fields.filter(({value}) => value).map(({key, value}) => [key, value]));
  if (!values.size) return '';
  const value = key => values.get(key) || '';
  const part = (label, text) => text ? label+': '+text : '';
  const measure = (key, unit) => value(key) ? value(key)+' '+unit : '';
  const location = uniquePropertyText(['neighborhood','street','ward','province'].map(value));
  const extras = new Set(uniquePropertyText([value('publicAmenities'),value('drawbacks')], [...location,location.join(', ')]));
  const takeExtra = key => extras.delete(value(key)) ? value(key) : '';
  const category = value('type');
  const headline = category ? (saleStatus === 'Đang bán' ? 'Bán ' : '')+category.toLocaleLowerCase('vi') : '';
  const work = uniquePropertyText(propertyLayoutChoices.map(([name]) => value(name))).join(', ');
  const facts = [
    part('Vị trí', location.join(' · ')),
    part('Diện tích đất', measure('landArea','m²')),
    part('Chiều ngang', measure('width','m')),
    part('Diện tích sàn', measure('floorArea','m²')),
    part('Hướng', value('direction')),
    part('Kết cấu', value('structure')),
    part('Tình trạng', value('condition')),
    part('Công năng', work),
    part('Số phòng ngủ', value('bedrooms')),
    part('Số WC', value('bathrooms')),
    part('Nội thất', value('furnishing')),
    part('Đường trước nhà', uniquePropertyText([value('roadAccess'),measure('roadWidth','m'),value('roadConnection')]).join(' · ')),
    part('Pháp lý', uniquePropertyText([value('legal'),value('landUse')]).join(' · ')),
    part('Hoàn công nhà', value('constructionCompletion')),
    part('Vị trí - Tiện ích', takeExtra('publicAmenities')),
    part('Thông tin cần chú ý', takeExtra('drawbacks')),
    part('Giá bán', value('priceVnd')),
    part('Giao dịch', value('status')),
    ...fields.filter(({key}) => !publicShareField(key) && key !== 'listingContent').map(({label,value}) => part(label,value)),
  ].filter(Boolean);
  const body = [headline && headline.toLocaleUpperCase('vi'), facts.join('\n')].filter(Boolean).join('\n\n');
  const article = value('listingContent').replace(new RegExp('(?:^|\\n)Liên hệ:\\s*'+publicPropertyContact.replace(/[.]/g,'\\.')+'\\s*$', 'u'),'').trim();
  const articleSection = article && propertyTextKey(article) !== propertyTextKey(body) ? article : '';
  return [body, articleSection, includeContact && 'Liên hệ: '+publicPropertyContact].filter(Boolean).join('\n\n');
}

function inventorySummary(p) {
  const area = [p.landArea && 'Đất '+p.landArea+' m²', p.floorArea && 'Sàn '+p.floorArea+' m²'].filter(Boolean).join(' · ');
  const details = [area, p.direction, p.legal, p.road, p.roadWidth && 'Đường trước BĐS '+p.roadWidth+' m', p.bedrooms && p.bedrooms+' PN'].filter(Boolean).join(' · ');
  return [String(p.listingContent || p.summary || details || '').trim(), p.roadConnection].filter(Boolean).join(' · ');
}
function inventoryContact(p) {
  return [p.owner, senderRoleChoice(p.senderRole) || p.senderRole, p.contact ?? [p.phone,p.contactZalo,p.contactFacebook].filter(Boolean).join(' / ')].filter(Boolean).join(' · ');
}
function inventoryCommission(p) {
  return [String(p.commission ?? '').trim() && p.commission+'%', String(p.commissionAmount ?? '').trim() && formatVnd(validVnd(p.commissionAmount))].filter(Boolean).join(' / ');
}

const mediaBucket = 'property-media';
async function readDocxPreview(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const limit = 3 * 1024 * 1024;
  let footer = bytes.length - 22;
  const earliest = Math.max(0,footer-65535);
  while (footer >= earliest && view.getUint32(footer,true) !== 0x06054b50) footer--;
  if (footer < earliest) throw Error('Tệp Word không hợp lệ.');
  let offset = view.getUint32(footer+16,true);
  const entries = view.getUint16(footer+10,true);
  const decoder = new TextDecoder();
  for (let i=0;i<entries;i++) {
    if (offset+46>bytes.length || view.getUint32(offset,true)!==0x02014b50) throw Error('Tệp Word không hợp lệ.');
    const nameLength = view.getUint16(offset+28,true);
    const next = offset+46+nameLength+view.getUint16(offset+30,true)+view.getUint16(offset+32,true);
    const name = decoder.decode(bytes.subarray(offset+46,offset+46+nameLength));
    if (name==='word/document.xml') {
      const method = view.getUint16(offset+10,true);
      const size = view.getUint32(offset+20,true);
      const plain = view.getUint32(offset+24,true);
      const local = view.getUint32(offset+42,true);
      if (plain>limit || local+30>bytes.length || view.getUint32(local,true)!==0x04034b50) throw Error('Nội dung Word vượt giới hạn xem trước.');
      const start = local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
      if (start+size>bytes.length) throw Error('Tệp Word không hợp lệ.');
      const part = bytes.subarray(start,start+size);
      let content;
      if (method===0) {
        if (part.length>limit) throw Error('Nội dung Word quá lớn.');
        content=decoder.decode(part);
      } else if (method===8) {
        const reader = new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        let count=0;
        const chunks=[];
        try {
          for (;;) {
            const {done,value}=await reader.read();
            if(done)break;
            count+=value.length;
            if(count>limit)throw Error('Nội dung Word quá lớn.');
            chunks.push(value);
          }
        } finally {
          await reader.cancel().catch(()=>{});
        }
        content = await new Blob(chunks).text();
      } else throw Error('Tệp Word dùng kiểu nén không hỗ trợ xem trước.');
      const xml = new DOMParser().parseFromString(content,'application/xml');
      if(xml.querySelector('parsererror'))throw Error('Không đọc được nội dung Word.');
      const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      const paragraphs = [...xml.getElementsByTagNameNS(word,'p')].slice(0,250);
      return paragraphs.map(p=>[...p.getElementsByTagNameNS(word,'t')].map(t=>t.textContent).join('')).join('\n').trim();
    }
    offset=next;
  }
  throw Error('Tệp Word không có nội dung để xem trước.');
}

function documentTextPreview(value) {
  const pre = document.createElement('pre');
  pre.className = 'property-document-text';
  pre.textContent = String(value ?? '').slice(0,24000) || 'Không có văn bản để xem trước.';
  return pre;
}

function storedPropertyCover(account, id) {
  const lookup = () => user?.id === account && db.properties.find(item => item.id === id);
  return {
    current: () => lookup()?.coverImage,
    async choose(name) {
      const property = lookup();
      if (!property || busy) throw Error('Kho đang bận hoặc BĐS đã thay đổi. Vui lòng thử lại.');
      property.coverImage = name;
      if (!await save()) throw Error('Chưa lưu được ảnh đại diện.');
      const detailCover = $('description-cover');
      if (detailCover?.dataset.mediaId === id) loadOneThumb(detailCover,account);
      return 'Đã lưu ảnh đại diện.';
    },
  };
}

async function savePropertyMediaFile(data, name) {
  if (typeof window.showSaveFilePicker !== 'function') {
    downloadFile([data], data.type || 'application/octet-stream', name);
    return 'Đã yêu cầu tải tệp về thiết bị.';
  }
  const handle = await window.showSaveFilePicker({id:'property-media', suggestedName:name});
  const writer = await handle.createWritable();
  try {
    await writer.write(data);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
  return 'Đã lưu tệp.';
}

async function openStoredPropertyFile(storage,path,file,coverSelection) {
  let name=propertyDownloadName(file);
  const kind=propertyStoredPreviewKind(file);
  const media=kind==='image'||kind==='video';
  const filename=path.slice(path.lastIndexOf('/')+1);
  const viewer=document.createElement('dialog');
  viewer.className='property-file-viewer';
  viewer.innerHTML='<div class="property-file-header"><h2></h2><div class="toolbar"><button type="button" data-file-download disabled>'+(media?'Lưu về thiết bị':'Tải tệp')+'</button>'+
    (kind==='image'&&coverSelection?'<button type="button" data-file-cover></button>':'')+
    '<button type="button" data-file-close autofocus>Đóng</button></div></div><div data-file-body></div><p class="muted" data-file-status role="status">Đang tải tệp…</p>';
  const body=viewer.querySelector('[data-file-body]'), status=viewer.querySelector('[data-file-status]');
  const download=viewer.querySelector('[data-file-download]');
  const cover=viewer.querySelector('[data-file-cover]');
  if (cover) {
    const updateCover=()=>{
      cover.disabled=coverSelection.current()===filename;
      cover.textContent=cover.disabled?'✓ Ảnh đại diện':'Chọn làm ảnh đại diện';
    };
    updateCover();
    cover.onclick=async()=>{
      cover.disabled=true;
      status.textContent='Đang chọn ảnh đại diện…';
      try {
        status.textContent=await coverSelection.choose(filename);
      } catch (error) {
        status.textContent=error.message;
      } finally {
        updateCover();
      }
    };
  }
  viewer.querySelector('h2').textContent=name;
  viewer.querySelector('[data-file-close]').onclick=()=>viewer.close();
  let objectUrl='';
  viewer.addEventListener('close',()=>{
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    viewer.remove();
  },{once:true});
  document.body.append(viewer);
  viewer.showModal();
  try {
    const [{data,error}, originalName] = await Promise.all([storage.download(path), readPhoneFileName(storage,path,file)]);
    name=originalName;
    viewer.querySelector('h2').textContent=name;
    if (error || !data) throw Error(error?.message || 'Không tải được tệp.');
    if (!viewer.open) return;
    download.disabled=false;
    download.onclick=async()=>{
      if (!media) return downloadFile([data],data.type||'application/octet-stream',name);
      download.disabled=true;
      try {
        status.textContent=await savePropertyMediaFile(data,name);
      } catch(error) {
        if(error.name!=='AbortError')status.textContent='Chưa lưu được tệp: '+error.message;
      } finally {
        download.disabled=false;
      }
    };
    status.textContent='';
    if (kind==='image'||kind==='video'||kind==='pdf') {
      if (kind==='pdf' && !(await data.slice(0,5).text()).startsWith('%PDF-')) throw Error('Tệp PDF không hợp lệ.');
      if (!viewer.open) return;
      const element=document.createElement(kind==='image'?'img':kind==='video'?'video':'iframe');
      if(kind==='image')element.alt=name;
      if(kind==='video'){element.controls=true;element.playsInline=true;}
      if(kind==='pdf'){
        element.title=name;
        element.referrerPolicy='no-referrer';
        status.textContent='Nếu PDF không hiện, bấm Tải tệp để mở trên thiết bị.';
      }else element.onerror=()=>{status.textContent='Thiết bị chưa xem được định dạng này. Bạn có thể tải tệp.';};
      objectUrl=URL.createObjectURL(kind==='pdf'?new Blob([data],{type:'application/pdf'}):data);
      element.src=objectUrl;
      body.replaceChildren(element);
    } else if (kind==='docx' && data.size<=8*1024*1024) {
      const text=await readDocxPreview(data);
      if(viewer.open){body.replaceChildren(documentTextPreview(text));status.textContent='Xem trước văn bản Word.';}
    } else if (kind==='xlsx' && data.size<=8*1024*1024) {
      const rows=await readXlsxRows(data);
      if (!viewer.open) return;
      const table=document.createElement('table');
      const tbody=table.createTBody();
      for(const row of rows.slice(0,60)){
        const tr=tbody.insertRow();
        for(const cell of (row||[]).slice(0,20))tr.insertCell().textContent=cell??'';
      }
      body.replaceChildren(table);
      status.textContent='Xem trước trang tính đầu tiên, tối đa 60 dòng và 20 cột.';
    } else if(kind==='txt'||kind==='csv'){
      const text=await data.slice(0,96000).text();
      if(viewer.open)body.replaceChildren(documentTextPreview(text));
    } else {
      status.textContent='Bấm Tải tệp để mở bằng ứng dụng trên thiết bị.';
    }
  } catch(error) {
    if(viewer.open)status.textContent=error.message||'Chưa xem được tệp này.';
  }
}

async function previewInternalDocuments(property,box) {
  if(!box||!property)return;
  const account=user.id, storage=client.storage.from(mediaBucket);
  const folder=account+'/'+property.id+'/private';
  box.textContent='Đang tải giấy tờ nội bộ…';
  try {
    const files=await listAlbumFiles(storage,folder);
    if(!box.isConnected||user?.id!==account)return;
    box.replaceChildren();
    if(!files.length){box.textContent='Chưa có giấy tờ nội bộ.';return;}
    const list=document.createElement('ul');
    for(const file of files){
      const row=document.createElement('li'), button=document.createElement('button');
      button.type='button';
      button.textContent=propertyDownloadName(file);
      if (file.name.endsWith(phoneFileSuffix)) readPhoneFileName(storage,folder+'/'+file.name,file).then(name=>button.textContent=name);
      button.onclick=()=>openStoredPropertyFile(storage,folder+'/'+file.name,file);
      row.append(button);list.append(row);
    }
    box.append(list);
  } catch(error) {
    if(box.isConnected)box.textContent='Chưa tải được giấy tờ nội bộ: '+error.message;
  }
}

async function openPropertyCover(index, noCover = () => openPropertyMedia(index)) {
  if (!user || busy) return;
  const property=db.properties[index];
  if (!property || !/^[a-zA-Z0-9_-]+$/.test(property.id)) return;
  const account=user.id, storage=client.storage.from(mediaBucket);
  const folder=account+'/'+property.id+'/marketing';
  try {
    const files=await listAlbumFiles(storage,folder);
    if(user?.id!==account)return;
    const images=files.filter(file=>propertyStoredPreviewKind(file)==='image');
    const cover=images.find(file=>file.name===property.coverImage)||images[0];
    if(cover)openStoredPropertyFile(storage,folder+'/'+cover.name,cover,storedPropertyCover(account,property.id));
    else noCover();
  } catch {
    if(user?.id===account)noCover();
  }
}

function openPhoneFileReceiver(property,group,refresh) {
  if (!user || busy || !db.properties.some(item=>item.id===property.id) || !/^[a-zA-Z0-9_-]{1,100}$/.test(property.id)) return;
  const account=user.id;
  const storage=client.storage.from(mediaBucket);
  const path=account+'/'+property.id+'/'+group+'/'+crypto.randomUUID()+phoneFileSuffix;
  const dialog=document.createElement('dialog');
  dialog.className='phone-file-receiver';
  dialog.innerHTML=`<h2>Nhận tệp từ Zalo / Facebook</h2>
    <p><strong data-phone-destination></strong></p>
    <p>Sao chép link, mở ảnh/video/tệp gốc trong Zalo hoặc Facebook/Messenger, rồi bấm <strong>Chia sẻ → Gửi tệp vào Kho Hàng</strong>. Mỗi link nhận một tệp, tối đa 50 MB.</p>
    <p data-phone-status role="status">Đang tạo link nhận…</p>
    <div class="toolbar"><button type="button" class="primary" data-phone-copy disabled>Sao chép link nhận</button><button type="button" data-phone-close autofocus>Đóng</button></div>
    <textarea data-phone-manual aria-label="Link nhận tệp" rows="3" readonly hidden></textarea>
    <details><summary>Cài Phím tắt trên iPhone một lần</summary>
      <ol>
        <li>Mở ứng dụng <strong>Phím tắt</strong>, bấm <strong>+</strong> và đặt tên <strong>Gửi tệp vào Kho Hàng</strong>. Trong phần chi tiết của phím tắt, bật <strong>Hiển thị trong Bảng chia sẻ</strong>. Chọn đầu vào <strong>Tệp, Hình ảnh, Phương tiện</strong>.</li>
        <li>Thêm tác vụ <strong>Lấy bảng nhớ tạm</strong> (<span lang="en">Get Clipboard</span>).</li>
        <li>Thêm <strong>Lấy nội dung của URL</strong> (<span lang="en">Get Contents of URL</span>). Đặt URL là kết quả từ <strong>Bảng nhớ tạm</strong>, phương thức <strong>POST</strong>, thân yêu cầu <strong>Biểu mẫu</strong>. Thêm mục kiểu <strong>Tệp</strong>, nhập khóa <code>file</code> và chọn biến <strong>Đầu vào phím tắt</strong> làm giá trị.</li>
        <li>Thêm <strong>Hiển thị kết quả</strong> (<span lang="en">Show Result</span>) để thấy báo đã nhận tệp.</li>
      </ol>
    </details>`;
  dialog.querySelector('[data-phone-destination]').textContent=(property.propertyCode?property.propertyCode+' • ':'')+(group==='private'?'Giấy tờ nội bộ':'Ảnh / Video');
  const status=dialog.querySelector('[data-phone-status]');
  const copy=dialog.querySelector('[data-phone-copy]');
  const manual=dialog.querySelector('[data-phone-manual]');
  let link='';
  copy.onclick=async()=>{
    if (user?.id!==account || !link) return;
    try {
      await navigator.clipboard.writeText(link);
      status.textContent='Đã sao chép. Mở tệp gốc trong ứng dụng rồi dùng Phím tắt để gửi.';
    } catch {
      manual.value=link;
      manual.hidden=false;
      manual.focus();
      manual.select();
      status.textContent='Chạm giữ ô link để sao chép.';
    }
  };
  dialog.querySelector('[data-phone-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    dialog.remove();
    if(user?.id===account){
      refresh();
      if(group==='marketing') refreshInventoryMediaReminders();
    }
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
  storage.createSignedUploadUrl(path,{upsert:false}).then(({data,error})=>{
    if (!dialog.open || user?.id!==account) return;
    if (error || !data?.token) throw Error('No signed upload URL');
    const url=new URL('/api/receive-phone-file',location.origin);
    url.searchParams.set('path',path);
    url.searchParams.set('token',data.token);
    link=url.href;
    copy.disabled=false;
    status.textContent='Link chỉ dùng cho một tệp và có hiệu lực tối đa 2 giờ.';
  }).catch(()=>{
    if (dialog.open) status.textContent='Chưa tạo được link nhận. Đóng rồi mở lại để thử.';
  });
}
async function openPropertyMedia(index) {
  if (!user || busy) return;
  const p = db.properties[index];
  if (!p || !/^[a-zA-Z0-9_-]+$/.test(p.id)) return;
  const account = user.id;
  const root = account + '/' + p.id;
  const dlg = $('dlg');
  dlg.classList.add('album-dialog');
  dlg.addEventListener('close',()=>{
    dlg.classList.remove('album-dialog');
    refreshInventoryMediaReminders();
  },{once:true});
  dlg.innerHTML = '<h2>Ảnh &amp; video bất động sản</h2><fieldset class="album-upload"><legend>Tải ảnh / video lên</legend><div class="album-upload-fields"><label><span id="media-file-label">Chọn ảnh hoặc video</span><input id="media-files" type="file" accept="image/*,video/*" multiple></label><label>Nhóm tài liệu<select id="media-kind"><option value="marketing">Ảnh / video quảng cáo</option><option value="private">Giấy tờ nội bộ</option></select></label></div><button class="primary" id="media-upload">Tải lên</button> <button type="button" id="media-phone">Nhận tệp từ Zalo / Facebook</button></fieldset><div class="toolbar"><button id="media-dedup">Dọn ảnh/video trùng</button><button id="media-close">Đóng</button></div><p id="media-status" role="status"></p><div id="media-list"></div>';
  const status = $('media-status'), list = $('media-list'), kind = $('media-kind'), files = $('media-files'), upload = $('media-upload'), close = $('media-close');
  const storage = client.storage.from(mediaBucket);
  const savedCover = storedPropertyCover(account,p.id);
  const updateCoverButtons = () => {
    for (const button of list.querySelectorAll('[data-album-cover]')) {
      button.disabled = button.dataset.albumCover === savedCover.current();
      button.textContent = button.disabled ? '✓ Ảnh đại diện' : 'Chọn đại diện';
    }
  };
  const coverSelection = {
    current: savedCover.current,
    async choose(name) {
      if (working) throw Error('Album đang xử lý tệp. Vui lòng thử lại.');
      lock(true);
      try {
        return await savedCover.choose(name);
      } finally {
        lock(false);
        updateCoverButtons();
      }
    },
  };
  let working = false;
  const dedup = $('media-dedup');
  $('media-phone').onclick=()=>{
    if (!working) openPhoneFileReceiver(p,kind.value,()=>refresh().catch(()=>{status.textContent='Chưa làm mới được danh sách tệp.';}));
  };
  const lock = v => {working=v; dedup.disabled=v; upload.disabled=v; close.disabled=v; kind.disabled=v; files.disabled=v;};
  const cancel = e => {if(working)e.preventDefault();};
  dlg.addEventListener('cancel',cancel);
  dlg.addEventListener('close',()=>dlg.removeEventListener('cancel',cancel),{once:true});
  close.onclick=()=>dlg.close();
  kind.onchange=()=>{
    files.value='';
    const internal=kind.value==='private';
    files.accept=internal?internalDocumentAccept:marketingMediaAccept;
    $('media-file-label').textContent=internal?'Chọn tài liệu':'Chọn ảnh hoặc video';
  };
  async function refresh() {
    list.replaceChildren();
    for(const group of ['marketing','private']) {
      const heading=document.createElement('h3');heading.textContent=group==='marketing'?'Ảnh / video quảng cáo':'Giấy tờ nội bộ';list.append(heading);const grid=document.createElement('div');grid.className='album-grid';list.append(grid);let count=0;
      let offset=0;
      while(true){
        const {data,error}=await storage.list(root+'/'+group,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
        if(error)throw error;
        for(const f of data||[]){
          if(!f.id)continue;
          const path=root+'/'+group+'/'+f.name;
          const row=document.createElement('div');
          row.className='album-card';
          count++;
          const preview=propertyStoredPreviewKind(f);
          const name=document.createElement('span');
          name.className='album-name';name.textContent=propertyDownloadName(f);
          if (f.name.endsWith(phoneFileSuffix)) readPhoneFileName(storage,path,f).then(label=>name.textContent=label);
          const view=document.createElement('button');
          view.type='button';view.textContent='Mở tệp';view.onclick=()=>openStoredPropertyFile(storage,path,f,group==='marketing'?coverSelection:undefined);
          if(preview==='image'||(group==='marketing'&&preview==='video')){
            const visual=document.createElement(preview==='image'?'img':'video');
            visual.className='album-image';
            if(preview==='image'){
              visual.alt=name.textContent;visual.loading='lazy';
              const cover=document.createElement('button');
              cover.type='button';cover.className='album-image-open';cover.setAttribute('aria-label','Mở ảnh '+name.textContent);
              cover.onclick=view.onclick;cover.append(visual);row.append(cover);
            }else{
              visual.controls=true;visual.preload='none';visual.playsInline=true;row.append(visual);
            }
            storage.createSignedUrl(path,600).then(({data})=>{if(visual.isConnected&&data?.signedUrl)visual.src=data.signedUrl;}).catch(()=>{});
          }
          row.append(name);
          const actions=document.createElement('div');
          actions.className='album-actions';actions.append(view);row.append(actions);
          if(group==='marketing'&&preview==='image'){
            const cover=document.createElement('button');
            cover.type='button';cover.dataset.albumCover=f.name;
            cover.onclick=async()=>{
              try {status.textContent=await coverSelection.choose(f.name);}
              catch(error){status.textContent=error.message;}
            };
            actions.append(cover);
          }
          const del=document.createElement('button');del.textContent='Xóa';del.onclick=async()=>{
            if(working||!confirm('Xóa tệp này khỏi kho trực tuyến?'))return;
            lock(true);try{const {error}=await storage.remove([path]);if(error)throw error;const property=db.properties.find(item=>item.id===p.id);if(group==='marketing'&&property?.coverImage===f.name){delete property.coverImage;await save()}await refresh();status.textContent='Đã xóa tệp.';}catch(e){status.textContent=e.message;}finally{lock(false);}
          };actions.append(del);grid.append(row);
        }
        if(!data||data.length<100)break;offset+=100;
      }
      if(!count){const empty=document.createElement('p');empty.className='muted';empty.textContent='Chưa có tệp trong album này.';grid.append(empty)}
    }
    updateCoverButtons();
  }
  dedup.onclick = async () => {
    if (working || busy) return;
    lock(true);
    status.textContent = 'Đang kiểm tra ảnh/video quảng cáo…';
    const folder = root + '/marketing';
    try {
      const duplicates = await findAlbumDuplicates(storage, folder, (n, total) => {
        status.textContent = 'Đang đối chiếu ' + n + '/' + total + ' tệp…';
      });
      if (!duplicates.length) {
        status.textContent = 'Không tìm thấy ảnh/video trùng nội dung.';
        return;
      }
      const count = duplicates.length;
      if (!confirm('Tìm thấy ' + count + ' bản trùng trong album quảng cáo. Xóa các bản cũ và giữ bản mới nhất của mỗi tệp?')) {
        status.textContent = 'Đã hủy. Album chưa thay đổi.';
        return;
      }
      if (busy || user?.id !== account) throw Error('Phiên làm việc đã thay đổi. Mở lại album để thử lại.');
      const property = db.properties.find(item => item.id === p.id);
      if (!property) throw Error('Không tìm thấy BĐS.');
      const cover = duplicates.find(entry => entry.file.name === property.coverImage);
      if (cover) {
        property.coverImage = cover.kept.name;
        if (!await save()) throw Error('Chưa chuyển được ảnh đại diện. Chưa xóa tệp.');
        p.coverImage = property.coverImage;
      }
      let removed = 0;
      try {
        for (let i = 0; i < duplicates.length; i += 100) {
          const paths = duplicates.slice(i, i + 100).map(entry => folder + '/' + entry.file.name);
          const {data, error} = await storage.remove(paths);
          if (error) throw error;
          removed += data?.length ?? 0;
        }
      } finally {
        await refresh();
      }
      status.textContent = removed === count ? 'Đã xóa ' + removed + ' bản trùng và giữ bản mới nhất.'
        : 'Đã xác nhận xóa ' + removed + '/' + count + ' bản trùng. Có thể quét lại album.';
    } catch (error) {
      status.textContent = 'Chưa dọn xong album: ' + error.message;
    } finally {
      lock(false);
    }
  };
  upload.onclick = async () => {
    if (working || !files.files.length) return;
    lock(true);
    let added = 0, skipped = 0;
    const errors = [];
    const folder = root + '/' + kind.value;
    let uploadMarketing;
    try {
      for (const file of Array.from(files.files)) {
        const mime=propertyUploadMime(file,kind.value);
        if (!mime || file.size > propertyMediaLimit) {
          errors.push(file.name + ': định dạng không hỗ trợ hoặc quá 50 MB');
          continue;
        }
        status.textContent = 'Đang kiểm tra và tải ' + file.name + '…';
        try {
          if (kind.value === 'marketing') {
            uploadMarketing ||= await prepareAlbumUpload(storage, folder);
            if (await uploadMarketing(file)) added++;
            else skipped++;
          } else {
            const name = crypto.randomUUID() + '__' + file.name.normalize('NFD').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
            const {error} = await storage.upload(folder + '/' + name, file, {contentType: mime, upsert: false});
            if (error) throw error;
            added++;
          }
        } catch (error) {
          errors.push(file.name + ': ' + error.message);
        }
      }
      files.value = '';
      await refresh();
    } catch (error) {
      errors.push(error.message);
    } finally {
      status.textContent = 'Đã tải ' + added + ' tệp. ' +
        (skipped ? 'Bỏ qua ' + skipped + ' tệp trùng nội dung. ' : '') + errors.join(' | ');
      lock(false);
    }
  };
  dlg.showModal();lock(true);try{await refresh();}catch(e){status.textContent='Chưa truy cập được kho ảnh: '+e.message;}finally{lock(false);}
}

async function sharePropertyAt(index,{quickPost=false}={}){

 if(!user||busy)return;
 const p=db.properties[index];if(!p)return;
 const dlg=$('dlg'),account=user.id;
 const groups=quickPost?[]:propertyDescriptionSections(p,true);
 const available=groups.flatMap(([, fields])=>fields);
 const choices=groups.map(([group, fields])=>'<section class="share-form-group"><h3>'+esc(group)+'</h3><div class="customer-grid">'+
  fields.map(({key,label,value})=>'<label class="export-choice" data-share-option="'+key+'"><input type="checkbox" data-share-field="'+key+'"'+
    (value?'':' disabled')+'><span>'+esc(label)+
    (!publicShareField(key)?'<small class="muted"> · '+(key==='listingContent'?'Nội dung đã lưu':'Nội bộ')+'</small>':'')+
    (!value?'<small class="muted"> · Chưa nhập</small>':'')+'</span></label>').join('')+'</div></section>').join('');
 const fieldPicker='<fieldset><legend>Chọn thông tin từ hồ sơ</legend><div class="toolbar">'+
  '<button type="button" id="share-fields-all">Chọn tất cả trường đã nhập</button><button type="button" id="share-fields-none">Bỏ chọn</button></div>'+
  '<div class="share-field-list">'+choices+'</div><p id="share-internal-status" class="muted" role="status" hidden></p></fieldset>';
 const localPicker='<label>Chọn tệp từ thiết bị<input id="share-local" type="file" accept="image/*,video/*" multiple></label><div id="share-local-list"></div>';
 dlg.innerHTML='<div class="quick-property-share"><h2>'+(quickPost?'Đăng nhanh':'Chia sẻ')+'</h2>'+
  (quickPost?'<p class="muted">Đăng kèm ảnh/video trên Zalo hoặc Facebook: bấm Sao chép bài, chia sẻ ảnh/video rồi dán bài vào phần nội dung.</p>':fieldPicker)+
  '<label>'+(quickPost?'Bài mô tả đã lưu':'Xem trước nội dung')+
  '<textarea id="share-description" rows="6" placeholder="'+(quickPost?'Hồ sơ chưa có bài mô tả. Bạn có thể nhập nội dung cho lần đăng này.':'Chọn thông tin để xem trước')+'"></textarea></label>'+
  '<details class="share-attachments"'+(quickPost?' open':'')+'><summary>'+(quickPost?'Chọn ảnh/video trong kho':'Kèm ảnh / video')+'</summary>'+
  (quickPost?'':localPicker)+'<div id="share-photo" class="share-media-grid"></div></details>'+
  '<p id="share-status" role="status" class="muted"></p>'+
  '<div class="toolbar quick-share-actions"><button class="primary" type="button" id="share-send" disabled>'+(quickPost?'Mở bảng chia sẻ':'Gởi nhanh')+'</button>'+
  (quickPost?'<button type="button" id="share-copy">Sao chép bài</button>':'')+
  '<button type="button" id="share-close">Về thông tin BĐS</button></div></div>';
 const photo=$('share-photo'),send=$('share-send'),status=$('share-status'),desc=$('share-description');
 const options=Array.from(dlg.querySelectorAll('[data-share-option]'));
 const checks=new Map(options.map(row=>[row.dataset.shareOption,row.querySelector('input')]));
 const publicDefaults=new Set(available.filter(({key,value})=>value&&publicShareField(key)).map(({key})=>key));
 const getFields=()=>available.filter(({key})=>checks.get(key).checked);
 const savedArticle=available.find(({key})=>key==='listingContent')?.value;
 const generatedArticle=savedArticle&&savedArticle===buildPropertySocialDraft(p);
 const postText=fields=>{
  const included=new Set(fields.map(({key})=>key));
  const repeatsTemplate=generatedArticle&&publicDefaults.size>0&&[...publicDefaults].every(key=>included.has(key));
  return buildPropertyListingPost(repeatsTemplate?fields.filter(({key})=>key!=='listingContent'):fields,p.status);
 };
 let entries=[],files=[],localFiles=[],generation=0,closed=false,preparing=false,mediaError='';
 const content=()=>desc.value.trim();
 const copy=$('share-copy');
 const updateActions=()=>{
  send.disabled=preparing||!!mediaError||(!content()&&!files.length);
  if(copy){
   copy.disabled=!content();
   send.textContent=files.length?'Chia sẻ ảnh/video':'Chia sẻ bài';
  }
 };
 const note=$('share-internal-status');
 const updateInternalNote=()=>{
  const count=getFields().filter(({key})=>!publicShareField(key)&&key!=='listingContent').length;
  note.hidden=!count;
  note.textContent=count?'Đang kèm '+count+' trường nội bộ.':'';
 };
 const refreshContent=()=>{
  desc.value=postText(getFields());
  updateInternalNote();
  updateActions();
 };
 for(const check of checks.values())check.onchange=refreshContent;
 const chooseFields=on=>{
  for(const check of checks.values())check.checked=on&&!check.disabled;
  refreshContent();
 };
 desc.oninput=updateActions;
 if(quickPost){
  desc.value=String(p.listingContent??p.summary??'');
  copy.onclick=async()=>{
   try{
    await navigator.clipboard.writeText(content());
    if(active())status.textContent='Đã sao chép bài. Bạn có thể dán vào Zalo hoặc Facebook.';
   }catch{
    if(!active())return;
    desc.focus();
    desc.select();
    status.textContent='Nội dung đã được chọn. Chạm giữ rồi bấm Sao chép.';
   }
  };
  updateActions();
 }else{
  $('share-fields-none').onclick=()=>chooseFields(false);
  $('share-fields-all').onclick=()=>chooseFields(true);
  refreshContent();
 }

 const storage=client.storage.from(mediaBucket),root=account+'/'+p.id+'/marketing';
 const active=()=>!closed&&photo.isConnected&&user?.id===account;
 $('share-close').onclick=()=>{
  switchPropertyDialog(dlg,()=>viewPropertyDescription(db.properties.findIndex(item=>item.id===p.id)));
 };
 dlg.addEventListener('close',()=>{closed=true;generation++;},{once:true});

 async function prepare(){
  const current=++generation, selected=entries.filter(entry=>entry.check.checked);
  preparing=true;mediaError='';files=[];updateActions();
  try{
   if(selected.length+localFiles.length>30)throw Error('Chọn tối đa 30 tệp mỗi lượt.');
   let total=localFiles.reduce((sum,file)=>sum+file.size,0);
   if(total>80*1024*1024)throw Error('Tổng dung lượng vượt 80 MB.');
   const result=[];
   if(selected.length)status.textContent='Đang chuẩn bị tệp…';
   for(const entry of selected){
    if(!active()||current!==generation)return;
    const path=root+'/'+entry.file.name;
    const [{data,error},name]=await Promise.all([storage.download(path),readPhoneFileName(storage,path,entry.file)]);
    if(error)throw error;
    total+=data.size;
    if(total>80*1024*1024)throw Error('Tổng dung lượng vượt 80 MB.');
    result.push(new File([data],name,{type:/^(image|video)\//.test(data.type)?data.type:entry.mime}));
   }
   if(!active()||current!==generation)return;
   files=[...result,...localFiles];
   status.textContent=files.length?'Đã chọn '+files.length+' tệp.':'';
  }catch(error){
   if(!active()||current!==generation)return;
   mediaError=error.message;
   status.textContent=mediaError+' Bỏ chọn hoặc thay tệp để gởi tiếp.';
  }finally{
   if(active()&&current===generation){preparing=false;updateActions();}
  }
 }

 function showLocal(){
  const list=$('share-local-list');
  list.replaceChildren();
  localFiles.forEach((file,i)=>{
   const row=document.createElement('div');
   row.className='toolbar';
   const name=document.createElement('span');
   name.textContent=file.name;
   const remove=document.createElement('button');
   remove.type='button';
   remove.textContent='Bỏ tệp';
   remove.onclick=()=>{localFiles.splice(i,1);showLocal();prepare();};
   row.append(name,remove);
   list.append(row);
  });
 }
 const localInput=$('share-local');
 if(localInput)localInput.onchange=e=>{
  localFiles.push(...Array.from(e.target.files).filter(f=>/^(image|video)\//.test(f.type)));
  e.target.value='';
  showLocal();prepare();
 };
 send.onclick=async()=>{
  if(preparing||mediaError||!active())return;
  const text=content();
  const payload={};
  if(text&&(!quickPost||!files.length))payload.text=text;
  if(files.length)payload.files=files;
  if(!Object.keys(payload).length)return;
  if(!navigator.share){
   if(text){desc.focus();desc.select();}
   status.textContent=files.length?'Trình duyệt này không mở được bảng chia sẻ tệp.':'Trình duyệt này không mở được bảng chia sẻ. Bạn có thể chép phần văn bản đang được chọn.';
   return;
  }
  if(files.length&&!navigator.canShare?.(payload)){
   status.textContent='Thiết bị không hỗ trợ chia sẻ các tệp đã chọn. Bỏ tệp hoặc chọn tệp khác.';
   return;
  }
  try{
   await navigator.share(payload);
   if(active()){
    status.textContent=quickPost&&files.length&&text
     ?'Ảnh/video đã chuyển sang bảng chia sẻ. Dán phần chữ vào ô nội dung nếu đã sao chép bài.'
     :'Đã chuyển sang bảng chia sẻ của thiết bị.';
   }
  }catch(error){
   if(active()&&error.name!=='AbortError')status.textContent='Chưa chia sẻ được nội dung. Thử lại.';
  }
 };

 dlg.showModal();
 photo.textContent='Đang tải ảnh / video…';
 try {
  if(!/^[a-zA-Z0-9_-]+$/.test(p.id))throw Error('Mã nội bộ không hợp lệ');
  for(let offset=0;active();offset+=100){
   const {data,error}=await storage.list(root,{limit:100,offset,sortBy:{column:'created_at',order:'asc'}});
   if(error)throw error;
   if(!active())return;
   for(const f of data||[]){
    if(!f.id)continue;
    const mediaType=f.metadata?.mimetype||(/\.(jpg|jpeg|png|webp|gif|avif|heic)$/i.test(f.name)?'image/jpeg':
      /\.webm$/i.test(f.name)?'video/webm':/\.mov$/i.test(f.name)?'video/quicktime':/\.mp4$/i.test(f.name)?'video/mp4':'');
    if(!/^(image|video)\//.test(mediaType))continue;
    const label=document.createElement('label');
    const check=document.createElement('input');
    check.type='checkbox';
    label.append(check);
    if(mediaType.startsWith('video/')){
     const title=document.createTextNode('Video · '+propertyDownloadName(f));
     label.append(title);
     if(f.name.endsWith(phoneFileSuffix)) readPhoneFileName(storage,root+'/'+f.name,f).then(name=>title.textContent='Video · '+name);
    }else{
     const img=document.createElement('img');
     img.alt='Ảnh BĐS';img.loading='lazy';img.style.cssText='width:100%;height:90px;object-fit:cover;border-radius:8px';
     label.prepend(img);
     label.append(document.createTextNode(f.name===p.coverImage?'Ảnh đại diện':'Chọn ảnh'));
     const signed=await storage.createSignedUrl(root+'/'+f.name,600);
     if(!active())return;
     if(signed.data?.signedUrl)img.src=signed.data.signedUrl;
    }
    if(!entries.length)photo.replaceChildren();
    photo.append(label);
    entries.push({file:f,mime:mediaType,check});
    check.onchange=prepare;
   }
   if(!data||data.length<100)break;
  }
  if(active()&&!entries.length)photo.textContent='Album chưa có ảnh hoặc video quảng cáo.';
 }catch(e){
  if(active()){
   if(!entries.length)photo.textContent='Chưa tải được ảnh / video.';
   status.textContent='Không tải được album: '+e.message;
   updateActions();
  }
 }
}

const listingPhotoName = /^[^/\\\u0000-\u001f]+\.(?:jpe?g|png|webp|gif)$/i;

async function previewPropertyAlbum(p, canLeave = () => true, readOnly = false, coverSelection){
 const box=$('property-album-preview');if(!box)return;
 box.replaceChildren();
 if(!p){box.textContent='Chọn ảnh hoặc video để tải lên trước khi lưu BĐS.';return}
 const account=user.id,storage=client.storage.from(mediaBucket),root=account+'/'+p.id+'/marketing';
 coverSelection ??= storedPropertyCover(account,p.id);
 if(!readOnly){
 const open=document.createElement('button');open.type='button';open.textContent='Mở thư mục ảnh / video';open.style.gridColumn='1/-1';open.onclick=()=>{if(!canLeave()||!confirm('Mở thư mục ảnh? Các chỉnh sửa chưa lưu trong form sẽ không được giữ.'))return;switchPropertyDialog($('dlg'),()=>openPropertyMedia(db.properties.findIndex(x=>x.id===p.id)))};box.append(open);
 }
 const status=document.createElement('span');status.style.gridColumn='1/-1';status.textContent='Đang tải album...';box.append(status);
 try{let offset=0,count=0;while(box.isConnected&&user?.id===account){const {data,error}=await storage.list(root,{limit:100,offset,sortBy:{column:'created_at',order:'asc'}});if(error)throw error;if(!box.isConnected||user?.id!==account)return;for(const f of data||[]){if(!f.id)continue;count++;const item=document.createElement('div');item.style.cssText='min-width:0;overflow:hidden';const name=document.createElement('small');name.textContent=propertyDownloadName(f);name.style.overflowWrap='anywhere';if(f.name.endsWith(phoneFileSuffix)) readPhoneFileName(storage,root+'/'+f.name,f).then(label=>name.textContent=label);if(/^image\//.test(f.metadata?.mimetype||'')||/\.(jpg|jpeg|png|webp|gif|avif|heic)$/i.test(f.name)){const img=document.createElement('img');img.alt='Ảnh BĐS';img.loading='lazy';
  img.style.cssText='width:100%;height:85px;object-fit:cover;border-radius:8px';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='album-image-open';
  trigger.setAttribute('aria-label','Mở ảnh '+name.textContent);
  trigger.onclick=()=>openStoredPropertyFile(storage,root+'/'+f.name,f,coverSelection);
  trigger.append(img);item.append(trigger);
  const signed=await storage.createSignedUrl(root+'/'+f.name,600);
  if(box.isConnected&&user?.id===account&&signed.data?.signedUrl)img.src=signed.data.signedUrl;}else if(propertyStoredPreviewKind(f)==='video'){
  const video=document.createElement('button');video.type='button';video.textContent='▶ Xem video';
  video.onclick=()=>openStoredPropertyFile(storage,root+'/'+f.name,f);item.append(video);
 }else{const v=document.createElement('div');v.textContent='Tệp';item.append(v)}item.append(name);box.append(item)}if(!data||data.length<100)break;offset+=100}status.textContent=count?count+' tệp trong album thực tế':'Chưa có ảnh / video trong thư mục.'}catch(e){status.textContent='Không đọc được thư mục: '+e.message}
}
