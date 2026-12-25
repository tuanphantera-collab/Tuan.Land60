const propertyStatusField = ['status', 'Giao dịch', ['Đang bán', 'Đã cọc', 'Đã bán', 'Ngừng bán']];

const propertyStructures = ['Nhà cấp 4', 'Nhà gác lửng', 'Biệt thự', 'Nhà vườn', 'Nhà 1 trệt 1 lầu', 'Nhà 1 trệt 2 lầu', 'Nhà 1 trệt 3 lầu'];
const propertyYesNo = ['', 'Có', 'Không'];

const propertyLandUses = ['', 'Đất ở', 'Nông nghiệp', 'Đất ở + Nông nghiệp'];
const propertyRoadAccess = ['', 'Xe hơi né nhau', 'Xe hơi né xe máy', 'Ba gác', 'Xe máy'];
const propertyLocationFields = [['province', 'Tỉnh / thành phố'], ['ward', 'Xã / phường']];
const propertyRoomFields = [['bedrooms', 'Phòng ngủ'], ['bathrooms', 'WC']];
const propertyLayoutChoices = [
  ['hasCarYard', 'Sân xe hơi'], ['hasMotorbikeYard', 'Sân xe máy'],
  ['hasLivingRoom', 'Phòng khách'], ['hasRoofTerrace', 'Sân thượng'],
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
  ]],
  ['Pháp lý', [
    ['legal', 'Pháp lý', legalTypes], ['constructionCompletion', 'Hoàn công nhà', propertyYesNo], ['landUse', 'Mục đích sử dụng', propertyLandUses],
  ]],
  ['Nhà ở', [
    ['structure', 'Kết cấu'], ['condition', 'Tình trạng nhà', ['', 'Nhà mới', 'Đang hoàn thiện', 'Nhà đã qua sử dụng']],
    ['floorArea', 'Diện tích sàn (m²)', 'number'],
    ['layoutFeatures', 'Công năng'], ['furnishing', 'Nội thất', ['', 'Đầy đủ', 'Cơ bản', 'Không']],
    ['direction', 'Hướng nhà / đất', ['', 'Đông', 'Tây', 'Nam', 'Bắc', 'Đông Bắc', 'Đông Nam', 'Tây Bắc', 'Tây Nam']],
  ]],
  ['Đường', [
    ['roadAccess', 'Đường trước nhà', propertyRoadAccess],
    ['roadWidth', 'Chiều rộng đường (m)', 'number'],
    ['roadConnection', 'Loại đường', ['', 'Thông', 'Cụt']],
  ]],
  ['Người gửi và liên hệ nội bộ', [
    ['senderRole', 'Vai trò người gửi', ['', 'Chủ', 'Môi giới']],
    ['owner', 'Họ tên người gửi'], ['contact', 'Liên hệ (SĐT / Email / Zalo / Facebook)'],
  ]],
  ['Giá bán', [
    ['priceVnd', 'Giá bán (VNĐ)', 'number'],
    ['negotiable', 'Thương lượng', propertyYesNo], ['bankSupport', 'Hỗ trợ vay ngân hàng', propertyYesNo],
  ]],
  ['Chi tiết dùng để đăng tin', [
    ['publicLocation', 'Mô tả vị trí', 'textarea'], ['publicAmenities', 'Tiện ích và kết nối giao thông', 'textarea'],
    ['sellingPoints', 'Điểm đặc biệt cần lưu ý', 'textarea'],
  ]],
  ['Bài viết mô tả', [
    ['listingContent', 'Bài viết mô tả', 'textarea'],
  ]],
];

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
  const code = esc(value || 'Chưa đặt mã');
  return duplicates.has(propertyCodeKey(value))
    ? '<span class="duplicate-property-code"><b>' + code + '</b><small>Trùng mã</small></span>'
    : '<b>' + code + '</b>';
}

const inventoryUpdateFields = [
  ['mapSheet', 'Số tờ'], ['parcel', 'Số thửa'],
  ['landArea', 'Diện tích đất'], ['width', 'Ngang'], ['legal', 'Pháp lý'],
  ['floorArea', 'Diện tích sàn'], ['bedrooms', 'Phòng ngủ'],
  ['bathrooms', 'Phòng vệ sinh'], ['street', 'Tên đường'], ['owner', 'Người gửi'],
  ['priceVnd', 'Giá bán'], ['listingContent', 'Bài viết mô tả'],
];

function inventoryMissingFields(property, type = propertyType(property.type)) {
  const values = {
    ...property,
    priceVnd: propertyPriceVnd(property),
    listingContent: property.listingContent ?? property.summary,
  };
  const missing = inventoryUpdateFields.filter(([key]) => !String(values[key] ?? '').trim())
    .map(([, label]) => label);
  if (!type) missing.unshift('Loại bất động sản');
  return missing;
}

let inventoryUpdatesOpen = false;

function inventoryOverview(properties) {
  const counts = new Map([['Nhà', 0], ['Đất', 0], ['Kho xưởng', 0], ['Chung cư', 0], ['Chưa phân loại', 0]]);
  const updates = [];
  for (const property of properties) {
    const type = propertyType(property.type);
    const group = type || 'Chưa phân loại';
    counts.set(group, counts.get(group) + 1);
    const missing = inventoryMissingFields(property, type);
    if (missing.length) updates.push({property, missing});
  }
  const cards = [['Tổng số BĐS', properties.length], ...counts].map(([label, value]) =>
    '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('');
  const items = updates.map(({property, missing}) => `
    <li>
      <div><strong>${esc(property.propertyCode || property.name || 'BĐS chưa đặt mã')}</strong>
      <p>${missing.join(', ')}</p></div>
      <button type="button" data-property-id="${esc(property.id)}" onclick="editProp(this.dataset.propertyId)">Bổ sung</button>
    </li>`).join('');
  return `<dl class="inventory-stats" aria-label="Thống kê BĐS">${cards}</dl>
    <details class="inventory-updates" ${inventoryUpdatesOpen ? 'open' : ''} ontoggle="inventoryUpdatesOpen=this.open">
      <summary>Nhắc cập nhật thông tin <span class="inventory-update-count">${updates.length} BĐS</span></summary>
      ${items ? '<ul>' + items + '</ul>' : '<p class="muted">' + (properties.length ? 'Đã điền đủ các mục cần theo dõi.' : 'Chưa có BĐS trong kho.') + '</p>'}
    </details>`;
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
  values.layoutOptions = propertyLayoutChoices.filter(([name]) => values[name] === 'on').map(([name]) => name);
  for (const [name] of propertyLayoutChoices) delete values[name];
  values.priceVnd = String(values.priceVnd ?? '').replace(/\./g, '');
  return values;
}

function propertyField(property, [key, label, kind]) {
  const value = property[key] ?? '';
  if (key === 'propertyCode') {
    return `<div><label>${label}<input name="propertyCode" value="${esc(value)}" aria-describedby="property-code-warning" placeholder="Nhập mã BĐS của bạn" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><small id="property-code-warning" class="property-code-warning" role="status"></small></div>`;
  }
  if (key === 'neighborhood') {
    return `<div class="property-neighborhood"><label>${label}<input name="neighborhood" value="${esc(value)}" placeholder="Gõ hoặc chọn tên khu dân cư" autocomplete="off"></label><div class="property-neighborhood-suggestions" aria-label="KDC đã lưu" hidden></div></div>`;
  }
  if (key === 'structure') {
    return `<label>${label}<input name="structure" list="property-structures" value="${esc(value)}" autocomplete="off"></label><datalist id="property-structures">${propertyStructures.map(option => '<option value="' + esc(option) + '"></option>').join('')}</datalist>`;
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
    const contact = title === 'Người gửi và liên hệ nội bộ' ? ownerContactActions() : '';
    const draftActions = title === 'Bài viết mô tả' ? '<div class="property-writing-actions"><button type="button" id="property-write-gpt">Viết bằng ChatGPT</button><p id="property-write-status" role="status"></p></div>' : '';
    const section = `<fieldset class="property-fields"><legend>${title}</legend>${address}${fields.map(spec => propertyField(values, spec)).join('')}${contact}${draftActions}</fieldset>`;
    return title === 'Chi tiết dùng để đăng tin' ? '<details><summary>Mô tả vị trí, tiện ích và điểm cần lưu ý</summary>' + section + '</details>' : section;
  }).join('');
  const editorId = property?.id || uid();
  let media;
  modal('Thông tin bất động sản', `<div class="property-editor-body">` + review + groups + `
    <fieldset>
      <legend>Ảnh/Video</legend>
      <div id="property-album-preview" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:8px"></div>
      <label>Thêm ảnh hoặc video<input id="inline-media" type="file" accept="image/*,video/*" multiple></label>
      <p class="muted">Tối đa 50 MB/tệp.</p>
      <p id="inline-media-status" role="status"></p>
      <ul id="inline-media-uploaded" hidden></ul>
      <div class="toolbar">
        <button type="button" id="inline-media-retry" hidden>Thử tải lại</button>
        <button type="button" id="inline-media-skip" hidden>Bỏ tệp tải lỗi</button>
      </div>
    </fieldset>
    <fieldset><legend>Trạng thái</legend>${propertyField(values, propertyStatusField)}</fieldset>
    </div>`, values => {
    if (busy || !user || !media.canSave()) return false;
    const stored = db.properties.find(item => item.id === editorId);
    if (property && !stored) {alert('Không tìm thấy BĐS để lưu.'); return false;}
    propertyEditorData(values);
    if (!values.landUse && stored?.landUse && !propertyLandUseChoice(stored.landUse)) delete values.landUse;
    if (!values.roadAccess && stored?.roadAccess && !propertyRoadAccess.includes(stored.roadAccess)) delete values.roadAccess;
    if (!values.roadConnection && stored?.roadConnection && !['Thông', 'Cụt'].includes(String(stored.roadConnection).replace(/^Đường /i, ''))) delete values.roadConnection;
    const priceVnd = validVnd(values.priceVnd);
    if (String(values.priceVnd??'').trim() && priceVnd===null) {alert('Giá bán phải là số nguyên VNĐ.');return false;}
    if (!normalizeLocation(values)) return false;
    values.propertyCode = values.propertyCode.trim();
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
    Object.assign(values, {priceVnd, price: priceVnd===null?'':priceVnd/1e9});
    media.setSaving(true);
    if (stored) Object.assign(stored, values);
    else db.properties.push({
      ...(imported?.length != null ? {length: imported.length} : {}),
      ...(imported?.phone ? {phone: imported.phone} : {}),
      ...(imported?.floors != null ? {floors: imported.floors} : {}),
      ...values,
      id: editorId,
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
  const propertyCode = form.elements.namedItem('propertyCode');
  const showDuplicateWarning = setupPropertyCodeWarning(form, editorId);
  setupNeighborhoodSuggestions(form);
  setupPropertyChatGPT(form);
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
  media = setupInlinePropertyMedia(editorId);
  previewPropertyAlbum(property, media.canLeave);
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
  const extraFields = [['Mô tả vị trí', property.publicLocation], ['Tiện ích và kết nối giao thông', property.publicAmenities],
    ['Điểm đặc biệt cần lưu ý', property.sellingPoints]];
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
    price > 0 ? 'Giá bán: ' + formatVnd(price) + (property.negotiable === 'Có' ? ' (có thương lượng)' : property.negotiable === 'Không' ? ' (không thương lượng)' : '') : '',
    property.bankSupport === 'Có' ? 'Có hỗ trợ vay ngân hàng.' : property.bankSupport === 'Không' ? 'Không hỗ trợ vay ngân hàng.' : '',
  ].filter(Boolean);
  // Chỉ tạo khi có thông tin công khai ngoài tỉnh/thành mặc định.
  const hasDetails = facts.some(line => !line.startsWith('Vị trí:'));
  if (!hasDetails && ![property.publicLocation, property.neighborhood, property.street, property.ward].some(clean)) return '';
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
  const checkCode = () => showDuplicateWarning(propertyCode.value.trim());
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

  function hide() {
    list.replaceChildren();
    list.hidden = true;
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
      button.onclick = () => {
        input.value = name;
        input.focus();
        hide();
        onInput(name);
      };
      list.append(button);
      if (list.childElementCount === 6) break;
    }
    list.hidden = !list.childElementCount;
  }

  input.addEventListener('focus', show);
  input.addEventListener('input', () => {
    onInput(input.value);
    show();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      event.stopPropagation();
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
  return async file => {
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
    const {error} = await storage.upload(path, file, {contentType: file.type, upsert: false});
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

function setupInlinePropertyMedia(id) {
  const dlg = $('dlg');
  const saveButton = dlg.querySelector('form button.primary');
  const cancelButton = saveButton.parentElement.querySelector('button[type="button"]');
  const picked = $('inline-media');
  const status = $('inline-media-status');
  const list = $('inline-media-uploaded');
  const retry = $('inline-media-retry');
  const skip = $('inline-media-skip');
  const folder = user.id + '/' + id + '/marketing';
  const storage = client.storage.from(mediaBucket);
  const uploaded = [];
  const skipped = new Set();
  let failures = [];
  let uploading = false;
  let saving = false;
  let kept = false;

  function updateControls() {
    const locked = uploading || saving;
    picked.disabled = cancelButton.disabled = locked;
    saveButton.disabled = locked || failures.length > 0;
    retry.hidden = !failures.some(entry => entry.retryable);
    skip.hidden = failures.length === 0;
    retry.disabled = skip.disabled = locked;
  }

  function showResult() {
    const result = [];
    if (uploaded.length) result.push('Đã tải ' + uploaded.length + ' tệp.');
    if (skipped.size) result.push('Bỏ qua ' + skipped.size + ' tệp trùng nội dung.');
    if (failures.length) result.push(failures.map(entry => entry.file.name + ': ' + entry.reason).join(' | '));
    else if (result.length) result.push('Có thể bấm Lưu.');
    status.textContent = result.join(' ');
    updateControls();
  }

  async function uploadFiles(files, retainedFailures = []) {
    if (!files.length || uploading || saving) return;
    uploading = true;
    failures = [...retainedFailures];
    updateControls();
    let upload;
    for (const [index, file] of files.entries()) {
      status.textContent = 'Đang kiểm tra và tải ' + (index + 1) + '/' + files.length + ' tệp…';
      if (!supportedPropertyMedia.test(file.type) || file.size > propertyMediaLimit) {
        failures.push({file, retryable: false, reason: 'Định dạng không hỗ trợ hoặc quá 50 MB.'});
        continue;
      }
      try {
        upload ||= await prepareAlbumUpload(storage, folder);
        const path = await upload(file);
        if (!path) {
          skipped.add(file);
          continue;
        }
        uploaded.push(path);
        const item = document.createElement('li');
        item.textContent = file.name;
        list.append(item);
        list.hidden = false;
      } catch (error) {
        failures.push({file, retryable: true, reason: error.message || 'Tải lên thất bại.'});
      }
    }
    uploading = false;
    showResult();
  }

  picked.onchange = () => {
    const files = Array.from(picked.files);
    picked.value = '';
    if (files.length) return uploadFiles([...failures.map(entry => entry.file), ...files]);
  };
  retry.onclick = () => uploadFiles(failures.filter(entry => entry.retryable).map(entry => entry.file),
    failures.filter(entry => !entry.retryable));
  skip.onclick = () => {failures = []; showResult();};
  const cancel = event => {if (uploading || saving) event.preventDefault();};
  dlg.addEventListener('cancel', cancel);
  dlg.addEventListener('close', async () => {
    dlg.removeEventListener('cancel', cancel);
    if (kept || !uploaded.length) return;
    try {
      const {error} = await storage.remove(uploaded);
      if (error) throw error;
    } catch {
      alert('Chưa dọn được ảnh tải lên của phiên chỉnh sửa đã hủy.');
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
  form.addEventListener('sendercontactselected', () => {
    auto = null;
    manualContact = true;
    toggleSuggestions([]);
    status.textContent = '';
  });
}

function ownerContactActions() {
  const directPicker = typeof navigator.contacts?.select === 'function';
  const pickerAction = directPicker ? 'onclick="pickPhoneContact(this.form, \'owner\', \'contact\', true)"' : 'disabled';
  return '<div style="grid-column:1 / -1">'
    + '<div class="toolbar" data-sender-directory hidden aria-label="Gợi ý liên hệ"></div>'
    + '<p class="muted" data-sender-directory-status aria-live="polite"></p>'
    + '<div class="toolbar">'
    + '<button type="button" data-sender-call-open aria-controls="sender-call-preview" aria-expanded="false" onclick="showSenderCallPreview(this.form)">Gọi nhanh</button>'
    + '<button type="button" '+pickerAction+'>Chọn danh bạ điện thoại</button>'
    + '<label>Tệp danh bạ (.vcf)<input type="file" accept=".vcf,text/vcard,text/x-vcard" onchange="readOwnerContactFile(this)"></label></div>'
    + '<fieldset id="sender-call-preview" hidden><legend>Xác nhận số điện thoại</legend>'
    + '<p role="status">Số sẽ mở trong trình gọi: <strong id="sender-call-number"></strong></p>'
    + '<div class="toolbar"><button type="button" data-sender-call-cancel onclick="cancelSenderCall(this.form)">Hủy gọi</button>'
    + '<button type="button" onclick="callSenderPhone(this.form)">Mở trình gọi</button></div></fieldset>'
    + (directPicker ? '' : '<p class="muted">Bạn có thể mở bằng Chrome trên Android để chọn trực tiếp từ danh bạ.</p>')
    + '<details><summary>Dán liên hệ từ Zalo</summary><label>Tên và số điện thoại từ Zalo'
    + '<textarea rows="3" maxlength="500" data-zalo-contact placeholder="Dán tên và số điện thoại (nếu có), mỗi mục một dòng"></textarea></label>'
    + '<button type="button" onclick="applyZaloOwnerContact(this.form)">Điền vào hồ sơ</button></details>'
    + '<p><a href="iphone-contact.html" target="_blank" rel="noopener">Thiết lập Phím tắt iPhone</a></p>'
    + '<p class="muted" data-owner-contact-status role="status"></p></div>';
}

function contactPhone(value) {
  const phone = String(value ?? '').trim().replace(/^tel:/i, '').replace(/[\s.()-]/g, '');
  return /^\+?\d{3,15}$/.test(phone) ? phone : '';
}

function senderCallNumber(value) {
  for (const entry of String(value ?? '').split(/\s+\/\s+|[,;\r\n]+/)) {
    const candidate = entry.trim().replace(/^(?:sđt|sdt|số điện thoại|điện thoại|zalo)\s*[:：]?\s*/i, '');
    const zaloPhone = candidate.match(/^(?:https?:\/\/)?(?:www\.)?zalo\.me\/((?:0|\+84)\d{8,10})(?:[/?#].*)?$/i);
    const number = contactPhone(zaloPhone?.[1] || candidate);
    if (number) return number;
  }
  return '';
}

function showSenderCallPreview(form) {
  const number = senderCallNumber(form.elements.namedItem('contact')?.value);
  const status = form.querySelector('[data-owner-contact-status]');
  if (!number) {
    cancelSenderCall(form);
    status.textContent = 'Chưa có số điện thoại để gọi nhanh.';
    return;
  }
  status.textContent = '';
  form.querySelector('#sender-call-number').textContent = number;
  form.querySelector('#sender-call-preview').hidden = false;
  form.querySelector('[data-sender-call-open]').setAttribute('aria-expanded', 'true');
  form.querySelector('[data-sender-call-cancel]').focus();
}

function cancelSenderCall(form) {
  form.querySelector('#sender-call-preview').hidden = true;
  form.querySelector('#sender-call-number').textContent = '';
  const trigger = form.querySelector('[data-sender-call-open]');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.focus();
}

function callSenderPhone(form) {
  if (form.querySelector('#sender-call-preview').hidden) return;
  const displayed = form.querySelector('#sender-call-number').textContent;
  const number = senderCallNumber(form.elements.namedItem('contact')?.value);
  if (!number || number !== displayed) {
    showSenderCallPreview(form);
    return;
  }
  cancelSenderCall(form);
  location.href = 'tel:' + number;
}

function showOwnerContact(form, name, phone) {
  if (!form.isConnected || !form.closest('dialog')?.open) return;
  const status = form.querySelector('[data-owner-contact-status]');
  name = String(name ?? '').replace(/\s+/g, ' ').trim();
  phone = contactPhone(phone);
  if (!name && !phone) {
    status.textContent = 'Không tìm thấy tên hoặc số điện thoại trong thông tin đã chọn.';
    return;
  }
  form.elements.namedItem('owner').value = name;
  form.elements.namedItem('contact').value = phone;
  form.dispatchEvent(new Event('sendercontactselected'));
  status.textContent = name && phone ? 'Đã điền tên và số điện thoại.'
    : name ? 'Đã điền tên. Liên hệ này chưa có số điện thoại được chia sẻ.'
    : 'Đã điền số điện thoại. Bạn có thể bổ sung tên.';
}

async function pickPhoneContact(form, nameKey, phoneKey, ownerForm = false) {
  try {
    const [contact] = await navigator.contacts.select(['name', 'tel'], {multiple: false});
    if (!contact || !form.isConnected) return;
    if (ownerForm) {
      showOwnerContact(form, contact.name?.find(value => value.trim()), contact.tel?.find(contactPhone));
      return;
    }
    if (contact.name?.[0]) form.elements.namedItem(nameKey).value = contact.name[0];
    if (contact.tel?.[0]) form.elements.namedItem(phoneKey).value = contact.tel[0];
  } catch (error) {
    if (error.name === 'AbortError' || !form.isConnected) return;
    if (ownerForm) form.querySelector('[data-owner-contact-status]').textContent = 'Chưa mở được danh bạ điện thoại. Bạn có thể chọn tệp .vcf hoặc dán liên hệ từ Zalo.';
    else alert('Chưa mở được danh bạ. Bạn có thể nhập tên và số điện thoại.');
  }
}

function singleVCardContact(text) {
  const cards = [...text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').matchAll(/^BEGIN:VCARD[ \t]*\n([\s\S]*?)^END:VCARD[ \t]*$/gim)];
  if (cards.length !== 1) throw Error('Chọn tệp .vcf chứa đúng một liên hệ.');
  const fields = cards[0][1].split('\n');
  const values = key => fields.flatMap(line => {
    const separator = line.indexOf(':');
    if (separator < 0 || line.slice(0, separator).split(';')[0].split('.').pop().toUpperCase() !== key) return [];
    const value = line.slice(separator + 1);
    if (!/;ENCODING=QUOTED-PRINTABLE(?:;|$)/i.test(line.slice(0, separator))) return [value];
    const bytes = [];
    for (const segment of value.match(/=[0-9a-f]{2}|[^]/gi) || []) {
      if (segment.length === 3 && segment[0] === '=') bytes.push(parseInt(segment.slice(1), 16));
      else bytes.push(...new TextEncoder().encode(segment));
    }
    return [new TextDecoder().decode(Uint8Array.from(bytes))];
  });
  const unescape = value => value.replace(/\\([nN,;\\])/g, (_, escaped) => /n/i.test(escaped) ? ' ' : escaped);
  let name = values('FN')[0];
  if (!name) {
    const parts = [...(values('N')[0] || '').matchAll(/((?:\\.|[^;\\])*)(?:;|$)/g)].map(match => match[1]);
    const [family, given, middle, prefix, suffix] = parts;
    name = [prefix, given, middle, family, suffix].filter(Boolean).join(' ');
  }
  return {name: unescape(name), phone: values('TEL').map(value => contactPhone(unescape(value))).find(Boolean) || ''};
}

async function readOwnerContactFile(input) {
  const form = input.form;
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  const status = form.querySelector('[data-owner-contact-status]');
  try {
    if (file.size > 128 * 1024) throw Error('Tệp liên hệ quá lớn. Chọn một liên hệ rồi xuất riêng tệp .vcf.');
    const {name, phone} = singleVCardContact(await file.text());
    showOwnerContact(form, name, phone);
  } catch (error) {
    if (form.isConnected) status.textContent = error.message;
  }
}

function zaloContactFromText(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const nameLabel = /^(?:họ\s*(?:và\s*)?tên(?:\s*zalo)?|tên(?:\s*zalo)?|zalo\s*name)\s*[:：-]\s*/i;
  const phoneLabel = /^(?:sđt|sdt|số\s*(?:điện\s*thoại|đt)|điện\s*thoại|phone|tel)\s*[:：]?\s*/i;
  let name = '', phone = '';
  for (const line of lines) {
    if (nameLabel.test(line)) {
      name = line.replace(nameLabel, '').trim();
      continue;
    }
    const number = contactPhone(line.replace(phoneLabel, ''));
    if (number) {
      phone ||= number;
      continue;
    }
    if (phoneLabel.test(line)) continue;
    const link = line.match(/^(?:https?:\/\/)?(?:www\.)?zalo\.me\/((?:0|\+84)\d{8,10})(?:[/?#].*)?$/i);
    if (link) phone ||= contactPhone(link[1]);
    else if (!/^(?:https?:\/\/|zalo\.me\/|www\.)/i.test(line) && /[\p{L}]/u.test(line)) name ||= line;
  }
  return {name, phone};
}

function applyZaloOwnerContact(form) {
  const text = form.querySelector('[data-zalo-contact]').value;
  const {name, phone} = zaloContactFromText(text);
  showOwnerContact(form, name, phone);
}

function normalizeInventoryNeighborhood(value) {
  return lookupKey(value).replace(/\s+/g, ' ').replace(/\bkhu dan cu\b/g, 'kdc');
}

function normalizeInventoryStreet(value) {
  return lookupKey(value).replace(/\s+/g, ' ').replace(/^(?:truc )?duong\s+/, '');
}

function quickInventoryLocationMatch(property, neighborhood, street) {
  return normalizeInventoryNeighborhood(property.neighborhood).includes(normalizeInventoryNeighborhood(neighborhood))
    && normalizeInventoryStreet(property.street).includes(normalizeInventoryStreet(street));
}

function searchProperty(property, query) {
  const keys = ['id', 'propertyCode', 'name', 'address', 'neighborhood', 'street', 'mapSheet', 'parcel', 'summary', 'listingContent', 'contact', 'owner', 'phone', 'contactZalo', 'contactFacebook'];
  const text = lookupKey([...keys.map(key => property[key]), propertyLocation(property)].join(' '));
  return lookupKey(query).split(/\s+/).every(word => text.includes(word));
}

function propertyCard(property, index, duplicates, inDescription = false) {
  const price = formatVnd(propertyPriceVnd(property)) || 'Chưa có giá';
  const type = propertyType(property.type) || property.type || 'Chưa phân loại';
  const ward = savedLocation(property).ward || property.ward || '—';
  const thumb = '<button type="button" class="media-thumb" data-media-id="'+esc(property.id)+'" '+
    (inDescription ? 'id="description-cover"' : 'onclick="openPropertyMedia('+index+')"')+
    ' aria-label="'+(inDescription ? 'Tới ảnh và video' : 'Mở album BĐS')+'">Chưa có ảnh</button>';
  return '<div class="inventory-product-card"><div class="inventory-product-cover">'+thumb+
    inventoryCodeCell(property.propertyCode,duplicates)+'</div><div class="inventory-product-info"><strong class="inventory-product-price">'+esc(price)+'</strong>'+
    '<span>Loại SP <b>'+esc(type)+'</b></span><span>Xã/Phường <b>'+esc(ward)+'</b></span>'+
    (inDescription ? '' : '<div class="inventory-product-actions"><button type="button" onclick="viewPropertyDescription('+index+')">Mô tả chi tiết</button>'+
      '<button type="button" onclick="sharePropertyAt('+index+')">Gởi khách/Đăng tin</button></div>')+
    '</div></div>';
}

function inventoryProductRows() {
  const duplicates = duplicatePropertyCodeKeys(db.properties);
  const items = db.properties.map((p, index) => ({p, index})).filter(({p}) =>
    parcelMatch(p) && priceMatch(p) && quickInventoryLocationMatch(p, neighborhoodFilter, streetFilter) &&
    searchProperty(p,q) && (!filter || p.status === filter) &&
    (!typeFilter || (propertyType(p.type) || 'Chưa phân loại') === typeFilter));
  return '<div class="inventory-product-list">'+items.map(({p,index}) => propertyCard(p,index,duplicates)).join('')+'</div>';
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
  for (const key of ['publicLocation', 'publicAmenities', 'sellingPoints']) {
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
  const blocks = [
    ['Vị trí & thửa đất', [
      ['Khu vực', uniquePropertyText(['neighborhood','street','province'].map(key=>fields.get(key))).join(' · ')],
      ['Tờ / thửa', [fields.get('mapSheet')&&'Tờ '+fields.get('mapSheet'),fields.get('parcel')&&'Thửa '+fields.get('parcel')].filter(Boolean).join(' · ')],
      ['Diện tích', [
        fields.get('landArea')&&'Đất '+fields.get('landArea')+' m²',
        fields.get('width')&&'Ngang '+fields.get('width')+' m',
        fields.get('floorArea')&&'Sàn '+fields.get('floorArea')+' m²',
      ].filter(Boolean).join(' · ')],
    ]],
    ['Đặc điểm & đường', [
      ['Nhà', uniquePropertyText(['structure','condition','direction'].map(key=>fields.get(key))).join(' · ')],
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
      ['Thương lượng', fields.get('negotiable')],
      ['Hỗ trợ vay', fields.get('bankSupport')],
    ]],
  ];
  const more = [
    ['Vị trí', fields.get('publicLocation')], ['Tiện ích và kết nối', fields.get('publicAmenities')],
    ['Điểm cần lưu ý', fields.get('sellingPoints')],
  ];
  const contact = [
    ['Người gửi', uniquePropertyText([fields.get('owner'),fields.get('senderRole')]).join(' · ')],
    ['Liên hệ', fields.get('contact')],
  ];
  let article = fields.get('listingContent') || '';
  if (article === buildPropertySocialDraft(property)) article = '';
  return {blocks,more,contact,article};
}

function compactPropertyFactList(rows) {
  const filled = rows.filter(([, value]) => value);
  if (!filled.length) return '';
  return '<dl class="property-fact-list">'+filled.map(([label,value]) =>
    '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>';
}

function viewPropertyDescription(index) {
  if (!user || busy) return;
  const property = db.properties[index];
  if (!property) return;
  const dialog = $('dlg');
  const {blocks,more,contact,article} = compactPropertyFacts(property);
  const summary = blocks.map(([title,rows]) => {
    const list = compactPropertyFactList(rows);
    return list ? '<section><h3>'+esc(title)+'</h3>'+list+'</section>' : '';
  }).join('');
  const disclosure = (label, content) => content ? '<details><summary>'+esc(label)+'</summary>'+content+'</details>' : '';
  dialog.innerHTML = '<div class="property-detail compact-property-detail"><h2>Mô tả chi tiết</h2>'+
    propertyCard(property,index,duplicatePropertyCodeKeys(db.properties),true)+
    '<div class="property-fact-grid">'+summary+'</div>'+
    disclosure('Vị trí và tiện ích',compactPropertyFactList(more))+
    disclosure('Liên hệ nội bộ',compactPropertyFactList(contact))+
    disclosure('Bài viết mô tả',article?'<p class="property-description">'+esc(article)+'</p>':'')+
    '<details id="description-album"><summary>Ảnh / Video</summary><div id="property-album-preview" class="property-detail-media"></div></details>'+
    '<div class="toolbar property-detail-actions"><button type="button" id="desc-info">Sửa</button>'+
    '<button type="button" id="desc-close">Đóng</button><button type="button" id="desc-delete" class="delete-property">Xóa BĐS</button></div></div>';
  $('desc-close').onclick = () => dialog.close();
  $('desc-info').onclick = () => switchPropertyDialog(dialog, () => editProp(property.id));
  $('desc-delete').onclick = async () => {
    const current = db.properties.findIndex(item => item.id === property.id);
    if (current < 0) return;
    const button = $('desc-delete');
    button.disabled = true;
    try {
      if (await deletePropertyAt(current) && dialog.open) dialog.close();
    } finally {
      button.disabled = false;
    }
  };
  const album = $('description-album');
  album.ontoggle = () => {
    if (!album.open) return;
    album.ontoggle = null;
    previewPropertyAlbum(property, () => true, true);
  };
  $('description-cover').onclick = () => {
    album.open = true;
    album.scrollIntoView({block:'nearest'});
  };
  dialog.showModal();
  loadOneThumb($('description-cover'),user.id);
}

const customerPropertyKeys = new Set([
  'type', 'province', 'ward', 'neighborhood', 'street', 'landArea', 'width',
  'legal', 'landUse', 'constructionCompletion', 'structure', 'condition',
  'floorArea', 'layoutFeatures', 'bedrooms', 'bathrooms', 'furnishing', 'direction',
  'roadAccess', 'roadWidth', 'roadConnection', 'priceVnd', 'negotiable',
  'bankSupport', 'publicLocation', 'publicAmenities', 'sellingPoints', 'status',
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
  const positionText = uniquePropertyText([value('publicLocation')], [...location, location.join(', ')]);
  const extras = new Set(uniquePropertyText([value('publicAmenities'),value('sellingPoints')], [...location,location.join(', '),...positionText]));
  const takeExtra = key => extras.delete(value(key)) ? value(key) : '';
  const category = value('type');
  const headline = category ? (saleStatus === 'Đang bán' ? 'Bán ' : '')+category.toLocaleLowerCase('vi') : '';
  const work = uniquePropertyText(propertyLayoutChoices.map(([name]) => value(name))).join(', ');
  const facts = [
    part('Vị trí', [...location,...positionText].join(' · ')),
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
    part('Tiện ích và kết nối giao thông', takeExtra('publicAmenities')),
    part('Điểm mạnh đặc biệt', takeExtra('sellingPoints')),
    part('Giá bán', value('priceVnd')),
    part('Thương lượng', value('negotiable')),
    part('Hỗ trợ vay ngân hàng', value('bankSupport')),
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
async function openPropertyMedia(index) {
  if (!user || busy) return;
  const p = db.properties[index];
  if (!p || !/^[a-zA-Z0-9_-]+$/.test(p.id)) return;
  const account = user.id;
  const root = account + '/' + p.id;
  const dlg = $('dlg');
  dlg.classList.add('album-dialog');dlg.addEventListener('close',()=>dlg.classList.remove('album-dialog'),{once:true});
  dlg.innerHTML = '<h2>Ảnh &amp; video bất động sản</h2><p>'+esc(p.name)+'</p><label>Nhóm tài liệu<select id="media-kind"><option value="marketing">Ảnh / video quảng cáo</option><option value="private">Giấy tờ nội bộ</option></select></label><label>Chọn ảnh hoặc video<input id="media-files" type="file" accept="image/*,video/*" multiple></label><div class="toolbar"><button class="primary" id="media-upload">Tải lên</button><button id="media-dedup">Dọn ảnh/video trùng</button><button id="media-send">Gửi ảnh/video đã chọn</button><button id="media-download">Tải tệp đã chọn</button><button id="media-close">Đóng</button></div><p id="media-status" role="status"></p><div id="media-list"></div>';
  const status = $('media-status'), list = $('media-list'), kind = $('media-kind'), files = $('media-files'), upload = $('media-upload'), close = $('media-close');
  const storage = client.storage.from(mediaBucket);
  let working = false; const selected=new Map(); const send=$('media-send'),download=$('media-download');
  const dedup = $('media-dedup');
  const lock = v => {working=v; dedup.disabled=v; upload.disabled=v; close.disabled=v; kind.disabled=v; files.disabled=v;send.disabled=v;download.disabled=v;};
  const cancel = e => {if(working)e.preventDefault();};
  dlg.addEventListener('cancel',cancel);
  dlg.addEventListener('close',()=>dlg.removeEventListener('cancel',cancel),{once:true});
  close.onclick=()=>dlg.close();
  async function refresh() {
    list.replaceChildren();selected.clear();prepared=[];shareReady.hidden=true;
    for(const group of ['marketing','private']) {
      const heading=document.createElement('h3');heading.textContent=group==='marketing'?'Ảnh / video quảng cáo':'Giấy tờ nội bộ';list.append(heading);const grid=document.createElement('div');grid.className='album-grid';list.append(grid);let count=0;
      let offset=0;
      while(true){
        const {data,error}=await storage.list(root+'/'+group,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
        if(error)throw error;
        for(const f of data||[]){
          if(!f.id)continue;
          const path=root+'/'+group+'/'+f.name;
          const row=document.createElement('div');row.className='album-card';count++;if(group==='marketing'){const check=document.createElement('input');check.type='checkbox';check.setAttribute('aria-label','Chọn '+f.name);check.onchange=()=>{if(check.checked)selected.set(path,f);else selected.delete(path)};const choice=document.createElement('label');choice.className='album-choice';choice.append(check,document.createTextNode('Chọn gửi'));row.append(choice);if(/^image\//.test(f.metadata?.mimetype||'')||/\.(jpg|jpeg|png|webp|gif)$/i.test(f.name)){const img=document.createElement('img');img.alt='Ảnh BĐS';img.loading='lazy';img.className='album-image';img.style.cursor='zoom-in';img.onclick=()=>view.click();row.append(img);storage.createSignedUrl(path,600).then(({data})=>{if(img.isConnected&&data?.signedUrl)img.src=data.signedUrl;else if(img.isConnected)img.alt='Không tải được ảnh'}).catch(()=>{})}}
          if(group==='marketing'&&(/^video\//.test(f.metadata?.mimetype||'')||/\.(mp4|mov|webm|m4v)$/i.test(f.name))){const video=document.createElement('video');video.className='album-image';video.controls=true;video.preload='none';video.playsInline=true;row.append(video);storage.createSignedUrl(path,600).then(({data})=>{if(video.isConnected&&data?.signedUrl)video.src=data.signedUrl}).catch(()=>{})}const name=document.createElement('span');name.className='album-name';name.textContent=f.name.replace(/^[a-f0-9-]+__/i,'');row.append(name);
          const view=document.createElement('button');view.textContent='Xem / tải';view.onclick=async()=>{
            const w=window.open('about:blank','_blank');if(w)w.opener=null;
            const {data,error}=await storage.createSignedUrl(path,120);
            if(error||!data?.signedUrl){if(w)w.close();alert(error?.message||'Không mở được tệp');return;}
            if(w)w.location.href=data.signedUrl;else location.href=data.signedUrl;
          };const actions=document.createElement('div');actions.className='album-actions';actions.append(view);row.append(actions);if(group==='marketing'&&(/^image\//.test(f.metadata?.mimetype||'')||/\.(jpg|jpeg|png|webp|gif|avif|heic)$/i.test(f.name))){const cover=document.createElement('button');cover.textContent=p.coverImage===f.name?'✓ Ảnh đại diện':'Chọn đại diện';cover.onclick=async()=>{if(working||busy)return;lock(true);try{p.coverImage=f.name;await save();if(db.properties.find(x=>x.id===p.id)?.coverImage!==f.name){status.textContent='Chưa lưu được ảnh đại diện.';return}await refresh();status.textContent='Đã lưu ảnh đại diện.'}finally{lock(false)}};actions.append(cover)}
          const del=document.createElement('button');del.textContent='Xóa';del.onclick=async()=>{
            if(working||!confirm('Xóa tệp này khỏi kho trực tuyến?'))return;
            lock(true);try{const {error}=await storage.remove([path]);if(error)throw error;if(group==='marketing'&&p.coverImage===f.name){delete p.coverImage;await save()}await refresh();status.textContent='Đã xóa tệp.';}catch(e){status.textContent=e.message;}finally{lock(false);}
          };actions.append(del);grid.append(row);
        }
        if(!data||data.length<100)break;offset+=100;
      }
      if(!count){const empty=document.createElement('p');empty.className='muted';empty.textContent='Chưa có tệp trong album này.';grid.append(empty)}
    }
  }
  async function chosenFiles(){const items=[...selected];if(!items.length)throw Error('Chọn ảnh/video muốn gửi trước.');if(items.length>30)throw Error('Chọn tối đa 30 tệp.');let total=0;const out=[];for(const [path,f] of items){const {data,error}=await storage.download(path);if(error)throw error;total+=data.size;if(total>80*1024*1024)throw Error('Tổng dung lượng vượt 80 MB.');out.push(new File([data],f.name.replace(/^[a-f0-9-]+__/i,''),{type:data.type||f.metadata?.mimetype||'application/octet-stream'}))}return out}
  let prepared=[];const shareReady=document.createElement('button');shareReady.textContent='Mở bảng chia sẻ';shareReady.hidden=true;send.after(shareReady);shareReady.onclick=async()=>{try{if(!navigator.canShare?.({files:prepared}))throw Error('Thiết bị không hỗ trợ chia sẻ tệp. Dùng Tải tệp đã chọn.');await navigator.share({files:prepared})}catch(e){if(e.name!=='AbortError')status.textContent=e.message}};
  send.onclick=async()=>{if(working)return;lock(true);shareReady.hidden=true;prepared=[];try{prepared=await chosenFiles();shareReady.hidden=false;status.textContent='Đã chuẩn bị '+prepared.length+' tệp. Bấm Mở bảng chia sẻ.'}catch(e){status.textContent=e.message}finally{lock(false)}};
  list.addEventListener('change',()=>{prepared=[];shareReady.hidden=true});
  download.onclick=async()=>{if(working)return;lock(true);try{for(const f of await chosenFiles())downloadFile([f],f.type,f.name)}catch(e){status.textContent=e.message}finally{lock(false)}};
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
        if (!supportedPropertyMedia.test(file.type) || file.size > propertyMediaLimit) {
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
            const {error} = await storage.upload(folder + '/' + name, file, {contentType: file.type, upsert: false});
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

async function sharePropertyAt(index){
 if(!user||busy)return;
 const p=db.properties[index];if(!p)return;
 const dlg=$('dlg'),account=user.id;
 let quickPost=false;
 const groups=propertyDescriptionSections(p,true);
 const available=groups.flatMap(([, fields])=>fields);
 const choices=groups.map(([group, fields])=>'<section class="share-form-group"><h3>'+esc(group)+'</h3><div class="customer-grid">'+
  fields.map(({key,label,value})=>'<label class="export-choice" data-share-option="'+key+'"><input type="checkbox" data-share-field="'+key+'"'+
    (value?'':' disabled')+'><span>'+esc(label)+
    (!publicShareField(key)?'<small class="muted"> · '+(key==='listingContent'?'Nội dung đã lưu':'Nội bộ')+'</small>':'')+
    (!value?'<small class="muted"> · Chưa nhập</small>':'')+'</span></label>').join('')+'</div></section>').join('');
 dlg.innerHTML='<h2>Gởi khách/Đăng tin</h2><div class="toolbar"><button type="button" id="share-mode-customer">Gởi khách</button>'+
  '<button type="button" id="share-mode-post">Đăng tin nhanh</button></div>'+
  '<fieldset><legend>Trường thông tin từ mẫu nhập kho</legend><div class="toolbar">'+
  '<button type="button" id="share-fields-all">Chọn tất cả trường đã nhập</button><button type="button" id="share-fields-none">Bỏ chọn trường</button></div>'+
  '<div class="share-field-list">'+choices+'</div><p id="share-internal-status" class="muted" role="status" hidden></p></fieldset>'+
  '<div class="toolbar"><button type="button" id="share-build">Tạo bài theo mẫu Tuấn Phan</button></div>'+
  '<label>Bản nháp bài viết<textarea id="share-description" rows="9" placeholder="Chọn trường để soạn bài"></textarea></label>'+
  '<p class="muted">Bạn có thể sửa bản nháp trước khi sao chép. Khi đổi các trường đã chọn, app sẽ tạo lại nội dung.</p>'+
 '<fieldset><legend>Ảnh / Video BĐS</legend><div class="toolbar"><button id="share-all">Chọn tất cả</button><button id="share-none">Bỏ chọn</button></div><div id="share-photo" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px"></div></fieldset><label>Thêm ảnh hoặc video từ thiết bị<input id="share-local" type="file" accept="image/*,video/*" multiple></label><div id="share-local-list"></div><p class="muted">Ảnh và video từ thiết bị chỉ dùng cho lượt gởi này. Kiểm tra nội dung và tệp trước khi chia sẻ.</p><div class="toolbar"><button class="primary" id="share-send" disabled>Gởi nội dung + tệp</button><button id="share-text-only">Gửi riêng nội dung</button><button id="share-copy">Copy bài viết</button><button id="share-images-only" disabled>Gởi tệp đã chọn</button><button id="share-copy-image" disabled>Copy ảnh đầu tiên</button><button id="share-card" disabled>Tạo ảnh thông tin BĐS</button><button id="share-card-download" hidden>Tải ảnh thông tin</button><button id="share-download" disabled>Tải tệp đã chọn</button><button id="share-close">Đóng</button></div><p id="share-status" role="status">Đang tải album…</p>';
 const photo=$('share-photo'),send=$('share-send'),status=$('share-status'),down=$('share-download'),desc=$('share-description');
 const copy=$('share-copy'),textOnly=$('share-text-only');
 let entries=[],files=[],localFiles=[],generation=0,closed=false,cardBlob=null;
 const imagesOnly=$('share-images-only'),copyImage=$('share-copy-image'),card=$('share-card'),cardDown=$('share-card-download');
 const customerMode=$('share-mode-customer'),postMode=$('share-mode-post');
 const groupsInDialog=[...dlg.querySelectorAll('.share-form-group')];
 const options=Array.from(dlg.querySelectorAll('[data-share-option]'));
 const checks=new Map(options.map(row=>[row.dataset.shareOption,row.querySelector('input')]));
 const publicDefaults=new Set(available.filter(({key,value})=>value&&publicShareField(key)).map(({key})=>key));
 const getFields=()=>available.filter(({key})=>checks.get(key).checked&&(!quickPost||publicShareField(key)));
 const savedArticle=available.find(({key})=>key==='listingContent')?.value;
 const generatedArticle=savedArticle&&savedArticle===buildPropertySocialDraft(p);
 const postText=fields=>{
  const included=new Set(fields.map(({key})=>key));
  const repeatsTemplate=generatedArticle&&publicDefaults.size>0&&[...publicDefaults].every(key=>included.has(key));
  return buildPropertyListingPost(repeatsTemplate?fields.filter(({key})=>key!=='listingContent'):fields,p.status);
 };
 const modes={
  customer:{keys:new Set(),text:''},
  post:{keys:new Set(publicDefaults),text:postText(available.filter(({key})=>publicDefaults.has(key)))},
 };
 const content=()=>desc.value.trim();
 const updateActions=()=>{
  const hasText=!!content();
  const imageSelected=files.some(file=>file.type.startsWith('image/'));
  textOnly.disabled=copy.disabled=!hasText;
  send.disabled=!navigator.share||!hasText||!files.length;
  card.disabled=!hasText||!imageSelected;
  copyImage.disabled=!imageSelected;
 };
 let cardRevision=0;
 const refreshActions=()=>{
  cardRevision++;
  cardBlob=null;
  cardDown.hidden=true;
  updateActions();
 };
 const note=$('share-internal-status');
 const updateInternalNote=()=>{
  const count=getFields().filter(({key})=>!publicShareField(key)&&key!=='listingContent').length;
  note.hidden=!count;
  note.textContent=count?'Bản nháp có '+count+' trường nội bộ đã chọn.':'';
 };
 const refreshContent=()=>{
  desc.value=postText(getFields());
  updateInternalNote();
  refreshActions();
 };
 const setMode=isPost=>{
  quickPost=isPost;
  customerMode.setAttribute('aria-pressed',String(!isPost));
  postMode.setAttribute('aria-pressed',String(isPost));
  const current=isPost?modes.post:modes.customer;
  for(const row of options){
   const key=row.dataset.shareOption;
   row.hidden=isPost&&!publicShareField(key);
   checks.get(key).checked=!row.hidden&&current.keys.has(key);
  }
  for(const group of groupsInDialog)group.hidden=!group.querySelector('[data-share-option]:not([hidden])');
  desc.value=current.text;
  send.textContent=isPost?'Chia sẻ để đăng tin':'Gởi nội dung + tệp';
  imagesOnly.hidden=card.hidden=copyImage.hidden=isPost;
  updateInternalNote();
  refreshActions();
 };
 const switchMode=isPost=>{
  if(quickPost===isPost)return;
  const current=quickPost?modes.post:modes.customer;
  current.keys=new Set(getFields().map(({key})=>key));
  current.text=content();
  setMode(isPost);
 };
 customerMode.onclick=()=>switchMode(false);
 postMode.onclick=()=>switchMode(true);
 for(const check of checks.values())check.onchange=refreshContent;
 const chooseFields=predicate=>{
  for(const [key,check] of checks)check.checked=!check.disabled&&predicate(key);
  refreshContent();
 };
 $('share-fields-none').onclick=()=>chooseFields(()=>false);
 $('share-fields-all').onclick=()=>chooseFields(key=>!quickPost||publicShareField(key));
 $('share-build').onclick=()=>{
  if(!getFields().length){chooseFields(key=>publicDefaults.has(key));return;}
  refreshContent();
 };
 desc.oninput=refreshActions;
 setMode(quickPost);
 const storage=client.storage.from('property-media'),root=account+'/'+p.id+'/marketing';
 const active=()=>!closed&&photo.isConnected&&user?.id===account;
 $('share-close').onclick=()=>dlg.close();
 dlg.addEventListener('close',()=>{closed=true;generation++},{once:true});
 async function prepare(){const g=++generation;files=[];send.disabled=down.disabled=imagesOnly.disabled=copyImage.disabled=card.disabled=true;cardBlob=null;cardDown.hidden=true;const selected=entries.filter(e=>e.check.checked);if(selected.length+localFiles.length>30){status.textContent='Chọn tối đa 30 tệp mỗi lượt.';return}status.textContent='Đang chuẩn bị '+selected.length+' tệp...';try{let total=localFiles.reduce((n,f)=>n+f.size,0);if(total>80*1024*1024)throw Error('Tổng tệp vượt 80 MB');const result=[];for(const e of selected){if(!active()||g!==generation)return;const {data,error}=await storage.download(root+'/'+e.name);if(error)throw error;total+=data.size;if(total>80*1024*1024)throw Error('Tổng tệp vượt 80 MB; chọn ít tệp hơn.');result.push(new File([data],e.name.replace(/^[a-f0-9-]+__/i,''),{type:/^(image|video)\//.test(data.type)?data.type:e.mime}))}if(!active()||g!==generation)return;files=[...result,...localFiles];down.disabled=imagesOnly.disabled=copyImage.disabled=card.disabled=!files.length;send.disabled=!navigator.share;updateActions();status.textContent='Đã chọn '+files.length+' tệp. '+(navigator.share?'Chọn ứng dụng trong bảng chia sẻ của thiết bị.':'Dùng Copy nội dung và Tải ảnh để gửi qua ứng dụng của mày.')}catch(e){if(active()&&g===generation)status.textContent=e.message}}
 $('share-all').onclick=()=>{entries.forEach(e=>e.check.checked=true);prepare()};$('share-none').onclick=()=>{entries.forEach(e=>e.check.checked=false);localFiles=[];$('share-local').value='';showLocal();prepare()};
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(content());status.textContent='Đã sao chép nội dung.'}catch{desc.focus();desc.select();status.textContent='Chọn Sao chép trên thiết bị để lấy nội dung.'}};
 function showLocal(){const list=$('share-local-list');list.replaceChildren();localFiles.forEach((f,i)=>{const row=document.createElement('div');row.className='toolbar';const name=document.createElement('span');name.textContent=f.name;const del=document.createElement('button');del.textContent='Bỏ ảnh';del.onclick=()=>{localFiles.splice(i,1);showLocal();prepare()};row.append(name,del);list.append(row)})}
 $('share-local').onchange=e=>{localFiles.push(...Array.from(e.target.files).filter(f=>/^(image|video)\//.test(f.type)));e.target.value='';showLocal();prepare()};
 $('share-text-only').onclick=async()=>{try{if(!navigator.share)throw Error('Thiết bị không hỗ trợ chia sẻ. Dùng Copy bài viết.');await navigator.share({text:content()});status.textContent='Đã chuyển nội dung sang ứng dụng chia sẻ. Kiểm tra tin nhắn.'}catch(e){if(e.name!=='AbortError')status.textContent=e.message}};
 send.onclick=async()=>{if(!confirm('Đã kiểm tra ảnh và nội dung trước khi gửi?'))return;const payload={text:content()};if(files.length){payload.files=files;if(!navigator.canShare?.(payload)){status.textContent='Thiết bị không hỗ trợ gửi chung ảnh và nội dung. Dùng Gửi riêng nội dung và Gởi tệp đã chọn.';return}}try{await navigator.share(payload);status.textContent='Đã chuyển sang ứng dụng chia sẻ. Nếu chỉ nhận ảnh, bấm Gửi riêng nội dung hoặc Copy bài viết.'}catch(e){if(e.name!=='AbortError')status.textContent='Chưa xác nhận được kết quả. Kiểm tra tin nhắn trước khi gửi lại.'}};
 imagesOnly.onclick=async()=>{if(!files.length)return;if(!navigator.share||!navigator.canShare?.({files})){status.textContent='Thiết bị không hỗ trợ gởi tệp trực tiếp. Dùng Tải tệp đã chọn hoặc Copy ảnh đầu tiên.';return}try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')status.textContent='Không gởi được tệp. Dùng Tải tệp đã chọn.'}};
 down.onclick=()=>{if(!confirm('Tải '+files.length+' tệp đã chọn?'))return;for(const file of files)downloadFile([file],file.type,file.name)};

 async function imageCanvas(file){const bitmap=await createImageBitmap(file);try{const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(bitmap.width*scale));cv.height=Math.max(1,Math.round(bitmap.height*scale));cv.getContext('2d').drawImage(bitmap,0,0,cv.width,cv.height);return cv}finally{bitmap.close()}}
 const png=cv=>new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(Error('Không tạo được ảnh')),'image/png'));
 copyImage.onclick=async()=>{const image=files.find(file=>file.type.startsWith('image/'));if(!image)return;try{if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error('Trình duyệt không hỗ trợ copy ảnh');const blob=imageCanvas(image).then(png);await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);status.textContent='Đã copy ảnh đầu tiên. Dán Ctrl+V vào cửa sổ chat.'}catch(e){status.textContent=e.message+'. Dùng tải bộ ảnh.'}};
 card.onclick=async()=>{
  const current=content(),g=generation,revision=cardRevision;
  const selectedImage=files.find(file=>file.type.startsWith('image/'));
  if(!selectedImage||!current)return;
  try{
   const image=await imageCanvas(selectedImage);
   if(!active()||g!==generation||revision!==cardRevision)return;
   const cv=document.createElement('canvas');
   cv.width=1080;
   const ctx=cv.getContext('2d');
   const lines=[];
   ctx.font='32px Arial';
   for(const paragraph of current.split('\n')){
    let line='';
    for(const word of paragraph.trim().split(/\s+/)){
     const next=line?[line,word].join(' '):word;
     if(ctx.measureText(next).width<=1000){line=next;continue;}
     if(line)lines.push(line);
     if(ctx.measureText(word).width>1000)throw Error('Có dòng quá dài để tạo ảnh. Dùng Sao chép nội dung.');
     line=word;
    }
    lines.push(line);
   }
   if(lines.length>55)throw Error('Nội dung quá dài để tạo ảnh. Bỏ chọn vài trường hoặc sao chép nội dung.');
   const scale=Math.min(1000/image.width,640/image.height);
   const height=Math.round(image.height*scale);
   cv.height=160+height+lines.length*42;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
   ctx.fillStyle='#124b32';ctx.fillRect(0,0,1080,90);
   ctx.fillStyle='#fff';ctx.font='bold 38px Arial';ctx.fillText('TUAN LAND60',40,60);
   ctx.drawImage(image,(1080-image.width*scale)/2,105,image.width*scale,height);
   ctx.fillStyle='#23352c';ctx.font='32px Arial';
   lines.forEach((line,i)=>ctx.fillText(line,40,145+height+i*42));
   const blob=await png(cv);
   if(!active()||g!==generation||revision!==cardRevision)return;
   cardBlob=blob;cardDown.hidden=false;status.textContent='Đã tạo ảnh với các thông tin được chọn.';
  }catch(e){if(active()&&g===generation&&revision===cardRevision)status.textContent=e.message;}
 };
 cardDown.onclick=()=>{if(cardBlob)downloadFile([cardBlob],'image/png','Thong-tin-BDS.png')};

 dlg.showModal();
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
     label.append(document.createTextNode('Video · '+f.name.replace(/^[a-f0-9-]+__/i,'')));
    }else{
     const img=document.createElement('img');
     img.alt='Ảnh BĐS';img.loading='lazy';img.style.cssText='width:100%;height:90px;object-fit:cover;border-radius:8px';
     label.prepend(img);
     label.append(document.createTextNode(f.name===p.coverImage?'Ảnh đại diện':'Chọn ảnh'));
     const signed=await storage.createSignedUrl(root+'/'+f.name,600);
     if(!active())return;
     if(signed.data?.signedUrl)img.src=signed.data.signedUrl;
    }
    photo.append(label);
    entries.push({name:f.name,mime:mediaType,check});
    check.onchange=prepare;
   }
   if(!data||data.length<100)break;
  }
  if(active())await prepare();
 }catch(e){
  if(active()){status.textContent='Không tải được album: '+e.message;updateActions();}
 }
}

const listingPhotoName = /^[^/\\\u0000-\u001f]+\.(?:jpe?g|png|webp|gif)$/i;

async function previewPropertyAlbum(p, canLeave = () => true, readOnly = false){
 const box=$('property-album-preview');if(!box)return;
 if(!p){box.textContent='Chọn ảnh hoặc video để tải lên trước khi lưu BĐS.';return}
 const account=user.id,storage=client.storage.from(mediaBucket),root=account+'/'+p.id+'/marketing';
 if(!readOnly){
 const open=document.createElement('button');open.type='button';open.textContent='Mở thư mục ảnh / video';open.style.gridColumn='1/-1';open.onclick=()=>{if(!canLeave()||!confirm('Mở thư mục ảnh? Các chỉnh sửa chưa lưu trong form sẽ không được giữ.'))return;$('dlg').close();openPropertyMedia(db.properties.findIndex(x=>x.id===p.id))};box.append(open);const share=document.createElement('button');share.type='button';share.textContent='Gửi ảnh';share.style.gridColumn='1/-1';share.onclick=()=>{if(!canLeave()||!confirm('Mở chọn ảnh gửi khách? Các chỉnh sửa chưa lưu sẽ không được giữ.'))return;$('dlg').close();sharePropertyAt(db.properties.findIndex(x=>x.id===p.id))};box.append(share);
 }
 const status=document.createElement('span');status.style.gridColumn='1/-1';status.textContent='Đang tải album...';box.append(status);
 try{let offset=0,count=0;while(box.isConnected&&user?.id===account){const {data,error}=await storage.list(root,{limit:100,offset,sortBy:{column:'created_at',order:'asc'}});if(error)throw error;if(!box.isConnected||user?.id!==account)return;for(const f of data||[]){if(!f.id)continue;count++;const item=document.createElement('div');item.style.cssText='min-width:0;overflow:hidden';const name=document.createElement('small');name.textContent=f.name.replace(/^[a-f0-9-]+__/i,'');name.style.overflowWrap='anywhere';if(/^image\//.test(f.metadata?.mimetype||'')||/\.(jpg|jpeg|png|webp|gif|avif|heic)$/i.test(f.name)){const img=document.createElement('img');img.alt='Ảnh BĐS';img.loading='lazy';img.style.cssText='width:100%;height:85px;object-fit:cover;border-radius:8px';item.append(img);const signed=await storage.createSignedUrl(root+'/'+f.name,600);if(box.isConnected&&user?.id===account&&signed.data?.signedUrl)img.src=signed.data.signedUrl}else if(readOnly && /^(video\/)/.test(f.metadata?.mimetype||'')){
  const video=document.createElement('a');video.textContent='▶ Xem video';video.target='_blank';video.rel='noopener noreferrer';
  const signed=await storage.createSignedUrl(root+'/'+f.name,600);
  if(box.isConnected&&user?.id===account&&signed.data?.signedUrl){video.href=signed.data.signedUrl;item.append(video);}
 }else{const v=document.createElement('div');v.textContent='Video / tệp';item.append(v)}item.append(name);box.append(item)}if(!data||data.length<100)break;offset+=100}status.textContent=count?count+' tệp trong album thực tế':'Chưa có ảnh / video trong thư mục.'}catch(e){status.textContent='Không đọc được thư mục: '+e.message}
}
