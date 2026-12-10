const propertySections = [
  ['Thông tin chung', [
    ['name', 'Tên sản phẩm'], ['region', 'Khu vực (dữ liệu cũ)'],
    ['type', 'Loại', ['Nhà', 'Đất', 'Căn hộ', 'Nhà xưởng']],
    ['status', 'Giao dịch', ['Đang bán', 'Đã cọc', 'Đã bán', 'Ngừng bán']],
  ]],
  ['Địa chỉ', [
    ['province', 'Tỉnh / thành phố hiện tại'], ['ward', 'Phường / xã / đặc khu hiện tại'],
    ['street', 'Tên đường dùng để đăng tin'], ['address', 'Địa chỉ đầy đủ (nội bộ)'],
    ['oldProvince', 'Tỉnh / thành phố cũ'], ['oldDistrict', 'Quận / huyện / TP thuộc tỉnh cũ'],
    ['oldWard', 'Phường / xã cũ'], ['map', 'Link Google Maps (nội bộ)', 'url'],
  ]],
  ['Thửa đất và diện tích', [
    ['mapSheet', 'Số tờ'], ['parcel', 'Số thửa'],
    ['area', 'Diện tích chính dùng để đăng tin (m²)', 'number'], ['landArea', 'Diện tích đất (m²)', 'number'],
    ['floorArea', 'Diện tích sàn (m²)', 'number'], ['residentialArea', 'Diện tích thổ cư (m²)', 'number'],
    ['length', 'Chiều dài (m)', 'number'], ['width', 'Chiều rộng (m)', 'number'],
    ['direction', 'Hướng nhà / đất', ['', 'Đông', 'Tây', 'Nam', 'Bắc', 'Đông Bắc', 'Đông Nam', 'Tây Bắc', 'Tây Nam']],
  ]],
  ['Pháp lý và quy hoạch', [
    ['legal', 'Pháp lý'], ['planning', 'Thông tin quy hoạch', 'textarea'],
  ]],
  ['Đường và công năng', [
    ['road', 'Đường tiếp cận'], ['roadWidth', 'Bề rộng đường / hẻm (m)', 'number'],
    ['floors', 'Số tầng', 'number'], ['bedrooms', 'Phòng ngủ', 'number'],
    ['bathrooms', 'Phòng vệ sinh', 'number'], ['layout', 'Công năng và hiện trạng', 'textarea'],
  ]],
  ['Chủ nhà và ghi chú nội bộ', [
    ['owner', 'Chủ nhà'], ['phone', 'Điện thoại chủ nhà', 'tel'],
    ['photos', 'Link thư mục ảnh nội bộ', 'url'], ['notes', 'Ghi chú nội bộ', 'textarea'],
  ]],
  ['Giá và hoa hồng', [
    ['price', 'Giá đăng (tỷ đồng)', 'number'], ['minimumPrice', 'Giá chốt tối thiểu nội bộ (tỷ đồng)', 'number'],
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
  const values = property || {type: 'Nhà', status: 'Đang bán'};
  const groups = propertySections.map(([title, fields]) => {
    return `<fieldset class="property-fields"><legend>${title}</legend>${fields.map(spec => propertyField(values, spec)).join('')}</fieldset>`;
  }).join('');
  modal('Thông tin bất động sản', groups, values => {
    values.name = values.name.trim();
    if (!values.name || !(Number(values.area) > 0) || !(Number(values.price) > 0)) {
      alert('Nhập tên, diện tích chính và giá đăng lớn hơn 0.');
      return false;
    }
    if (values.landArea && values.residentialArea && Number(values.residentialArea) > Number(values.landArea)) {
      alert('Diện tích thổ cư phải nhỏ hơn hoặc bằng diện tích đất.');
      return false;
    }
    if (property) Object.assign(property, values);
    else db.properties.push({...values, id: uid()});
    save();
  });
}

function propertyLocation(property) {
  const current = [property.ward, property.province].filter(Boolean).join(', ');
  const old = [property.oldWard, property.oldDistrict, property.oldProvince].filter(Boolean).join(', ');
  return current || old || property.region || '';
}

function searchProperty(property, query) {
  const keys = ['id', 'name', 'region', 'address', 'province', 'ward', 'street', 'oldProvince', 'oldDistrict', 'oldWard', 'mapSheet', 'parcel'];
  const text = keys.map(key => property[key] ?? '').join(' ').toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(word => text.includes(word));
}
