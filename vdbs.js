const vdbsHeaders = ['Ngày đăng', 'Ca đăng', 'Quận/Huyện', 'Xã/Phường', 'Đường phố', 'Diện tích m²',
  'Số tầng', 'Giá (triệu/m²)', 'Tiêu đề', 'Nội dung', 'Điện thoại', 'Ảnh', 'Chiều dài (m)', 'Chiều rộng (m)'];
const defaultListingPhone = '0911616171';
const exportPhotoLimit = 80 * 1024 * 1024;
const vdbsTitle = 'TIN ĐĂNG BẤT ĐỘNG SẢN';

function optionalNumber(value) {
  const parsed = Number(value);
  return value != null && String(value).trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : '';
}

function listingDecimal(value) {
  return Number(value.replace(',', '.'));
}

function listingFacts(value) {
  const text = lookupKey(value);
  const prices = [];
  for (const [index, line] of text.split('\n').entries()) {
    if (index && !/\bgia(?: ban| chao)?[ \t]*:/u.test(line)) continue;
    for (const entry of line.matchAll(/\b(\d+(?:[.,]\d+)?)\s*ty(?:(?:[ \t]+(\d{1,3})[ \t]*trieu\b)|(\d{1,3})(?!\d))?/g)) {
      const [, billions, tail, shorthand] = entry;
      if (/\b(?:duoi|tren|tu|giam|hon|tiet kiem)[ \t]*$/.test(line.slice(0, entry.index))) continue;
      const extra = tail ? Number(tail) * 1e6 : shorthand ? Number('0.' + shorthand) * 1e9 : 0;
      prices.push(Math.round(listingDecimal(billions) * 1e9 + extra));
    }
  }
  const area = [...text.matchAll(/(?:^|\n)[^\p{L}\d]*(?:dien tich(?: dat)?|dt)[ \t]*:?[ \t]*(\d+(?:[.,]\d+)?)\s*m(?:2|²)(?!\w)/gu)].map(m => listingDecimal(m[1]));
  const layout = [
    ...text.matchAll(/\b(?:(\d{1,2})\s*)?(?:tang\s+)?tret[ \t]*[,;+]?[ \t]*(\d{1,2})\s*(?:lau|l)(?!\w)/g),
    ...text.matchAll(/\b(\d{1,2})t\s*(\d{1,2})l\b/g),
  ];
  const floors = layout.length ? layout.map(m => Number(m[1] || 1) + Number(m[2]))
    : [...text.matchAll(/\b(\d{1,2})\s*tang\b(?!\s+(?:ham|thu\s+\d))/g)].map(m => Number(m[1]));
  const width = [...text.matchAll(/\bngang[ \t]*:?[ \t]*(\d+(?:[.,]\d+)?)\s*m\b/g)].map(m => listingDecimal(m[1]));
  const length = [...text.matchAll(/\bdai[ \t]*:?[ \t]*(\d+(?:[.,]\d+)?)\s*m\b/g)].map(m => listingDecimal(m[1]));
  for (const [, wide, long] of text.matchAll(/\b(\d+(?:[.,]\d+)?)\s*m?\s*[x×*]\s*(\d+(?:[.,]\d+)?)(?=\s*m\b|\s*\))/g)) {
    width.push(listingDecimal(wide));
    length.push(listingDecimal(long));
  }
  return {prices, area, floors, width, length, upper: layout.map(m => Number(m[2]))};
}

function vdbsRow(property, photo, photoFailed = false) {
  const title = String(property.listingTitle ?? '').trim();
  const content = String(property.listingContent ?? property.summary ?? '').trim();
  const area = optionalNumber((propertyType(property.type) === 'Chung cư' ? property.floorArea : property.landArea) || property.area);
  const price = propertyPriceVnd(property);
  const exportPrice = area > 0 && price > 0 ? Number((price / area / 1e6).toFixed(6)) : '';
  const length = optionalNumber(property.length);
  const width = optionalNumber(property.width);
  const floors = optionalNumber(property.floors);
  const red = new Set(photoFailed ? [11] : []);
  const titleFacts = listingFacts(title), bodyFacts = listingFacts(content);
  const totalFloors = [...new Set([...titleFacts.floors, ...bodyFacts.floors])];
  const upperFloors = [...new Set([...titleFacts.upper, ...bodyFacts.upper])];
  const exportFloors = totalFloors.length === 1 && (floors === '' || upperFloors.includes(floors)) ? totalFloors[0] : floors;
  function compare(key, value, column, related = []) {
    const sources = [titleFacts, bodyFacts];
    const all = [...new Set(sources.flatMap(source => source[key]))];
    const conflictingSources = all.length > 1;
    const mismatches = sources.map(source => source[key].some(number => value !== '' && value != null && Math.abs(value - number) > 1e-8));
    if (!conflictingSources && !mismatches.some(Boolean)) return;
    red.add(column);
    related.forEach(index => red.add(index));
    sources.forEach((source, index) => {
      if (source[key].length && (mismatches[index] || conflictingSources)) red.add(8 + index);
    });
  }
  compare('prices', price, 7);
  compare('area', area, 5, [7]);
  compare('floors', floors, 6);
  compare('length', length, 12);
  compare('width', width, 13);
  return {
    cells: ['', '', '', savedLocation(property).ward, property.street, area, exportFloors, exportPrice, title, content,
      property.listingPhone ?? defaultListingPhone, photo ?? property.listingPhotos ?? '', length, width],
    red,
  };
}

async function prepareVdbspRows(selected, folder, storage, account) {
  const pictures = new Map();
  const rows = [];
  let totalSize = 0, missing = 0;
  for (const [index, property] of selected.entries()) {
    if (Object.hasOwn(property, 'listingPhoto')) {
      const filename = String(property.listingPhoto || '');
      if (!filename) {
        rows.push(vdbsRow(property, ''));
        continue;
      }
      if (!listingPhotoName.test(filename) || !/^[a-zA-Z0-9_-]+$/.test(property.id)) {
        missing++;
        rows.push(vdbsRow(property, '', true));
        continue;
      }
      const {data, error} = await storage.download(account + '/' + property.id + '/marketing/' + filename);
      if (error || !data) {
        const status = Number(error?.status ?? error?.statusCode ?? error?.context?.status);
        if (![400, 404].includes(status)) throw Error(error?.message || 'Chưa tải được ảnh đăng.');
        missing++;
        rows.push(vdbsRow(property, '', true));
        continue;
      }
      totalSize += data.size;
      if (totalSize > exportPhotoLimit) throw Error('Tổng ảnh vượt 80 MB. Chọn ít BĐS hơn cho một lần xuất.');
      const image = 'anh-' + (index + 3) + '.' + filename.split('.').at(-1).toLowerCase();
      const relative = 'Anh/' + image;
      pictures.set(relative, new Uint8Array(await data.arrayBuffer()));
      rows.push(vdbsRow(property, folder + '\\Anh\\' + image));
    } else {
      rows.push(vdbsRow(property));
    }
  }
  return {rows, pictures, missing};
}

function exportVdbs() {
  if (!user || busy) return;
  if (!db.properties.length) return alert('Thêm sản phẩm trước khi xuất VDBSP.');
  const account = user.id;
  const properties = db.properties.slice();
  const choices = properties.map((property, index) => '<label class="export-choice">'
    + '<input type="checkbox" name="product-' + index + '"> '
    + esc(property.propertyCode || property.name) + (property.listingPhoto ? ' · Có ảnh đăng' : '') + '</label>').join('');
  modal('Xuất Excel VDBSP', '<p class="muted">Mẫu 14 cột, dữ liệu bắt đầu từ dòng 3. Giá tính theo triệu/m². Ô thiếu để trống, ô có thông tin lệch tô đỏ.</p>'
    + '<fieldset><legend>Sản phẩm xuất</legend><div class="export-choices">' + choices + '</div></fieldset>'
    + '<label id="vdbsp-image-folder" hidden>Thư mục giải nén trên Windows<input name="photoFolder" placeholder="D:\\VDBSP" autocomplete="off"></label>'
    + '<p class="muted" id="vdbsp-image-help" hidden>Giải nén bộ ảnh vào đúng thư mục đã nhập để cột Ảnh dùng được khi nạp tin.</p>'
    + '<p id="vdbsp-status" role="status"></p><div class="toolbar" id="vdbsp-downloads"></div>', values => {
    const selected = properties.filter((_, index) => values['product-' + index] === 'on');
    if (!selected.length) {
      alert('Chọn ít nhất một sản phẩm.');
      return false;
    }
    if (new Set(selected.map(p => lookupKey(savedLocation(p).province))).size > 1) {
      alert('Mỗi file VDBSP dùng chung một tỉnh/thành. Hãy chọn lại sản phẩm theo tỉnh/thành.');
      return false;
    }
    const wantsPhoto = selected.some(property => property.listingPhoto);
    const root = String(values.photoFolder || '').trim();
    if (wantsPhoto && !/^[a-z]:\\(?:[^<>:"/\\|?*\u0000-\u001f]+\\)*[^<>:"/\\|?*\u0000-\u001f]*$/i.test(root)) {
      alert('Nhập đường dẫn thư mục Windows, ví dụ D:\\VDBSP.');
      return false;
    }
    const dlg = $('dlg'), form = dlg.querySelector('form');
    const status = $('vdbsp-status'), downloads = $('vdbsp-downloads');
    const button = form.querySelector('button.primary');
    const active = () => form.isConnected && dlg.open && user?.id === account;
    button.disabled = true;
    downloads.replaceChildren();
    status.textContent = 'Đang chuẩn bị file…';
    prepareVdbspRows(selected, root.replace(/\\+$/, ''), wantsPhoto ? client.storage.from(mediaBucket) : null, account).then(result => {
      if (!active()) return;
      const {rows, pictures, missing} = result;
      const workbook = vdbsWorkbook(rows);
      const filename = 'VDBSP-nhap-tin-' + today() + '.xlsx';
      if (!pictures.size) downloadFile(workbook, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename);
      else {
        const excel = document.createElement('button'), archive = document.createElement('button');
        excel.type = archive.type = 'button';
        excel.textContent = 'Tải riêng Excel';
        archive.textContent = 'Tải Excel và ảnh (ZIP)';
        excel.onclick = () => downloadFile(workbook, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename);
        archive.onclick = async () => {
          archive.disabled = true;
          try {
            const file = new Uint8Array(await new Blob(workbook).arrayBuffer());
            const zip = zipFiles(new Map([[filename, file], ...pictures]));
            if (active()) downloadFile(zip, 'application/zip', filename.replace(/\.xlsx$/, '.zip'));
          } catch (error) {
            if (active()) status.textContent = 'Chưa tạo được ZIP: ' + error.message;
          } finally {
            archive.disabled = false;
          }
        };
        downloads.append(archive, excel);
      }
      const marked = rows.filter(row => row.red.size).length;
      status.textContent = 'Đã tạo ' + rows.length + ' dòng.'
        + (marked ? ' ' + marked + ' dòng có ô cần rà lại.' : '')
        + (missing ? ' ' + missing + ' ảnh không còn hoặc không đọc được.' : '');
    }).catch(error => {
      if (active()) status.textContent = 'Chưa xuất được: ' + error.message;
    }).finally(() => {
      button.disabled = false;
    });
    return false;
  }, 'Tạo Excel');
  const form = $('dlg').querySelector('form');
  form.addEventListener('change', () => {
    const checked = properties.some((property, index) => property.listingPhoto && form.elements['product-' + index].checked);
    $('vdbsp-image-folder').hidden = $('vdbsp-image-help').hidden = !checked;
  });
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
  const widths = [14, 12, 19, 22, 24, 16, 12, 18, 48, 76, 16, 44, 16, 16];
  return buildXlsxWorkbook([[vdbsTitle], vdbsHeaders, ...rows.map(row => row.cells)], {
    sheetName: 'Đăng tin VDBSP',
    columnCount: vdbsHeaders.length,
    columns: widths.map((width, index) => ({width, text: index === 10})),
    flags: rows.map(row => row.red),
    headingRows: 2,
  });
}

function buildXlsxWorkbook(rows, {sheetName, columnCount, columns = [], flags = null, headingRows = 1}) {
  const sheetRows = rows.map((row, rowIndex) => {
    const number = rowIndex + 1;
    const cells = row.map((value, index) => {
      const flagged = flags?.[rowIndex - headingRows]?.has(index);
      const wrap = flags && rowIndex >= headingRows && [8, 9].includes(index);
      const style = flagged ? (wrap ? ' s="4"' : ' s="2"') : wrap ? ' s="3"' : '';
      const coordinate = String.fromCharCode(65 + index) + number;
      if (value == null || value === '') return flagged ? `<c r="${coordinate}"${style}/>` : '';
      return typeof value === 'number' ? `<c r="${coordinate}"${style}><v>${value}</v></c>`
        : `<c r="${coordinate}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
    }).join('');
    return `<row r="${number}">${cells}</row>`;
  }).join('');
  const lastColumn = String.fromCharCode(64 + columnCount);
  const bookViews = columns.length ? '<bookViews><workbookView/></bookViews>' : '';
  const sheetViews = columns.length
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headingRows}" topLeftCell="A${headingRows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '';
  const sheetCols = columns.length ? '<cols>' + columns.map(({width, text}, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"${text ? ' style="1"' : ''}/>`).join('') + '</cols>' : '';
  const hasTextStyle = !!flags || columns.some(column => column.text);
  const styleType = hasTextStyle ? '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' : '';
  const styleRelation = hasTextStyle ? `<Relationship Id="rId2" Type="${relationshipNamespace}/styles" Target="styles.xml"/>` : '';
  const styles = hasTextStyle ? {
    'xl/styles.xml': `<styleSheet xmlns="${sheetNamespace}">
      <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FFA61B1B"/><name val="Calibri"/></font></fonts>
      <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDE8E7"/><bgColor indexed="64"/></patternFill></fill></fills>
      <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="5">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
        <xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
        <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
        <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
      </cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`,
  } : {};
  return zipTextFiles({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${styleType}
    </Types>`,
    '_rels/.rels': `<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${relationshipNamespace}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${sheetNamespace}" xmlns:r="${relationshipNamespace}">${bookViews}<sheets><sheet name="${xmlText(sheetName).replace(/"/g, '&quot;')}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${relationshipNamespace}/worksheet" Target="worksheets/sheet1.xml"/>${styleRelation}</Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${sheetNamespace}"><dimension ref="A1:${lastColumn}${rows.length}"/>${sheetViews}${sheetCols}<sheetData>${sheetRows}</sheetData>${flags ? '<mergeCells count="1"><mergeCell ref="A1:N1"/></mergeCells>' : ''}</worksheet>`,
    ...styles,
  });
}

function zipTextFiles(files) {
  const encoder = new TextEncoder();
  return zipFiles(new Map(Object.entries(files).map(([name, contents]) => [name, encoder.encode(xmlHeader + contents)])));
}

function zipFiles(files) {
  const encoder = new TextEncoder();
  const local = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [name, data] of files) {
    const path = encoder.encode(name);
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
