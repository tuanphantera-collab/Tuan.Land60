const propertySections = [
  ['Thông tin chung', [
    ['propertyCode', 'Mã BĐS (tự đặt, có thể để trống)'], ['name', 'Tên sản phẩm'], ['type', 'Loại bất động sản', propertyTypes],
    ['summary', 'Mô tả tổng quan BĐS (nội bộ)', 'textarea'],
    ['status', 'Giao dịch', ['Đang bán', 'Đã cọc', 'Đã bán', 'Ngừng bán']],
  ]],
  ['Địa chỉ', [
    ['street', 'Tên đường dùng để đăng tin'], ['address', 'Số nhà, đường / ấp, khu phố (nội bộ)'],
    ['map', 'Link Google Maps (nội bộ)', 'url'],
  ]],
  ['Thửa đất và diện tích', [
    ['mapSheet', 'Số tờ'], ['parcel', 'Số thửa'],
    ['area', 'Diện tích chính dùng để đăng tin (m²)', 'number'], ['landArea', 'Diện tích đất (m²)', 'number'],
    ['floorArea', 'Diện tích sàn (m²)', 'number'], ['residentialArea', 'Diện tích thổ cư (m²)', 'number'],
    ['length', 'Chiều dài (m)', 'number'], ['width', 'Chiều rộng (m)', 'number'],
    ['direction', 'Hướng nhà / đất', ['', 'Đông', 'Tây', 'Nam', 'Bắc', 'Đông Bắc', 'Đông Nam', 'Tây Bắc', 'Tây Nam']],
  ]],
  ['Pháp lý và quy hoạch', [
    ['legal', 'Pháp lý', legalTypes], ['landUse', 'Mục đích sử dụng đất chính', ['', 'ODT – Đất ở tại đô thị', 'ONT – Đất ở tại nông thôn', 'CLN – Đất trồng cây lâu năm', 'HNK – Đất trồng cây hằng năm khác', 'LUC – Đất chuyên trồng lúa', 'LUK – Đất trồng lúa còn lại', 'NTS – Đất nuôi trồng thủy sản', 'RSX – Đất rừng sản xuất', 'RPH – Đất rừng phòng hộ', 'RDD – Đất rừng đặc dụng', 'CNT – Đất chăn nuôi tập trung', 'LMU – Đất làm muối', 'NKH – Đất nông nghiệp khác', 'SKC – Đất cơ sở sản xuất phi nông nghiệp', 'SKK – Đất khu công nghiệp', 'SKN – Đất cụm công nghiệp', 'SCT – Đất khu công nghệ thông tin tập trung', 'TMD – Đất thương mại, dịch vụ', 'SKS – Đất sử dụng cho hoạt động khoáng sản', 'PNK – Đất phi nông nghiệp khác', 'Khác – ghi theo giấy chứng nhận']], ['landUseDetails', 'Các mục đích sử dụng và diện tích tương ứng (m²) theo giấy chứng nhận', 'textarea'], ['landUseTerm', 'Thời hạn sử dụng đất theo giấy chứng nhận'], ['planning', 'Thông tin quy hoạch', 'textarea'],
  ]],
  ['Đường và công năng', [
    ['road', 'Đường tiếp cận'], ['roadWidth', 'Bề rộng đường trước BĐS (m)', 'number'],
    ['minRoadWidth', 'Đoạn đường nhỏ nhất khi đi vào (m)', 'number'],
    ['roadConnection', 'Loại đường', ['', 'Đường thông', 'Đường cụt']],
    ['floors', 'Số tầng', 'number'], ['bedrooms', 'Phòng ngủ', 'number'],
    ['bathrooms', 'Phòng vệ sinh', 'number'], ['layout', 'Công năng và hiện trạng', 'textarea'],
  ]],
  ['Người gửi và liên hệ nội bộ', [
    ['senderRole', 'Vai trò người gửi', ['', 'Chủ nhà / Chủ đất', 'Đại diện', 'Môi giới', 'Khác']],
    ['owner', 'Họ tên người gửi'], ['phone', 'Số điện thoại liên hệ', 'tel'],
    ['contactZalo', 'Zalo (số hoặc đường dẫn)'], ['contactFacebook', 'Facebook (tên hoặc đường dẫn)'],
    ['photos', 'Link thư mục ảnh nội bộ', 'url'], ['notes', 'Ghi chú nội bộ', 'textarea'],
  ]],
  ['Giá và hoa hồng', [
    ['ownerPriceVnd', 'Giá người gửi (VNĐ)', 'number'], ['priceVnd', 'Giá chào bán (VNĐ)', 'number'], ['minimumPriceVnd', 'Giá chốt tối thiểu nội bộ (VNĐ)', 'number'],
    ['commission', 'Hoa hồng (%)', 'number'], ['commissionAmount', 'Hoa hồng cố định (VNĐ)', 'number'],
  ]],
  ['Nội dung đăng VDBS', [
    ['listingTitle', 'Tiêu đề đăng tin'], ['listingPhone', 'Điện thoại đăng tin', 'tel'],
    ['listingContent', 'Nội dung đăng tin', 'textarea'], ['listingPhotos', 'Ảnh đăng tin (giá trị cho cột L)'],
  ]],
];

function propertyField(property, [key, label, kind]) {
  const value = property[key] ?? '';
  if (Array.isArray(kind)) {
    const options = value && !kind.includes(value) ? [...kind, value] : kind;
    return `<label>${label}<select name="${key}">${options.map(option =>
      `<option value="${esc(option)}"${option === value ? ' selected' : ''}>${esc(option || 'Chưa xác định')}</option>`
    ).join('')}</select></label>`;
  }
  if (kind === 'textarea') {
    return `<label>${label}<textarea name="${key}" rows="3">${esc(value)}</textarea></label>`;
  }
  return field(key, label, value, kind);
}

function editProp(id) {
  if (!user || busy) return;
  const property = db.properties.find(item => item.id === id);
  const values = property ? {...property, type: propertyType(property.type), legal: legalType(property.legal),
    priceVnd: propertyPriceVnd(property), minimumPriceVnd: propertyPriceVnd(property, 'minimumPrice')}
    : {status: 'Đang bán'};
  const groups = propertySections.map(([title, fields]) => {
    const address = title === 'Địa chỉ' ? locationFields(values) : '';
    return `<fieldset class="property-fields"><legend>${title}</legend>${address}${fields.map(spec => propertyField(values, spec)).join('')}</fieldset>`;
  }).join('');
  modal('Thông tin bất động sản', groups, values => {
    values.name = values.name.trim();
    values.propertyCode = String(values.propertyCode ?? '').trim();
    if (values.propertyCode && db.properties.some(p => p.id !== property?.id && String(p.propertyCode ?? '').trim().toLowerCase() === values.propertyCode.toLowerCase())) { alert('Mã BĐS đã tồn tại.'); return false; }
    const priceVnd = validVnd(values.priceVnd);
    const minimumPriceVnd = validVnd(values.minimumPriceVnd);
    if (!values.name || !(Number(values.area) > 0) || !priceVnd || (values.minimumPriceVnd && minimumPriceVnd === null)) {
      alert('Nhập tên, diện tích chính và giá đăng hợp lệ bằng số nguyên VNĐ.');
      return false;
    }
    if (!normalizeLocation(values)) return false;
    if (property?.ward && values.ward !== property.ward && !property.legacyWard) values.legacyWard = property.ward;
    if (!values.type && property?.type && !propertyType(property.type)) delete values.type;
    if (!values.legal && property?.legal && !legalType(property.legal)) delete values.legal;
    // Keep the former billion-denominated keys readable by an older installation.
    Object.assign(values, {priceVnd, minimumPriceVnd, price: priceVnd / 1_000_000_000,
      minimumPrice: minimumPriceVnd === null ? '' : minimumPriceVnd / 1_000_000_000});
    if (values.landArea && values.residentialArea && Number(values.residentialArea) > Number(values.landArea)) {
      alert('Diện tích thổ cư phải nhỏ hơn hoặc bằng diện tích đất.');
      return false;
    }
    if (property) Object.assign(property, values);
    else db.properties.push({...values, id: uid()});
    save();
  });
}

function searchProperty(property, query) {
  const keys = ['id', 'propertyCode', 'name', 'address', 'street', 'mapSheet', 'parcel', 'summary', 'owner', 'phone', 'contactZalo', 'contactFacebook'];
  const text = lookupKey([...keys.map(key => property[key]), propertyLocation(property)].join(' '));
  return lookupKey(query).split(/\s+/).every(word => text.includes(word));
}

function customerFields(property) {
  return [
    ['Tiêu đề', property.listingTitle], ['Loại bất động sản', propertyType(property.type)],
    ['Khu vực', propertyLocation(property)], ['Giá rao', formatVnd(propertyPriceVnd(property))],
    ['Diện tích đăng tin', property.area && `${property.area} m²`],
    ['Diện tích đất', property.landArea && `${property.landArea} m²`],
    ['Diện tích sàn', property.floorArea && `${property.floorArea} m²`],
    ['Hướng', ['Đông', 'Tây', 'Nam', 'Bắc', 'Đông Bắc', 'Đông Nam', 'Tây Bắc', 'Tây Nam'].find(value => value === property.direction)],
    ['Pháp lý', legalType(property.legal)],
    ['Bài viết đăng tin', property.listingContent, false],
  ].filter(([, value]) => String(value ?? '').trim());
}

function exportForCustomerAt(index) {
  if (!user || busy) return;
  const property = db.properties[index];
  if (!property) return;
  const fields = customerFields(property);
  const choices = fields.map(([label, , selected = true], fieldIndex) => `<label class="export-choice">
    <input type="checkbox" name="customer-field-${fieldIndex}" ${selected ? 'checked' : ''}> ${label}
  </label>`).join('');
  const summary = values => fields.filter((_, fieldIndex) => values[`customer-field-${fieldIndex}`] === 'on')
    .map(([label, value]) => `${label}: ${value}`).join('\n');
  modal('Xuất thông tin gửi khách', `<fieldset><legend>Thông tin gửi khách</legend>${choices}</fieldset>
    <label>Xem trước<textarea id="customer-preview" rows="9" readonly></textarea></label>`, values => {
    const content = summary(values);
    if (!content) {
      alert('Chọn ít nhất một mục để xuất.');
      return false;
    }
    downloadFile(['\ufeff', content], 'text/plain;charset=utf-8', `Thong-tin-bat-dong-san-${today()}.txt`);
  }, 'Tải tệp văn bản');
  const form = $('dlg').querySelector('form');
  const updatePreview = () => {$('customer-preview').value = summary(Object.fromEntries(new FormData(form)));};
  form.onchange = updatePreview;
  updatePreview();
}

function inventorySummary(p) {
  const area = [p.landArea && 'Đất '+p.landArea+' m²', p.floorArea && 'Sàn '+p.floorArea+' m²'].filter(Boolean).join(' · ');
  const details = [area, p.direction, p.legal, p.road, p.roadWidth && 'Đường trước BĐS '+p.roadWidth+' m', p.bedrooms && p.bedrooms+' PN'].filter(Boolean).join(' · ');
  return [String(p.summary || details || '').trim(), p.minRoadWidth && 'Đường nhỏ nhất '+p.minRoadWidth+' m', p.roadConnection].filter(Boolean).join(' · ');
}
function inventoryContact(p) {
  return [p.owner, p.senderRole, p.phone, p.contactZalo && 'Zalo: '+p.contactZalo, p.contactFacebook && 'FB: '+p.contactFacebook].filter(Boolean).join(' · ');
}
function inventoryCommission(p) {
  return [String(p.commission ?? '').trim() && p.commission+'%', String(p.commissionAmount ?? '').trim() && formatVnd(validVnd(p.commissionAmount))].filter(Boolean).join(' / ');
}

const mediaBucket = 'property-media';
async function openPropertyMedia(index) {
  if (!user || busy) return;
  const p = db.properties[index];
  if (!p || !/^[a-zA-Z0-9_-]+$/.test(p.id)) return;
  const root = user.id + '/' + p.id;
  const dlg = $('dlg');
  dlg.innerHTML = '<h2>Ảnh &amp; video bất động sản</h2><p>'+esc(p.name)+'</p><label>Nhóm tài liệu<select id="media-kind"><option value="marketing">Ảnh / video quảng cáo</option><option value="private">Giấy tờ nội bộ</option></select></label><label>Chọn ảnh hoặc video<input id="media-files" type="file" accept="image/*,video/*" multiple></label><div class="toolbar"><button class="primary" id="media-upload">Tải lên</button><button id="media-close">Đóng</button></div><p id="media-status" role="status"></p><div id="media-list"></div>';
  const status = $('media-status'), list = $('media-list'), kind = $('media-kind'), files = $('media-files'), upload = $('media-upload'), close = $('media-close');
  const storage = client.storage.from(mediaBucket);
  let working = false;
  const lock = v => {working=v; upload.disabled=v; close.disabled=v; kind.disabled=v; files.disabled=v;};
  const cancel = e => {if(working)e.preventDefault();};
  dlg.addEventListener('cancel',cancel);
  dlg.addEventListener('close',()=>dlg.removeEventListener('cancel',cancel),{once:true});
  close.onclick=()=>dlg.close();
  async function refresh() {
    list.replaceChildren();
    for(const group of ['marketing','private']) {
      const heading=document.createElement('h3');heading.textContent=group==='marketing'?'Ảnh / video quảng cáo':'Giấy tờ nội bộ';list.append(heading);
      let offset=0;
      while(true){
        const {data,error}=await storage.list(root+'/'+group,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
        if(error)throw error;
        for(const f of data||[]){
          if(!f.id)continue;
          const path=root+'/'+group+'/'+f.name;
          const row=document.createElement('div');row.className='toolbar';
          const name=document.createElement('span');name.textContent=f.name.replace(/^[a-f0-9-]+__/i,'');row.append(name);
          const view=document.createElement('button');view.textContent='Xem / tải';view.onclick=async()=>{
            const w=window.open('about:blank','_blank');if(w)w.opener=null;
            const {data,error}=await storage.createSignedUrl(path,120);
            if(error||!data?.signedUrl){if(w)w.close();alert(error?.message||'Không mở được tệp');return;}
            if(w)w.location.href=data.signedUrl;else location.href=data.signedUrl;
          };row.append(view);
          const del=document.createElement('button');del.textContent='Xóa';del.onclick=async()=>{
            if(working||!confirm('Xóa tệp này khỏi kho trực tuyến?'))return;
            lock(true);try{const {error}=await storage.remove([path]);if(error)throw error;await refresh();status.textContent='Đã xóa tệp.';}catch(e){status.textContent=e.message;}finally{lock(false);}
          };row.append(del);list.append(row);
        }
        if(!data||data.length<100)break;offset+=100;
      }
    }
  }
  upload.onclick=async()=>{
    if(working||!files.files.length)return;
    lock(true);let ok=0,errors=[];
    try{
      for(const f of Array.from(files.files)){
        if(!/^(image\/(jpeg|png|webp|gif|heic|heif|avif)|video\/(mp4|quicktime|webm|x-m4v))$/i.test(f.type)||f.size>50*1024*1024){errors.push(f.name+': định dạng không hỗ trợ hoặc quá 50 MB');continue;}
        const name=crypto.randomUUID()+'__'+f.name.normalize('NFD').replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
        const {error}=await storage.upload(root+'/'+kind.value+'/'+name,f,{contentType:f.type,upsert:false});
        if(error)errors.push(f.name+': '+error.message);else ok++;
      }
      files.value='';await refresh();status.textContent='Đã tải '+ok+' tệp. '+errors.join(' | ');
    }catch(e){status.textContent='Đã tải '+ok+' tệp. '+e.message;}finally{lock(false);}
  };
  dlg.showModal();lock(true);try{await refresh();}catch(e){status.textContent='Chưa truy cập được kho ảnh: '+e.message;}finally{lock(false);}
}
