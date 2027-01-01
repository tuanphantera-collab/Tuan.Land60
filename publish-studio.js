/* Publish Studio for Tuan.Land60 (v2.3.56)
 * Integrates:
 * - 3 Forms (FORM NHÀ, FORM ĐẤT, FORM CĂN HỘ) — area & width only, NO length, no old-data reuse, zero fabrication
 * - Short Facebook & Zalo drafts with location-based title and fixed contact "0911.616.171 – Tuấn Phan" (draft only, never auto-posts)
 * - 3–5 real photos selector per property (synced with Supabase Storage marketing folder)
 * - Approval mode before batch export
 * - 2 posts/day scheduler for distinct approved products
 * - Batch Excel (.xlsx) & CSV (.csv UTF-8 BOM) & ZIP export for VDBSP (14 cols, row 3+) & Vshorts (12 cols, row 4+)
 */
(() => {
  const FIXED_CONTACT = typeof publicPropertyContact !== 'undefined' ? publicPropertyContact : '0911.616.171 – Tuấn Phan';
  const FIXED_PHONE = typeof defaultListingPhone !== 'undefined' ? defaultListingPhone : '0911616171';
  const MIN_PHOTOS = 3;
  const MAX_PHOTOS = 5;

  const FORM_META = {
    nha: { id: 'nha', label: 'FORM NHÀ', dbType: 'Nhà', subHint: 'Nhà phố, nhà 1 trệt 2 lầu, biệt thự...' },
    dat: { id: 'dat', label: 'FORM ĐẤT', dbType: 'Đất', subHint: 'Đất thổ cư, đất nền KDC, đất mặt tiền...' },
    can_ho: { id: 'can_ho', label: 'FORM CĂN HỘ', dbType: 'Chung cư', subHint: 'Căn hộ chung cư, Studio, 2PN, Shophouse...' },
  };

  const PUBLISH_STATUS = {
    draft: { label: 'Nháp', cls: 'ps-badge-draft' },
    pending: { label: 'Chờ duyệt', cls: 'ps-badge-pending' },
    approved: { label: 'Đã duyệt', cls: 'ps-badge-approved' },
    revision: { label: 'Cần chỉnh sửa', cls: 'ps-badge-revision' },
  };

  const psState = {
    subtab: 'compose', // compose | review
    mode: 'new', // new | existing
    formGroup: 'nha',
    selectedPropertyId: '',
    draftChannel: 'facebook',
    draftValues: null,
    photosCache: new Map(), // propertyId -> [{ name, signedUrl }]
    photosLoading: false,
    reviewFilter: 'pending_all',
    reviewActiveId: '',
    reviewChecked: new Set(),
    // Schedule & Export state (2 independent channels: vshorts & vdbsp, weekly Mon-Sun)
    scheduleChannel: 'vshorts', // vshorts (Nhóm kênh Nhà ở Biên Hòa) | vdbsp (Website)
    scheduleStart: '',
    exportTarget: 'vshorts', // vshorts | vdbsp
    exportMode: 'schedule', // schedule | selected
    exportStart: '',
    exportEnd: '',
    exportSelectedIds: new Set(),
    exportPriceMode: 'per_m2', // per_m2 | total
    exportContentSource: 'facebook', // facebook | zalo
    exportImageSep: ';',
    exportFolder: 'D:\\VDBSP',
  };

  function vnNowText() {
    const fmt = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
    return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
  }

  function ymdToday() {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  }

  function addDaysYmd(ymd, delta) {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
  }

  function vnDateLabel(ymd) {
    const [y, m, d] = ymd.split('-').map(Number);
    const wd = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return { ddmm: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`, wd };
  }

  function inferFormGroup(property) {
    if (property?.publishFormGroup && FORM_META[property.publishFormGroup]) return property.publishFormGroup;
    const t = typeof propertyType === 'function' ? propertyType(property?.type) : String(property?.type || '');
    if (t === 'Đất') return 'dat';
    if (t === 'Chung cư') return 'can_ho';
    return 'nha';
  }

  function blankDraftForm(formGroup = 'nha') {
    // STRICT: Always 100% blank — NEVER reuses data from any previous product!
    return {
      id: '',
      formGroup,
      propertyCode: '',
      subType: '',
      ward: '',
      street: '',
      neighborhood: '',
      locationHighlight: '',
      landArea: '',
      width: '',
      // STRICT: NO length field!
      floorArea: '',
      floors: '',
      structure: '',
      bedrooms: '',
      bathrooms: '',
      landUse: '',
      direction: '',
      legal: '',
      constructionCompletion: '',
      roadWidth: '',
      roadAccess: '',
      roadConnection: '',
      condition: '',
      furnishing: '',
      towerFloor: '',
      viewDirection: '',
      priceInput: '',
      priceUnit: 'ty',
      priceNote: '',
      highlights: '',
      amenities: '',
      connectivity: '',
      listingTitle: '',
      listingContent: '',
      zaloDraft: '',
      selectedListingPhotos: [],
      publishStatus: 'draft',
      publishReviewNote: '',
    };
  }

  function propertyToDraftForm(p) {
    const fg = inferFormGroup(p);
    const loc = typeof savedLocation === 'function' ? savedLocation(p) : { ward: p.ward || '' };
    const priceVnd = typeof propertyPriceVnd === 'function' ? propertyPriceVnd(p) : null;
    let priceInput = '';
    let priceUnit = 'ty';
    if (priceVnd && priceVnd > 0) {
      if (priceVnd >= 1e9) {
        priceInput = String(Number((priceVnd / 1e9).toFixed(3)));
        priceUnit = 'ty';
      } else {
        priceInput = String(Number((priceVnd / 1e6).toFixed(1)));
        priceUnit = 'trieu';
      }
    }
    const selPhotos = Array.isArray(p.selectedListingPhotos)
      ? p.selectedListingPhotos.slice()
      : (p.listingPhoto ? [p.listingPhoto] : []);

    return {
      id: p.id,
      formGroup: fg,
      propertyCode: propertyCodeText(p.propertyCode || ''),
      subType: p.publishSubType || '',
      ward: loc.ward || p.ward || '',
      street: p.street || '',
      neighborhood: p.neighborhood || '',
      locationHighlight: p.publishLocationHighlight || '',
      landArea: fg === 'can_ho' ? String(p.floorArea || p.landArea || '') : String(p.landArea || ''),
      width: String(p.width || ''),
      floorArea: fg === 'nha' ? String(p.floorArea || '') : '',
      floors: String(p.floors || ''),
      structure: p.structure || '',
      bedrooms: String(p.bedrooms || ''),
      bathrooms: String(p.bathrooms || ''),
      landUse: p.landUse || '',
      direction: p.direction || '',
      legal: p.legal || '',
      constructionCompletion: p.constructionCompletion || '',
      roadWidth: String(p.roadWidth || ''),
      roadAccess: p.roadAccess || '',
      roadConnection: p.roadConnection || '',
      condition: p.condition || '',
      furnishing: p.furnishing || '',
      towerFloor: p.publishTowerFloor || '',
      viewDirection: p.publishViewDirection || '',
      priceInput,
      priceUnit,
      priceNote: p.publishPriceNote || '',
      highlights: p.publishHighlights || '',
      amenities: p.publishAmenities || p.publicAmenities || '',
      connectivity: p.publishConnectivity || '',
      listingTitle: p.listingTitle || '',
      listingContent: p.listingContent || '',
      zaloDraft: p.zaloDraft || '',
      selectedListingPhotos: selPhotos,
      publishStatus: p.publishStatus || 'draft',
      publishReviewNote: p.publishReviewNote || '',
    };
  }

  function parsePriceToVnd(valStr, unit) {
    const num = Number(String(valStr || '').replace(',', '.').trim());
    if (!Number.isFinite(num) || num <= 0) return null;
    if (unit === 'ty') return Math.round(num * 1e9);
    if (unit === 'trieu') return Math.round(num * 1e6);
    return Math.round(num);
  }

  function formatShortPrice(valStr, unit) {
    const clean = String(valStr || '').trim();
    if (!clean) return '';
    if (unit === 'trieu') return `${clean} triệu`;
    return `${clean} tỷ`;
  }

  function splitLines(txt) {
    return String(txt || '')
      .split(/\r?\n/)
      .map(s => s.replace(/^[-•▪️*+]\s*/, '').trim())
      .filter(Boolean);
  }

  // Zero-fabrication draft builder: ONLY includes fields explicitly entered by user
  function buildBienHoaDrafts(f) {
    const fg = f.formGroup || 'nha';
    const typeLabel = String(f.subType || '').trim() || (fg === 'nha' ? 'Nhà phố' : fg === 'dat' ? 'Đất thổ cư' : 'Căn hộ');
    const priceShort = formatShortPrice(f.priceInput, f.priceUnit);

    const locParts = [];
    if (String(f.locationHighlight || '').trim()) locParts.push(f.locationHighlight.trim());
    else if (String(f.neighborhood || '').trim()) locParts.push(f.neighborhood.trim());
    else if (String(f.street || '').trim()) locParts.push(f.street.trim());
    if (String(f.ward || '').trim()) {
      const w = f.ward.trim();
      if (!locParts.join(' ').toLowerCase().includes(w.toLowerCase())) locParts.push(w);
    }
    const locCore = locParts.length ? locParts.join(', ') : 'Biên Hòa';

    const titleSegments = [];
    if (priceShort) titleSegments.push(priceShort.toUpperCase());
    const descriptor = [typeLabel, fg === 'nha' ? String(f.structure || '').trim() : ''].filter(Boolean).join(' ');
    titleSegments.push(`${descriptor} ${locCore}`.toUpperCase());

    const hooks = [];
    if (String(f.landArea || '').trim()) hooks.push(`${String(f.landArea).trim()}M²`);
    if (String(f.width || '').trim()) hooks.push(`NGANG ${String(f.width).trim()}M`);
    if (hooks.length) titleSegments.push(hooks.join(', '));
    const title = titleSegments.join(' – ');

    const fullLocParts = [];
    for (const part of [f.locationHighlight, f.neighborhood, f.street, f.ward]) {
      const s = String(part || '').trim();
      if (s && !fullLocParts.some(x => x.toLowerCase() === s.toLowerCase())) fullLocParts.push(s);
    }
    if (fullLocParts.length) fullLocParts.push('Đồng Nai');
    const locationLine = fullLocParts.join(', ');

    const specs = [];
    const area = String(f.landArea || '').trim();
    const width = String(f.width || '').trim();
    // STRICT: ONLY area & width — NEVER length!
    if (area || width) {
      const parts = [];
      if (area) parts.push(`${fg === 'can_ho' ? 'Diện tích' : 'Diện tích đất'}: ${area}m²`);
      if (width) parts.push(`bề ngang ${width}m`);
      if (fg === 'nha' && String(f.floorArea || '').trim()) parts.push(`sàn ${String(f.floorArea).trim()}m²`);
      specs.push(parts.join(', ') + '.');
    }

    if (fg === 'nha') {
      const house = [];
      if (String(f.structure || '').trim()) house.push(f.structure.trim());
      if (String(f.bedrooms || '').trim()) house.push(`${String(f.bedrooms).trim()} phòng ngủ`);
      if (String(f.bathrooms || '').trim()) house.push(`${String(f.bathrooms).trim()} WC`);
      if (house.length) specs.push(`Kết cấu: ${house.join(', ')}.`);
    } else if (fg === 'dat') {
      if (String(f.landUse || '').trim()) specs.push(`Mục đích sử dụng: ${f.landUse.trim()}.`);
    } else if (fg === 'can_ho') {
      const apt = [];
      if (String(f.towerFloor || '').trim()) apt.push(f.towerFloor.trim());
      if (String(f.bedrooms || '').trim()) apt.push(`${String(f.bedrooms).trim()} PN`);
      if (String(f.bathrooms || '').trim()) apt.push(`${String(f.bathrooms).trim()} WC`);
      if (String(f.viewDirection || '').trim()) apt.push(`view ${f.viewDirection.trim()}`);
      if (apt.length) specs.push(`Thông tin căn: ${apt.join(', ')}.`);
    }

    const road = [
      String(f.roadAccess || '').trim(),
      String(f.roadWidth || '').trim() ? `rộng ${String(f.roadWidth).trim()}m` : '',
      String(f.roadConnection || '').trim() ? `đường ${String(f.roadConnection).trim().toLowerCase()}` : '',
    ].filter(Boolean);
    if (road.length) specs.push(`Đường trước BĐS: ${road.join(', ')}.`);

    const legalLine = [
      String(f.direction || '').trim() ? `Hướng ${f.direction.trim()}` : '',
      String(f.legal || '').trim(),
      f.constructionCompletion === 'Có' ? 'đã hoàn công' : '',
      String(f.condition || '').trim(),
      String(f.furnishing || '').trim() ? `nội thất ${f.furnishing.trim().toLowerCase()}` : '',
    ].filter(Boolean);
    if (legalLine.length) specs.push(legalLine.join(' · ') + '.');

    const highlights = splitLines(f.highlights);
    const amenities = splitLines(f.amenities);
    const connectivity = splitLines(f.connectivity);

    // Facebook short draft
    const fb = [`🔥 ${title}`];
    if (locationLine) fb.push('', `📍 Vị trí: ${locationLine}.`);
    if (specs.length) {
      fb.push('', fg === 'nha' ? '🔹 THÔNG TIN CĂN NHÀ' : fg === 'dat' ? '🔹 THÔNG TIN LÔ ĐẤT' : '🔹 THÔNG TIN CĂN HỘ');
      specs.forEach(s => fb.push(`▪️ ${s}`));
    }
    if (highlights.length) {
      fb.push('', '🌟 ĐIỂM MẠNH NỔI BẬT');
      highlights.forEach(h => fb.push(`▪️ ${h}`));
    }
    if (amenities.length || connectivity.length) {
      fb.push('', '📍 TIỆN ÍCH & KẾT NỐI');
      amenities.forEach(a => fb.push(`▪️ ${a}`));
      connectivity.forEach(c => fb.push(`▪️ ${c}`));
    }
    fb.push('');
    if (priceShort) {
      fb.push(`💰 GIÁ BÁN: ${priceShort.toUpperCase()}${String(f.priceNote || '').trim() ? ` (${f.priceNote.trim()})` : ''}`);
    }
    fb.push(`☎️ Liên hệ: ${FIXED_CONTACT}`);

    // Zalo compact draft
    const zalo = [title];
    if (locationLine) zalo.push(`📍 ${locationLine}`);
    specs.forEach(s => zalo.push(`- ${s}`));
    if (highlights.length) zalo.push(`✨ Điểm mạnh: ${highlights.join('; ')}`);
    if (amenities.length) zalo.push(`🏫 Tiện ích: ${amenities.join('; ')}`);
    if (connectivity.length) zalo.push(`🚗 Kết nối: ${connectivity.join('; ')}`);
    if (priceShort) zalo.push(`💰 Giá: ${priceShort}${String(f.priceNote || '').trim() ? ` (${f.priceNote.trim()})` : ''}`);
    zalo.push(`☎️ ${FIXED_CONTACT}`);

    return { title, facebookDraft: fb.join('\n'), zaloDraft: zalo.join('\n') };
  }

  function evaluatePropertyReadiness(p) {
    const fg = inferFormGroup(p);
    const loc = typeof savedLocation === 'function' ? savedLocation(p) : { ward: p.ward || '' };
    const areaVal = fg === 'can_ho' ? (p.floorArea || p.landArea) : p.landArea;
    const widthVal = p.width;
    const priceVnd = typeof propertyPriceVnd === 'function' ? propertyPriceVnd(p) : null;
    const photos = Array.isArray(p.selectedListingPhotos)
      ? p.selectedListingPhotos.filter(Boolean)
      : (p.listingPhoto ? [p.listingPhoto] : []);
    const body = String(p.listingContent || '').trim();
    const title = String(p.listingTitle || '').trim();

    const checks = [
      { key: 'code', ok: Boolean(propertyCodeText(p.propertyCode)), label: 'Có mã sản phẩm riêng' },
      { key: 'location', ok: Boolean(loc.ward || p.ward) && Boolean(p.street || p.neighborhood || p.publishLocationHighlight), label: 'Có vị trí & phường/xã' },
      {
        key: 'area',
        ok: fg === 'can_ho' ? Boolean(areaVal) : Boolean(areaVal && widthVal),
        label: fg === 'can_ho' ? 'Có diện tích căn hộ (m²)' : 'Có diện tích đất & bề ngang (không hỏi chiều dài)',
      },
      { key: 'price', ok: Boolean(priceVnd && priceVnd > 0), label: 'Có giá bán' },
      { key: 'draft', ok: Boolean(title && body && body.includes(FIXED_CONTACT)), label: `Có tiêu đề & bản nháp chứa "${FIXED_CONTACT}"` },
      { key: 'photos', ok: photos.length >= MIN_PHOTOS && photos.length <= MAX_PHOTOS, label: `Đã chọn ${MIN_PHOTOS}–${MAX_PHOTOS} ảnh thực tế (hiện ${photos.length})` },
    ];
    const missing = checks.filter(c => !c.ok).map(c => c.label);
    return {
      checks,
      missing,
      selectedPhotos: photos,
      selectedPhotoCount: photos.length,
      ready: missing.length === 0,
    };
  }

  async function loadPropertyMarketingPhotos(propertyId, force = false) {
    if (!propertyId || !user || !client) return [];
    if (!force && psState.photosCache.has(propertyId)) return psState.photosCache.get(propertyId);
    psState.photosLoading = true;
    const storage = client.storage.from(mediaBucket);
    const root = `${user.id}/${propertyId}/marketing`;
    try {
      const { data, error } = await storage.list(root, { limit: 100, sortBy: { column: 'created_at', order: 'asc' } });
      if (error) throw error;
      const isImg = f => /^image\//.test(f.metadata?.mimetype || '') || /\.(jpg|jpeg|png|webp|gif|avif|heic)$/i.test(f.name);
      const imgFiles = (data || []).filter(f => f.id && isImg(f));
      const results = [];
      for (const f of imgFiles) {
        const { data: signed } = await storage.createSignedUrl(`${root}/${f.name}`, 1800);
        results.push({ name: f.name, signedUrl: signed?.signedUrl || '' });
      }
      psState.photosCache.set(propertyId, results);
      return results;
    } catch {
      return [];
    } finally {
      psState.photosLoading = false;
    }
  }

  function getMondayYmd(ymdStr) {
    const base = ymdStr || ymdToday();
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.getUTCDay();
    dt.setUTCDate(dt.getUTCDate() + (day === 0 ? -6 : 1 - day));
    return dt.toISOString().slice(0, 10);
  }

  function ensureWeeklySchedule() {
    if (!db.weeklySchedule || typeof db.weeklySchedule !== 'object') {
      db.weeklySchedule = { vshorts: {}, vdbsp: {} };
    }
    if (!db.weeklySchedule.vshorts) db.weeklySchedule.vshorts = {};
    if (!db.weeklySchedule.vdbsp) db.weeklySchedule.vdbsp = {};
    return db.weeklySchedule;
  }

  function normalizeContentSig(p) {
    return `${p?.listingTitle || ''}\n${p?.listingContent || ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\d]+/gu, ' ')
      .trim();
  }

  function getPhotoSet(p) {
    const arr = Array.isArray(p?.selectedListingPhotos) ? p.selectedListingPhotos : [];
    return new Set(arr.map(x => String(x || '').toLowerCase().trim()).filter(Boolean));
  }

  // Strict 3-layer anti-duplicate check: BĐS code + Content + Images within the week on the same channel
  function checkWeeklyConflict(channel, dateKey, shift, candidate) {
    const ws = ensureWeeklySchedule();
    const chanDays = ws[channel] || {};
    const monday = getMondayYmd(dateKey);
    const weekDates = Array.from({ length: 7 }, (_, i) => addDaysYmd(monday, i));
    const candCode = propertyCodeKey(candidate.propertyCode);
    const candContent = normalizeContentSig(candidate);
    const candPhotos = getPhotoSet(candidate);

    for (const d of weekDates) {
      const day = chanDays[d];
      if (!day) continue;
      for (const sh of ['morning', 'afternoon']) {
        if (d === dateKey && sh === shift) continue;
        const slot = day[sh];
        const pid = typeof slot === 'string' ? slot : slot?.id;
        if (!pid) continue;
        const other = db.properties.find(x => x.id === pid);
        if (!other) continue;
        const where = d === dateKey ? `ca ${sh === 'morning' ? 'Sáng' : 'Chiều'} cùng ngày ${vnDateLabel(d).ddmm}` : `${vnDateLabel(d).wd} (${vnDateLabel(d).ddmm})`;

        if (other.id === candidate.id || (candCode && propertyCodeKey(other.propertyCode) === candCode)) {
          return `Trùng MÃ BĐS (${propertyCodeText(candidate.propertyCode)}) với ${where}.`;
        }
        const otherContent = normalizeContentSig(other);
        if (candContent && otherContent && candContent === otherContent) {
          return `Trùng NỘI DUNG bài viết với mã ${propertyCodeText(other.propertyCode)} ở ${where}.`;
        }
        const otherPhotos = getPhotoSet(other);
        for (const ph of candPhotos) {
          if (otherPhotos.has(ph)) {
            return `Trùng HÌNH ẢNH (${ph}) với mã ${propertyCodeText(other.propertyCode)} ở ${where}.`;
          }
        }
      }
    }
    return null;
  }

  function auditWeeklyChannel(channel, weekDates) {
    const ws = ensureWeeklySchedule();
    const chanDays = ws[channel] || {};
    const codes = new Set(), contents = new Set(), photos = new Set();
    let total = 0, codeDup = 0, contentDup = 0, photoDup = 0;
    for (const d of weekDates) {
      for (const sh of ['morning', 'afternoon']) {
        const slot = chanDays[d]?.[sh];
        const pid = typeof slot === 'string' ? slot : slot?.id;
        if (!pid) continue;
        const p = db.properties.find(x => x.id === pid);
        if (!p) continue;
        total++;
        const code = propertyCodeKey(p.propertyCode) || p.id;
        if (codes.has(code)) codeDup++; else codes.add(code);
        const sig = normalizeContentSig(p);
        if (sig) { if (contents.has(sig)) contentDup++; else contents.add(sig); }
        let overlap = false;
        for (const ph of getPhotoSet(p)) {
          if (photos.has(ph)) overlap = true; else photos.add(ph);
        }
        if (overlap) photoDup++;
      }
    }
    return { total, codeDup, contentDup, photoDup };
  }

  // Build VDBSP (14 cols, row 3+) or Vshorts (12 cols, row 4+) export rows
  function buildStudioExportRows(entries, target, options) {
    const isVshorts = target === 'vshorts';
    const headers = isVshorts
      ? ['Quận/huyện', 'Xã/phường', 'Tên đường phố', 'diện tích (m2)', 'Số tầng', 'Giá (triệu/m2)', 'Tiêu đề', 'Nội dung', 'Số điện thoại', 'Ảnh', 'Chiều dài', 'Chiều rộng']
      : ['Ngày đăng', 'Ca đăng', 'Quận/Huyện', 'Xã/Phường', 'Đường phố', 'Diện tích m²', 'Số tầng', 'Giá (triệu/m²)', 'Tiêu đề', 'Nội dung', 'Điện thoại', 'Ảnh', 'Chiều dài (m)', 'Chiều rộng (m)'];

    const rows = entries.map(entry => {
      const p = entry.property;
      const fg = inferFormGroup(p);
      const loc = typeof savedLocation === 'function' ? savedLocation(p) : { ward: p.ward || '' };
      const areaNum = Number(String(fg === 'can_ho' ? (p.floorArea || p.landArea || '') : (p.landArea || '')).replace(',', '.'));
      const areaVal = Number.isFinite(areaNum) && areaNum > 0 ? areaNum : '';
      const widthNum = Number(String(p.width || '').replace(',', '.'));
      const widthVal = Number.isFinite(widthNum) && widthNum > 0 ? widthNum : '';
      const priceVnd = typeof propertyPriceVnd === 'function' ? propertyPriceVnd(p) : null;
      let priceExport = '';
      if (priceVnd && priceVnd > 0) {
        if (options.priceMode === 'total') {
          priceExport = Number((priceVnd / 1e9).toFixed(3)) + ' tỷ';
        } else if (areaVal) {
          priceExport = Number((priceVnd / areaVal / 1e6).toFixed(2));
        }
      }
      const generated = buildBienHoaDrafts(propertyToDraftForm(p));
      const title = String(p.listingTitle || '').trim() || generated.title;
      let content = options.contentSource === 'zalo'
        ? (String(p.zaloDraft || '').trim() || generated.zaloDraft)
        : (String(p.listingContent || '').trim() || generated.facebookDraft);
      if (!content.includes(FIXED_CONTACT)) content += `\n☎️ Liên hệ: ${FIXED_CONTACT}`;

      const sep = options.imageSep === 'newline' ? '\n' : options.imageSep === 'pipe' ? ' | ' : '; ';
      const folder = String(options.folder || 'D:\\VDBSP').replace(/\\+$/, '');
      const photos = Array.isArray(p.selectedListingPhotos) ? p.selectedListingPhotos : [];
      const codeClean = (propertyCodeText(p.propertyCode) || p.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const photoPaths = photos.map((name, i) => {
        const ext = (name.split('.').pop() || 'jpg').toLowerCase();
        return `${folder}\\Anh\\${codeClean}_${String(i + 1).padStart(2, '0')}.${ext}`;
      });
      const photoCell = photoPaths.join(sep);

      const wardClean = String(loc.ward || p.ward || '').replace(/^(?:Phường|Xã|P\.)\s*/i, '');
      const streetVal = [p.street, p.neighborhood].filter(Boolean).join(' - ');
      const floorsVal = fg === 'nha' ? (p.floors || p.structure || '') : (fg === 'can_ho' ? (p.publishTowerFloor || '') : '');

      // STRICT: Chiều dài is ALWAYS empty ''
      if (isVshorts) {
        return {
          property: p,
          codeClean,
          photos,
          cells: ['TP.Biên Hòa', wardClean, streetVal, areaVal, floorsVal, priceExport, title, content, FIXED_PHONE, photoCell, '', widthVal],
        };
      }
      return {
        property: p,
        codeClean,
        photos,
        cells: [entry.dateVN || '', entry.shiftLabel || '', 'TP.Biên Hòa', wardClean, streetVal, areaVal, floorsVal, priceExport, title, content, FIXED_PHONE, photoCell, '', widthVal],
      };
    });

    return { headers, rows };
  }

  function buildStudioXlsx(headers, rowCellsList, target) {
    const isVshorts = target === 'vshorts';
    const sheetRows = isVshorts
      ? [[`MẪU NHẬP TIN VSHORTS – BIÊN HÒA (${vnNowText()}) | Tiêu đề dòng 3, dữ liệu từ dòng 4`], [], headers, ...rowCellsList]
      : [[`MẪU NHẬP TIN VDBSP – BIÊN HÒA (${vnNowText()}) | Dữ liệu từ dòng 3`], headers, ...rowCellsList];
    const widths = isVshorts
      ? [16, 18, 24, 14, 12, 16, 44, 70, 16, 48, 12, 14]
      : [14, 14, 16, 18, 24, 14, 12, 16, 44, 70, 16, 48, 14, 14];
    const phoneColIdx = isVshorts ? 8 : 10;
    return buildXlsxWorkbook(sheetRows, {
      sheetName: isVshorts ? 'Vshorts_Import' : 'VDBSP_Import',
      columnCount: headers.length,
      columns: widths.map((width, index) => ({ width, text: index === phoneColIdx })),
      headingRows: isVshorts ? 3 : 2,
    });
  }

  function buildStudioCsv(headers, rowCellsList) {
    const q = v => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.map(q).join(','), ...rowCellsList.map(r => r.map(q).join(','))];
    return ['\uFEFF' + lines.join('\r\n')];
  }

  function readComposeFormFromDom() {
    const form = $('ps-compose-form');
    if (!form) return psState.draftValues || blankDraftForm(psState.formGroup);
    const fd = Object.fromEntries(new FormData(form));
    const current = psState.draftValues || blankDraftForm(psState.formGroup);
    return {
      ...current,
      propertyCode: String(fd.propertyCode ?? current.propertyCode ?? '').trim().toUpperCase(),
      subType: String(fd.subType ?? current.subType ?? '').trim(),
      ward: String(fd.ward ?? current.ward ?? '').trim(),
      street: String(fd.street ?? current.street ?? '').trim(),
      neighborhood: String(fd.neighborhood ?? current.neighborhood ?? '').trim(),
      locationHighlight: String(fd.locationHighlight ?? current.locationHighlight ?? '').trim(),
      landArea: String(fd.landArea ?? current.landArea ?? '').trim(),
      width: String(fd.width ?? current.width ?? '').trim(),
      floorArea: String(fd.floorArea ?? current.floorArea ?? '').trim(),
      floors: String(fd.floors ?? current.floors ?? '').trim(),
      structure: String(fd.structure ?? current.structure ?? '').trim(),
      bedrooms: String(fd.bedrooms ?? current.bedrooms ?? '').trim(),
      bathrooms: String(fd.bathrooms ?? current.bathrooms ?? '').trim(),
      landUse: String(fd.landUse ?? current.landUse ?? '').trim(),
      direction: String(fd.direction ?? current.direction ?? '').trim(),
      legal: String(fd.legal ?? current.legal ?? '').trim(),
      constructionCompletion: String(fd.constructionCompletion ?? current.constructionCompletion ?? '').trim(),
      roadWidth: String(fd.roadWidth ?? current.roadWidth ?? '').trim(),
      roadAccess: String(fd.roadAccess ?? current.roadAccess ?? '').trim(),
      roadConnection: String(fd.roadConnection ?? current.roadConnection ?? '').trim(),
      condition: String(fd.condition ?? current.condition ?? '').trim(),
      furnishing: String(fd.furnishing ?? current.furnishing ?? '').trim(),
      towerFloor: String(fd.towerFloor ?? current.towerFloor ?? '').trim(),
      viewDirection: String(fd.viewDirection ?? current.viewDirection ?? '').trim(),
      priceInput: String(fd.priceInput ?? current.priceInput ?? '').trim(),
      priceUnit: String(fd.priceUnit ?? current.priceUnit ?? 'ty').trim(),
      priceNote: String(fd.priceNote ?? current.priceNote ?? '').trim(),
      highlights: String(fd.highlights ?? current.highlights ?? '').trim(),
      amenities: String(fd.amenities ?? current.amenities ?? '').trim(),
      connectivity: String(fd.connectivity ?? current.connectivity ?? '').trim(),
      listingTitle: String(fd.listingTitle ?? current.listingTitle ?? '').trim(),
      listingContent: String(fd.listingContent ?? current.listingContent ?? '').trim(),
      zaloDraft: String(fd.zaloDraft ?? current.zaloDraft ?? '').trim(),
    };
  }

  function renderPublishStudioView() {
    if (!psState.draftValues) psState.draftValues = blankDraftForm(psState.formGroup);
    const pendingCnt = db.properties.filter(p => (p.publishStatus || 'draft') === 'pending').length;
    const approvedCnt = db.properties.filter(p => p.publishStatus === 'approved').length;

    return `
      <section class="ps-shell">
        <div class="ps-head">
          <div>
            <h2>QUẢN LÝ ĐĂNG TIN · Nhập / Soạn bản nháp (Bài viết & Video)</h2>
            <p class="muted">Chỉ hỏi diện tích đất & bề ngang (không hỏi chiều dài) · Không tự dùng dữ liệu cũ · Không bịa thông tin · Chỉ tạo bản nháp, không tự động đăng · Liên hệ cố định: <strong>${esc(FIXED_CONTACT)}</strong></p>
          </div>
          <div class="toolbar">
            <button type="button" class="${psState.subtab === 'compose' ? 'active' : ''}" onclick="psSwitchSubtab('compose')">1. Bản nháp Bài viết (3 FORM)</button>
            <button type="button" onclick="go('Tạo Video')">2. Bản nháp Video HD</button>
            <button type="button" class="${psState.subtab === 'review' ? 'active' : ''}" onclick="psSwitchSubtab('review')">3. Duyệt mã (${pendingCnt} chờ · ${approvedCnt} đã duyệt)</button>
            <button type="button" onclick="go('Lịch đăng hàng tuần')">Lịch đăng hàng tuần & Xuất →</button>
          </div>
        </div>
        <div id="ps-body">${psState.subtab === 'compose' ? renderComposePanel() : renderReviewPanel()}</div>
      </section>
    `;
  }

  function renderComposePanel() {
    const f = psState.draftValues || blankDraftForm(psState.formGroup);
    const fg = f.formGroup || 'nha';
    const selPhotos = Array.isArray(f.selectedListingPhotos) ? f.selectedListingPhotos : [];
    const cachedPhotos = f.id ? (psState.photosCache.get(f.id) || []) : [];

    const groupButtons = ['nha', 'dat', 'can_ho'].map(key => {
      const m = FORM_META[key];
      return `<button type="button" class="ps-form-pill ${fg === key ? 'active' : ''}" onclick="psSelectFormGroup('${key}')">
        <strong>${m.label}</strong><span>${m.subHint}</span>
      </button>`;
    }).join('');

    const existingOptions = db.properties.map(p => {
      const code = propertyCodeText(p.propertyCode) || p.name || p.id;
      const st = PUBLISH_STATUS[p.publishStatus || 'draft']?.label || 'Nháp';
      return `<option value="${esc(p.id)}" ${p.id === f.id ? 'selected' : ''}>${esc(code)} · ${esc(savedLocation(p).ward || p.ward || 'Chưa rõ phường')} [${st}]</option>`;
    }).join('');

    const photoSection = !f.id
      ? `<p class="muted">Hãy nhập <strong>Mã sản phẩm</strong> và bấm <strong>Lưu nháp vào kho</strong> để tải lên hoặc chọn 3–5 ảnh thực tế riêng cho mã này.</p>`
      : `<div class="toolbar">
          <label class="ps-upload-btn">+ Tải ảnh thực tế lên kho<input type="file" accept="image/*" multiple hidden onchange="psUploadPhotos(this.files)"></label>
          <button type="button" onclick="psReloadPhotos()">Tải lại danh sách ảnh</button>
          <span class="ps-badge ${selPhotos.length >= MIN_PHOTOS && selPhotos.length <= MAX_PHOTOS ? 'ps-badge-approved' : 'ps-badge-revision'}">Đã chọn ${selPhotos.length}/${MAX_PHOTOS} ảnh (cần ${MIN_PHOTOS}–${MAX_PHOTOS})</span>
        </div>
        ${psState.photosLoading ? '<p class="muted">Đang tải ảnh thực tế từ kho…</p>' : cachedPhotos.length === 0
          ? '<p class="muted">Mã này chưa có ảnh thực tế trong thư mục Ảnh/video. Bấm "Tải ảnh thực tế lên kho" để thêm 3–5 ảnh.</p>'
          : `<div class="ps-photo-grid">${cachedPhotos.map(img => {
              const idx = selPhotos.indexOf(img.name);
              const checked = idx >= 0;
              return `<div class="ps-photo-card ${checked ? 'selected' : ''}">
                <img src="${esc(img.signedUrl)}" alt="${esc(img.name)}" loading="lazy">
                <div class="ps-photo-bar">
                  <button type="button" class="${checked ? 'primary' : ''}" onclick="psTogglePhoto('${esc(img.name)}')">${checked ? `Đã chọn #${idx + 1}` : 'Chọn ảnh'}</button>
                  ${checked ? `<button type="button" onclick="psMovePhoto('${esc(img.name)}',-1)" ${idx === 0 ? 'disabled' : ''}>←</button><button type="button" onclick="psMovePhoto('${esc(img.name)}',1)" ${idx === selPhotos.length - 1 ? 'disabled' : ''}>→</button>` : ''}
                </div>
                <small class="muted" title="${esc(img.name)}">${esc(img.name)}</small>
              </div>`;
            }).join('')}</div>`}`;

    const groupSpecificFields = fg === 'nha' ? `
      <label>Diện tích sàn (m²)<input name="floorArea" type="number" step="any" min="0" value="${esc(f.floorArea)}" placeholder="Để trống nếu không có"></label>
      <label>Kết cấu nhà<input name="structure" list="ps-structures" value="${esc(f.structure)}" placeholder="VD: 1 trệt 2 lầu"></label>
      <datalist id="ps-structures">${(typeof propertyStructures !== 'undefined' ? propertyStructures : []).map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
      <label>Số tầng (cho Excel)<input name="floors" type="number" min="0" step="1" value="${esc(f.floors)}" placeholder="VD: 3"></label>
      <label>Phòng ngủ<input name="bedrooms" type="number" min="0" step="1" value="${esc(f.bedrooms)}"></label>
      <label>Số WC<input name="bathrooms" type="number" min="0" step="1" value="${esc(f.bathrooms)}"></label>
      <label>Hoàn công<select name="constructionCompletion">${opts(['', 'Có', 'Không'], f.constructionCompletion)}</select></label>
      <label>Tình trạng nhà<select name="condition">${opts(['', 'Nhà mới', 'Đang hoàn thiện', 'Nhà đã qua sử dụng'], f.condition)}</select></label>
      <label>Nội thất<select name="furnishing">${opts(['', 'Đầy đủ', 'Cơ bản', 'Không'], f.furnishing)}</select></label>
    ` : fg === 'dat' ? `
      <label>Mục đích sử dụng<select name="landUse">${opts(typeof propertyLandUses !== 'undefined' ? propertyLandUses : ['', 'Đất ở', 'Nông nghiệp', 'Đất ở + Nông nghiệp'], f.landUse)}</select></label>
      <label>Hiện trạng đất<input name="condition" value="${esc(f.condition)}" placeholder="VD: Đất trống bằng phẳng, xây dựng tự do"></label>
    ` : `
      <label>Tòa / Tầng<input name="towerFloor" value="${esc(f.towerFloor)}" placeholder="VD: Tháp A - Tầng 12"></label>
      <label>View / Ban công<input name="viewDirection" value="${esc(f.viewDirection)}" placeholder="VD: Công viên / Sông Đồng Nai"></label>
      <label>Phòng ngủ<input name="bedrooms" type="number" min="0" step="1" value="${esc(f.bedrooms)}"></label>
      <label>Số WC<input name="bathrooms" type="number" min="0" step="1" value="${esc(f.bathrooms)}"></label>
      <label>Nội thất / Bàn giao<select name="furnishing">${opts(['', 'Đầy đủ', 'Cơ bản', 'Không'], f.furnishing)}</select></label>
    `;

    return `
      <div class="ps-source-bar">
        <button type="button" class="primary" onclick="psStartNewBlank()">+ Tạo sản phẩm mới (Form trống)</button>
        <label class="ps-pick-existing">Hoặc chọn mã có sẵn trong Kho hàng:
          <select onchange="psLoadExistingProperty(this.value)">
            <option value="">-- Đang nhập sản phẩm mới (trống) --</option>
            ${existingOptions}
          </select>
        </label>
      </div>

      <div class="ps-form-tabs">${groupButtons}</div>

      <form id="ps-compose-form" onsubmit="event.preventDefault()">
        <div class="ps-grid">
          <div class="ps-left">
            <fieldset>
              <legend>1. Định danh & Vị trí (Tiêu đề theo vị trí)</legend>
              <div class="property-fields">
                <label>Mã sản phẩm *<input name="propertyCode" value="${esc(f.propertyCode)}" placeholder="VD: BH24715" autocomplete="off"></label>
                <label>Loại hình cụ thể<input name="subType" value="${esc(f.subType)}" placeholder="${esc(FORM_META[fg].subHint)}"></label>
                <label>Xã / Phường *<input name="ward" list="ps-dongnai-wards" value="${esc(f.ward)}" placeholder="Chọn phường/xã Đồng Nai" autocomplete="off"></label>
                <datalist id="ps-dongnai-wards">${(typeof dongNaiUnits !== 'undefined' ? dongNaiUnits : []).map(u => `<option value="${esc(u)}"></option>`).join('')}</datalist>
                <label>KDC / Dự án<input name="neighborhood" value="${esc(f.neighborhood)}" placeholder="VD: KDC Hoàng Minh Chánh, Bcons..."></label>
                <label>Tên đường<input name="street" value="${esc(f.street)}" placeholder="VD: Đường Đồng Khởi, Phạm Văn Thuận..."></label>
                <label>Cụm vị trí nhấn mạnh trên tiêu đề<input name="locationHighlight" value="${esc(f.locationHighlight)}" placeholder="VD: Gần Vincom Biên Hòa / Đối diện trường"></label>
              </div>
            </fieldset>

            <fieldset>
              <legend>2. Thông số ${FORM_META[fg].label} (Chỉ diện tích & bề ngang — KHÔNG hỏi chiều dài)</legend>
              <div class="property-fields">
                <label>${fg === 'can_ho' ? 'Diện tích căn hộ (m²) *' : 'Diện tích đất (m²) *'}<input name="landArea" type="number" step="any" min="0" value="${esc(f.landArea)}" placeholder="VD: 80.5"></label>
                <label>Bề ngang / mặt tiền (m) ${fg !== 'can_ho' ? '*' : ''}<input name="width" type="number" step="any" min="0" value="${esc(f.width)}" placeholder="VD: 5"></label>
                ${groupSpecificFields}
                <label>Đường đi được<select name="roadAccess">${opts(typeof propertyRoadAccess !== 'undefined' ? propertyRoadAccess : ['', 'Xe hơi né nhau', 'Xe hơi né xe máy', 'Ba gác', 'Xe máy'], f.roadAccess)}</select></label>
                <label>Đường rộng (m)<input name="roadWidth" type="number" step="any" min="0" value="${esc(f.roadWidth)}" placeholder="VD: 6"></label>
                <label>Loại đường<select name="roadConnection">${opts(['', 'Thông', 'Cụt'], f.roadConnection)}</select></label>
                <label>Hướng<select name="direction">${opts(['', 'Đông', 'Tây', 'Nam', 'Bắc', 'Đông Bắc', 'Đông Nam', 'Tây Bắc', 'Tây Nam'], f.direction)}</select></label>
                <label>Pháp lý<select name="legal">${opts(typeof legalTypes !== 'undefined' ? legalTypes : ['', 'Sổ riêng', 'Sổ chung', 'Hợp đồng mua bán (HĐMB)'], f.legal)}</select></label>
                <label>Giá bán *<input name="priceInput" type="number" step="any" min="0" value="${esc(f.priceInput)}" placeholder="VD: 4.95"></label>
                <label>Đơn vị giá<select name="priceUnit"><option value="ty" ${f.priceUnit !== 'trieu' ? 'selected' : ''}>Tỷ đồng</option><option value="trieu" ${f.priceUnit === 'trieu' ? 'selected' : ''}>Triệu đồng</option></select></label>
                <label>Ghi chú giá<input name="priceNote" value="${esc(f.priceNote)}" placeholder="VD: Thương lượng chính chủ, hỗ trợ vay"></label>
              </div>
            </fieldset>

            <fieldset>
              <legend>3. Điểm mạnh, Tiện ích & Kết nối (Mỗi ý 1 dòng — Không nhập sẽ bỏ qua)</legend>
              <label>Điểm mạnh nổi bật<textarea name="highlights" rows="3" placeholder="VD: Đường nhựa thông 6m, 2 ô tô tránh&#10;Khu dân cư đồng bộ, an ninh">${esc(f.highlights)}</textarea></label>
              <label>Tiện ích xung quanh<textarea name="amenities" rows="3" placeholder="VD: Gần chợ Hóa An, UBND phường 500m&#10;Đối diện trường TH&THCS">${esc(f.amenities)}</textarea></label>
              <label>Kết nối giao thông<textarea name="connectivity" rows="2" placeholder="VD: 5 phút qua cầu Hóa An, kết nối Bình Dương / TP.HCM">${esc(f.connectivity)}</textarea></label>
            </fieldset>

            <fieldset>
              <legend>4. Chọn 3–5 ảnh thực tế cho tin đăng này</legend>
              ${photoSection}
            </fieldset>
          </div>

          <div class="ps-right">
            <div class="ps-draft-card">
              <div class="ps-draft-head">
                <div>
                  <h3>Bản nháp Facebook / Zalo</h3>
                  <small class="orange">Chỉ tạo bản nháp · Không tự động đăng</small>
                </div>
                <button type="button" class="primary" onclick="psGenerateDraft()">Tạo bản nháp</button>
              </div>

              <label>Tiêu đề theo vị trí
                <input name="listingTitle" value="${esc(f.listingTitle)}" placeholder="Bấm 'Tạo bản nháp' để tự ghép theo vị trí">
              </label>

              <div class="toolbar">
                <button type="button" class="${psState.draftChannel === 'facebook' ? 'active' : ''}" onclick="psSwitchDraftChannel('facebook')">Facebook</button>
                <button type="button" class="${psState.draftChannel === 'zalo' ? 'active' : ''}" onclick="psSwitchDraftChannel('zalo')">Zalo</button>
                <button type="button" onclick="psCopyCurrentDraft()">Sao chép</button>
                <button type="button" onclick="psEnsureFixedContact()">Gắn SĐT cố định</button>
              </div>

              <label ${psState.draftChannel !== 'facebook' ? 'hidden' : ''}>Nội dung bản nháp Facebook
                <textarea name="listingContent" rows="13" placeholder="Bấm 'Tạo bản nháp' sau khi nhập thông tin. Hệ thống chỉ dùng đúng dữ kiện bạn nhập.">${esc(f.listingContent)}</textarea>
              </label>
              <label ${psState.draftChannel !== 'zalo' ? 'hidden' : ''}>Nội dung bản nháp Zalo
                <textarea name="zaloDraft" rows="13" placeholder="Bản nháp gọn gàng cho Zalo...">${esc(f.zaloDraft)}</textarea>
              </label>

              <p class="muted">Liên hệ cố định: <strong>${esc(FIXED_CONTACT)}</strong></p>

              <div class="toolbar">
                <button type="button" onclick="psSaveCompose('draft')">Lưu nháp vào kho</button>
                <button type="button" class="primary" onclick="psSaveCompose('pending')">Lưu & Chuyển chờ duyệt</button>
              </div>
              <p id="ps-save-msg" class="muted" role="status"></p>
            </div>
          </div>
        </div>
      </form>
    `;
  }

  function renderReviewPanel() {
    const list = db.properties.filter(p => {
      const st = p.publishStatus || 'draft';
      if (psState.reviewFilter === 'pending_all') return st !== 'approved';
      if (psState.reviewFilter === 'all') return true;
      return st === psState.reviewFilter;
    });

    if (!psState.reviewActiveId || !list.some(p => p.id === psState.reviewActiveId)) {
      psState.reviewActiveId = list[0]?.id || '';
    }
    const active = list.find(p => p.id === psState.reviewActiveId) || null;
    const activeCheck = active ? evaluatePropertyReadiness(active) : null;
    const activePhotos = active ? (psState.photosCache.get(active.id) || []) : [];
    const activeSelected = activeCheck?.selectedPhotos || [];

    return `
      <div class="toolbar">
        <label>Lọc trạng thái duyệt
          <select onchange="psSetReviewFilter(this.value)">
            <option value="pending_all" ${psState.reviewFilter === 'pending_all' ? 'selected' : ''}>Chưa duyệt (Nháp / Chờ duyệt / Cần sửa)</option>
            <option value="pending" ${psState.reviewFilter === 'pending' ? 'selected' : ''}>Chỉ Chờ duyệt</option>
            <option value="approved" ${psState.reviewFilter === 'approved' ? 'selected' : ''}>Đã duyệt</option>
            <option value="all" ${psState.reviewFilter === 'all' ? 'selected' : ''}>Tất cả kho (${db.properties.length})</option>
          </select>
        </label>
        <button type="button" class="primary" onclick="psBatchApprove()" ${psState.reviewChecked.size ? '' : 'disabled'}>Duyệt hàng loạt (${psState.reviewChecked.size})</button>
      </div>

      ${list.length === 0 ? '<p class="muted">Không có sản phẩm nào trong danh sách lọc này.</p>' : `
        <div class="ps-review-grid">
          <div class="ps-review-list">
            ${list.map(p => {
              const st = PUBLISH_STATUS[p.publishStatus || 'draft'] || PUBLISH_STATUS.draft;
              const chk = evaluatePropertyReadiness(p);
              const fg = FORM_META[inferFormGroup(p)].label;
              const code = propertyCodeText(p.propertyCode) || p.name || 'Chưa đặt mã';
              return `<div class="ps-review-item ${p.id === active?.id ? 'active' : ''}" onclick="psSelectReviewItem('${esc(p.id)}')">
                <input type="checkbox" ${psState.reviewChecked.has(p.id) ? 'checked' : ''} onclick="event.stopPropagation();psToggleReviewCheck('${esc(p.id)}',this.checked)">
                <div class="ps-review-meta">
                  <div><strong>${esc(code)}</strong> <span class="ps-tag">${fg}</span> <span class="ps-badge ${st.cls}">${st.label}</span></div>
                  <div class="muted">${esc(savedLocation(p).ward || p.ward || 'Chưa rõ phường')} · ${esc(formatVnd(propertyPriceVnd(p)) || 'Chưa có giá')}</div>
                  <small class="${chk.ready ? 'green' : 'orange'}">${chk.ready ? 'Đủ chuẩn duyệt (' + chk.selectedPhotoCount + ' ảnh)' : 'Thiếu ' + chk.missing.length + ' mục'}</small>
                </div>
              </div>`;
            }).join('')}
          </div>

          ${active ? `
            <div class="ps-review-detail">
              <div class="ps-draft-head">
                <div>
                  <h3>${esc(propertyCodeText(active.propertyCode) || active.name || active.id)}</h3>
                  <p class="muted">${esc(active.listingTitle || '(Chưa có tiêu đề theo vị trí)')}</p>
                </div>
                <button type="button" onclick="psOpenInComposer('${esc(active.id)}')">Mở soạn / chọn ảnh</button>
              </div>

              <div class="ps-checklist">
                <strong>Kiểm tra tự động trước khi duyệt:</strong>
                <ul>
                  ${activeCheck.checks.map(c => `<li class="${c.ok ? 'green' : 'red'}">${c.ok ? '✓' : '✕'} ${esc(c.label)}</li>`).join('')}
                </ul>
              </div>

              <div>
                <strong>Ảnh thực tế đã chọn (${activeSelected.length}/${MAX_PHOTOS}):</strong>
                <div class="ps-mini-photos">
                  ${activeSelected.length === 0 ? '<span class="muted">Chưa chọn ảnh thực tế nào.</span>' : activeSelected.map(name => {
                    const hit = activePhotos.find(x => x.name === name);
                    return hit ? `<img src="${esc(hit.signedUrl)}" alt="${esc(name)}">` : `<span class="ps-tag">${esc(name)}</span>`;
                  }).join('')}
                </div>
              </div>

              <div>
                <strong>Bản nháp Facebook:</strong>
                <pre class="ps-preview-pre">${esc(active.listingContent || '(Chưa có bản nháp)')}</pre>
              </div>

              <label>Ghi chú kiểm duyệt
                <input id="ps-review-note" value="${esc(active.publishReviewNote || '')}" placeholder="Nhập ghi chú nếu cần chỉnh sửa...">
              </label>

              <div class="toolbar">
                <button type="button" class="primary" onclick="psApplyReview('${esc(active.id)}','approved')" ${activeCheck.ready ? '' : 'disabled'}>✓ Duyệt mã này</button>
                <button type="button" onclick="psApplyReview('${esc(active.id)}','revision')">Yêu cầu chỉnh sửa</button>
                <button type="button" onclick="psApplyReview('${esc(active.id)}','draft')">Đưa về Nháp</button>
              </div>
            </div>
          ` : ''}
        </div>
      `}
    `;
  }

  function renderScheduleExportView() {
    if (!psState.scheduleStart) psState.scheduleStart = getMondayYmd();
    const weekStart = getMondayYmd(psState.scheduleStart);
    const dates = Array.from({ length: 7 }, (_, i) => addDaysYmd(weekStart, i));
    const weekEnd = dates[6];
    if (!psState.exportStart) psState.exportStart = weekStart;
    if (!psState.exportEnd) psState.exportEnd = weekEnd;

    const approvedList = db.properties.filter(p => p.publishStatus === 'approved' && evaluatePropertyReadiness(p).ready);
    const ws = ensureWeeklySchedule();
    const ch = psState.scheduleChannel || 'vshorts';
    const chanDays = ws[ch] || {};
    const auditVshorts = auditWeeklyChannel('vshorts', dates);
    const auditVdbsp = auditWeeklyChannel('vdbsp', dates);
    const curAudit = ch === 'vshorts' ? auditVshorts : auditVdbsp;

    if (psState.exportSelectedIds.size === 0 && approvedList.length) {
      approvedList.forEach(p => psState.exportSelectedIds.add(p.id));
    }

    const entries = gatherExportEntriesForStudio(approvedList);
    const preview = buildStudioExportRows(entries, psState.exportTarget, {
      priceMode: psState.exportPriceMode,
      contentSource: psState.exportContentSource,
      imageSep: psState.exportImageSep,
      folder: psState.exportFolder,
    });

    const usedInWeek = new Map();
    dates.forEach(d => ['morning', 'afternoon'].forEach(sh => {
      const slot = chanDays[d]?.[sh];
      const pid = typeof slot === 'string' ? slot : slot?.id;
      if (pid) usedInWeek.set(pid, `${vnDateLabel(d).wd} (${sh === 'morning' ? 'Sáng' : 'Chiều'})`);
    }));

    return `
      <section class="ps-shell">
        <div class="ps-head">
          <div>
            <h2>QUẢN LÝ ĐĂNG TIN · LỊCH ĐĂNG HÀNG TUẦN</h2>
            <p class="muted">2 kênh độc lập: <strong>Nhóm kênh Nhà ở Biên Hòa (Vshorts)</strong> & <strong>Website (VDBSP)</strong>. Mỗi ngày 1 kênh 2 bài/video sản phẩm BĐS khác nhau — khóa chống trùng <strong>Mã BĐS</strong>, <strong>Nội dung</strong> và <strong>Hình ảnh</strong>.</p>
          </div>
          <div class="toolbar">
            <button type="button" onclick="psShiftWeek(-7)">← Tuần trước</button>
            <strong>${vnDateLabel(weekStart).ddmm} – ${vnDateLabel(weekEnd).ddmm}</strong>
            <button type="button" onclick="psShiftWeek(7)">Tuần sau →</button>
            <button type="button" class="primary" onclick="psAutoFillSchedule()" ${approvedList.length ? '' : 'disabled'}>Tự xếp lịch tuần (${ch === 'vshorts' ? 'Vshorts' : 'VDBSP'})</button>
          </div>
        </div>

        <div class="ps-slots-2">
          <button type="button" class="ps-form-pill ${ch === 'vshorts' ? 'active' : ''}" onclick="psSwitchScheduleChannel('vshorts')">
            <strong>Nhóm kênh Nhà ở Biên Hòa (phần mềm Vshorts)</strong>
            <span>2 bài/video mỗi ngày · Đã xếp ${auditVshorts.total}/14 slot tuần</span>
          </button>
          <button type="button" class="ps-form-pill ${ch === 'vdbsp' ? 'active' : ''}" onclick="psSwitchScheduleChannel('vdbsp')">
            <strong>Website BĐS (phần mềm VDBSP)</strong>
            <span>2 tin mỗi ngày · Đã xếp ${auditVdbsp.total}/14 slot tuần</span>
          </button>
        </div>

        <div class="toolbar">
          <strong>Kiểm tra chống trùng tuần (${ch === 'vshorts' ? 'Vshorts' : 'VDBSP'}):</strong>
          <span class="ps-badge ${curAudit.codeDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${curAudit.codeDup === 0 ? '✓ 0 trùng mã BĐS' : `✕ ${curAudit.codeDup} trùng mã`}</span>
          <span class="ps-badge ${curAudit.contentDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${curAudit.contentDup === 0 ? '✓ 0 trùng nội dung' : `✕ ${curAudit.contentDup} trùng nội dung`}</span>
          <span class="ps-badge ${curAudit.photoDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${curAudit.photoDup === 0 ? '✓ 0 trùng hình ảnh' : `✕ ${curAudit.photoDup} trùng ảnh`}</span>
        </div>

        ${approvedList.length === 0 ? '<p class="orange">Chưa có mã nào Đã duyệt (đủ 3–5 ảnh thực tế). Hãy duyệt mã tại tab "Nhập/Soạn bản nháp" trước.</p>' : ''}

        <div class="ps-schedule-list">
          ${dates.map(dateKey => {
            const vn = vnDateLabel(dateKey);
            const day = chanDays[dateKey] || { morning: null, afternoon: null };
            const countDay = [day.morning, day.afternoon].filter(s => (typeof s === 'string' ? s : s?.id)).length;
            return `<div class="ps-day-card">
              <div class="ps-day-head"><strong>${vn.wd} · ${vn.ddmm}</strong><span class="muted">${countDay}/2 bài/video (${ch === 'vshorts' ? 'Vshorts' : 'VDBSP'})</span></div>
              <div class="ps-slots-2">
                ${[['morning', 'Ca Sáng (09:10)', day.morning], ['afternoon', 'Ca Chiều (15:10)', day.afternoon]].map(([shift, label, slotObj]) => {
                  const curId = typeof slotObj === 'string' ? slotObj : (slotObj?.id || '');
                  const curFmt = (typeof slotObj === 'object' && slotObj?.format) ? slotObj.format : 'post';
                  const chosen = db.properties.find(p => p.id === curId);
                  return `<div class="ps-slot ${chosen ? 'filled' : ''}">
                    <div class="ps-day-head">
                      <strong>${label}</strong>
                      ${ch === 'vshorts' && chosen ? `<select onchange="psAssignScheduleSlot('${dateKey}','${shift}','${esc(curId)}',this.value)" style="width:auto;padding:3px 6px;font-size:12px">
                        <option value="post" ${curFmt === 'post' ? 'selected' : ''}>Bài viết</option>
                        <option value="video" ${curFmt === 'video' ? 'selected' : ''}>Video</option>
                      </select>` : ''}
                    </div>
                    <select onchange="psAssignScheduleSlot('${dateKey}','${shift}',this.value,'${curFmt}')">
                      <option value="">-- Trống --</option>
                      ${approvedList.map(p => {
                        const code = propertyCodeText(p.propertyCode) || p.name;
                        const usedAt = usedInWeek.get(p.id);
                        const disabled = Boolean(usedAt) && p.id !== curId;
                        return `<option value="${esc(p.id)}" ${p.id === curId ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(code)} · ${esc(savedLocation(p).ward || '')}${disabled ? ` (đã xếp ${usedAt})` : ''}</option>`;
                      }).join('')}
                    </select>
                    ${chosen ? `<small class="muted">${esc(chosen.listingTitle || '')}</small>` : ''}
                  </div>`;
                }).join('')}
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>

      <section class="ps-shell">
        <h2>Xuất hàng loạt Excel (.xlsx) / CSV cho Vshorts & VDBSP</h2>
        <p class="muted">Khóa an toàn: chỉ xuất mã <strong>Đã duyệt</strong> & đủ <strong>3–5 ảnh thực tế</strong>. Cột Chiều dài luôn để trống; điện thoại <code>${FIXED_PHONE}</code> giữ dạng văn bản.</p>

        <div class="ps-export-config">
          <label>Kênh & Phần mềm đích
            <select onchange="psSetExportOpt('exportTarget',this.value)">
              <option value="vshorts" ${psState.exportTarget === 'vshorts' ? 'selected' : ''}>Vshorts – Nhóm kênh Nhà ở Biên Hòa (12 cột A–L · dòng 4+)</option>
              <option value="vdbsp" ${psState.exportTarget === 'vdbsp' ? 'selected' : ''}>VDBSP – Website (14 cột A–N · dòng 3+)</option>
            </select>
          </label>
          <label>Nguồn xuất
            <select onchange="psSetExportOpt('exportMode',this.value)">
              <option value="schedule" ${psState.exportMode === 'schedule' ? 'selected' : ''}>Theo Lịch đăng hàng tuần</option>
              <option value="selected" ${psState.exportMode === 'selected' ? 'selected' : ''}>Chọn theo mã Đã duyệt</option>
            </select>
          </label>
          <label>Cột Giá
            <select onchange="psSetExportOpt('exportPriceMode',this.value)">
              <option value="per_m2" ${psState.exportPriceMode === 'per_m2' ? 'selected' : ''}>Triệu/m² (chuẩn VDBSP/Vshorts)</option>
              <option value="total" ${psState.exportPriceMode === 'total' ? 'selected' : ''}>Giá tổng (tỷ)</option>
            </select>
          </label>
          <label>Nội dung bài
            <select onchange="psSetExportOpt('exportContentSource',this.value)">
              <option value="facebook" ${psState.exportContentSource === 'facebook' ? 'selected' : ''}>Bản nháp Facebook</option>
              <option value="zalo" ${psState.exportContentSource === 'zalo' ? 'selected' : ''}>Bản nháp Zalo</option>
            </select>
          </label>
          <label>Thư mục ảnh trên Windows
            <input value="${esc(psState.exportFolder)}" onchange="psSetExportOpt('exportFolder',this.value)" placeholder="D:\\VDBSP">
          </label>
          <label>Phân tách ảnh
            <select onchange="psSetExportOpt('exportImageSep',this.value)">
              <option value=";" ${psState.exportImageSep === ';' ? 'selected' : ''}>Dấu chấm phẩy (;)</option>
              <option value="newline" ${psState.exportImageSep === 'newline' ? 'selected' : ''}>Xuống dòng</option>
              <option value="pipe" ${psState.exportImageSep === 'pipe' ? 'selected' : ''}>Gạch đứng (|)</option>
            </select>
          </label>
        </div>

        ${psState.exportMode === 'schedule' ? `
          <div class="toolbar">
            <label>Từ ngày<input type="date" value="${esc(psState.exportStart)}" onchange="psSetExportOpt('exportStart',this.value)"></label>
            <label>Đến ngày<input type="date" value="${esc(psState.exportEnd)}" onchange="psSetExportOpt('exportEnd',this.value)"></label>
          </div>
        ` : `
          <fieldset class="ps-approved-picker">
            <legend>Chọn mã Đã duyệt để xuất (${psState.exportSelectedIds.size}/${approvedList.length})</legend>
            ${approvedList.length === 0 ? '<p class="muted">Chưa có mã Đã duyệt.</p>' : `<div class="export-choices">${approvedList.map(p => {
              const code = propertyCodeText(p.propertyCode) || p.name;
              const cnt = (p.selectedListingPhotos || []).length;
              return `<label class="export-choice"><input type="checkbox" ${psState.exportSelectedIds.has(p.id) ? 'checked' : ''} onchange="psToggleExportId('${esc(p.id)}',this.checked)"> <strong>${esc(code)}</strong> · ${esc(savedLocation(p).ward || '')} (${cnt} ảnh)</label>`;
            }).join('')}</div>`}
          </fieldset>
        `}

        <div class="toolbar">
          <button type="button" class="primary" onclick="psDownloadExport('xlsx')" ${preview.rows.length ? '' : 'disabled'}>Xuất Excel (.xlsx)</button>
          <button type="button" onclick="psDownloadExport('csv')" ${preview.rows.length ? '' : 'disabled'}>Xuất CSV (.csv UTF-8)</button>
          <button type="button" onclick="psDownloadExport('zip')" ${preview.rows.length ? '' : 'disabled'}>Xuất ZIP (Excel + 3–5 ảnh/mã)</button>
          <span id="ps-export-status" class="muted" role="status">${preview.rows.length} tin hợp lệ sẵn sàng xuất.</span>
        </div>

        ${preview.rows.length ? `
          <div class="scroll">
            <table>
              <thead><tr>${preview.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
              <tbody>
                ${preview.rows.map(r => `<tr>${r.cells.map(c => `<td title="${esc(c)}">${esc(String(c ?? '').slice(0, 60))}${String(c ?? '').length > 60 ? '…' : ''}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}
      </section>
    `;
  }

  function gatherExportEntriesForStudio(approvedList) {
    const byId = new Map(approvedList.map(p => [p.id, p]));
    if (psState.exportMode === 'schedule') {
      const ws = ensureWeeklySchedule();
      const chanDays = ws[psState.exportTarget === 'vshorts' ? 'vshorts' : 'vdbsp'] || {};
      const dates = Object.keys(chanDays)
        .filter(d => (!psState.exportStart || d >= psState.exportStart) && (!psState.exportEnd || d <= psState.exportEnd))
        .sort();
      const out = [];
      for (const dateKey of dates) {
        const day = chanDays[dateKey];
        const vn = vnDateLabel(dateKey).ddmm;
        const mId = typeof day?.morning === 'string' ? day.morning : day?.morning?.id;
        const aId = typeof day?.afternoon === 'string' ? day.afternoon : day?.afternoon?.id;
        if (mId && byId.has(mId)) out.push({ property: byId.get(mId), dateVN: vn, shiftLabel: 'Sáng (09:10)' });
        if (aId && byId.has(aId)) out.push({ property: byId.get(aId), dateVN: vn, shiftLabel: 'Chiều (15:10)' });
      }
      return out;
    }
    return [...psState.exportSelectedIds].filter(id => byId.has(id)).map(id => ({ property: byId.get(id), dateVN: '', shiftLabel: '' }));
  }

  // Global handlers exposed cleanly for inline onclicks
  window.publishStudioView = renderPublishStudioView;
  window.scheduleExportStudioView = renderScheduleExportView;
  window.psMountHooks = () => {
    if (tab === 'Nhập/Soạn bản nháp') {
      if (psState.subtab === 'compose' && psState.draftValues?.id && !psState.photosCache.has(psState.draftValues.id)) {
        loadPropertyMarketingPhotos(psState.draftValues.id).then(() => { if (tab === 'Nhập/Soạn bản nháp') render(); });
      }
      if (psState.subtab === 'review' && psState.reviewActiveId && !psState.photosCache.has(psState.reviewActiveId)) {
        loadPropertyMarketingPhotos(psState.reviewActiveId).then(() => { if (tab === 'Nhập/Soạn bản nháp') render(); });
      }
    }
  };

  window.psSwitchSubtab = st => { psState.subtab = st; render(); };
  window.psStartNewBlank = () => {
    psState.mode = 'new';
    psState.selectedPropertyId = '';
    psState.draftValues = blankDraftForm(psState.formGroup);
    render();
  };
  window.psSelectFormGroup = fg => {
    const cur = readComposeFormFromDom();
    psState.formGroup = fg;
    psState.draftValues = { ...cur, formGroup: fg };
    render();
  };
  window.psLoadExistingProperty = async id => {
    if (!id) return window.psStartNewBlank();
    const p = db.properties.find(x => x.id === id);
    if (!p) return;
    psState.mode = 'existing';
    psState.selectedPropertyId = p.id;
    psState.draftValues = propertyToDraftForm(p);
    psState.formGroup = psState.draftValues.formGroup;
    render();
    await loadPropertyMarketingPhotos(p.id, true);
    if (tab === 'Soạn & Duyệt tin') render();
  };
  window.psSwitchDraftChannel = ch => {
    psState.draftValues = readComposeFormFromDom();
    psState.draftChannel = ch;
    render();
  };
  window.psGenerateDraft = () => {
    const cur = readComposeFormFromDom();
    const gen = buildBienHoaDrafts(cur);
    psState.draftValues = {
      ...cur,
      listingTitle: gen.title,
      listingContent: gen.facebookDraft,
      zaloDraft: gen.zaloDraft,
    };
    render();
    if ($('ps-save-msg')) $('ps-save-msg').textContent = 'Đã tạo bản nháp Facebook & Zalo từ đúng dữ kiện bạn nhập (không bịa).';
  };
  window.psEnsureFixedContact = () => {
    const cur = readComposeFormFromDom();
    const ensure = s => {
      const t = String(s || '').trim();
      if (!t) return `☎️ Liên hệ: ${FIXED_CONTACT}`;
      return t.includes(FIXED_CONTACT) ? t : `${t}\n☎️ Liên hệ: ${FIXED_CONTACT}`;
    };
    psState.draftValues = { ...cur, listingContent: ensure(cur.listingContent), zaloDraft: ensure(cur.zaloDraft) };
    render();
  };
  window.psCopyCurrentDraft = async () => {
    const cur = readComposeFormFromDom();
    const txt = psState.draftChannel === 'zalo' ? cur.zaloDraft : cur.listingContent;
    if (!txt) return alert('Bấm "Tạo bản nháp" trước khi sao chép.');
    try {
      await navigator.clipboard.writeText(txt);
      if ($('ps-save-msg')) $('ps-save-msg').textContent = `Đã sao chép bản nháp ${psState.draftChannel === 'zalo' ? 'Zalo' : 'Facebook'}.`;
    } catch { alert('Không truy cập được clipboard.'); }
  };

  window.psSaveCompose = async targetPublishStatus => {
    if (!user || busy) return;
    const f = readComposeFormFromDom();
    const code = propertyCodeText(f.propertyCode);
    if (!code) return alert('Vui lòng nhập Mã sản phẩm.');
    if (hasDuplicatePropertyCode(code, db.properties, f.id || null)) {
      return alert(`Mã sản phẩm "${code}" đã tồn tại trong kho.`);
    }
    const gen = buildBienHoaDrafts(f);
    const title = f.listingTitle || gen.title;
    const fb = f.listingContent || gen.facebookDraft;
    const zalo = f.zaloDraft || gen.zaloDraft;
    const priceVnd = parsePriceToVnd(f.priceInput, f.priceUnit);

    const existing = f.id ? db.properties.find(p => p.id === f.id) : null;
    const fg = f.formGroup || 'nha';
    const record = existing ? { ...existing } : {
      id: uid(),
      status: 'Đang bán',
      createdAt: today(),
      province: dongNaiCity,
    };

    // STRICT: Never set or preserve fabricated length when editing in this 3-form studio
    delete record.length;

    Object.assign(record, {
      propertyCode: code,
      name: title || code,
      type: FORM_META[fg].dbType,
      publishFormGroup: fg,
      publishSubType: f.subType,
      province: record.province || dongNaiCity,
      ward: dongNaiUnit(f.ward) || f.ward,
      street: f.street,
      neighborhood: f.neighborhood,
      publishLocationHighlight: f.locationHighlight,
      landArea: fg === 'can_ho' ? '' : f.landArea,
      floorArea: fg === 'can_ho' ? f.landArea : (fg === 'nha' ? f.floorArea : ''),
      width: f.width,
      floors: fg === 'nha' ? f.floors : '',
      structure: fg === 'nha' ? f.structure : '',
      bedrooms: fg !== 'dat' ? f.bedrooms : '',
      bathrooms: fg !== 'dat' ? f.bathrooms : '',
      landUse: fg === 'dat' ? f.landUse : '',
      direction: f.direction,
      legal: f.legal,
      constructionCompletion: fg === 'nha' ? f.constructionCompletion : '',
      roadWidth: f.roadWidth,
      roadAccess: f.roadAccess,
      roadConnection: f.roadConnection,
      condition: f.condition,
      furnishing: f.furnishing,
      publishTowerFloor: fg === 'can_ho' ? f.towerFloor : '',
      publishViewDirection: fg === 'can_ho' ? f.viewDirection : '',
      priceVnd: priceVnd !== null ? priceVnd : '',
      publishPriceNote: f.priceNote,
      publishHighlights: f.highlights,
      publishAmenities: f.amenities,
      publicAmenities: [f.amenities, f.connectivity].filter(Boolean).join('\n'),
      publishConnectivity: f.connectivity,
      listingTitle: title,
      listingContent: fb,
      zaloDraft: zalo,
      selectedListingPhotos: Array.isArray(f.selectedListingPhotos) ? f.selectedListingPhotos : [],
      listingPhoto: (f.selectedListingPhotos || [])[0] || record.listingPhoto || '',
      publishStatus: targetPublishStatus || f.publishStatus || 'draft',
      updatedAt: today(),
    });

    if (existing) {
      const idx = db.properties.findIndex(p => p.id === existing.id);
      db.properties[idx] = record;
    } else {
      db.properties.unshift(record);
    }

    psState.draftValues = propertyToDraftForm(record);
    const ok = await save();
    if (ok) {
      await loadPropertyMarketingPhotos(record.id, true);
      render();
      if ($('ps-save-msg')) {
        $('ps-save-msg').textContent = targetPublishStatus === 'pending'
          ? `Đã lưu mã ${code} và chuyển sang hàng đợi Duyệt.`
          : `Đã lưu riêng sản phẩm ${code} lên Kho hàng trực tuyến.`;
      }
    }
  };

  window.psUploadPhotos = async filesList => {
    const f = readComposeFormFromDom();
    if (!f.id || !user || !client) return alert('Lưu nháp sản phẩm trước khi tải ảnh.');
    const files = Array.from(filesList || []).filter(file => /^image\//.test(file.type));
    if (!files.length) return;
    const storage = client.storage.from(mediaBucket);
    const root = `${user.id}/${f.id}/marketing`;
    const selected = Array.isArray(f.selectedListingPhotos) ? [...f.selectedListingPhotos] : [];
    for (const file of files) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
      const { error } = await storage.upload(`${root}/${safeName}`, file, { contentType: file.type, upsert: false });
      if (error) { alert('Lỗi tải ảnh: ' + error.message); continue; }
      if (selected.length < MAX_PHOTOS) selected.push(safeName);
    }
    const p = db.properties.find(x => x.id === f.id);
    if (p) {
      p.selectedListingPhotos = selected;
      if (!p.coverImage && selected[0]) p.coverImage = selected[0];
      p.listingPhoto = selected[0] || '';
      psState.draftValues = { ...f, selectedListingPhotos: selected };
      await save();
    }
    await loadPropertyMarketingPhotos(f.id, true);
    render();
  };

  window.psReloadPhotos = async () => {
    if (!psState.draftValues?.id) return;
    await loadPropertyMarketingPhotos(psState.draftValues.id, true);
    render();
  };

  window.psTogglePhoto = name => {
    const cur = readComposeFormFromDom();
    const list = Array.isArray(cur.selectedListingPhotos) ? [...cur.selectedListingPhotos] : [];
    const idx = list.indexOf(name);
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      if (list.length >= MAX_PHOTOS) return alert(`Mỗi tin chỉ chọn tối đa ${MAX_PHOTOS} ảnh thực tế.`);
      list.push(name);
    }
    psState.draftValues = { ...cur, selectedListingPhotos: list };
    render();
  };

  window.psMovePhoto = (name, dir) => {
    const cur = readComposeFormFromDom();
    const list = Array.isArray(cur.selectedListingPhotos) ? [...cur.selectedListingPhotos] : [];
    const idx = list.indexOf(name);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= list.length) return;
    [list[idx], list[next]] = [list[next], list[idx]];
    psState.draftValues = { ...cur, selectedListingPhotos: list };
    render();
  };

  window.psSetReviewFilter = val => { psState.reviewFilter = val; render(); };
  window.psSelectReviewItem = async id => {
    psState.reviewActiveId = id;
    render();
    await loadPropertyMarketingPhotos(id);
    if (tab === 'Soạn & Duyệt tin' && psState.subtab === 'review') render();
  };
  window.psToggleReviewCheck = (id, checked) => {
    if (checked) psState.reviewChecked.add(id);
    else psState.reviewChecked.delete(id);
    render();
  };
  window.psOpenInComposer = async id => {
    psState.subtab = 'compose';
    await window.psLoadExistingProperty(id);
  };
  window.psApplyReview = async (id, nextStatus) => {
    if (!user || busy) return;
    const p = db.properties.find(x => x.id === id);
    if (!p) return;
    if (nextStatus === 'approved') {
      const chk = evaluatePropertyReadiness(p);
      if (!chk.ready) return alert('Chưa đủ điều kiện duyệt:\n- ' + chk.missing.join('\n- '));
    }
    p.publishStatus = nextStatus;
    p.publishReviewNote = $('ps-review-note')?.value?.trim() || '';
    p.publishApprovedAt = nextStatus === 'approved' ? vnNowText() : '';
    await save();
  };
  window.psBatchApprove = async () => {
    if (!user || busy || !psState.reviewChecked.size) return;
    const approved = [], skipped = [];
    for (const id of psState.reviewChecked) {
      const p = db.properties.find(x => x.id === id);
      if (!p) continue;
      if (evaluatePropertyReadiness(p).ready) {
        p.publishStatus = 'approved';
        p.publishApprovedAt = vnNowText();
        approved.push(propertyCodeText(p.propertyCode) || p.name);
      } else {
        skipped.push(propertyCodeText(p.propertyCode) || p.name);
      }
    }
    psState.reviewChecked.clear();
    if (approved.length) await save();
    alert(`Đã duyệt ${approved.length} mã.` + (skipped.length ? ` Bỏ qua ${skipped.length} mã chưa đủ chuẩn: ${skipped.join(', ')}` : ''));
  };

  // Weekly 2-Channel Schedule & Export handlers
  window.psSwitchScheduleChannel = ch => {
    psState.scheduleChannel = ch;
    psState.exportTarget = ch;
    render();
  };
  window.psShiftWeek = delta => {
    const nextStart = addDaysYmd(getMondayYmd(psState.scheduleStart), delta);
    psState.scheduleStart = nextStart;
    psState.exportStart = nextStart;
    psState.exportEnd = addDaysYmd(nextStart, 6);
    render();
  };
  window.psAssignScheduleSlot = async (dateKey, shift, pid, format = 'post') => {
    if (!user || busy) return;
    const ws = ensureWeeklySchedule();
    const ch = psState.scheduleChannel || 'vshorts';
    if (!ws[ch][dateKey]) ws[ch][dateKey] = { morning: null, afternoon: null };
    if (!pid) {
      ws[ch][dateKey][shift] = null;
      if (!ws[ch][dateKey].morning && !ws[ch][dateKey].afternoon) delete ws[ch][dateKey];
      return save();
    }
    const cand = db.properties.find(p => p.id === pid);
    if (!cand) return;
    const err = checkWeeklyConflict(ch, dateKey, shift, cand);
    if (err) {
      alert(err);
      return render();
    }
    ws[ch][dateKey][shift] = { id: pid, format: ch === 'vshorts' ? format : 'post' };
    await save();
  };
  window.psAutoFillSchedule = async () => {
    if (!user || busy) return;
    const ws = ensureWeeklySchedule();
    const ch = psState.scheduleChannel || 'vshorts';
    const weekStart = getMondayYmd(psState.scheduleStart);
    const dates = Array.from({ length: 7 }, (_, i) => addDaysYmd(weekStart, i));
    const candidates = db.properties.filter(p => p.publishStatus === 'approved' && evaluatePropertyReadiness(p).ready);
    let assigned = 0;
    for (const dateKey of dates) {
      if (!ws[ch][dateKey]) ws[ch][dateKey] = { morning: null, afternoon: null };
      for (const sh of ['morning', 'afternoon']) {
        const cur = ws[ch][dateKey][sh];
        if (typeof cur === 'string' ? cur : cur?.id) continue;
        const pick = candidates.find(c => !checkWeeklyConflict(ch, dateKey, sh, c));
        if (!pick) continue;
        ws[ch][dateKey][sh] = { id: pick.id, format: 'post' };
        assigned++;
      }
      if (!ws[ch][dateKey].morning && !ws[ch][dateKey].afternoon) delete ws[ch][dateKey];
    }
    if (!assigned) return alert('Không còn mã Đã duyệt mới khác mã/nội dung/hình ảnh để xếp thêm trong tuần này.');
    await save();
  };

  window.psSetExportOpt = (key, val) => { psState[key] = val; render(); };
  window.psToggleExportId = (id, checked) => {
    if (checked) psState.exportSelectedIds.add(id);
    else psState.exportSelectedIds.delete(id);
    render();
  };

  window.psDownloadExport = async format => {
    const approvedList = db.properties.filter(p => p.publishStatus === 'approved' && evaluatePropertyReadiness(p).ready);
    const entries = gatherExportEntriesForStudio(approvedList);
    if (!entries.length) return alert('Không có mã Đã duyệt hợp lệ nào để xuất.');
    const { headers, rows } = buildStudioExportRows(entries, psState.exportTarget, {
      priceMode: psState.exportPriceMode,
      contentSource: psState.exportContentSource,
      imageSep: psState.exportImageSep,
      folder: psState.exportFolder,
    });
    const cellsList = rows.map(r => r.cells);
    const prefix = psState.exportTarget === 'vshorts' ? 'VSHORTS' : 'VDBSP';
    const baseName = `${prefix}_BienHoa_${rows.length}Tin_${ymdToday()}`;
    const statusEl = $('ps-export-status');

    if (format === 'csv') {
      downloadFile(buildStudioCsv(headers, cellsList), 'text/csv;charset=utf-8', `${baseName}.csv`);
      if (statusEl) statusEl.textContent = `Đã tải ${baseName}.csv (${rows.length} tin).`;
      return;
    }
    const xlsxParts = buildStudioXlsx(headers, cellsList, psState.exportTarget);
    if (format === 'xlsx') {
      downloadFile(xlsxParts, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${baseName}.xlsx`);
      if (statusEl) statusEl.textContent = `Đã tải ${baseName}.xlsx (${rows.length} tin).`;
      return;
    }

    // ZIP: Excel + real selected 3-5 photos per property from Supabase Storage
    if (statusEl) statusEl.textContent = 'Đang đóng gói Excel và ảnh thực tế từ kho…';
    try {
      const storage = client.storage.from(mediaBucket);
      const filesMap = new Map();
      const xlsxBytes = new Uint8Array(await new Blob(xlsxParts).arrayBuffer());
      filesMap.set(`${baseName}.xlsx`, xlsxBytes);
      let downloaded = 0;
      for (const r of rows) {
        for (let i = 0; i < r.photos.length; i++) {
          const fname = r.photos[i];
          const ext = (fname.split('.').pop() || 'jpg').toLowerCase();
          const { data } = await storage.download(`${user.id}/${r.property.id}/marketing/${fname}`);
          if (data) {
            filesMap.set(`Anh/${r.codeClean}_${String(i + 1).padStart(2, '0')}.${ext}`, new Uint8Array(await data.arrayBuffer()));
            downloaded++;
          }
        }
      }
      const zipParts = zipFiles(filesMap);
      downloadFile(zipParts, 'application/zip', `${baseName}.zip`);
      if (statusEl) statusEl.textContent = `Đã xuất ${baseName}.zip gồm Excel (${rows.length} tin) + ${downloaded} ảnh thực tế.`;
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Lỗi tạo ZIP: ' + err.message;
    }
  };

  // Expose helper for Video Studio reuse
  window.psHelpers = {
    FIXED_CONTACT,
    inferFormGroup,
    propertyToDraftForm,
    buildBienHoaDrafts,
    loadPropertyMarketingPhotos,
    formatShortPrice,
    splitLines,
    vnNowText,
  };
})();
