const propertySections = [
  ['Thông tin chung', [
    ['propertyCode', 'Mã BĐS (tự đặt, có thể để trống)'], ['type', 'Loại bất động sản', propertyTypes],
    ['status', 'Giao dịch', ['Đang bán', 'Đã cọc', 'Đã bán', 'Ngừng bán']],
  ]],
  ['Địa chỉ', [
    ['street', 'Tên đường'],
  ]],
  ['Thửa đất và diện tích', [
    ['mapSheet', 'Số tờ'], ['parcel', 'Số thửa'],
    ['landArea', 'Diện tích đất (m²)', 'number'],
    ['floorArea', 'Diện tích sàn (m²)', 'number'],
    ['length', 'Chiều dài (m)', 'number'], ['width', 'Chiều rộng (m)', 'number'],
    ['direction', 'Hướng nhà / đất', ['', 'Đông', 'Tây', 'Nam', 'Bắc', 'Đông Bắc', 'Đông Nam', 'Tây Bắc', 'Tây Nam']],
  ]],
  ['Pháp lý', [
    ['legal', 'Pháp lý', legalTypes], ['landUse', 'Mục đích sử dụng đất chính', ['', 'ODT – Đất ở tại đô thị', 'ONT – Đất ở tại nông thôn', 'CLN – Đất trồng cây lâu năm', 'HNK – Đất trồng cây hằng năm khác', 'LUC – Đất chuyên trồng lúa', 'LUK – Đất trồng lúa còn lại', 'NTS – Đất nuôi trồng thủy sản', 'RSX – Đất rừng sản xuất', 'RPH – Đất rừng phòng hộ', 'RDD – Đất rừng đặc dụng', 'CNT – Đất chăn nuôi tập trung', 'LMU – Đất làm muối', 'NKH – Đất nông nghiệp khác', 'SKC – Đất cơ sở sản xuất phi nông nghiệp', 'SKK – Đất khu công nghiệp', 'SKN – Đất cụm công nghiệp', 'SCT – Đất khu công nghệ thông tin tập trung', 'TMD – Đất thương mại, dịch vụ', 'SKS – Đất sử dụng cho hoạt động khoáng sản', 'PNK – Đất phi nông nghiệp khác', 'Khác – ghi theo giấy chứng nhận']], ]],
  ['Đường và công năng', [
    ['roadWidth', 'Đường trước BĐS (m)', 'number'], 
    ['roadConnection', 'Loại đường', ['', 'Đường thông', 'Đường cụt']],
    ['floors', 'Số tầng', 'number'], ['bedrooms', 'Phòng ngủ', 'number'],
    ['bathrooms', 'Phòng vệ sinh', 'number'], ]],
  ['Người gửi và liên hệ nội bộ', [
    ['senderRole', 'Vai trò người gửi', ['', 'Chủ nhà / Chủ đất', 'Đại diện', 'Môi giới', 'Khác']],
    ['owner', 'Họ tên người gửi'], ['contact', 'Liên hệ (SĐT / Zalo / Facebook)'], ]],
  ['Giá bán', [
    ['priceVnd', 'Giá bán (VNĐ)', 'number'], ]],
  ['Bài viết mô tả', [
    ['listingContent', 'Bài viết mô tả', 'textarea'], ]],
];

function propertyField(property, [key, label, kind]) {
  const value = property[key] ?? '';
  if(key==='priceVnd') return `<label>Giá bán (VNĐ)<input name="priceVnd" inputmode="numeric" value="${esc(value===''?'':formatVnd(validVnd(value)).replace(' VNĐ',''))}" oninput="this.value=this.value.replace(/[^0-9]/g,'').replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.')" placeholder="4.950.000.000"></label>`;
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
  values.contact = property?.contact ?? [property?.phone,property?.contactZalo,property?.contactFacebook].filter(Boolean).join(' / ');
  values.listingContent = property?.listingContent ?? property?.summary ?? '';
  const groups = propertySections.map(([title, fields]) => {
    const address = title === 'Địa chỉ' ? locationFields(values) : '';
    return `<fieldset class="property-fields"><legend>${title}</legend>${address}${fields.map(spec => propertyField(values, spec)).join('')}</fieldset>`;
  }).join('');
  modal('Thông tin bất động sản', groups + '<fieldset><legend>Ảnh / video</legend><label>Thêm ảnh hoặc video<input id="inline-media" type="file" accept="image/*,video/*" multiple></label><p class="muted">Tải lên sau khi lưu hồ sơ. Tối đa 50 MB/tệp.</p></fieldset>', values => {
    
    values.propertyCode = String(values.propertyCode ?? '').trim();
    if (values.propertyCode && db.properties.some(p => p.id !== property?.id && String(p.propertyCode ?? '').trim().toLowerCase() === values.propertyCode.toLowerCase())) { alert('Mã BĐS đã tồn tại.'); return false; }
    values.priceVnd=String(values.priceVnd??'').replace(/\./g,'');
    const priceVnd = validVnd(values.priceVnd);
    if (String(values.priceVnd??'').trim() && priceVnd===null) {alert('Giá bán phải là số nguyên VNĐ.');return false;}
    if (!normalizeLocation(values)) return false;
    values.name = [values.type || 'BĐS', values.ward, values.propertyCode].filter(Boolean).join(' · ');
    values.area = Number(values.type==='Chung cư'?values.floorArea:values.landArea)>0 ? (values.type==='Chung cư'?values.floorArea:values.landArea) : (values.landArea || values.floorArea || property?.area || '');

    if (property?.ward && values.ward !== property.ward && !property.legacyWard) values.legacyWard = property.ward;
    if (!values.type && property?.type && !propertyType(property.type)) delete values.type;
    if (!values.legal && property?.legal && !legalType(property.legal)) delete values.legal;
    // Keep the former billion-denominated keys readable by an older installation.
    Object.assign(values, {priceVnd, price: priceVnd===null?'':priceVnd/1e9});
    const files = Array.from($('inline-media').files);
    const id = property?.id || uid();
    if (property) Object.assign(property, values);
    else db.properties.push({...values, id});
    save().then(async()=>{if(!files.length)return;if(!committed.properties.some(p=>p.id===id)||JSON.stringify(db)!==JSON.stringify(committed))return alert('Chưa lưu hồ sơ, chưa tải ảnh.');const errors=[];let ok=0;for(const f of files){if(!/^(image\/(jpeg|png|webp|gif|heic|heif|avif)|video\/(mp4|quicktime|webm|x-m4v))$/i.test(f.type)||f.size>50*1024*1024){errors.push(f.name);continue;}try{const path=user.id+'/'+id+'/marketing/'+crypto.randomUUID()+'__'+f.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);const {error}=await client.storage.from(mediaBucket).upload(path,f,{contentType:f.type,upsert:false});if(error)throw error;ok++;}catch(e){errors.push(f.name+': '+e.message)}}alert('Đã tải '+ok+' tệp. '+errors.join(' | '));});

  });
}

function searchProperty(property, query) {
  const keys = ['id', 'propertyCode', 'name', 'address', 'street', 'mapSheet', 'parcel', 'summary', 'listingContent', 'contact', 'owner', 'phone', 'contactZalo', 'contactFacebook'];
  const text = lookupKey([...keys.map(key => property[key]), propertyLocation(property)].join(' '));
  return lookupKey(query).split(/\s+/).every(word => text.includes(word));
}

function customerFields(p) {
 const loc=savedLocation(p);
 const measure=(v,u)=>Number(v)>0?String(v)+' '+u:'';
 return [
 ['Loại BĐS',propertyType(p.type)],['Khu vực',[loc.ward,loc.province].filter(Boolean).join(', ')],['Tên đường',p.street],
 ['Giá bán',formatVnd(propertyPriceVnd(p))],['Diện tích đất',measure(p.landArea,'m²')],['Diện tích sàn',measure(p.floorArea,'m²')],
 ['Chiều ngang',measure(p.width,'m')],['Chiều dài',measure(p.length,'m')],
 ['Hướng',p.direction],['Pháp lý',legalType(p.legal)],['Mục đích sử dụng đất',p.landUse],
 ['Đường trước BĐS',measure(p.roadWidth,'m')],['Loại đường',p.roadConnection],['Số tầng',p.floors],['Phòng ngủ',p.bedrooms],['WC',p.bathrooms]
 ].filter(([,v])=>String(v??'').trim());
}
function exportForCustomerAt(index){
 if(!user||busy)return;const p=db.properties[index];if(!p)return;
 const fields=customerFields(p),dlg=$('dlg');
 dlg.innerHTML='<h2>Tổng quan BĐS gửi khách</h2><p class="muted">Chọn thông tin muốn chia sẻ. Kiểm tra bài mô tả để loại bỏ thông tin nội bộ trước khi gửi.</p><fieldset><legend>Thông tin sản phẩm</legend><div class="customer-grid">'+fields.map(([label,value],i)=>'<label class="export-choice"><input type="checkbox" data-customer="'+i+'" checked><span>'+esc(label)+': <b>'+esc(value)+'</b></span></label>').join('')+'</div></fieldset><label>Bài viết mô tả (có thể chỉnh trước khi gửi)<textarea id="customer-article" rows="6">'+esc(p.listingContent||p.summary||'')+'</textarea></label><label class="export-choice"><input type="checkbox" id="customer-include" checked> Kèm bài viết mô tả</label><label>Xem trước nội dung gửi khách<textarea id="customer-preview" rows="10" readonly></textarea></label><div class="toolbar"><button class="primary" id="customer-copy">Sao chép gửi khách</button><button id="customer-share">Chia sẻ</button><button id="customer-download">Tải TXT</button><button id="customer-close">Đóng</button></div><p id="customer-status" role="status"></p>';
 const preview=$('customer-preview'),article=$('customer-article');
 function update(){const lines=fields.filter((_,i)=>dlg.querySelector('[data-customer="'+i+'"]').checked).map(([k,v])=>k+': '+v);preview.value=['THÔNG TIN BẤT ĐỘNG SẢN',...lines,...($('customer-include').checked&&article.value.trim()?['','MÔ TẢ',article.value.trim()]:[])].join('\n')}
 dlg.oninput=update;dlg.onchange=update;update();
 $('customer-close').onclick=()=>dlg.close();
 $('customer-copy').onclick=async()=>{try{await navigator.clipboard.writeText(preview.value);$('customer-status').textContent='Đã sao chép. Có thể dán vào Zalo hoặc Facebook.'}catch{preview.focus();preview.select();$('customer-status').textContent='Hãy sao chép nội dung đã chọn.'}};
 $('customer-share').hidden=!navigator.share;$('customer-share').onclick=async()=>{try{await navigator.share({title:'Thông tin bất động sản',text:preview.value})}catch(e){if(e.name!=='AbortError')$('customer-status').textContent='Không chia sẻ được. Dùng nút sao chép.'}};
 $('customer-download').onclick=()=>downloadFile(['\ufeff',preview.value],'text/plain;charset=utf-8','Thong-tin-BDS-'+today()+'.txt');
 dlg.addEventListener('close',()=>{dlg.oninput=null;dlg.onchange=null},{once:true});dlg.showModal();
}

function inventorySummary(p) {
  const area = [p.landArea && 'Đất '+p.landArea+' m²', p.floorArea && 'Sàn '+p.floorArea+' m²'].filter(Boolean).join(' · ');
  const details = [area, p.direction, p.legal, p.road, p.roadWidth && 'Đường trước BĐS '+p.roadWidth+' m', p.bedrooms && p.bedrooms+' PN'].filter(Boolean).join(' · ');
  return [String(p.listingContent || p.summary || details || '').trim(), p.roadConnection].filter(Boolean).join(' · ');
}
function inventoryContact(p) {
  return [p.owner, p.senderRole, p.contact ?? [p.phone,p.contactZalo,p.contactFacebook].filter(Boolean).join(' / ')].filter(Boolean).join(' · ');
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

async function sharePropertyAt(index){
 if(!user||busy)return;const p=db.properties[index];if(!p)return;const dlg=$('dlg'),account=user.id;
 dlg.innerHTML='<h2>Gửi thông tin cho khách</h2><p class="muted">Kiểm tra nội dung trước khi gửi. Không chia sẻ giấy tờ nội bộ.</p><div id="share-photo"></div><label>Giá bán<input id="share-price" readonly value="'+esc(formatVnd(propertyPriceVnd(p)))+'"></label><label>Bài viết mô tả<textarea id="share-description" rows="8">'+esc(p.listingContent||p.summary||'')+'</textarea></label><div class="toolbar"><button class="primary" id="share-send" disabled>Chia sẻ ảnh và nội dung</button><button id="share-copy">Copy nội dung</button><button id="share-download" disabled>Tải ảnh</button><button id="share-close">Đóng</button></div><p id="share-status" role="status">Đang tìm ảnh đại diện...</p>';
 const photo=$('share-photo'),send=$('share-send'),status=$('share-status'),down=$('share-download'),desc=$('share-description'),price=$('share-price');let file=null,objectUrl='';
 const content=()=>[price.value?'Giá bán: '+price.value:'',desc.value.trim()].filter(Boolean).join('\n\n');
 $('share-close').onclick=()=>dlg.close();dlg.addEventListener('close',()=>{if(objectUrl)URL.revokeObjectURL(objectUrl)},{once:true});
 $('share-copy').onclick=async()=>{try{await navigator.clipboard.writeText(content());status.textContent='Đã sao chép nội dung.'}catch{desc.focus();desc.select();status.textContent='Sao chép mô tả và giá thủ công.'}};
 send.onclick=async()=>{if(!confirm('Đã kiểm tra nội dung không chứa thông tin nội bộ?'))return;const payload={title:'Thông tin bất động sản',text:content()};if(file&&navigator.canShare?.({files:[file]}))payload.files=[file];else if(file){status.textContent='Thiết bị không hỗ trợ chia sẻ ảnh trực tiếp. Hãy tải ảnh và copy nội dung.';return}try{await navigator.share(payload)}catch(e){if(e.name!=='AbortError')status.textContent='Không chia sẻ được. Hãy tải ảnh và copy nội dung.'}};
 down.onclick=()=>{if(file)downloadFile([file],file.type,file.name)};
 dlg.showModal();
 try{if(!/^[a-zA-Z0-9_-]+$/.test(p.id))throw Error('Mã nội bộ không hợp lệ');const storage=client.storage.from('property-media'),root=account+'/'+p.id+'/marketing';const {data,error}=await storage.list(root,{limit:100,sortBy:{column:'created_at',order:'asc'}});if(error)throw error;const image=(data||[]).find(f=>f.id&&(/^image\//.test(f.metadata?.mimetype||'')||/\.(jpg|jpeg|png|webp|gif|avif)$/i.test(f.name)));if(!image){status.textContent='Chưa có ảnh đại diện. Có thể chia sẻ văn bản.';return}const result=await storage.download(root+'/'+image.name);if(result.error)throw result.error;if(!photo.isConnected||!dlg.open||user?.id!==account)return;file=new File([result.data],image.name.replace(/^[a-f0-9-]+__/i,''),{type:result.data.type||image.metadata?.mimetype||'image/jpeg'});objectUrl=URL.createObjectURL(file);const img=document.createElement('img');img.src=objectUrl;img.alt='Ảnh đại diện gửi khách';img.style.cssText='max-width:100%;max-height:240px;object-fit:contain;border-radius:10px';photo.append(img);down.disabled=false;status.textContent='Ảnh đã sẵn sàng. Nếu không chia sẻ được, tải ảnh và copy nội dung.'}catch(e){status.textContent='Không tải được ảnh: '+e.message}finally{send.disabled=!navigator.share;if(!navigator.share)send.hidden=true}
}
