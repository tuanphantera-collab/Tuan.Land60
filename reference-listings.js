const listingHosts = new Set(['batdongsan.com.vn', 'chotot.com', 'nha.chotot.com', 'nhatot.com', 'muaban.net', 'alonhadat.com.vn']);
const listingFields = [
  ['title', 'Tiêu đề'], ['region', 'Khu vực'], ['price', 'Giá rao và đơn vị'],
  ['area', 'Diện tích (m²)'], ['type', 'Loại bất động sản'], ['direction', 'Hướng'], ['legal', 'Pháp lý'],
];
const listingFragment = '#nhap-tin=';

function listingUrl(input) {
  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^www\./, '');
    if (url.protocol !== 'https:' || !listingHosts.has(host) || url.username || url.password || url.port || url.pathname === '/') return '';
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    }
    return url.href;
  } catch {
    return '';
  }
}

// Shared by clipboard import and the bookmark used on the listing page.
function listingValues(title, text, usePublishedPrice = false) {
  const lines = String(text || '').split(/\n/).map(line => line.trim()).filter(Boolean);
  const labelled = label => {
    const match = lines.findIndex(line => new RegExp(`^(${label})\\s*(:|$)`, 'iu').test(line));
    if (match < 0) return '';
    const inline = lines[match].replace(new RegExp(`^(${label})\\s*:?\\s*`, 'iu'), '');
    const value = inline || lines[match + 1] || '';
    return value.length <= 160 ? value : '';
  };
  const currency = /(?:\d[\d.,]*\s*(?:tỷ(?:\s+\d{1,3}(?:\s*(?:triệu|tr))?)?|triệu|tr|nghìn|ngàn|đồng|VNĐ|đ)(?![\p{L}\p{N}])(?:\s*\/\s*(?:m[²2]|tháng|năm|lô))?|thỏa thuận)/iu;
  const dimension = /\d[\d.,]*\s*m[²2](?![\p{L}\p{N}])/iu;
  const officialPrice = label => {
    const pattern = new RegExp(`^${label}(?:\\s*:\\s*|\\s+(?=\\d|thỏa thuận)|$)`, 'iu');
    for (const [index, line] of lines.entries()) {
      if (!pattern.test(line)) continue;
      const value = line.replace(pattern, '') || lines[index + 1] || '';
      const match = value.match(currency);
      if (match?.index === 0) return match[0];
    }
    return '';
  };
  const price = usePublishedPrice
    ? officialPrice('khoảng giá') || officialPrice('mức giá')
    : (labelled('mức giá|giá(?: bán| thuê| rao)?') || title).match(currency)?.[0] || '';
  const areaLabel = labelled('diện tích(?: đất| sử dụng| sàn)?');
  const area = /^\d[\d.,]*$/.test(areaLabel) ? areaLabel : (areaLabel || title).match(dimension)?.[0] || '';
  return {
    title: (title || lines[0] || '').slice(0, 240),
    region: labelled('khu vực|vị trí|địa chỉ'),
    price,
    area: area.replace(/\s*m[²2]$/iu, ''),
    type: labelled('loại hình(?: bất động sản)?|loại bất động sản|loại nhà đất'),
    direction: labelled('hướng(?: nhà| đất| cửa chính)?'),
    legal: labelled('pháp lý|giấy tờ pháp lý'),
  };
}

function bookmarkReadListing(destination, domains, readValues) {
  const host = location.hostname.replace(/^www\./, '');
  if (!domains.includes(host) || location.pathname === '/') {
    alert('Hãy mở một tin riêng lẻ trên website bất động sản được hỗ trợ.');
    return;
  }
  const content = document.querySelector('main') || document.body;
  const title = content.querySelector('h1')?.innerText || document.querySelector('meta[property="og:title"]')?.content || document.title;
  const values = readValues(title, content.innerText.slice(0, 60000), host === 'batdongsan.com.vn');
  const source = new URL(location.href);
  source.hash = '';
  location.assign(destination + '#nhap-tin=' + encodeURIComponent(JSON.stringify({...values, source: source.href})));
}

function takeListingDraft() {
  if (!location.hash?.startsWith(listingFragment)) return null;
  const payload = location.hash.slice(listingFragment.length);
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const decoded = JSON.parse(decodeURIComponent(payload));
    const source = listingUrl(decoded.source);
    if (!source) return null;
    return {
      source,
      ...Object.fromEntries(listingFields.map(([key]) => [key, typeof decoded[key] === 'string' ? decoded[key].slice(0, 240) : ''])),
    };
  } catch {
    return null;
  }
}

let pendingListing = takeListingDraft();

function showListingDraft() {
  if (!pendingListing || $('workspace').hidden) return;
  const draft = pendingListing;
  pendingListing = null;
  go('Tin tham khảo');
  editReferenceListing(draft);
}

function referenceListings() {
  const rows = (db.referenceListings || []).map((item, index) => `<tr>
    <td>${esc(item.title || 'Chưa có tiêu đề')} ${safeLink(item.source, 'Mở tin gốc ↗')}</td>
    <td>${esc(item.region)}</td><td>${esc(item.price)}</td><td>${esc(item.area)}</td>
    <td><button onclick="editReferenceListingAt(${index})">Sửa</button></td>
  </tr>`).join('');
  const destination = new URL('./', location.href).href;
  const code = `(${bookmarkReadListing})(${JSON.stringify(destination)},${JSON.stringify([...listingHosts])},${listingValues})`;
  const bookmark = 'javascript:' + encodeURIComponent(code);
  return `<section>
    <h2>Tin tham khảo</h2>
    <div class="toolbar"><button class="primary" onclick="prepareReferenceListing()">+ Nhập một tin</button></div>
    <details><summary>Lấy thông tin từ trang đang mở</summary>
      <p>Trên máy tính, kéo nút dưới đây lên thanh dấu trang. Mở một tin trên Batdongsan.com.vn, Nhà Tốt, Chợ Tốt, Muaban.net hoặc Alonhadat, rồi bấm dấu trang đó để xem trước.</p>
      <a class="link" href="${esc(bookmark)}" onclick="event.preventDefault()">Lấy tin vào Kho Hàng</a>
      <p class="muted">Nếu đã lưu dấu trang trước khi có bản sửa giá Batdongsan.com.vn, hãy thay bằng dấu trang ở đây.</p>
    </details>
    ${rows ? `<div class="scroll"><table><thead><tr><th>Tin nguồn</th><th>Khu vực</th><th>Giá rao</th><th>Diện tích (m²)</th><th>Thao tác</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Chưa có tin tham khảo.</p>'}
  </section>`;
}

function prepareReferenceListing() {
  if (!user || busy) return;
  modal('Nhập tin tham khảo', `${field('source', 'Link tin gốc', '', 'url')}
    <label>Nội dung tin đã sao chép (không bắt buộc)<textarea name="text" rows="7"></textarea></label>`, values => {
    const source = listingUrl(values.source);
    if (!source) {
      alert('Nhập link HTTPS của một tin trên website được hỗ trợ.');
      return false;
    }
    const text = values.text.slice(0, 60000).trim();
    const title = text.split(/\r?\n/, 1)[0];
    const host = new URL(source).hostname.replace(/^www\./, '');
    const draft = {...listingValues(title, text, host === 'batdongsan.com.vn'), source};
    $('dlg').close();
    editReferenceListing(draft);
    return false;
  }, 'Xem trước');
}

function editReferenceListingAt(index) {
  const item = db.referenceListings?.[index];
  if (item) editReferenceListing(item, index);
}

function editReferenceListing(draft, index) {
  if (!user || busy) return;
  modal('Tin tham khảo', field('source', 'Link tin gốc', draft.source, 'url') +
    listingFields.map(([key, label]) => field(key, label, draft[key])).join('') +
    `<label>Ghi chú<textarea name="notes" rows="4">${esc(draft.notes)}</textarea></label>`, values => {
    const source = listingUrl(values.source);
    if (!source) {
      alert('Link tin gốc chưa hợp lệ.');
      return false;
    }
    const entries = db.referenceListings ?? [];
    if (entries.some((item, itemIndex) => itemIndex !== index && listingUrl(item.source) === source)) {
      alert('Link này đã có trong Tin tham khảo. Mở tin đã lưu để cập nhật.');
      return false;
    }
    const entry = {...draft, ...values, source};
    if (index === undefined) entries.push(entry);
    else entries[index] = entry;
    db.referenceListings = entries;
    save();
  });
}
