const vdbsHeaders = ['', '', 'Quận/Huyện', 'Xã/Phường', 'Đường phố', 'Diện tích (m²)', 'Số tầng',
  'Giá', 'Tiêu đề', 'Nội dung', 'Điện thoại đăng tin', 'Ảnh', 'Chiều dài (m)', 'Chiều rộng (m)'];
const vdbsPriceUnits = ['Triệu/m²', 'Triệu đồng', 'Tỷ đồng'];

function optionalNumber(value) {
  const parsed = Number(value);
  return value != null && String(value).trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : '';
}

function vdbsRow(property, unit, addressMode) {
  const title = String(property.listingTitle ?? '').trim();
  const content = String(property.listingContent ?? '').trim();
  const area = optionalNumber(property.area);
  const price = optionalNumber(property.price);
  if (!title || !content || !area || !price) return null;

  const exportPrice = unit === 'Triệu/m²' ? Number((price / area * 1000).toFixed(6))
    : unit === 'Triệu đồng' ? Number((price * 1000).toFixed(6)) : price;
  if (!Number.isFinite(exportPrice) || exportPrice <= 0) return null;

  const current = addressMode === 'current';
  return ['', '', current ? '' : property.oldDistrict, current ? property.ward : property.oldWard,
    property.street, area, optionalNumber(property.floors), exportPrice, title, content,
    property.listingPhone, property.listingPhotos, optionalNumber(property.length), optionalNumber(property.width)];
}

function exportVdbs() {
  if (!user || busy) return;
  if (!db.properties.length) return alert('Thêm sản phẩm trước khi xuất VDBS.');
  const choices = db.properties.map((property, index) => `<label class="export-choice">
    <input type="checkbox" name="product-${index}"> ${esc(property.name)} · ${esc(property.id)}
  </label>`).join('');
  modal('Xuất Excel VDBS', `
    <label>Địa danh trong file<select name="addressMode">
      <option value="old">Địa danh cũ (quận/huyện và phường/xã)</option>
      <option value="current">Địa danh hai cấp (cột quận/huyện để trống)</option>
    </select></label>
    ${sel('unit', 'Đơn vị giá dùng khi nạp VDBS', vdbsPriceUnits, vdbsPriceUnits[0])}
    <p class="muted">Khi nạp vào VDBS, chọn tỉnh/thành và đơn vị giá tương ứng, worksheet 1, từ dòng 3. Kiểm tra nội dung, điện thoại và ảnh đăng tin trước khi chia sẻ file.</p>
    <fieldset><legend>Sản phẩm xuất</legend><div class="export-choices">${choices}</div></fieldset>
  `, values => {
    const selected = db.properties.filter((_, index) => values[`product-${index}`] === 'on');
    if (!selected.length) {
      alert('Chọn ít nhất một sản phẩm.');
      return false;
    }
    const provinceKey = values.addressMode === 'current' ? 'province' : 'oldProvince';
    const provinces = new Set(selected.map(property => String(property[provinceKey] ?? '').trim().toLowerCase()).filter(Boolean));
    if (provinces.size > 1) {
      alert('Mỗi file VDBS dùng chung một tỉnh/thành. Hãy chọn lại sản phẩm theo tỉnh/thành.');
      return false;
    }
    const rows = selected.map(property => vdbsRow(property, values.unit, values.addressMode));
    const incomplete = selected.filter((_, index) => !rows[index]);
    if (incomplete.length) {
      alert('Bổ sung tiêu đề, nội dung, diện tích chính và giá đăng hợp lệ cho: ' + incomplete.map(property => property.name).join(', '));
      return false;
    }
    const data = vdbsWorkbook([[], vdbsHeaders, ...rows]);
    downloadFile(data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `VDBS-nhap-tin-${today()}.xlsx`);
  }, 'Tải Excel');
}

const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNamespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';

function xmlText(value) {
  // Keep only code points allowed in XML 1.0, including Vietnamese accents and emoji.
  return String(value).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
}

function vdbsWorkbook(rows) {
  const sheetRows = rows.map((row, rowIndex) => {
    const number = rowIndex + 1;
    const cells = row.map((value, index) => {
      if (value == null || value === '') return '';
      const coordinate = String.fromCharCode(65 + index) + number;
      return typeof value === 'number' ? `<c r="${coordinate}"><v>${value}</v></c>`
        : `<c r="${coordinate}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
    }).join('');
    return `<row r="${number}">${cells}</row>`;
  }).join('');
  return zipTextFiles({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
    </Types>`,
    '_rels/.rels': `<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${relationshipNamespace}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${sheetNamespace}" xmlns:r="${relationshipNamespace}"><sheets><sheet name="Nhập tin VDBS" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${relationshipNamespace}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${sheetNamespace}"><dimension ref="A1:N${rows.length}"/><sheetData>${sheetRows}</sheetData></worksheet>`,
  });
}

function zipTextFiles(files) {
  const encoder = new TextEncoder();
  const local = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [name, value] of Object.entries(files)) {
    const path = encoder.encode(name);
    const data = encoder.encode(xmlHeader + value);
    let crc = 0xffffffff;
    for (const byte of data) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }

    // ZIP store format. The 26-byte file record is shared by both headers.
    const record = new DataView(new ArrayBuffer(26));
    record.setUint16(0, 20, true);
    record.setUint16(8, 33, true); // DOS date 1980-01-01
    record.setUint32(10, ~crc, true);
    record.setUint32(14, data.length, true);
    record.setUint32(18, data.length, true);
    record.setUint16(22, path.length, true);

    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    new Uint8Array(header.buffer).set(new Uint8Array(record.buffer), 4);
    local.push(header.buffer, path, data);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer).set(new Uint8Array(record.buffer), 6);
    entry.setUint32(42, offset, true);
    directory.push(entry.buffer, path);
    offset += header.byteLength + path.length + data.length;
    directorySize += entry.byteLength + path.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, directory.length / 2, true);
  end.setUint16(10, directory.length / 2, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return [...local, ...directory, end.buffer];
}

function downloadFile(parts, type, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(parts, {type}));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
