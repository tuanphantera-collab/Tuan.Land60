/* Quản lý đăng tin (v2.3.59) for Tuan.Land60
 * Strictly sourced 100% from Kho Hàng BĐS (db.properties + Supabase Storage property-media):
 *   Step 1: Kế hoạch đăng tin tuần (2 bài/ngày – 12 bài/tuần/tài khoản, Thứ 2 → Thứ 7)
 *   Step 2: Lựa chọn sản phẩm BĐS (đề xuất 12 SP/tuần từ kho; lọc theo Đầu nguồn, Loại SP, Đơn vị hành chính & Tất cả)
 *   Step 3: Tạo nội dung bài viết (3 bản khác nhau + 3 bộ 3–5 ảnh khác nhau cho Profile / Page / YouTube) & Tạo Video (4 nền tảng: Reel, Thước Phim, Short, TikTok)
 *   Step 4: Tổng hợp & Xuất bản chờ đăng (Vshorts 36 bài, Vshorts 12 Video, VDBSP 12 tin — Excel/CSV/ZIP; chỉ xuất chờ đăng, không tự động đăng)
 */
(() => {
  const FIXED_CONTACT = typeof publicPropertyContact !== 'undefined' ? publicPropertyContact : '0911.616.171 – Tuấn Phan';
  const FIXED_PHONE = typeof defaultListingPhone !== 'undefined' ? defaultListingPhone : '0911616171';
  const MIN_PHOTOS = 3;
  const MAX_PHOTOS = 5;

  const ARTICLE_ACCOUNTS = [
    { key: 'profile', code: 'NB-FBCN', label: 'Profile (FB cá nhân)', accountName: 'Tuấn Phan' },
    { key: 'page', code: 'NB-FP', label: 'Page (Fanpage)', accountName: 'Nhà ở Biên Hòa (@nhaobienhoa.tuanphan)' },
    { key: 'youtube', code: 'NB-YT', label: 'YouTube (Tab Bài đăng)', accountName: 'Nhà ở Biên Hòa (@nhaobienhoa)' },
  ];

  const VIDEO_PLATFORMS = [
    { key: 'reel', code: 'NB-FBCN', label: 'Reel (FB cá nhân)', accountName: 'Tuấn Phan' },
    { key: 'thuocphim', code: 'NB-FP', label: 'Thước Phim (Fanpage)', accountName: 'Nhà ở Biên Hòa (@nhaobienhoa.tuanphan)' },
    { key: 'short', code: 'NB-YT', label: 'Short (YouTube)', accountName: 'Nhà ở Biên Hòa (@nhaobienhoa)' },
    { key: 'tiktok', code: 'NB-TT', label: 'TikTok', accountName: 'Tuấn Phan | Nhà ở Biên Hoà (@tuanphan.nhaobienhoa)' },
  ];

  const DAY_NAMES_6 = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

  const qldtState = {
    weekStart: '', // Monday YYYY-MM-DD
    // Step 2 filters
    filterOwnerRole: '', // '' | 'Chủ' | 'Môi giới'
    filterOwnerName: '', // '' | exact owner name
    filterType: '',      // '' | 'Nhà' | 'Đất' | 'Chung cư' | 'Kho xưởng'
    filterWard: '',      // '' | ward name
    filterSearch: '',
    // Step 3 workspace
    activeSlotIndex: 0,
    contentSubMode: 'articles', // 'articles' | 'video'
    activeArticleAccount: 'profile', // 'profile' | 'page' | 'youtube'
    mediaCache: new Map(), // propertyId -> { images: [{name, signedUrl}], videos: [{name, signedUrl}] }
    mediaLoadingId: '',
    // Step 4 export config
    exportFolder: 'D:\\VSHORTS_NHOBH',
    exportPriceMode: 'per_m2',
    exportImageSep: ';',
    statusMsg: '',
  };

  function ymdToday() {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  }

  function vnNowText() {
    const fmt = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
    return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
  }

  function addDaysYmd(ymd, delta) {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
  }

  function getMondayYmd(baseYmd) {
    const base = baseYmd || ymdToday();
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.getUTCDay();
    dt.setUTCDate(dt.getUTCDate() + (day === 0 ? 1 : 1 - day));
    return dt.toISOString().slice(0, 10);
  }

  function formatDDMMYYYY(ymd) {
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
  }

  function getCurrentWeekStart() {
    if (!qldtState.weekStart) qldtState.weekStart = getMondayYmd();
    return qldtState.weekStart;
  }

  function build12SlotsMeta(weekStart) {
    const slots = [];
    for (let dayIdx = 0; dayIdx < 6; dayIdx++) {
      const dateYmd = addDaysYmd(weekStart, dayIdx);
      const dateVN = formatDDMMYYYY(dateYmd);
      const weekday = DAY_NAMES_6[dayIdx];
      slots.push({ index: dayIdx * 2, key: `${dateYmd}_morning`, dateYmd, dateVN, weekday, shift: 'morning', shiftLabel: 'Sáng (09:10)' });
      slots.push({ index: dayIdx * 2 + 1, key: `${dateYmd}_afternoon`, dateYmd, dateVN, weekday, shift: 'afternoon', shiftLabel: 'Chiều (15:10)' });
    }
    return slots;
  }

  function ensureWeeklyPlan(weekStart) {
    if (!db.weeklyPublishPlans || typeof db.weeklyPublishPlans !== 'object') {
      db.weeklyPublishPlans = {};
    }
    if (!db.weeklyPublishPlans[weekStart] || !Array.isArray(db.weeklyPublishPlans[weekStart].slots)) {
      db.weeklyPublishPlans[weekStart] = {
        weekStart,
        slots: Array(12).fill(''), // 12 property IDs (Mon AM .. Sat PM)
        updatedAt: '',
      };
    }
    const slots = db.weeklyPublishPlans[weekStart].slots;
    while (slots.length < 12) slots.push('');
    if (slots.length > 12) slots.length = 12;
    return db.weeklyPublishPlans[weekStart];
  }

  function getPropertyPack(p) {
    if (!p.publishPack || typeof p.publishPack !== 'object') {
      p.publishPack = {
        articles: {
          profile: { title: '', body: '', photos: [] },
          page: { title: '', body: '', photos: [] },
          youtube: { title: '', body: '', photos: [] },
        },
        video: { title: '', caption: '', script: '', cloudFile: '' },
        approved: false,
        approvedAt: '',
      };
    }
    if (!p.publishPack.articles) p.publishPack.articles = {};
    for (const acc of ARTICLE_ACCOUNTS) {
      if (!p.publishPack.articles[acc.key]) p.publishPack.articles[acc.key] = { title: '', body: '', photos: [] };
      if (!Array.isArray(p.publishPack.articles[acc.key].photos)) p.publishPack.articles[acc.key].photos = [];
    }
    if (!p.publishPack.video) p.publishPack.video = { title: '', caption: '', script: '', cloudFile: '' };
    return p.publishPack;
  }

  function formatPriceShortFromKho(p) {
    const vnd = typeof propertyPriceVnd === 'function' ? propertyPriceVnd(p) : null;
    if (!vnd || vnd <= 0) return '';
    if (vnd >= 1e9) {
      const ty = Number((vnd / 1e9).toFixed(3));
      return `${String(ty).replace('.', ',')} tỷ`;
    }
    const tr = Number((vnd / 1e6).toFixed(1));
    return `${String(tr).replace('.', ',')} triệu`;
  }

  function splitCleanLines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(s => s.replace(/^[-•▪️*+]\s*/, '').trim())
      .filter(Boolean);
  }

  // Strictly builds 3 distinct articles + 1 video script from Kho Hàng BĐS fields ONLY (zero fabrication, NO length!)
  function generateKhoContentForProperty(p) {
    const loc = typeof savedLocation === 'function' ? savedLocation(p) : { ward: p.ward || '', province: p.province || '' };
    const pType = (typeof propertyType === 'function' ? propertyType(p.type) : String(p.type || '')) || 'BĐS';
    const isLand = pType === 'Đất';
    const isApt = pType === 'Chung cư';
    const noun = isLand ? 'lô đất' : isApt ? 'căn hộ' : 'căn nhà';
    const priceShort = formatPriceShortFromKho(p);
    const wardText = loc.ward || p.ward || '';
    const locParts = [p.neighborhood, p.street, wardText].filter(Boolean);
    const locShort = locParts.join(', ') || 'Biên Hòa';

    // STRICT: ONLY area & width — NEVER length!
    const areaVal = isApt ? (p.floorArea || p.landArea) : p.landArea;
    const widthVal = p.width;
    const areaPieces = [];
    if (areaVal) areaPieces.push(`${isApt ? 'diện tích' : 'diện tích đất'} ${areaVal}m²`);
    if (widthVal) areaPieces.push(`bề ngang ${widthVal}m`);
    if (!isApt && !isLand && p.floorArea) areaPieces.push(`diện tích sàn ${p.floorArea}m²`);
    const dtStr = areaPieces.join(', ');

    const structPieces = [
      p.structure,
      p.bedrooms ? `${p.bedrooms} phòng ngủ` : '',
      p.bathrooms ? `${p.bathrooms} WC` : '',
    ].filter(Boolean).join(', ');

    const roadPieces = [
      p.roadAccess,
      p.roadWidth ? `rộng ${p.roadWidth}m` : '',
      p.roadConnection ? `đường ${String(p.roadConnection).toLowerCase()}` : '',
    ].filter(Boolean).join(', ');

    const legalPieces = [
      p.direction ? `Hướng ${p.direction}` : '',
      p.legal,
      p.landUse,
      p.constructionCompletion === 'Có' ? 'đã hoàn công' : '',
      p.condition,
      p.furnishing ? `nội thất ${String(p.furnishing).toLowerCase()}` : '',
    ].filter(Boolean).join(' · ');

    const amenitiesLines = splitCleanLines(p.publicAmenities || p.publishAmenities || '');
    const highlightLines = splitCleanLines(p.publishHighlights || '');
    const connectLines = splitCleanLines(p.publishConnectivity || '');
    const noteLines = splitCleanLines(p.drawbacks || '');

    const titleCore = [
      priceShort ? priceShort.toUpperCase() : '',
      `${pType.toUpperCase()}${p.structure ? ' ' + p.structure.toUpperCase() : ''} ${locShort.toUpperCase()}`,
      widthVal ? `NGANG ${widthVal}M` : (areaVal ? `${areaVal}M²` : ''),
    ].filter(Boolean).join(' – ');

    // 1. PROFILE (NB-FBCN - Tuấn Phan): personal consultation voice
    const profileTitle = [priceShort ? priceShort.toUpperCase() : '', `${pType} tại ${locShort}`].filter(Boolean).join(' – ');
    const profileBody = [
      `Chia sẻ anh chị một ${noun} đang có trong kho tại ${locShort}:`,
      dtStr || structPieces ? `- Thông số thực tế: ${[dtStr, structPieces].filter(Boolean).join('; ')}.` : '',
      legalPieces || roadPieces ? `- Pháp lý & hạ tầng: ${[legalPieces, roadPieces ? `Đường trước BĐS ${roadPieces}` : ''].filter(Boolean).join('. ')}.` : '',
      highlightLines.length ? `- Điểm nổi bật: ${highlightLines.join('; ')}.` : '',
      (amenitiesLines.length || connectLines.length) ? `- Vị trí & tiện ích: ${[...amenitiesLines, ...connectLines].join('; ')}.` : '',
      noteLines.length ? `- Lưu ý thực tế: ${noteLines.join('; ')}.` : '',
      priceShort ? `Giá chào hiện tại ${priceShort}. Anh chị cần xem ${noun} thực tế gọi hoặc nhắn em: ☎️ ${FIXED_CONTACT}.` : `Anh chị cần xem ${noun} thực tế gọi hoặc nhắn em: ☎️ ${FIXED_CONTACT}.`,
    ].filter(Boolean).join('\n\n');

    // 2. PAGE (NB-FP - Nhà ở Biên Hòa): structured brand listing
    const pageLines = [`🔥 ${titleCore}`, '', `📍 Vị trí: ${[...locParts, loc.province || 'Đồng Nai'].filter(Boolean).join(', ')}.`];
    if (dtStr || structPieces || legalPieces || roadPieces) {
      pageLines.push('', isLand ? '🔹 THÔNG TIN LÔ ĐẤT' : isApt ? '🔹 THÔNG TIN CĂN HỘ' : '🔹 THÔNG TIN CĂN NHÀ');
      if (dtStr) pageLines.push(`▪️ ${dtStr.charAt(0).toUpperCase() + dtStr.slice(1)}.`);
      if (structPieces) pageLines.push(`▪️ Kết cấu: ${structPieces}.`);
      if (legalPieces) pageLines.push(`▪️ ${legalPieces}.`);
      if (roadPieces) pageLines.push(`▪️ Đường trước BĐS: ${roadPieces}.`);
    }
    if (highlightLines.length) {
      pageLines.push('', '🌟 ĐIỂM MẠNH NỔI BẬT');
      highlightLines.forEach(h => pageLines.push(`▪️ ${h}.`));
    }
    if (amenitiesLines.length || connectLines.length) {
      pageLines.push('', '📍 TIỆN ÍCH & KẾT NỐI');
      amenitiesLines.forEach(a => pageLines.push(`▪️ ${a}.`));
      connectLines.forEach(c => pageLines.push(`▪️ ${c}.`));
    }
    pageLines.push('');
    if (priceShort) pageLines.push(`💰 GIÁ BÁN: ${priceShort.toUpperCase()}.`);
    pageLines.push(`☎️ Liên hệ: ${FIXED_CONTACT}.`);
    const pageBody = pageLines.join('\n');

    // 3. YOUTUBE (NB-YT - Community Post): search-friendly compact summary
    const ytTag = wardText ? `[${wardText.replace(/^Phường\s+/i, '').toUpperCase()}]` : '[BIÊN HÒA]';
    const ytTitle = `${ytTag} ${pType} ${p.neighborhood || p.street || wardText}${areaVal ? ` – ${areaVal}m²` : ''}${widthVal ? `, ngang ${widthVal}m` : ''}${priceShort ? ` – ${priceShort}` : ''}`;
    const ytBody = [
      ytTitle,
      `✅ Vị trí: ${locShort}.`,
      (dtStr || structPieces || legalPieces) ? `✅ Thông số thật: ${[dtStr, structPieces, legalPieces].filter(Boolean).join(' · ')}.` : '',
      (roadPieces || amenitiesLines.length) ? `✅ Đường & tiện ích: ${[roadPieces, ...amenitiesLines.slice(0, 2)].filter(Boolean).join(' · ')}.` : '',
      `${priceShort ? `💰 Giá: ${priceShort}. ` : ''}Mời anh chị xem video thực tế tại mục Shorts kênh Nhà ở Biên Hòa!`,
      `☎️ ${FIXED_CONTACT}`,
    ].filter(Boolean).join('\n');

    // 4. VIDEO (Reel / Thước Phim / Short / TikTok)
    const videoTitle = `${priceShort ? priceShort.toUpperCase() + ' · ' : ''}${pType} ${locShort}`;
    const videoCaption = [
      `🏡 ${videoTitle}`,
      `📍 ${[locShort, dtStr, roadPieces].filter(Boolean).join(' · ')}`,
      [priceShort ? `💰 Giá ${priceShort}` : '', p.legal || ''].filter(Boolean).join(' · '),
      `☎️ Liên hệ xem thực tế: ${FIXED_CONTACT}`,
      `#NhaOBienHoa #TuanPhan #BatDongSanBienHoa${propertyCodeText(p.propertyCode) ? ' #' + propertyCodeText(p.propertyCode) : ''}`,
    ].filter(Boolean).join('\n');

    const videoScript = [
      `[00-04s | Vị trí]: ${priceShort ? priceShort + ' – ' : ''}${pType} tại ${locShort}.`,
      (dtStr || structPieces) ? `[04-10s | Thông số thật]: ${[dtStr, structPieces, p.legal].filter(Boolean).join(', ')}.` : '',
      (highlightLines.length || amenitiesLines.length || roadPieces) ? `[10-16s | Điểm mạnh & tiện ích]: ${[highlightLines[0], roadPieces ? 'Đường ' + roadPieces : '', amenitiesLines[0]].filter(Boolean).join('. ')}.` : '',
      `[16-20s | Liên hệ]: ${priceShort ? 'Giá ' + priceShort + '. ' : ''}Liên hệ xem thực tế: ${FIXED_CONTACT}.`,
    ].filter(Boolean).join('\n');

    return {
      profile: { title: profileTitle, body: profileBody },
      page: { title: titleCore, body: pageBody },
      youtube: { title: ytTitle, body: ytBody },
      video: { title: videoTitle, caption: videoCaption, script: videoScript },
    };
  }

  async function loadPropertyKhoMedia(propertyId, force = false) {
    if (!propertyId || !user || !client) return { images: [], videos: [] };
    if (!force && qldtState.mediaCache.has(propertyId)) return qldtState.mediaCache.get(propertyId);
    qldtState.mediaLoadingId = propertyId;
    const storage = client.storage.from(mediaBucket);
    const root = `${user.id}/${propertyId}/marketing`;
    try {
      const { data, error } = await storage.list(root, { limit: 150, sortBy: { column: 'created_at', order: 'asc' } });
      if (error) throw error;
      const isImg = f => /^image\//.test(f.metadata?.mimetype || '') || /\.(jpg|jpeg|png|webp|gif|avif|heic)$/i.test(f.name);
      const isVid = f => /^video\//.test(f.metadata?.mimetype || '') || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
      const files = (data || []).filter(f => f.id);
      const images = [];
      const videos = [];
      for (const f of files) {
        if (isImg(f)) {
          const { data: signed } = await storage.createSignedUrl(`${root}/${f.name}`, 1800);
          images.push({ name: f.name, signedUrl: signed?.signedUrl || '' });
        } else if (isVid(f)) {
          const { data: signed } = await storage.createSignedUrl(`${root}/${f.name}`, 1800);
          videos.push({ name: f.name, signedUrl: signed?.signedUrl || '' });
        }
      }
      const res = { images, videos };
      qldtState.mediaCache.set(propertyId, res);
      return res;
    } catch {
      return { images: [], videos: [] };
    } finally {
      if (qldtState.mediaLoadingId === propertyId) qldtState.mediaLoadingId = '';
    }
  }

  function normalizeSig(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim();
  }

  function auditWeeklyPack(weekStart) {
    const plan = ensureWeeklyPlan(weekStart);
    const slotsMeta = build12SlotsMeta(weekStart);
    const seenCodes = new Set();
    const seenContents = new Set();
    const seenPhotos = new Set();
    let filledSlots = 0, approvedSlots = 0, totalArticlesReady = 0, totalVideosReady = 0;
    let codeDup = 0, contentDup = 0, photoDup = 0;

    const slotSummaries = slotsMeta.map(meta => {
      const pid = plan.slots[meta.index] || '';
      const p = pid ? db.properties.find(x => x.id === pid) : null;
      if (!p) return { meta, property: null, readyArticles: 0, readyPhotos: 0, hasVideo: false, approved: false };
      filledSlots++;
      const pack = getPropertyPack(p);
      const codeKey = propertyCodeKey(p.propertyCode) || p.id;
      if (seenCodes.has(codeKey)) codeDup++; else seenCodes.add(codeKey);

      let readyArt = 0;
      let readyPh = 0;
      for (const acc of ARTICLE_ACCOUNTS) {
        const a = pack.articles[acc.key];
        const hasBody = Boolean(a.body && a.body.includes(FIXED_CONTACT));
        const pCnt = (a.photos || []).length;
        if (hasBody) {
          readyArt++;
          totalArticlesReady++;
          const sig = normalizeSig(a.title + '\n' + a.body);
          if (sig) { if (seenContents.has(sig)) contentDup++; else seenContents.add(sig); }
        }
        if (pCnt >= MIN_PHOTOS && pCnt <= MAX_PHOTOS) readyPh++;
        for (const ph of (a.photos || [])) {
          const phKey = `${p.id}/${String(ph).toLowerCase()}`;
          if (seenPhotos.has(phKey)) photoDup++; else seenPhotos.add(phKey);
        }
      }
      const hasVid = Boolean(pack.video.cloudFile || pack.video.script);
      if (hasVid) totalVideosReady++;
      if (pack.approved) approvedSlots++;
      return { meta, property: p, readyArticles: readyArt, readyPhotos: readyPh, hasVideo: hasVid, approved: Boolean(pack.approved) };
    });

    return { filledSlots, approvedSlots, totalArticlesReady, totalVideosReady, codeDup, contentDup, photoDup, slotSummaries };
  }

  function renderWorkflowStepper(activeStep) {
    const steps = [
      { n: 1, tabName: 'Kế hoạch đăng tin tuần', label: '1. Kế hoạch tuần (12 bài)' },
      { n: 2, tabName: 'Lựa chọn sản phẩm BĐS', label: '2. Chọn 12 SP từ kho' },
      { n: 3, tabName: 'Tạo nội dung & Video', label: '3. Tạo 3 bài & Video' },
      { n: 4, tabName: 'Tổng hợp & Xuất chờ đăng', label: '4. Tổng hợp & Xuất' },
    ];
    return `<div class="qldt-stepper">${steps.map(s => `
      <button type="button" class="qldt-step ${activeStep === s.n ? 'active' : ''}" onclick="go('${s.tabName}')">${s.label}</button>
    `).join('<span class="qldt-arrow">→</span>')}</div>`;
  }

  // =========================================================================
  // STEP 1: KẾ HOẠCH ĐĂNG TIN HÀNG TUẦN (2 bài/ngày · 12 bài/tuần/tài khoản · T2→T7)
  // =========================================================================
  function renderStep1WeeklyPlanView() {
    const weekStart = getCurrentWeekStart();
    const weekEnd = addDaysYmd(weekStart, 5); // Thứ 7
    const audit = auditWeeklyPack(weekStart);

    return `
      <section class="ps-shell">
        ${renderWorkflowStepper(1)}
        <div class="ps-head">
          <div>
            <h2>QUẢN LÝ ĐĂNG TIN · 1. Kế hoạch đăng tin hàng tuần</h2>
            <p class="muted">Chuẩn quy trình: <strong>2 bài/ngày – 12 bài/tuần/tài khoản</strong> từ <strong>Thứ 2 đến Thứ 7</strong>. Toàn bộ thông tin, hình ảnh và video <strong>chỉ lấy từ Kho Hàng BĐS</strong>, không lấy bên ngoài, không tự động đăng.</p>
          </div>
          <div class="toolbar">
            <button type="button" onclick="qldtShiftWeek(-7)">← Tuần trước</button>
            <strong>Thứ 2 ${formatDDMMYYYY(weekStart)} – Thứ 7 ${formatDDMMYYYY(weekEnd)}</strong>
            <button type="button" onclick="qldtShiftWeek(7)">Tuần sau →</button>
            <button type="button" onclick="qldtTriggerImportWeeklyPack()">📥 Nạp gói tuần (.json)</button>
            <input id="qldt-pack-json-input" type="file" accept=".json,application/json" hidden onchange="qldtImportWeeklyPackJson(this)">
            <button type="button" class="primary" onclick="go('Lựa chọn sản phẩm BĐS')">Bước 2: Lựa chọn sản phẩm BĐS →</button>
          </div>
        </div>
        ${qldtState.statusMsg ? `<p class="muted" role="status" style="margin:6px 0 12px;color:#0f5132;font-weight:600">${esc(qldtState.statusMsg)}</p>` : ''}

        <dl class="inventory-stats">
          <div><dt>Sản phẩm BĐS đã chọn tuần</dt><dd>${audit.filledSlots}/12</dd></div>
          <div><dt>Bài viết (3 TK × 12 mã)</dt><dd>${audit.totalArticlesReady}/36</dd></div>
          <div><dt>Video (4 nền tảng × 12 mã)</dt><dd>${audit.totalVideosReady}/12</dd></div>
          <div><dt>Mã đã phê duyệt chờ xuất</dt><dd>${audit.approvedSlots}/12</dd></div>
        </dl>

        <div class="ps-slots-2">
          <div class="ps-day-card">
            <h3>3 Tài khoản Bài viết (1 mã BĐS = 3 bài & 3–5 ảnh khác nhau)</h3>
            <ul class="qldt-list">
              ${ARTICLE_ACCOUNTS.map(a => `<li><strong>${esc(a.label)}</strong> · <code>${a.code}</code> — ${esc(a.accountName)} <em>(12 bài/tuần)</em></li>`).join('')}
            </ul>
            <p class="muted">Kèm xuất song song Website (VDBSP): 2 tin/ngày – 12 tin/tuần.</p>
          </div>
          <div class="ps-day-card">
            <h3>4 Nền tảng Video (Dọc 9:16 không watermark)</h3>
            <ul class="qldt-list">
              ${VIDEO_PLATFORMS.map(v => `<li><strong>${esc(v.label)}</strong> · <code>${v.code}</code> — ${esc(v.accountName)} <em>(12 video/tuần)</em></li>`).join('')}
            </ul>
            <p class="muted">Liên hệ cố định trên mọi bài viết & cảnh kết video: <strong>${esc(FIXED_CONTACT)}</strong></p>
          </div>
        </div>

        <div class="toolbar">
          <strong>Đối soát chống trùng 3 tầng tuần này:</strong>
          <span class="ps-badge ${audit.codeDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${audit.codeDup === 0 ? '✓ 0 trùng mã BĐS' : `✕ ${audit.codeDup} trùng mã`}</span>
          <span class="ps-badge ${audit.contentDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${audit.contentDup === 0 ? '✓ 0 trùng nội dung' : `✕ ${audit.contentDup} trùng nội dung`}</span>
          <span class="ps-badge ${audit.photoDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${audit.photoDup === 0 ? '✓ 0 trùng hình ảnh' : `✕ ${audit.photoDup} trùng ảnh`}</span>
        </div>

        <div class="scroll">
          <table>
            <thead>
              <tr><th>Ngày / Thứ</th><th>Ca đăng</th><th>Mã BĐS</th><th>Loại · Khu vực</th><th>Giá bán</th><th>Bài viết (3 TK)</th><th>Bộ ảnh (3–5/bài)</th><th>Video (4 kênh)</th><th>Thao tác</th></tr>
            </thead>
            <tbody>
              ${audit.slotSummaries.map(s => {
                const p = s.property;
                if (!p) {
                  return `<tr>
                    <td><strong>${s.meta.weekday}</strong> · ${s.meta.dateVN}</td>
                    <td>${s.meta.shiftLabel}</td>
                    <td colspan="6" class="muted">Chưa chọn sản phẩm từ Kho Hàng BĐS</td>
                    <td><button type="button" onclick="go('Lựa chọn sản phẩm BĐS')">Chọn SP</button></td>
                  </tr>`;
                }
                const code = propertyCodeText(p.propertyCode) || p.name || p.id;
                const ward = savedLocation(p).ward || p.ward || '—';
                return `<tr>
                  <td><strong>${s.meta.weekday}</strong> · ${s.meta.dateVN}</td>
                  <td>${s.meta.shiftLabel}</td>
                  <td><strong>${esc(code)}</strong></td>
                  <td>${esc(propertyType(p.type) || p.type || '—')} · ${esc(ward)}</td>
                  <td>${esc(formatPriceShortFromKho(p) || '—')}</td>
                  <td><span class="ps-badge ${s.readyArticles === 3 ? 'ps-badge-approved' : 'ps-badge-pending'}">${s.readyArticles}/3 bài</span></td>
                  <td><span class="ps-badge ${s.readyPhotos === 3 ? 'ps-badge-approved' : 'ps-badge-pending'}">${s.readyPhotos}/3 bộ</span></td>
                  <td><span class="ps-badge ${s.hasVideo ? 'ps-badge-approved' : 'ps-badge-draft'}">${s.hasVideo ? 'Sẵn sàng' : 'Chưa tạo'}</span></td>
                  <td><button type="button" onclick="qldtOpenSlotEditor(${s.meta.index})">Soạn & Video</button></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // STEP 2: LỰA CHỌN SẢN PHẨM BĐS (Đề xuất 12 SP từ kho · Lọc Đầu nguồn / Loại SP / ĐVHC / Tất cả)
  // =========================================================================
  function getFilteredKhoProducts() {
    const q = qldtState.filterSearch.trim().toLowerCase();
    return db.properties.filter(p => {
      if (qldtState.filterOwnerRole) {
        const role = (typeof senderRoleChoice === 'function' ? senderRoleChoice(p.senderRole) : p.senderRole) || '';
        if (role !== qldtState.filterOwnerRole) return false;
      }
      if (qldtState.filterOwnerName) {
        if (String(p.owner || '').trim() !== qldtState.filterOwnerName) return false;
      }
      if (qldtState.filterType) {
        const t = typeof propertyType === 'function' ? propertyType(p.type) : String(p.type || '');
        if (t !== qldtState.filterType) return false;
      }
      if (qldtState.filterWard) {
        const w = (typeof savedLocation === 'function' ? savedLocation(p).ward : p.ward) || '';
        if (w !== qldtState.filterWard) return false;
      }
      if (q) {
        const hay = [p.propertyCode, p.name, p.street, p.neighborhood, p.ward, p.owner].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderStep2SelectProductsView() {
    const weekStart = getCurrentWeekStart();
    const weekEnd = addDaysYmd(weekStart, 5);
    const plan = ensureWeeklyPlan(weekStart);
    const slotsMeta = build12SlotsMeta(weekStart);
    const selectedSet = new Set(plan.slots.filter(Boolean));
    const filtered = getFilteredKhoProducts();

    const ownerNames = [...new Set(db.properties.map(p => String(p.owner || '').trim()).filter(Boolean))].sort();
    const wardsInKho = [...new Set(db.properties.map(p => (typeof savedLocation === 'function' ? savedLocation(p).ward : p.ward) || '').filter(Boolean))].sort();

    return `
      <section class="ps-shell">
        ${renderWorkflowStepper(2)}
        <div class="ps-head">
          <div>
            <h2>QUẢN LÝ ĐĂNG TIN · 2. Lựa chọn sản phẩm BĐS (12 SP/tuần từ Kho Hàng)</h2>
            <p class="muted">Tuần <strong>${formatDDMMYYYY(weekStart)} – ${formatDDMMYYYY(weekEnd)}</strong> · Chỉ chọn sản phẩm đang có trong <strong>Kho Hàng BĐS</strong>. Đã chọn: <strong>${selectedSet.size}/12 mã</strong>.</p>
          </div>
          <div class="toolbar">
            <button type="button" onclick="qldtTriggerImportWeeklyPack()">📥 Nạp gói tuần (.json)</button>
            <input id="qldt-pack-json-input" type="file" accept=".json,application/json" hidden onchange="qldtImportWeeklyPackJson(this)">
            <button type="button" class="primary" onclick="qldtAutoSuggest12()">Đề xuất tự động 12 SP từ kho</button>
            <button type="button" onclick="qldtClearWeekSlots()" ${selectedSet.size ? '' : 'disabled'}>Xóa chọn tuần này</button>
            <button type="button" class="primary" onclick="go('Tạo nội dung & Video')" ${selectedSet.size ? '' : 'disabled'}>Bước 3: Tạo nội dung & Video →</button>
          </div>
        </div>
        ${qldtState.statusMsg ? `<p class="muted" role="status" style="margin:6px 0 12px;color:#0f5132;font-weight:600">${esc(qldtState.statusMsg)}</p>` : ''}

        <fieldset>
          <legend>Bộ lọc sản phẩm trong Kho Hàng BĐS (Đầu nguồn · Loại SP · Đơn vị hành chính · Tất cả)</legend>
          <div class="ps-export-config">
            <label>Đầu nguồn (Vai trò)
              <select onchange="qldtSetFilter('filterOwnerRole',this.value)">
                <option value="">Tất cả đầu nguồn</option>
                <option value="Chủ" ${qldtState.filterOwnerRole === 'Chủ' ? 'selected' : ''}>Chủ gửi trực tiếp</option>
                <option value="Môi giới" ${qldtState.filterOwnerRole === 'Môi giới' ? 'selected' : ''}>Môi giới</option>
              </select>
            </label>
            <label>Đầu nguồn (Họ tên)
              <select onchange="qldtSetFilter('filterOwnerName',this.value)">
                <option value="">Tất cả tên đầu nguồn (${ownerNames.length})</option>
                ${ownerNames.map(n => `<option value="${esc(n)}" ${qldtState.filterOwnerName === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
              </select>
            </label>
            <label>Loại sản phẩm
              <select onchange="qldtSetFilter('filterType',this.value)">
                <option value="">Tất cả loại SP</option>
                ${['Nhà', 'Đất', 'Chung cư', 'Kho xưởng'].map(t => `<option value="${t}" ${qldtState.filterType === t ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </label>
            <label>Đơn vị hành chính (Phường/Xã)
              <select onchange="qldtSetFilter('filterWard',this.value)">
                <option value="">Tất cả ĐVHC (${wardsInKho.length})</option>
                ${wardsInKho.map(w => `<option value="${esc(w)}" ${qldtState.filterWard === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}
              </select>
            </label>
            <label>Tìm mã / đường / KDC
              <input type="search" value="${esc(qldtState.filterSearch)}" placeholder="Nhập mã BĐS, đường, KDC..." oninput="qldtSetFilter('filterSearch',this.value)">
            </label>
          </div>
          <div class="toolbar">
            <button type="button" onclick="qldtResetFilters()">Tất cả sản phẩm (${db.properties.length})</button>
            <span class="muted">Đang hiển thị <strong>${filtered.length}</strong> sản phẩm khớp bộ lọc.</span>
          </div>
        </fieldset>

        <!-- 12 Weekly Slots Assignment Summary -->
        <details open class="qldt-slots-box">
          <summary><strong>Lịch 12 vị trí tuần (Thứ 2 → Thứ 7 · ${selectedSet.size}/12 SP đã gán)</strong></summary>
          <div class="qldt-12-grid">
            ${slotsMeta.map(m => {
              const pid = plan.slots[m.index] || '';
              const p = pid ? db.properties.find(x => x.id === pid) : null;
              return `<div class="qldt-slot-chip ${p ? 'filled' : ''}">
                <div class="ps-day-head"><strong>${m.weekday} · ${m.shift === 'morning' ? 'Sáng' : 'Chiều'}</strong><small>${m.dateVN}</small></div>
                <select onchange="qldtAssignWeekSlot(${m.index},this.value)">
                  <option value="">-- Trống --</option>
                  ${db.properties.map(item => {
                    const c = propertyCodeText(item.propertyCode) || item.name || item.id;
                    const usedOther = selectedSet.has(item.id) && item.id !== pid;
                    return `<option value="${esc(item.id)}" ${item.id === pid ? 'selected' : ''} ${usedOther ? 'disabled' : ''}>${esc(c)} · ${esc(savedLocation(item).ward || '')}${usedOther ? ' (đã chọn)' : ''}</option>`;
                  }).join('')}
                </select>
              </div>`;
            }).join('')}
          </div>
        </details>

        <!-- Kho Hàng Selection Table -->
        <div class="scroll">
          <table>
            <thead>
              <tr><th>Chọn</th><th>Mã BĐS</th><th>Loại SP</th><th>Đơn vị hành chính & Vị trí</th><th>DT đất / Ngang</th><th>Giá bán</th><th>Đầu nguồn</th><th>Giao dịch</th></tr>
            </thead>
            <tbody>
              ${filtered.length === 0 ? '<tr><td colspan="8" class="muted">Không có sản phẩm nào trong kho khớp bộ lọc.</td></tr>' : filtered.map(p => {
                const slotIdx = plan.slots.indexOf(p.id);
                const checked = slotIdx >= 0;
                const code = propertyCodeText(p.propertyCode) || p.name || 'Chưa đặt mã';
                const ward = savedLocation(p).ward || p.ward || '—';
                const role = (typeof senderRoleChoice === 'function' ? senderRoleChoice(p.senderRole) : p.senderRole) || '';
                const area = propertyType(p.type) === 'Chung cư' ? (p.floorArea || p.landArea) : p.landArea;
                return `<tr class="${checked ? 'qldt-row-selected' : ''}">
                  <td><input type="checkbox" ${checked ? 'checked' : ''} onchange="qldtToggleProductInWeek('${esc(p.id)}',this.checked)"></td>
                  <td><strong>${esc(code)}</strong>${checked ? `<br><small class="green">${slotsMeta[slotIdx].weekday} ${slotsMeta[slotIdx].shift === 'morning' ? 'Sáng' : 'Chiều'}</small>` : ''}</td>
                  <td>${esc(propertyType(p.type) || p.type || '—')}</td>
                  <td>${esc([p.neighborhood, p.street, ward].filter(Boolean).join(', ') || '—')}</td>
                  <td>${area ? esc(area) + ' m²' : '—'}${p.width ? ' · Ngang ' + esc(p.width) + 'm' : ''}</td>
                  <td><strong>${esc(formatPriceShortFromKho(p) || '—')}</strong></td>
                  <td>${esc([role, p.owner].filter(Boolean).join(' · ') || '—')}</td>
                  <td>${esc(p.status || '—')}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // STEP 3: TẠO NỘI DUNG BÀI VIẾT (3 bản + 3 bộ ảnh không trùng từ kho) & TẠO VIDEO (từ kho)
  // =========================================================================
  function renderStep3CreateContentView() {
    const weekStart = getCurrentWeekStart();
    const plan = ensureWeeklyPlan(weekStart);
    const slotsMeta = build12SlotsMeta(weekStart);
    const populatedIndices = slotsMeta.filter(m => Boolean(plan.slots[m.index]));

    if (!populatedIndices.length) {
      return `<section class="ps-shell">
        ${renderWorkflowStepper(3)}
        <h2>QUẢN LÝ ĐĂNG TIN · 3. Tạo nội dung bài viết & Tạo Video</h2>
        <p class="orange">Tuần này chưa chọn sản phẩm BĐS nào từ Kho Hàng. Hãy quay lại Bước 2 để chọn tối đa 12 sản phẩm.</p>
        <div class="toolbar"><button type="button" class="primary" onclick="go('Lựa chọn sản phẩm BĐS')">← Về Bước 2: Lựa chọn sản phẩm BĐS</button></div>
      </section>`;
    }

    if (!plan.slots[qldtState.activeSlotIndex]) {
      qldtState.activeSlotIndex = populatedIndices[0].index;
    }

    const activeMeta = slotsMeta[qldtState.activeSlotIndex];
    const activeProp = db.properties.find(x => x.id === plan.slots[activeMeta.index]);
    const pack = activeProp ? getPropertyPack(activeProp) : null;
    const media = activeProp ? (qldtState.mediaCache.get(activeProp.id) || { images: [], videos: [] }) : { images: [], videos: [] };
    const activeAccKey = qldtState.activeArticleAccount || 'profile';
    const activeArt = pack ? pack.articles[activeAccKey] : { title: '', body: '', photos: [] };
    const otherUsedPhotos = new Set();
    if (pack) {
      for (const acc of ARTICLE_ACCOUNTS) {
        if (acc.key !== activeAccKey) (pack.articles[acc.key].photos || []).forEach(n => otherUsedPhotos.add(n));
      }
    }

    return `
      <section class="ps-shell">
        ${renderWorkflowStepper(3)}
        <div class="ps-head">
          <div>
            <h2>QUẢN LÝ ĐĂNG TIN · 3. Tạo nội dung bài viết & Tạo Video</h2>
            <p class="muted">100% thông tin, hình ảnh và video lấy trực tiếp từ <strong>Kho Hàng BĐS</strong> (chỉ diện tích & bề ngang, không chiều dài, không bịa). 1 mã = <strong>3 bài viết + 3 bộ 3–5 ảnh khác nhau</strong> (Profile / Page / YouTube) + <strong>1 Video</strong> (Reel / Thước Phim / Short / TikTok).</p>
          </div>
          <div class="toolbar">
            <button type="button" class="primary" onclick="qldtAutoGenerateAll12()">Tạo nhanh 3 bài & kịch bản cho cả ${populatedIndices.length} mã tuần</button>
            <button type="button" onclick="go('Tổng hợp & Xuất chờ đăng')">Bước 4: Tổng hợp & Xuất →</button>
          </div>
        </div>

        <div class="ps-review-grid">
          <!-- Left: 12 Weekly Slots List -->
          <div class="ps-review-list">
            ${populatedIndices.map(m => {
              const p = db.properties.find(x => x.id === plan.slots[m.index]);
              if (!p) return '';
              const pk = getPropertyPack(p);
              const artDone = ARTICLE_ACCOUNTS.filter(a => pk.articles[a.key].body).length;
              const phDone = ARTICLE_ACCOUNTS.filter(a => (pk.articles[a.key].photos || []).length >= MIN_PHOTOS).length;
              const code = propertyCodeText(p.propertyCode) || p.name || p.id;
              return `<div class="ps-review-item ${m.index === activeMeta.index ? 'active' : ''}" onclick="qldtSelectActiveSlot(${m.index})">
                <div class="ps-review-meta">
                  <div><strong>${m.weekday} ${m.shift === 'morning' ? 'Sáng' : 'Chiều'}</strong> · <span class="ps-tag">${esc(code)}</span> ${pk.approved ? '<span class="ps-badge ps-badge-approved">Đã duyệt</span>' : '<span class="ps-badge ps-badge-pending">Chờ duyệt</span>'}</div>
                  <div class="muted">${esc(savedLocation(p).ward || '')} · ${esc(formatPriceShortFromKho(p) || 'Chưa có giá')}</div>
                  <small class="${artDone === 3 && phDone === 3 ? 'green' : 'orange'}">${artDone}/3 bài · ${phDone}/3 bộ ảnh · ${pk.video.cloudFile || pk.video.script ? 'Có Video/KB' : 'Chưa Video'}</small>
                </div>
              </div>`;
            }).join('')}
          </div>

          <!-- Right: Active Property Workspace (Articles vs Video) -->
          ${activeProp ? `
            <div class="ps-review-detail">
              <div class="ps-draft-head">
                <div>
                  <h3>${activeMeta.weekday} (${activeMeta.dateVN}) · ${activeMeta.shiftLabel} — Mã ${esc(propertyCodeText(activeProp.propertyCode) || activeProp.name)}</h3>
                  <p class="muted">${esc([activeProp.neighborhood, activeProp.street, savedLocation(activeProp).ward].filter(Boolean).join(', '))} · DT ${esc((propertyType(activeProp.type) === 'Chung cư' ? activeProp.floorArea : activeProp.landArea) || '—')}m²${activeProp.width ? ` · Ngang ${esc(activeProp.width)}m` : ''} · Giá ${esc(formatPriceShortFromKho(activeProp) || '—')}</p>
                </div>
                <div class="toolbar">
                  <button type="button" class="${qldtState.contentSubMode === 'articles' ? 'active' : ''}" onclick="qldtSetContentSubMode('articles')">Bài viết (3 tài khoản)</button>
                  <button type="button" class="${qldtState.contentSubMode === 'video' ? 'active' : ''}" onclick="qldtSetContentSubMode('video')">Tạo Video (4 nền tảng)</button>
                </div>
              </div>

              ${qldtState.contentSubMode === 'articles' ? `
                <div class="toolbar">
                  ${ARTICLE_ACCOUNTS.map(acc => {
                    const cnt = (pack.articles[acc.key].photos || []).length;
                    return `<button type="button" class="${activeAccKey === acc.key ? 'active' : ''}" onclick="qldtSelectArticleAccount('${acc.key}')">${esc(acc.label)} (${cnt} ảnh)</button>`;
                  }).join('')}
                  <button type="button" onclick="qldtRegenerateCurrentProp()">Tạo lại 3 bài từ dữ liệu kho</button>
                  <button type="button" onclick="qldtAutoSplitKhoPhotos()">Tự chia 3 bộ ảnh không trùng từ kho</button>
                </div>

                <label>Tiêu đề bài viết (${esc(ARTICLE_ACCOUNTS.find(x => x.key === activeAccKey)?.label)})
                  <input id="qldt-art-title" value="${esc(activeArt.title)}" placeholder="Bấm 'Tạo lại 3 bài từ dữ liệu kho' để tạo tự động...">
                </label>
                <label>Nội dung bài viết (Chỉ tạo bản nháp · Liên hệ cố định: ${esc(FIXED_CONTACT)})
                  <textarea id="qldt-art-body" rows="10">${esc(activeArt.body)}</textarea>
                </label>

                <fieldset>
                  <legend>Chọn 3–5 ảnh thực tế trong Kho Hàng cho ${esc(ARTICLE_ACCOUNTS.find(x => x.key === activeAccKey)?.label)} (Không trùng 2 tài khoản còn lại)</legend>
                  <div class="toolbar">
                    <span class="ps-badge ${(activeArt.photos || []).length >= MIN_PHOTOS && (activeArt.photos || []).length <= MAX_PHOTOS ? 'ps-badge-approved' : 'ps-badge-revision'}">Đã chọn ${(activeArt.photos || []).length}/5 ảnh (Kho mã này có ${media.images.length} ảnh)</span>
                    <button type="button" onclick="qldtReloadActiveMedia()">Tải lại ảnh từ kho</button>
                  </div>
                  ${qldtState.mediaLoadingId === activeProp.id ? '<p class="muted">Đang nạp ảnh thực tế từ Kho Hàng BĐS…</p>' :
                    media.images.length === 0 ? '<p class="orange">Mã BĐS này chưa có ảnh trong Kho Hàng. Vào <strong>Rổ hàng chung → Ảnh/video</strong> của mã này để bổ sung ảnh thực tế.</p>' :
                    `<div class="ps-photo-grid">${media.images.map(img => {
                      const pickedHere = (activeArt.photos || []).includes(img.name);
                      const pickedElsewhere = otherUsedPhotos.has(img.name);
                      return `<div class="ps-photo-card ${pickedHere ? 'selected' : ''}" style="${pickedElsewhere ? 'opacity:.45' : ''}">
                        <img src="${esc(img.signedUrl)}" alt="${esc(img.name)}" loading="lazy">
                        <div class="ps-photo-bar">
                          <button type="button" class="${pickedHere ? 'primary' : ''}" ${pickedElsewhere ? 'disabled' : ''} onclick="qldtToggleArticlePhoto('${esc(img.name)}')">${pickedHere ? '✓ Đã chọn' : pickedElsewhere ? 'Đã dùng TK khác' : 'Chọn ảnh'}</button>
                        </div>
                        <small class="muted">${esc(img.name)}</small>
                      </div>`;
                    }).join('')}</div>`}
                </fieldset>

                <div class="toolbar">
                  <button type="button" onclick="qldtSaveCurrentArticle(false)">Lưu bài viết này</button>
                  <button type="button" onclick="qldtCopyActiveArticle()">Sao chép bài</button>
                  <button type="button" class="primary" onclick="qldtSaveCurrentArticle(true)">✓ Lưu & Duyệt mã này</button>
                </div>
              ` : `
                <!-- Embedded Video Studio strictly sourced from this property's Kho media -->
                ${typeof window.videoStudioEmbeddedView === 'function' ? window.videoStudioEmbeddedView(activeProp, media, pack) : '<p class="muted">Đang tải phòng dựng Video…</p>'}
              `}
              <p id="qldt-step3-msg" class="muted" role="status">${esc(qldtState.statusMsg || '')}</p>
            </div>
          ` : ''}
        </div>
      </section>
    `;
  }

  // =========================================================================
  // STEP 4: TỔNG HỢP & XUẤT BẢN CHỜ ĐĂNG TIN (Vshorts 36 bài · Vshorts 12 Video · VDBSP 12 tin)
  // =========================================================================
  function renderStep4SummaryExportView() {
    const weekStart = getCurrentWeekStart();
    const weekEnd = addDaysYmd(weekStart, 5);
    const audit = auditWeeklyPack(weekStart);
    const validRows = audit.slotSummaries.filter(s => s.property && s.approved);

    return `
      <section class="ps-shell">
        ${renderWorkflowStepper(4)}
        <div class="ps-head">
          <div>
            <h2>QUẢN LÝ ĐĂNG TIN · 4. Tổng hợp & Xuất bản chờ đăng tin</h2>
            <p class="muted">Tuần <strong>Thứ 2 ${formatDDMMYYYY(weekStart)} – Thứ 7 ${formatDDMMYYYY(weekEnd)}</strong> · Chỉ xuất file chờ nạp vào <strong>Vshorts</strong> và <strong>VDBSP</strong> — <strong>không tự động đăng</strong>.</p>
          </div>
          <div class="toolbar">
            <button type="button" onclick="qldtApproveAllReadyInWeek()">Duyệt hàng loạt các mã đạt chuẩn</button>
          </div>
        </div>

        <div class="toolbar">
          <strong>Tổng hợp & Đối soát chống trùng:</strong>
          <span class="ps-badge ${audit.approvedSlots === 12 ? 'ps-badge-approved' : 'ps-badge-pending'}">Đã duyệt ${audit.approvedSlots}/${audit.filledSlots} mã</span>
          <span class="ps-badge ${audit.codeDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${audit.codeDup === 0 ? '✓ 0 trùng mã' : `✕ ${audit.codeDup} trùng mã`}</span>
          <span class="ps-badge ${audit.contentDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${audit.contentDup === 0 ? '✓ 0 trùng nội dung' : `✕ ${audit.contentDup} trùng nội dung`}</span>
          <span class="ps-badge ${audit.photoDup === 0 ? 'ps-badge-approved' : 'ps-badge-revision'}">${audit.photoDup === 0 ? '✓ 0 trùng hình ảnh' : `✕ ${audit.photoDup} trùng ảnh`}</span>
        </div>

        <div class="ps-export-config">
          <label>Thư mục giải nén ảnh/video trên Windows
            <input value="${esc(qldtState.exportFolder)}" onchange="qldtSetExportOpt('exportFolder',this.value)" placeholder="D:\\VSHORTS_NHOBH">
          </label>
          <label>Cột Giá
            <select onchange="qldtSetExportOpt('exportPriceMode',this.value)">
              <option value="per_m2" ${qldtState.exportPriceMode === 'per_m2' ? 'selected' : ''}>Triệu/m² (chuẩn VDBSP/Vshorts)</option>
              <option value="total" ${qldtState.exportPriceMode === 'total' ? 'selected' : ''}>Giá tổng (tỷ)</option>
            </select>
          </label>
          <label>Phân tách danh sách ảnh
            <select onchange="qldtSetExportOpt('exportImageSep',this.value)">
              <option value=";" ${qldtState.exportImageSep === ';' ? 'selected' : ''}>Dấu chấm phẩy (;)</option>
              <option value="newline" ${qldtState.exportImageSep === 'newline' ? 'selected' : ''}>Xuống dòng</option>
              <option value="pipe" ${qldtState.exportImageSep === 'pipe' ? 'selected' : ''}>Gạch đứng (|)</option>
            </select>
          </label>
        </div>

        <div class="ps-slots-2">
          <div class="ps-day-card">
            <h3>1. Xuất Vshorts – Bài viết (3 tài khoản: Profile · Page · YouTube)</h3>
            <p class="muted">12 cột A–L (tiêu đề dòng 3, dữ liệu dòng 4), ${validRows.length * 3} bài viết, cột Chiều dài trống, SĐT <code>${FIXED_PHONE}</code> dạng văn bản.</p>
            <div class="toolbar">
              <button type="button" class="primary" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vshorts_articles','xlsx')">Excel (.xlsx)</button>
              <button type="button" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vshorts_articles','csv')">CSV (.csv)</button>
              <button type="button" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vshorts_articles','zip')">ZIP (Excel + 3 bộ ảnh kho)</button>
            </div>
          </div>

          <div class="ps-day-card">
            <h3>2. Xuất Vshorts – Video (4 nền tảng: Reel · Thước Phim · Short · TikTok)</h3>
            <p class="muted">12 cột A–L, ${validRows.length} video (${validRows.length * 4} lượt đăng 4 nền tảng), kèm tệp video từ Kho Hàng BĐS.</p>
            <div class="toolbar">
              <button type="button" class="primary" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vshorts_videos','xlsx')">Excel (.xlsx)</button>
              <button type="button" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vshorts_videos','csv')">CSV (.csv)</button>
              <button type="button" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vshorts_videos','zip')">ZIP (Excel + Video kho)</button>
            </div>
          </div>

          <div class="ps-day-card">
            <h3>3. Xuất VDBSP – Website (14 cột A–N, dữ liệu từ dòng 3)</h3>
            <p class="muted">${validRows.length} tin đăng website, cột Chiều dài trống, SĐT <code>${FIXED_PHONE}</code> dạng văn bản.</p>
            <div class="toolbar">
              <button type="button" class="primary" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vdbsp','xlsx')">Excel (.xlsx)</button>
              <button type="button" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vdbsp','csv')">CSV (.csv)</button>
              <button type="button" ${validRows.length ? '' : 'disabled'} onclick="qldtDownloadExport('vdbsp','zip')">ZIP (Excel + Ảnh kho)</button>
            </div>
          </div>

          <div class="ps-day-card">
            <h3>4. Xuất tài liệu tổng hợp chờ duyệt</h3>
            <p class="muted">Xuất toàn bộ bài viết (Profile / Page / YouTube) và kịch bản Video tuần này ra 1 tệp văn bản để kiểm duyệt hoặc sao chép nhanh.</p>
            <div class="toolbar">
              <button type="button" ${audit.filledSlots ? '' : 'disabled'} onclick="qldtDownloadMarkdownBrief()">Tải bản tổng hợp (.md)</button>
              <button type="button" ${audit.filledSlots ? '' : 'disabled'} onclick="qldtExportWeeklyPackJson()">Sao lưu gói tuần (.json)</button>
            </div>
          </div>
        </div>

        <p id="qldt-export-status" class="muted" role="status"></p>

        <div class="scroll">
          <table>
            <thead>
              <tr><th>Ngày / Ca</th><th>Mã BĐS</th><th>Khu vực · Giá</th><th>Profile</th><th>Page</th><th>YouTube</th><th>Video (4 kênh)</th><th>Duyệt</th></tr>
            </thead>
            <tbody>
              ${audit.slotSummaries.map(s => {
                const p = s.property;
                if (!p) return '';
                const pk = getPropertyPack(p);
                const code = propertyCodeText(p.propertyCode) || p.name || p.id;
                return `<tr>
                  <td><strong>${s.meta.weekday}</strong> ${s.meta.dateVN}<br><small>${s.meta.shiftLabel}</small></td>
                  <td><strong>${esc(code)}</strong></td>
                  <td>${esc(savedLocation(p).ward || '')}<br><small>${esc(formatPriceShortFromKho(p) || '')}</small></td>
                  <td>${pk.articles.profile.body ? '✓ Bài' : '—'} · ${(pk.articles.profile.photos || []).length} ảnh</td>
                  <td>${pk.articles.page.body ? '✓ Bài' : '—'} · ${(pk.articles.page.photos || []).length} ảnh</td>
                  <td>${pk.articles.youtube.body ? '✓ Bài' : '—'} · ${(pk.articles.youtube.photos || []).length} ảnh</td>
                  <td>${pk.video.cloudFile ? '✓ File Video' : pk.video.script ? '✓ Kịch bản' : '—'}</td>
                  <td><button type="button" class="${pk.approved ? 'primary' : ''}" onclick="qldtToggleApproveProp('${esc(p.id)}')">${pk.approved ? '✓ Đã duyệt' : 'Duyệt'}</button></td>
                </tr>`;
              }).join('') || '<tr><td colspan="8" class="muted">Chưa có sản phẩm nào được chọn cho tuần này.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // Export Builders
  function buildCsvParts(headers, rows) {
    const q = v => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return ['\uFEFF' + [headers.map(q).join(','), ...rows.map(r => r.map(q).join(','))].join('\r\n')];
  }

  function buildXlsxParts(title, headers, rows, isVshorts) {
    const sheetRows = isVshorts ? [[title], [], headers, ...rows] : [[title], headers, ...rows];
    const widths = isVshorts
      ? [16, 16, 24, 14, 10, 15, 44, 68, 15, 52, 12, 14]
      : [14, 14, 16, 16, 24, 14, 10, 15, 44, 68, 15, 52, 14, 14];
    const phoneIdx = isVshorts ? 8 : 10;
    return buildXlsxWorkbook(sheetRows, {
      sheetName: isVshorts ? 'Vshorts_Import' : 'VDBSP_Import',
      columnCount: headers.length,
      columns: widths.map((width, index) => ({ width, text: index === phoneIdx })),
      headingRows: isVshorts ? 3 : 2,
    });
  }

  function computePriceCell(p) {
    const vnd = typeof propertyPriceVnd === 'function' ? propertyPriceVnd(p) : null;
    if (!vnd || vnd <= 0) return '';
    if (qldtState.exportPriceMode === 'total') return formatPriceShortFromKho(p);
    const areaVal = Number(String(propertyType(p.type) === 'Chung cư' ? (p.floorArea || p.landArea || '') : (p.landArea || '')).replace(',', '.'));
    return Number.isFinite(areaVal) && areaVal > 0 ? Number((vnd / areaVal / 1e6).toFixed(2)) : '';
  }

  // =========================================================================
  // EXPOSED HOOKS & EVENT HANDLERS
  // =========================================================================
  window.qldtStep1View = renderStep1WeeklyPlanView;
  window.qldtStep2View = renderStep2SelectProductsView;
  window.qldtStep3View = renderStep3CreateContentView;
  window.qldtStep4View = renderStep4SummaryExportView;

  window.psMountHooks = () => {
    if (tab === 'Tạo nội dung & Video') {
      const plan = ensureWeeklyPlan(getCurrentWeekStart());
      const pid = plan.slots[qldtState.activeSlotIndex];
      if (pid && !qldtState.mediaCache.has(pid) && qldtState.mediaLoadingId !== pid) {
        loadPropertyKhoMedia(pid).then(() => { if (tab === 'Tạo nội dung & Video') render(); });
      }
      if (qldtState.contentSubMode === 'video' && typeof window.vsMountEmbedded === 'function') {
        window.vsMountEmbedded();
      }
    }
  };

  window.qldtShiftWeek = delta => {
    qldtState.weekStart = addDaysYmd(getCurrentWeekStart(), delta);
    render();
  };

  window.qldtSetFilter = (key, val) => {
    qldtState[key] = val;
    render();
  };
  window.qldtResetFilters = () => {
    qldtState.filterOwnerRole = '';
    qldtState.filterOwnerName = '';
    qldtState.filterType = '';
    qldtState.filterWard = '';
    qldtState.filterSearch = '';
    render();
  };

  window.qldtAssignWeekSlot = async (slotIdx, pid) => {
    if (!user || busy) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    if (pid && plan.slots.some((x, i) => x === pid && i !== slotIdx)) {
      alert('Sản phẩm này đã được chọn ở một vị trí khác trong tuần.');
      return render();
    }
    plan.slots[slotIdx] = pid || '';
    plan.updatedAt = vnNowText();
    await save();
  };

  window.qldtToggleProductInWeek = async (pid, checked) => {
    if (!user || busy) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    if (!checked) {
      const idx = plan.slots.indexOf(pid);
      if (idx >= 0) plan.slots[idx] = '';
    } else {
      if (plan.slots.includes(pid)) return;
      const emptyIdx = plan.slots.indexOf('');
      if (emptyIdx < 0) {
        alert('Tuần này đã đủ tối đa 12 sản phẩm BĐS (2 bài/ngày × 6 ngày). Hãy bỏ bớt 1 mã trước khi chọn thêm.');
        return render();
      }
      plan.slots[emptyIdx] = pid;
    }
    plan.updatedAt = vnNowText();
    await save();
  };

  window.qldtAutoSuggest12 = async () => {
    if (!user || busy) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    const pool = getFilteredKhoProducts().filter(p => p.status === 'Đang bán' || !p.status);
    if (!pool.length) return alert('Không có sản phẩm Đang bán nào khớp bộ lọc trong kho.');
    const existing = new Set(plan.slots.filter(Boolean));
    // Prefer properties with code, price, area, and distinct wards
    const ranked = pool
      .filter(p => !existing.has(p.id))
      .sort((a, b) => {
        const score = x => (propertyCodeText(x.propertyCode) ? 2 : 0) + (propertyPriceVnd(x) ? 2 : 0) + (x.landArea || x.floorArea ? 2 : 0) + (x.coverImage || x.listingPhoto ? 3 : 0);
        return score(b) - score(a);
      });
    let added = 0;
    for (let i = 0; i < 12; i++) {
      if (!plan.slots[i] && ranked.length) {
        plan.slots[i] = ranked.shift().id;
        added++;
      }
    }
    if (!added) return alert('Tuần này đã đủ 12 sản phẩm hoặc không còn sản phẩm mới trong bộ lọc.');
    plan.updatedAt = vnNowText();
    await save();
  };

  window.qldtClearWeekSlots = async () => {
    if (!user || busy || !confirm('Xóa toàn bộ 12 mã đã chọn cho tuần này? (Không xóa BĐS khỏi kho)')) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    plan.slots = Array(12).fill('');
    plan.updatedAt = vnNowText();
    await save();
  };

  window.qldtOpenSlotEditor = idx => {
    qldtState.activeSlotIndex = idx;
    qldtState.contentSubMode = 'articles';
    go('Tạo nội dung & Video');
  };

  window.qldtSelectActiveSlot = async idx => {
    qldtState.activeSlotIndex = idx;
    qldtState.statusMsg = '';
    render();
    const pid = ensureWeeklyPlan(getCurrentWeekStart()).slots[idx];
    if (pid) {
      await loadPropertyKhoMedia(pid);
      if (tab === 'Tạo nội dung & Video') render();
    }
  };

  window.qldtSetContentSubMode = mode => {
    qldtState.contentSubMode = mode;
    render();
  };

  window.qldtSelectArticleAccount = accKey => {
    // Capture current textarea edits in memory before switching sub-tab
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    const p = db.properties.find(x => x.id === plan.slots[qldtState.activeSlotIndex]);
    if (p && $('qldt-art-body')) {
      const pk = getPropertyPack(p);
      pk.articles[qldtState.activeArticleAccount].title = $('qldt-art-title')?.value?.trim() || '';
      pk.articles[qldtState.activeArticleAccount].body = $('qldt-art-body')?.value?.trim() || '';
    }
    qldtState.activeArticleAccount = accKey;
    render();
  };

  window.qldtRegenerateCurrentProp = async () => {
    if (!user || busy) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    const p = db.properties.find(x => x.id === plan.slots[qldtState.activeSlotIndex]);
    if (!p) return;
    const gen = generateKhoContentForProperty(p);
    const pk = getPropertyPack(p);
    pk.articles.profile.title = gen.profile.title;
    pk.articles.profile.body = gen.profile.body;
    pk.articles.page.title = gen.page.title;
    pk.articles.page.body = gen.page.body;
    pk.articles.youtube.title = gen.youtube.title;
    pk.articles.youtube.body = gen.youtube.body;
    pk.video.title = gen.video.title;
    pk.video.caption = gen.video.caption;
    pk.video.script = gen.video.script;
    qldtState.statusMsg = `Đã tạo lại 3 bài viết khác nhau + kịch bản video cho mã ${propertyCodeText(p.propertyCode)} từ dữ liệu kho.`;
    await save();
  };

  window.qldtAutoGenerateAll12 = async () => {
    if (!user || busy) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    let count = 0;
    for (const pid of plan.slots.filter(Boolean)) {
      const p = db.properties.find(x => x.id === pid);
      if (!p) continue;
      const gen = generateKhoContentForProperty(p);
      const pk = getPropertyPack(p);
      pk.articles.profile.title = gen.profile.title;
      pk.articles.profile.body = gen.profile.body;
      pk.articles.page.title = gen.page.title;
      pk.articles.page.body = gen.page.body;
      pk.articles.youtube.title = gen.youtube.title;
      pk.articles.youtube.body = gen.youtube.body;
      pk.video.title = gen.video.title;
      pk.video.caption = gen.video.caption;
      pk.video.script = gen.video.script;
      // Also auto-split non-overlapping photos if media is already loaded
      const media = await loadPropertyKhoMedia(p.id);
      const imgs = media.images.map(x => x.name);
      if (imgs.length >= 9) {
        const per = Math.min(5, Math.floor(imgs.length / 3));
        pk.articles.profile.photos = imgs.slice(0, per);
        pk.articles.page.photos = imgs.slice(per, per * 2);
        pk.articles.youtube.photos = imgs.slice(per * 2, per * 3);
      } else if (imgs.length >= 6) {
        pk.articles.profile.photos = imgs.slice(0, 3);
        pk.articles.page.photos = imgs.slice(3, 6);
        pk.articles.youtube.photos = [];
      } else if (imgs.length > 0) {
        pk.articles.profile.photos = imgs.slice(0, Math.min(5, imgs.length));
        pk.articles.page.photos = [];
        pk.articles.youtube.photos = [];
      }
      if (!pk.video.cloudFile && media.videos.length) {
        pk.video.cloudFile = media.videos[0].name;
      }
      count++;
    }
    qldtState.statusMsg = `Đã tạo xong nội dung 3 bài viết + kịch bản video + tự chia ảnh không trùng cho ${count} mã trong tuần.`;
    await save();
  };

  window.qldtAutoSplitKhoPhotos = async () => {
    if (!user || busy) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    const p = db.properties.find(x => x.id === plan.slots[qldtState.activeSlotIndex]);
    if (!p) return;
    const media = await loadPropertyKhoMedia(p.id, true);
    const imgs = media.images.map(x => x.name);
    const pk = getPropertyPack(p);
    if (imgs.length >= 9) {
      const per = Math.min(5, Math.floor(imgs.length / 3));
      pk.articles.profile.photos = imgs.slice(0, per);
      pk.articles.page.photos = imgs.slice(per, per * 2);
      pk.articles.youtube.photos = imgs.slice(per * 2, per * 3);
      qldtState.statusMsg = `Đã tự chia ${per}+${per}+${per} ảnh không trùng từ kho cho Profile / Page / YouTube.`;
    } else if (imgs.length >= 6) {
      pk.articles.profile.photos = imgs.slice(0, 3);
      pk.articles.page.photos = imgs.slice(3, 6);
      pk.articles.youtube.photos = [];
      qldtState.statusMsg = `Kho mã này chỉ có ${imgs.length} ảnh (chia Profile 3 + Page 3; YouTube cần bổ sung thêm ảnh trong Rổ hàng chung).`;
    } else {
      pk.articles.profile.photos = imgs.slice(0, Math.min(5, imgs.length));
      pk.articles.page.photos = [];
      pk.articles.youtube.photos = [];
      qldtState.statusMsg = `Kho mã này hiện chỉ có ${imgs.length} ảnh — cần bổ sung thêm ảnh vào hồ sơ mã BĐS để đủ 3 bộ không trùng.`;
    }
    await save();
  };

  window.qldtReloadActiveMedia = async () => {
    const pid = ensureWeeklyPlan(getCurrentWeekStart()).slots[qldtState.activeSlotIndex];
    if (!pid) return;
    await loadPropertyKhoMedia(pid, true);
    render();
  };

  window.qldtToggleArticlePhoto = async name => {
    if (!user || busy) return;
    const p = db.properties.find(x => x.id === ensureWeeklyPlan(getCurrentWeekStart()).slots[qldtState.activeSlotIndex]);
    if (!p) return;
    const pk = getPropertyPack(p);
    const acc = pk.articles[qldtState.activeArticleAccount];
    const list = Array.isArray(acc.photos) ? [...acc.photos] : [];
    const i = list.indexOf(name);
    if (i >= 0) list.splice(i, 1);
    else {
      if (list.length >= MAX_PHOTOS) return alert(`Mỗi bài chỉ chọn tối đa ${MAX_PHOTOS} ảnh thực tế (3–5 ảnh).`);
      list.push(name);
    }
    acc.photos = list;
    await save();
  };

  window.qldtSaveCurrentArticle = async approveNow => {
    if (!user || busy) return;
    const p = db.properties.find(x => x.id === ensureWeeklyPlan(getCurrentWeekStart()).slots[qldtState.activeSlotIndex]);
    if (!p) return;
    const pk = getPropertyPack(p);
    const title = $('qldt-art-title')?.value?.trim() || '';
    let body = $('qldt-art-body')?.value?.trim() || '';
    if (body && !body.includes(FIXED_CONTACT)) body += `\n☎️ Liên hệ: ${FIXED_CONTACT}`;
    pk.articles[qldtState.activeArticleAccount].title = title;
    pk.articles[qldtState.activeArticleAccount].body = body;
    if (approveNow) {
      pk.approved = true;
      pk.approvedAt = vnNowText();
    }
    qldtState.statusMsg = approveNow ? `Đã lưu & duyệt mã ${propertyCodeText(p.propertyCode)}.` : 'Đã lưu bản nháp bài viết.';
    await save();
  };

  window.qldtCopyActiveArticle = async () => {
    const txt = $('qldt-art-body')?.value?.trim() || '';
    if (!txt) return alert('Chưa có nội dung bài viết.');
    try { await navigator.clipboard.writeText(txt); qldtState.statusMsg = 'Đã sao chép bài viết.'; render(); } catch {}
  };

  window.qldtToggleApproveProp = async pid => {
    if (!user || busy) return;
    const p = db.properties.find(x => x.id === pid);
    if (!p) return;
    const pk = getPropertyPack(p);
    pk.approved = !pk.approved;
    pk.approvedAt = pk.approved ? vnNowText() : '';
    await save();
  };

  window.qldtApproveAllReadyInWeek = async () => {
    if (!user || busy) return;
    const plan = ensureWeeklyPlan(getCurrentWeekStart());
    let n = 0;
    for (const pid of plan.slots.filter(Boolean)) {
      const p = db.properties.find(x => x.id === pid);
      if (!p) continue;
      const pk = getPropertyPack(p);
      if (pk.articles.profile.body && pk.articles.page.body && pk.articles.youtube.body) {
        pk.approved = true;
        pk.approvedAt = vnNowText();
        n++;
      }
    }
    if (!n) return alert('Hãy tạo nội dung 3 bài viết ở Bước 3 trước khi duyệt hàng loạt.');
    await save();
  };

  window.qldtSetExportOpt = (key, val) => { qldtState[key] = val; render(); };

  window.qldtDownloadExport = async (kind, format) => {
    const weekStart = getCurrentWeekStart();
    const audit = auditWeeklyPack(weekStart);
    const ready = audit.slotSummaries.filter(s => s.property && s.approved);
    if (!ready.length) return alert('Chưa có mã nào được duyệt trong tuần này.');

    const statusEl = $('qldt-export-status');
    const folder = String(qldtState.exportFolder || 'D:\\VSHORTS_NHOBH').replace(/\\+$/, '');
    const sep = qldtState.exportImageSep === 'newline' ? '\n' : qldtState.exportImageSep === 'pipe' ? ' | ' : '; ';
    const vshortsHeaders = ['Quận/huyện', 'Xã/phường', 'Tên đường phố', 'diện tích (m2)', 'Số tầng', 'Giá (triệu/m2)', 'Tiêu đề', 'Nội dung', 'Số điện thoại', 'Ảnh', 'Chiều dài', 'Chiều rộng'];
    const vdbspHeaders = ['Ngày đăng', 'Ca đăng', 'Quận/Huyện', 'Xã/Phường', 'Đường phố', 'Diện tích m²', 'Số tầng', 'Giá (triệu/m²)', 'Tiêu đề', 'Nội dung', 'Điện thoại', 'Ảnh', 'Chiều dài (m)', 'Chiều rộng (m)'];

    const rows = [];
    const mediaDownloads = []; // { storagePath, zipPath }
    const isVshorts = kind !== 'vdbsp';

    for (const s of ready) {
      const p = s.property;
      const pk = getPropertyPack(p);
      const code = (propertyCodeText(p.propertyCode) || p.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const ward = (savedLocation(p).ward || p.ward || '').replace(/^(?:Phường|Xã|P\.)\s*/i, '');
      const street = [p.neighborhood, p.street].filter(Boolean).join(' - ');
      const area = propertyType(p.type) === 'Chung cư' ? (p.floorArea || p.landArea || '') : (p.landArea || '');
      const priceCell = computePriceCell(p);
      const floors = p.floors || p.structure || '';

      if (kind === 'vshorts_articles') {
        for (const acc of ARTICLE_ACCOUNTS) {
          const art = pk.articles[acc.key];
          const photoPaths = (art.photos || []).map((fname, i) => {
            const ext = (fname.split('.').pop() || 'jpg').toLowerCase();
            const rel = `Anh/${code}/${acc.key}/${code}_${acc.key}_${String(i + 1).padStart(2, '0')}.${ext}`;
            mediaDownloads.push({ storagePath: `${user.id}/${p.id}/marketing/${fname}`, zipPath: rel });
            return `${folder}\\${rel.replace(/\//g, '\\')}`;
          });
          rows.push(['TP.Biên Hòa', ward, street, area, floors, priceCell, art.title, art.body, FIXED_PHONE, photoPaths.join(sep), '', p.width || '']);
        }
      } else if (kind === 'vshorts_videos') {
        const vFile = pk.video.cloudFile || '';
        let vPath = '';
        if (vFile) {
          const ext = (vFile.split('.').pop() || 'mp4').toLowerCase();
          const rel = `Videos/VIDEO_${code}.${ext}`;
          mediaDownloads.push({ storagePath: `${user.id}/${p.id}/marketing/${vFile}`, zipPath: rel });
          vPath = `${folder}\\${rel.replace(/\//g, '\\')}`;
        }
        rows.push(['TP.Biên Hòa', ward, street, area, floors, priceCell, pk.video.title, pk.video.caption, FIXED_PHONE, vPath, '', p.width || '']);
      } else {
        const art = pk.articles.page;
        const photoPaths = (art.photos || []).map((fname, i) => {
          const ext = (fname.split('.').pop() || 'jpg').toLowerCase();
          const rel = `Anh_VDBSP/${code}_${String(i + 1).padStart(2, '0')}.${ext}`;
          mediaDownloads.push({ storagePath: `${user.id}/${p.id}/marketing/${fname}`, zipPath: rel });
          return `${folder}\\${rel.replace(/\//g, '\\')}`;
        });
        rows.push([s.meta.dateVN, s.meta.shiftLabel, 'TP.Biên Hòa', ward, street, area, floors, priceCell, art.title, art.body, FIXED_PHONE, photoPaths.join(sep), '', p.width || '']);
      }
    }

    const headers = isVshorts ? vshortsHeaders : vdbspHeaders;
    const baseName = `${kind.toUpperCase()}_${weekStart}_${rows.length}dong`;

    if (format === 'csv') {
      downloadFile(buildCsvParts(headers, rows), 'text/csv;charset=utf-8', `${baseName}.csv`);
      if (statusEl) statusEl.textContent = `Đã tải ${baseName}.csv (${rows.length} dòng).`;
      return;
    }

    const xlsxParts = buildXlsxParts(`QUẢN LÝ ĐĂNG TIN – ${kind.toUpperCase()} · TUẦN ${weekStart}`, headers, rows, isVshorts);
    if (format === 'xlsx') {
      downloadFile(xlsxParts, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${baseName}.xlsx`);
      if (statusEl) statusEl.textContent = `Đã tải ${baseName}.xlsx (${rows.length} dòng).`;
      return;
    }

    if (statusEl) statusEl.textContent = 'Đang tải ảnh/video từ Kho Hàng BĐS (Supabase) và đóng gói ZIP…';
    try {
      const storage = client.storage.from(mediaBucket);
      const filesMap = new Map();
      filesMap.set(`${baseName}.xlsx`, new Uint8Array(await new Blob(xlsxParts).arrayBuffer()));
      let okCnt = 0;
      for (const m of mediaDownloads) {
        const { data } = await storage.download(m.storagePath);
        if (data) {
          filesMap.set(m.zipPath, new Uint8Array(await data.arrayBuffer()));
          okCnt++;
        }
      }
      downloadFile(zipFiles(filesMap), 'application/zip', `${baseName}.zip`);
      if (statusEl) statusEl.textContent = `Đã xuất ${baseName}.zip gồm Excel (${rows.length} dòng) + ${okCnt} tệp ảnh/video từ Kho Hàng.`;
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Lỗi đóng gói ZIP: ' + err.message;
    }
  };

  window.qldtDownloadMarkdownBrief = () => {
    const weekStart = getCurrentWeekStart();
    const audit = auditWeeklyPack(weekStart);
    const out = [`# TỔNG HỢP CHỜ ĐĂNG TIN TUẦN ${formatDDMMYYYY(weekStart)} – ${formatDDMMYYYY(addDaysYmd(weekStart, 5))}`, `Liên hệ cố định: ${FIXED_CONTACT}`, ''];
    for (const s of audit.slotSummaries) {
      if (!s.property) continue;
      const p = s.property;
      const pk = getPropertyPack(p);
      out.push(`## ${s.meta.weekday} ${s.meta.dateVN} · ${s.meta.shiftLabel} — Mã ${propertyCodeText(p.propertyCode)}`);
      for (const acc of ARTICLE_ACCOUNTS) {
        const a = pk.articles[acc.key];
        out.push(`### ${acc.label} (${(a.photos || []).length} ảnh: ${(a.photos || []).join(', ')})`);
        out.push(a.body || '(Chưa soạn)', '');
      }
      out.push(`### Video 4 nền tảng (Reel / Thước Phim / Short / TikTok) · File kho: ${pk.video.cloudFile || 'Chưa dựng'}`);
      out.push(pk.video.caption || '', '', pk.video.script || '', '---', '');
    }
    downloadFile(['\uFEFF' + out.join('\n')], 'text/markdown;charset=utf-8', `TongHop_ChoDang_${weekStart}.md`);
  };

  window.qldtTriggerImportWeeklyPack = () => {
    const el = $('qldt-pack-json-input');
    if (el) { el.value = ''; el.click(); }
  };

  window.qldtImportWeeklyPackJson = async input => {
    if (!user || busy) return;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.items) || !data.items.length) {
        return alert('Tệp JSON không đúng định dạng gói tuần (thiếu danh sách sản phẩm).');
      }
      const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(String(data.weekStart || '')) ? data.weekStart : getCurrentWeekStart();
      const plan = ensureWeeklyPlan(weekStart);
      let matchedKho = 0;
      let addedNew = 0;
      let mediaMapped = 0;

      for (let idx = 0; idx < Math.min(12, data.items.length); idx++) {
        const entry = data.items[idx];
        const src = entry.property || {};
        const targetCode = propertyCodeText(src.propertyCode || entry.code || '');
        const targetKey = propertyCodeKey(targetCode);
        if (!targetKey) continue;

        let prop = db.properties.find(x => propertyCodeKey(x.propertyCode) === targetKey);
        if (prop) {
          matchedKho++;
          // Never overwrite existing Kho fields (owner, phone, price, mapLocation); only fill missing public fields or fix BH26299 width=5
          if (targetKey === 'bh26299' && (!prop.width || String(prop.width).trim() === '14')) {
            prop.width = '5';
          }
          if (!prop.publicAmenities && src.publicAmenities) prop.publicAmenities = src.publicAmenities;
          if (!prop.publishHighlights && src.publishHighlights) prop.publishHighlights = src.publishHighlights;
          if (!prop.publishConnectivity && src.publishConnectivity) prop.publishConnectivity = src.publishConnectivity;
        } else {
          addedNew++;
          prop = {
            id: typeof uid === 'function' ? uid() : ('qldt_' + Date.now() + '_' + idx),
            propertyCode: targetCode,
            type: src.type || 'Nhà',
            province: src.province || 'Đồng Nai',
            ward: src.ward || '',
            neighborhood: src.neighborhood || '',
            street: src.street || '',
            landArea: src.landArea || '',
            width: src.width || '',
            floorArea: src.floorArea || '',
            floors: src.floors || '',
            structure: src.structure || '',
            bedrooms: src.bedrooms || '',
            bathrooms: src.bathrooms || '',
            direction: src.direction || '',
            legal: src.legal || '',
            landUse: src.landUse || '',
            constructionCompletion: src.constructionCompletion || '',
            condition: src.condition || '',
            furnishing: src.furnishing || '',
            roadAccess: src.roadAccess || '',
            roadWidth: src.roadWidth || '',
            roadConnection: src.roadConnection || '',
            priceVnd: src.priceVnd || '',
            status: src.status || 'Đang bán',
            publicAmenities: src.publicAmenities || '',
            publishHighlights: src.publishHighlights || '',
            publishConnectivity: src.publishConnectivity || '',
            listingContent: src.listingContent || '',
          };
          db.properties.push(prop);
        }

        const pk = getPropertyPack(prop);
        const incomingPk = entry.publishPack || {};
        for (const acc of ARTICLE_ACCOUNTS) {
          const inArt = incomingPk.articles?.[acc.key];
          if (inArt) {
            if (inArt.title) pk.articles[acc.key].title = inArt.title;
            if (inArt.body) pk.articles[acc.key].body = inArt.body;
          }
        }
        if (incomingPk.video) {
          if (incomingPk.video.title) pk.video.title = incomingPk.video.title;
          if (incomingPk.video.caption) pk.video.caption = incomingPk.video.caption;
          if (incomingPk.video.script) pk.video.script = incomingPk.video.script;
        }
        pk.approved = false;

        // Auto-map real photos/videos already stored in Supabase Storage for this property (Kho-only)
        const media = await loadPropertyKhoMedia(prop.id);
        const imgs = media.images.map(x => x.name);
        if (imgs.length >= 9 && !pk.articles.profile.photos.length && !pk.articles.page.photos.length && !pk.articles.youtube.photos.length) {
          const per = Math.min(5, Math.floor(imgs.length / 3));
          pk.articles.profile.photos = imgs.slice(0, per);
          pk.articles.page.photos = imgs.slice(per, per * 2);
          pk.articles.youtube.photos = imgs.slice(per * 2, per * 3);
          mediaMapped++;
        } else if (imgs.length > 0 && !pk.articles.profile.photos.length) {
          pk.articles.profile.photos = imgs.slice(0, Math.min(5, imgs.length));
          if (imgs.length >= 6) pk.articles.page.photos = imgs.slice(3, 6);
          mediaMapped++;
        }
        if (!pk.video.cloudFile && media.videos.length) {
          pk.video.cloudFile = media.videos[0].name;
        }

        const slotIdx = Number.isInteger(entry.slotIndex) && entry.slotIndex >= 0 && entry.slotIndex < 12 ? entry.slotIndex : idx;
        plan.slots[slotIdx] = prop.id;
      }

      plan.updatedAt = vnNowText();
      qldtState.weekStart = weekStart;
      qldtState.activeSlotIndex = 0;
      qldtState.statusMsg = `Đã nạp tuần ${formatDDMMYYYY(weekStart)} – ${formatDDMMYYYY(addDaysYmd(weekStart, 5))}: ${matchedKho} mã khớp sẵn trong Kho + ${addedNew} mã mới bổ sung (tự ghép ảnh/video Kho cho ${mediaMapped} mã). Mời kiểm tra 36 bài viết & 12 kịch bản video!`;
      await save();
    } catch (err) {
      alert('Không thể nạp gói tuần JSON: ' + err.message);
    } finally {
      if (input) input.value = '';
    }
  };

  window.qldtExportWeeklyPackJson = () => {
    const weekStart = getCurrentWeekStart();
    const audit = auditWeeklyPack(weekStart);
    const items = audit.slotSummaries.filter(s => s.property).map(s => {
      const p = s.property;
      return {
        slotIndex: s.meta.index,
        dateYmd: s.meta.dateYmd,
        dateVN: s.meta.dateVN,
        weekday: s.meta.weekday,
        shift: s.meta.shift,
        property: {
          propertyCode: propertyCodeText(p.propertyCode),
          type: propertyType(p.type) || p.type || '',
          province: savedLocation(p).province || p.province || 'Đồng Nai',
          ward: savedLocation(p).ward || p.ward || '',
          neighborhood: p.neighborhood || '',
          street: p.street || '',
          landArea: p.landArea || '',
          width: p.width || '',
          floorArea: p.floorArea || '',
          structure: p.structure || '',
          bedrooms: p.bedrooms || '',
          bathrooms: p.bathrooms || '',
          direction: p.direction || '',
          legal: p.legal || '',
          priceVnd: String(propertyPriceVnd(p) || p.priceVnd || ''),
          status: p.status || 'Đang bán',
          publicAmenities: p.publicAmenities || '',
        },
        publishPack: getPropertyPack(p),
      };
    });
    const payload = {
      schema: 'tuan-land60-weekly-pack-v1',
      weekStart,
      fixedContact: FIXED_CONTACT,
      exportedAt: new Date().toISOString(),
      items,
    };
    downloadFile([JSON.stringify(payload, null, 2)], 'application/json;charset=utf-8', `Goi_Tuan_${weekStart}.json`);
  };

  // Expose helpers for embedded Video Studio
  window.qldtHelpers = {
    FIXED_CONTACT,
    VIDEO_PLATFORMS,
    getPropertyPack,
    formatPriceShortFromKho,
    generateKhoContentForProperty,
    loadPropertyKhoMedia,
  };
})();
