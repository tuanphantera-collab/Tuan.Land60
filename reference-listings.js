const listingHosts = new Set(['batdongsan.com.vn', 'chotot.com', 'nha.chotot.com', 'nhatot.com', 'muaban.net', 'alonhadat.com.vn']);
const listingFields = [
  ['title', 'Tiêu đề'], ['region', 'Khu vực'], ['price', 'Giá rao và đơn vị'],
  ['area', 'Diện tích (m²)'], ['type', 'Loại bất động sản'], ['direction', 'Hướng'], ['legal', 'Pháp lý'],
];
const listingFragment = '#nhap-tin=';
const referencePricePeriods = ['', '/m²', '/tháng', '/năm', '/lô'];
const aiListingPrompt = `Đọc nội dung tin bất động sản tôi dán bên dưới và trả về duy nhất một đối tượng JSON:
{"title":"", "province":"", "ward":"", "type":"", "area":"", "priceVnd":null, "pricePeriod":"", "direction":"", "legal":"", "article":""}
- Dùng địa chỉ hai cấp xã/phường và tỉnh/thành. Nếu nguồn chỉ nêu địa chỉ cũ, để trống phần mới chưa xác định.
- type chọn Nhà ở, Đất, Kho xưởng, Trang trại. legal chọn Sổ riêng, Sổ chung, Giấy tay hoặc Hợp đồng mua bán (HĐMB) khi tin nói rõ.
- area tính bằng m². priceVnd là số nguyên VNĐ. pricePeriod là rỗng nếu giá trọn gói hoặc một trong /m², /tháng, /năm, /lô. Giá thỏa thuận hoặc chưa rõ ghi null.
- article là bài viết ngắn dựa trên dữ kiện từ nguồn, không kèm tên, số điện thoại cá nhân hay thông tin nội bộ. Giữ trống trường thiếu và không suy đoán.

Nội dung nguồn:
`;

function referencePrice(item) {
  if (Object.hasOwn(item, 'priceVnd')) return {amount: validVnd(item.priceVnd), period: item.pricePeriod || ''};
  const raw = String(item.price ?? '').trim();
  const parts = raw.match(/^([\d.,]+)\s*(tỷ|triệu|tr|nghìn|ngàn|đồng|vnđ|đ)(?:\s*(\d{1,3})\s*(triệu|tr)?)?\s*(?:\/\s*(m[²2]|tháng|năm|lô))?$/iu);
  if (!parts) return {amount: null, period: ''};
  const [, number, unit, remainder, remainderUnit, denominator] = parts;
  const multiplier = {tỷ: 1e9, triệu: 1e6, tr: 1e6, nghìn: 1e3, ngàn: 1e3}[unit.toLowerCase()] || 1;
  const decimal = multiplier === 1 && /^\d{1,3}(?:[.,]\d{3})+$/.test(number)
    ? Number(number.replace(/[.,]/g, '')) : Number(number.replace(',', '.'));
  const tail = remainder && multiplier === 1e9 ? Number(remainder) * (remainderUnit ? 1e6 : 1e9 / 10 ** remainder.length) : 0;
  return {amount: validVnd(Math.round(decimal * multiplier + tail)), period: denominator ? '/' + denominator.toLowerCase().replace('m2', 'm²') : ''};
}

function listingUrl(input, allowOther = false) {
  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^www\./, '');
    if (url.protocol !== 'https:' || (!allowOther && !listingHosts.has(host)) || url.username || url.password || url.port || url.pathname === '/') return '';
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
    region: lines.find(line => line.length <= 160 && /\b(?:phường|xã)\s+[^,]+,\s*(?:(?:TP\.?|thành phố|tỉnh)\s+)?Đồng Nai\b/iu.test(line)) || labelled('khu vực|vị trí|địa chỉ'),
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
  const rows = (db.referenceListings || []).map((item, index) => {
    const {amount, period} = referencePrice(item);
    const price = amount === null ? (lookupKey(item.price) === 'thoa thuan' ? 'Thỏa thuận' : '') : `${formatVnd(amount)}${period}`;
    return `<tr>
    <td>${esc(item.title || 'Chưa có tiêu đề')} ${safeLink(item.source, 'Mở tin gốc ↗')}</td>
    <td>${esc(propertyLocation(item))}</td><td>${esc(price)}</td><td>${esc(item.area)}</td>
    <td><button onclick="editReferenceListingAt(${index})">Sửa</button> <button class="delete-property" onclick="deleteReferenceAt(${index})">Xóa</button></td>
  </tr>`;}).join('');
  const destination = new URL('./', location.href).href;
  const code = `(${bookmarkReadListing})(${JSON.stringify(destination)},${JSON.stringify([...listingHosts])},${listingValues})`;
  const bookmark = 'javascript:' + encodeURIComponent(code);
  return `<section>
    <h2>Tin tham khảo</h2>
    <div class="toolbar"><button class="primary" onclick="prepareReferenceListing()">+ Nhập một tin</button>
    <button onclick="prepareAiListing()">Nhập kết quả AI</button></div>
    <details><summary>Lấy thông tin từ trang đang mở</summary>
      <p>Trên máy tính, kéo nút dưới đây lên thanh dấu trang. Mở một tin trên Batdongsan.com.vn, Nhà Tốt, Chợ Tốt, Muaban.net hoặc Alonhadat, rồi bấm dấu trang đó để xem trước.</p>
      <a class="link" href="${esc(bookmark)}" onclick="event.preventDefault()">Lấy tin vào Kho Hàng</a>
      <p class="muted">Nếu đang dùng dấu trang cũ, hãy lấy lại dấu trang ở đây để nhận địa chỉ hai cấp.</p>
    </details>
    ${rows ? `<div class="scroll"><table><thead><tr><th>Tin nguồn</th><th>Địa chỉ hai cấp</th><th>Giá rao (VNĐ)</th><th>Diện tích (m²)</th><th>Thao tác</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Chưa có tin tham khảo.</p>'}
  </section>`;
}

function parseAiListing(source, text) {
  const url = listingUrl(source, true);
  if (!url) throw Error('Nhập link HTTPS của bài viết nguồn.');
  if (text.length > 30000) throw Error('Kết quả AI vượt quá 30.000 ký tự.');
  const json = text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw Error('Dán lại kết quả JSON theo mẫu để xem trước.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('Kết quả phải chứa một tin bất động sản.');
  const clean = (key, max = 240) => typeof parsed[key] === 'string' ? parsed[key].trim().slice(0, max) : '';
  const priceVnd = ['string', 'number'].includes(typeof parsed.priceVnd) ? validVnd(parsed.priceVnd) : null;
  const period = clean('pricePeriod');
  const area = String(typeof parsed.area === 'number' ? parsed.area : clean('area'));
  return {
    source: url, viaAi: true, title: clean('title'), province: clean('province'), ward: clean('ward'),
    type: propertyType(parsed.type), area: /^\d+(?:[.,]\d+)?$/.test(area) ? area : '',
    priceVnd, pricePeriod: priceVnd !== null && referencePricePeriods.includes(period) ? period : '',
    direction: clean('direction'), legal: legalType(parsed.legal), article: clean('article', 16000),
  };
}

function prepareAiListing() {
  if (!user || busy) return;
  modal('Nhập kết quả AI', `${field('source', 'Link bài viết nguồn', '', 'url')}
    <label>Mẫu yêu cầu cho AI<textarea rows="4" readonly>${esc(aiListingPrompt)}</textarea></label>
    <label>Kết quả JSON<textarea name="json" rows="8" maxlength="30000" required></textarea></label>`, values => {
    let draft;
    try {
      draft = parseAiListing(values.source, values.json);
    } catch (error) {
      alert(error.message);
      return false;
    }
    $('dlg').close();
    editReferenceListing(draft);
    return false;
  }, 'Xem trước');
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
  const {amount, period} = referencePrice(draft);
  const fields = [
    ['title', 'Tiêu đề'], ['priceVnd', 'Giá rao (VNĐ)', 'number'], ['pricePeriod', 'Giá theo', referencePricePeriods],
    ['area', 'Diện tích (m²)'], ['type', 'Loại bất động sản', propertyTypes], ['direction', 'Hướng'], ['legal', 'Pháp lý', legalTypes],
  ];
  const display = {...draft, priceVnd: amount, pricePeriod: period, type: propertyType(draft.type), legal: legalType(draft.legal)};
  modal('Tin tham khảo', field('source', 'Link tin gốc', draft.source, 'url') +
    locationFields(draft) + fields.map(spec => propertyField(display, spec)).join('') +
    (draft.price ? `<p class="muted">Giá trên tin gốc: ${esc(draft.price)}</p>` : '') +
    `<label>Bài viết đi kèm<textarea name="article" rows="7" maxlength="16000">${esc(draft.article)}</textarea></label>` +
    `<label>Ghi chú<textarea name="notes" rows="4">${esc(draft.notes)}</textarea></label>`, values => {
    const source = listingUrl(values.source, draft.viaAi === true);
    if (!source) {
      alert('Link tin gốc chưa hợp lệ.');
      return false;
    }
    const priceVnd = validVnd(values.priceVnd);
    if (values.priceVnd && priceVnd === null) {
      alert('Giá rao phải là số nguyên VNĐ.');
      return false;
    }
    if (!normalizeLocation(values)) return false;
    if (!values.type && draft.type && !propertyType(draft.type)) delete values.type;
    if (!values.legal && draft.legal && !legalType(draft.legal)) delete values.legal;
    const entries = db.referenceListings ?? [];
    if (entries.some((item, itemIndex) => itemIndex !== index && listingUrl(item.source, true) === source)) {
      alert('Link này đã có trong Tin tham khảo. Mở tin đã lưu để cập nhật.');
      return false;
    }
    const entry = {...draft, ...values, source, priceVnd, pricePeriod: priceVnd === null ? '' : values.pricePeriod || ''};
    if (index === undefined) entries.push(entry);
    else entries[index] = entry;
    db.referenceListings = entries;
    save();
  });
}

function deleteReferenceAt(i){if(!user||busy||!db.referenceListings?.[i]||!confirm('Xóa tin tham khảo và link nguồn này?'))return;db.referenceListings.splice(i,1);save()}
