const dongNaiCity = 'Thành phố Đồng Nai';
// NQ 1662/NQ-UBTVQH15, 237/NQ-UBTVQH16, 30/2026/QH16; cross-checked with QĐ 408/2026/QĐ-UBND.
const dongNaiWards = [
  'An Lộc', 'Bảo Vinh', 'Biên Hòa', 'Bình Long', 'Bình Lộc', 'Bình Phước', 'Chơn Thành', 'Dầu Giây',
  'Đồng Phú', 'Đồng Xoài', 'Hàng Gòn', 'Hố Nai', 'Lộc Ninh', 'Long Bình', 'Long Hưng', 'Long Khánh',
  'Long Thành', 'Minh Hưng', 'Nhơn Trạch', 'Phước Bình', 'Phước Long', 'Phước Tân', 'Tam Hiệp', 'Tam Phước',
  'Tân Khai', 'Tân Phú', 'Tân Triều', 'Trấn Biên', 'Trảng Bom', 'Trảng Dài', 'Trị An', 'Xuân Lập', 'Xuân Lộc',
].map(name => 'Phường ' + name);
const dongNaiCommunes = [
  'An Phước', 'An Viễn', 'Bàu Hàm', 'Bình An', 'Bình Minh', 'Bình Tân', 'Bom Bo', 'Bù Đăng', 'Bù Gia Mập',
  'Cẩm Mỹ', 'Đa Kia', 'Đại Phước', 'Đak Lua', 'Đak Nhau', 'Đăk Ơ', 'Định Quán', 'Đồng Tâm', 'Gia Kiệm',
  'Hưng Phước', 'Hưng Thịnh', 'La Ngà', 'Lộc Hưng', 'Lộc Quang', 'Lộc Tấn', 'Lộc Thành', 'Lộc Thạnh',
  'Long Hà', 'Long Phước', 'Minh Đức', 'Nam Cát Tiên', 'Nghĩa Trung', 'Nha Bích', 'Phú Hòa', 'Phú Lâm',
  'Phú Lý', 'Phú Nghĩa', 'Phú Riềng', 'Phú Trung', 'Phú Vinh', 'Phước An', 'Phước Sơn', 'Phước Thái',
  'Sông Ray', 'Tà Lài', 'Tân An', 'Tân Hưng', 'Tân Lợi', 'Tân Quan', 'Tân Tiến', 'Thanh Sơn',
  'Thiện Hưng', 'Thọ Sơn', 'Thống Nhất', 'Thuận Lợi', 'Xuân Bắc', 'Xuân Định', 'Xuân Đông', 'Xuân Đường',
  'Xuân Hòa', 'Xuân Phú', 'Xuân Quế', 'Xuân Thành',
].map(name => 'Xã ' + name);
const dongNaiUnits = [...dongNaiWards, ...dongNaiCommunes];
const propertyTypes = ['', 'Đất', 'Nhà', 'Kho xưởng', 'Chung cư'];
const legalTypes = ['', 'Sổ riêng', 'Sổ chung', 'Giấy tay', 'Hợp đồng mua bán (HĐMB)'];

function lookupKey(value) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();
}

function isDongNai(value) {
  return /^(?:(?:tinh|thanh pho|tp\.?)\s+)?dong nai$/.test(lookupKey(value));
}

function dongNaiUnit(value) {
  const exactName = text => String(text ?? '').trim().normalize('NFC').toLowerCase().replace(/^(?:phường |xã |[px]\.\s*)/, '');
  const exact = dongNaiUnits.find(name => exactName(name) === exactName(value));
  if (exact) return exact;
  const key = lookupKey(value).replace(/^(?:phuong |xa |[px]\.\s*)/, '');
  const matches = dongNaiUnits.filter(name => lookupKey(name).replace(/^(phuong|xa) /, '') === key);
  return matches.length === 1 ? matches[0] : '';
}

function savedLocation(item) {
  const province = String(item.province || item.oldProvince || '').trim();
  const visibleRegion = String(item.region ?? '');
  const matchingRegion = visibleRegion.match(/\b(?:phường|xã)\s+([^,\n]+),\s*(?:(?:TP\.?|thành phố|tỉnh)\s+)?Đồng Nai\b/iu)?.[1];
  const ward = item.ward || matchingRegion || '';
  if (province && !isDongNai(province)) return {province, ward: item.ward || ''};
  // Resolution 1662, item 68, merges these four former wards into Biên Hòa.
  const previousWard = lookupKey(ward || item.oldWard).replace(/^(?:phuong |[px]\.\s*)/, '').replace(/\s*\(?cu\)?$/, '');
  const bienHoa = ['buu hoa', 'hoa an', 'tan hanh', 'tan van'].includes(previousWard) ? 'Phường Biên Hòa' : '';
  return {province: dongNaiCity, ward: dongNaiUnit(ward) || bienHoa};
}

function propertyCodeText(value) {
  return String(value ?? '').trim().replace(/\./g, '');
}

function propertyCodeKey(value) {
  return propertyCodeText(value).toUpperCase();
}

function removePropertyCodeDots(inventory) {
  let changed = 0;
  for (const property of inventory.properties) {
    if (typeof property.propertyCode !== 'string' || !property.propertyCode.includes('.')) continue;
    property.propertyCode = property.propertyCode.replace(/\./g, '');
    changed++;
  }
  return changed;
}

function propertyLocation(item) {
  const {province, ward} = savedLocation(item);
  return [ward, province].filter(Boolean).join(', ');
}

function locationFields(item) {
  const {province, ward} = savedLocation(item);
  return field('province', 'Tỉnh / thành phố', province) + `
    <label>Xã / phường<input name="ward" list="dong-nai-units" value="${esc(ward)}" placeholder="Chọn hoặc gõ tên xã / phường" autocomplete="off"></label>
    <datalist id="dong-nai-units">${dongNaiUnits.map(name => `<option value="${name}"></option>`).join('')}</datalist>`;
}

function normalizeLocation(values) {
  const province = values.province?.trim() || dongNaiCity;
  const ward = values.ward?.trim() || '';
  if (isDongNai(province) && ward && !dongNaiUnit(ward)) {
    alert('Chọn một xã hoặc phường hiện hành của thành phố Đồng Nai.');
    return false;
  }
  values.province = isDongNai(province) ? dongNaiCity : province;
  values.ward = isDongNai(province) ? dongNaiUnit(ward) : ward;
  return true;
}

function propertyType(value) {
  const key = lookupKey(value);
  if (['can ho', 'chung cu', 'can ho chung cu', 'studio'].includes(key)) return 'Chung cư';
  if (['nha', 'nha o', 'nha rieng', 'nha mat pho', 'nha pho', 'biet thu'].includes(key)) return 'Nhà';
  if (['nha xuong', 'kho xuong', 'kho, nha xuong'].includes(key)) return 'Kho xưởng';
  if (['dat', 'dat nen'].includes(key)) return 'Đất';
  // Keep unsupported legacy categories unclassified until the owner reviews them.
  return '';
}

function propertyUnitArea(property) {
  const type = propertyType(property.type);
  const land = Number(String(property.landArea ?? '').replace(',', '.'));
  const floor = Number(String(property.floorArea ?? '').replace(',', '.'));
  if (type === 'Nhà' || type === 'Chung cư') return floor > 0 && Number.isFinite(floor) ? {area:floor, label:'sàn'} : null;
  if (land > 0 && Number.isFinite(land)) return {area:land, label:'đất'};
  return type === 'Kho xưởng' && floor > 0 && Number.isFinite(floor) ? {area:floor, label:'sàn'} : null;
}

function propertyUnitPrice(price, size) {
  const unit = price > 0 && size ? price / size.area : null;
  return Number.isFinite(unit) ? unit : null;
}

function legalType(value) {
  const key = lookupKey(value);
  if (/^(?:so(?: hong| do)? rieng|shr)$/.test(key)) return 'Sổ riêng';
  if (/^so(?: hong| do)? chung$/.test(key)) return 'Sổ chung';
  if (key === 'giay tay') return 'Giấy tay';
  if (/^(hdmb|hop dong mua ban(?: \(hdmb\))?)$/.test(key)) return 'Hợp đồng mua bán (HĐMB)';
  return '';
}

function validVnd(value) {
  const amount = Number(value);
  return String(value ?? '').trim() && Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

function propertyPriceVnd(item, key = 'price') {
  if (Object.hasOwn(item, `${key}Vnd`)) return validVnd(item[`${key}Vnd`]);
  if (!String(item[key] ?? '').trim()) return null;
  return validVnd(Math.round(Number(item[key]) * 1_000_000_000));
}

const vndFormatter = new Intl.NumberFormat('vi-VN');
function formatVnd(amount) {
  return amount === null ? '' : `${vndFormatter.format(amount)} VNĐ`;
}
