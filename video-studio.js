/* Video Studio for Tuan.Land60 (v2.3.56)
 * Browser-native HD real-estate video maker (Canvas + Web Audio + MediaRecorder):
 * - Works 100% on Cloudflare Workers static PWA with zero API cost
 * - Pulls real facts & 3–5 real photos from selected property (never fabricates missing fields)
 * - Supports 9:16 (Reels/Shorts/Vshorts/TikTok), 1:1 (Facebook/Zalo), 16:9 (YouTube)
 * - Smooth Ken Burns zoom + crossfade + brand header (Tuấn Phan · Nhà ở Biên Hòa) + outro CTA (0911.616.171 – Tuấn Phan)
 * - Optional local MP3/WAV background music mixing + zero-fabrication voiceover script
 * - Downloads video (.mp4 / .webm) and optionally saves directly into property's Supabase marketing media folder
 * - Never auto-posts to any social channel
 */
(() => {
  const RATIOS = {
    '9:16': { label: '9:16 Dọc (Reels / Shorts / Vshorts)', w: 720, h: 1280, hdW: 1080, hdH: 1920 },
    '1:1': { label: '1:1 Vuông (Facebook / Zalo)', w: 800, h: 800, hdW: 1080, hdH: 1080 },
    '16:9': { label: '16:9 Ngang (YouTube / TV)', w: 1280, h: 720, hdW: 1920, hdH: 1080 },
  };

  const vsState = {
    propertyId: '',
    ratio: '9:16',
    secPerSlide: 3.5,
    showBrandHeader: true,
    showCaptions: true,
    includeOutro: true,
    brandTagline: 'TUẤN PHAN · NHÀ Ở BIÊN HÒA',
    headlineBadge: '',
    priceBadge: '',
    slides: [], // [{ id, name, src, caption, source: 'cloud'|'local', selected: true }]
    scriptText: '',
    musicFile: null,
    musicName: '',
    musicVolume: 0.35,
    loadingPhotos: false,
    rendering: false,
    previewPlaying: false,
    progressPct: 0,
    statusText: '',
    lastVideoBlob: null,
    lastVideoUrl: '',
    lastVideoExt: 'webm',
    lastVideoName: '',
  };

  let previewRaf = 0;
  let cachedAvatarImg = null;

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Không tải được ảnh: ' + src));
      img.src = src;
    });
  }

  async function getAvatarImage() {
    if (cachedAvatarImg) return cachedAvatarImg;
    try {
      cachedAvatarImg = await loadImageElement('Avatar_Tuan_Phan_Anh_Goc.png');
      return cachedAvatarImg;
    } catch {
      return null;
    }
  }

  function buildSceneCaptionsAndScript(property) {
    if (!property || !window.psHelpers) {
      return { headline: '', price: '', captions: [], script: '' };
    }
    const { FIXED_CONTACT, propertyToDraftForm, buildBienHoaDrafts, formatShortPrice, splitLines } = window.psHelpers;
    const f = propertyToDraftForm(property);
    const gen = buildBienHoaDrafts(f);
    const priceShort = formatShortPrice(f.priceInput, f.priceUnit);
    const wardClean = String(f.ward || '').trim();
    const locShort = [f.locationHighlight || f.neighborhood || f.street, wardClean].filter(Boolean).join(', ');

    const headline = String(property.listingTitle || '').trim() || gen.title;
    const priceBadge = priceShort ? `GIÁ ${priceShort.toUpperCase()}` : '';

    // Strict zero-fabrication scene captions
    const c1 = [locShort ? `📍 ${locShort}` : '', f.subType || (f.formGroup === 'nha' ? 'Nhà ở Biên Hòa' : f.formGroup === 'dat' ? 'Đất Biên Hòa' : 'Căn hộ Biên Hòa')]
      .filter(Boolean).join(' · ');

    const areaParts = [];
    if (f.landArea) areaParts.push(`${f.formGroup === 'can_ho' ? 'DT' : 'Đất'} ${f.landArea}m²`);
    if (f.width) areaParts.push(`ngang ${f.width}m`);
    if (f.structure) areaParts.push(f.structure);
    if (f.legal) areaParts.push(f.legal);
    const c2 = areaParts.join(' · ');

    const hi = splitLines(f.highlights);
    const c3 = hi.length ? `🌟 ${hi.slice(0, 2).join(' · ')}` : (f.roadAccess || f.roadWidth ? `Đường ${[f.roadAccess, f.roadWidth ? f.roadWidth + 'm' : ''].filter(Boolean).join(' ')}` : '');

    const am = [...splitLines(f.amenities), ...splitLines(f.connectivity)];
    const c4 = am.length ? `📍 ${am.slice(0, 2).join(' · ')}` : '';

    const c5 = [priceBadge, `☎️ ${FIXED_CONTACT}`].filter(Boolean).join(' · ');

    const captions = [c1, c2, c3, c4, c5];

    // Zero-fabrication 15–30s voiceover script
    const scriptParts = [];
    if (locShort) scriptParts.push(`Giới thiệu sản phẩm tại ${locShort}.`);
    if (areaParts.length) scriptParts.push(`Thông số thực tế: ${areaParts.join(', ')}.`);
    if (hi.length) scriptParts.push(`Điểm nổi bật: ${hi.join('. ')}.`);
    if (am.length) scriptParts.push(`Tiện ích và kết nối: ${am.join('. ')}.`);
    if (priceShort) scriptParts.push(`Mức giá hiện tại ${priceShort}${f.priceNote ? ', ' + f.priceNote : ''}.`);
    scriptParts.push(`Anh chị quan tâm liên hệ trực tiếp ${FIXED_CONTACT} để xem thực tế.`);

    return {
      headline,
      price: priceBadge,
      captions,
      script: scriptParts.join('\n'),
    };
  }

  function renderVideoStudioView() {
    const selectedSlides = vsState.slides.filter(s => s.selected);
    const totalSec = (selectedSlides.length * vsState.secPerSlide + (vsState.includeOutro ? 2.5 : 0)).toFixed(1);

    const propOptions = db.properties.map(p => {
      const code = propertyCodeText(p.propertyCode) || p.name || p.id;
      const ward = savedLocation(p).ward || p.ward || '';
      const cnt = (p.selectedListingPhotos || []).length;
      return `<option value="${esc(p.id)}" ${p.id === vsState.propertyId ? 'selected' : ''}>${esc(code)}${ward ? ' · ' + esc(ward) : ''}${cnt ? ` (${cnt} ảnh đã chọn)` : ''}</option>`;
    }).join('');

    return `
      <section class="ps-shell">
        <div class="ps-head">
          <div>
            <h2>Tạo Video BĐS (Reels / Shorts / Vshorts / Zalo)</h2>
            <p class="muted">Dựng video HD trực tiếp từ ảnh thực tế & dữ kiện thật trong kho (không bịa thông tin, không tự động đăng). Hỗ trợ tải video về máy hoặc lưu thẳng vào thư mục Ảnh/Video của mã BĐS.</p>
          </div>
          <div class="toolbar">
            <button type="button" onclick="go('Nhập/Soạn bản nháp')">← Nhập/Soạn bản nháp</button>
            <button type="button" onclick="go('Lịch đăng hàng tuần')">Lịch đăng hàng tuần & Xuất →</button>
          </div>
        </div>

        <div class="vs-layout">
          <!-- LEFT CONTROLS -->
          <div class="vs-controls">
            <fieldset>
              <legend>1. Chọn sản phẩm & ảnh thực tế (khuyên dùng 3–5 ảnh)</legend>
              <label>Lấy dữ liệu & ảnh từ mã BĐS trong kho
                <select onchange="vsSelectProperty(this.value)">
                  <option value="">-- Chọn mã BĐS (hoặc tải ảnh thủ công bên dưới) --</option>
                  ${propOptions}
                </select>
              </label>

              <div class="toolbar">
                <label class="ps-upload-btn">+ Thêm ảnh thực tế từ máy<input type="file" accept="image/*" multiple hidden onchange="vsAddLocalPhotos(this.files)"></label>
                ${vsState.propertyId ? '<button type="button" onclick="vsReloadCloudPhotos()">Tải lại ảnh từ kho</button>' : ''}
                <span class="ps-badge ${selectedSlides.length >= 3 && selectedSlides.length <= 5 ? 'ps-badge-approved' : 'ps-badge-pending'}">Đang dùng ${selectedSlides.length} ảnh · ~${totalSec}s</span>
              </div>

              ${vsState.loadingPhotos ? '<p class="muted">Đang tải ảnh thực tế từ Supabase…</p>' : vsState.slides.length === 0
                ? '<p class="muted">Chưa có ảnh nào. Hãy chọn mã BĐS có ảnh hoặc bấm "Thêm ảnh thực tế từ máy".</p>'
                : `<div class="vs-slide-list">${vsState.slides.map((s, idx) => `
                    <div class="vs-slide-row ${s.selected ? 'active' : ''}">
                      <input type="checkbox" ${s.selected ? 'checked' : ''} onchange="vsToggleSlide('${esc(s.id)}',this.checked)" title="Dùng ảnh này trong video">
                      <img src="${esc(s.src)}" alt="${esc(s.name)}">
                      <div class="vs-slide-inputs">
                        <small class="muted">Cảnh #${idx + 1} · ${esc(s.name)}</small>
                        <input value="${esc(s.caption)}" placeholder="Chú thích ngắn trên ảnh (để trống nếu không cần)" oninput="vsUpdateCaption('${esc(s.id)}',this.value)">
                      </div>
                      <div class="vs-slide-btns">
                        <button type="button" onclick="vsMoveSlide(${idx},-1)" ${idx === 0 ? 'disabled' : ''}>↑</button>
                        <button type="button" onclick="vsMoveSlide(${idx},1)" ${idx === vsState.slides.length - 1 ? 'disabled' : ''}>↓</button>
                        <button type="button" class="delete-property" onclick="vsRemoveSlide('${esc(s.id)}')">×</button>
                      </div>
                    </div>
                  `).join('')}</div>`}
            </fieldset>

            <fieldset>
              <legend>2. Cấu hình khung hình, thương hiệu & nhạc nền</legend>
              <div class="property-fields">
                <label>Khung hình video
                  <select onchange="vsSetOpt('ratio',this.value)">
                    ${Object.entries(RATIOS).map(([k, v]) => `<option value="${k}" ${vsState.ratio === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
                  </select>
                </label>
                <label>Thời lượng mỗi ảnh
                  <select onchange="vsSetOpt('secPerSlide',Number(this.value))">
                    ${[2.5, 3, 3.5, 4, 5].map(s => `<option value="${s}" ${vsState.secPerSlide === s ? 'selected' : ''}>${s} giây / ảnh</option>`).join('')}
                  </select>
                </label>
                <label>Thanh thương hiệu trên cùng
                  <input value="${esc(vsState.brandTagline)}" oninput="vsSetOpt('brandTagline',this.value,false)">
                </label>
                <label>Nhãn giá nổi bật
                  <input value="${esc(vsState.priceBadge)}" placeholder="VD: GIÁ 4,95 TỶ" oninput="vsSetOpt('priceBadge',this.value,false)">
                </label>
                <label class="ai-wide">Tiêu đề chính trên video (theo vị trí)
                  <input value="${esc(vsState.headlineBadge)}" placeholder="Tự lấy từ mã BĐS hoặc gõ ngắn gọn..." oninput="vsSetOpt('headlineBadge',this.value,false)">
                </label>
              </div>

              <div class="toolbar">
                <label class="export-choice"><input type="checkbox" ${vsState.showBrandHeader ? 'checked' : ''} onchange="vsSetOpt('showBrandHeader',this.checked)"> Hiện logo & thương hiệu</label>
                <label class="export-choice"><input type="checkbox" ${vsState.showCaptions ? 'checked' : ''} onchange="vsSetOpt('showCaptions',this.checked)"> Hiện chữ chú thích từng cảnh</label>
                <label class="export-choice"><input type="checkbox" ${vsState.includeOutro ? 'checked' : ''} onchange="vsSetOpt('includeOutro',this.checked)"> Thêm cảnh kết liên hệ 0911.616.171</label>
              </div>

              <div class="toolbar">
                <label class="ps-upload-btn">♫ Chọn nhạc nền (MP3 / WAV)<input type="file" accept="audio/*" hidden onchange="vsSetMusic(this.files[0])"></label>
                ${vsState.musicName ? `<span class="ps-tag">♫ ${esc(vsState.musicName)}</span><label>Âm lượng <input type="range" min="0.05" max="1" step="0.05" value="${vsState.musicVolume}" oninput="vsSetOpt('musicVolume',Number(this.value),false)"></label><button type="button" onclick="vsClearMusic()">Bỏ nhạc</button>` : '<span class="muted">Không bắt buộc — video vẫn xuất bình thường nếu không gắn nhạc.</span>'}
              </div>
            </fieldset>

            <fieldset>
              <legend>3. Kịch bản lời đọc ngắn (15–30s · Không bịa dữ kiện)</legend>
              <textarea id="vs-script" rows="5" placeholder="Chọn mã BĐS để tự gợi ý kịch bản lời đọc từ dữ kiện thật...">${esc(vsState.scriptText)}</textarea>
              <div class="toolbar">
                <button type="button" onclick="vsCopyScript()">Sao chép kịch bản lời đọc</button>
              </div>
            </fieldset>
          </div>

          <!-- RIGHT PREVIEW & RENDER -->
          <div class="vs-preview-col">
            <div class="vs-preview-card">
              <h3>Xem trước & Xuất Video</h3>
              <div class="vs-canvas-wrap ratio-${vsState.ratio.replace(':', '-')}">
                <canvas id="vs-canvas" width="${RATIOS[vsState.ratio].w}" height="${RATIOS[vsState.ratio].h}"></canvas>
              </div>

              <div class="toolbar">
                <button type="button" onclick="vsTogglePreview()" ${selectedSlides.length ? '' : 'disabled'}>${vsState.previewPlaying ? '■ Dừng xem thử' : '▶ Xem thử chuyển động'}</button>
                <button type="button" class="primary" onclick="vsRenderAndExport()" ${vsState.rendering || selectedSlides.length === 0 ? 'disabled' : ''}>${vsState.rendering ? `Đang xuất ${vsState.progressPct}%…` : 'Xuất Video HD'}</button>
              </div>

              ${vsState.rendering ? `<div class="vs-progress"><div style="width:${vsState.progressPct}%"></div></div>` : ''}
              <p id="vs-status" class="muted" role="status">${esc(vsState.statusText || 'Chọn 3–5 ảnh thực tế rồi bấm "Xem thử chuyển động" hoặc "Xuất Video HD".')}</p>

              ${vsState.lastVideoUrl ? `
                <div class="vs-output-box">
                  <strong>Video vừa xuất xong (${esc(vsState.lastVideoName)}):</strong>
                  <video controls playsinline src="${esc(vsState.lastVideoUrl)}"></video>
                  <div class="toolbar">
                    <button type="button" class="primary" onclick="vsDownloadLastVideo()">Tải Video về máy</button>
                    ${vsState.propertyId ? '<button type="button" onclick="vsSaveVideoToCloud()">Lưu vào Kho Ảnh/Video của mã BĐS</button>' : ''}
                  </div>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = line + ' ' + words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        lines.push(line);
        line = words[i];
      }
    }
    lines.push(line);
    return lines;
  }

  function drawCoverImage(ctx, img, w, h, zoom = 1, panX = 0, panY = 0) {
    const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const canvasRatio = w / h;
    let drawW, drawH;
    if (imgRatio > canvasRatio) {
      drawH = h * zoom;
      drawW = drawH * imgRatio;
    } else {
      drawW = w * zoom;
      drawH = drawW / imgRatio;
    }
    const dx = (w - drawW) / 2 + panX;
    const dy = (h - drawH) / 2 + panY;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawVideoFrame(ctx, w, h, loadedSlides, avatarImg, timeSec) {
    const secPer = vsState.secPerSlide;
    const fadeDur = Math.min(0.45, secPer * 0.2);
    const slidesDuration = loadedSlides.length * secPer;
    const outroDur = vsState.includeOutro ? 2.5 : 0;
    const inOutro = vsState.includeOutro && timeSec >= slidesDuration;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#1d1014';
    ctx.fillRect(0, 0, w, h);

    const scale = w / 720;

    if (!inOutro && loadedSlides.length > 0) {
      const idx = Math.min(loadedSlides.length - 1, Math.floor(timeSec / secPer));
      const localT = timeSec - idx * secPer;
      const frac = Math.min(1, Math.max(0, localT / secPer));

      // Gentle Ken Burns zoom + subtle pan alternating direction per slide
      const zoom = 1.03 + frac * 0.09;
      const dir = idx % 2 === 0 ? 1 : -1;
      const panX = dir * (frac - 0.5) * 26 * scale;

      ctx.save();
      drawCoverImage(ctx, loadedSlides[idx].img, w, h, zoom, panX, 0);

      // Crossfade into next slide near end of slide
      if (idx + 1 < loadedSlides.length && localT > secPer - fadeDur) {
        const alpha = Math.min(1, (localT - (secPer - fadeDur)) / fadeDur);
        ctx.globalAlpha = alpha;
        drawCoverImage(ctx, loadedSlides[idx + 1].img, w, h, 1.03, 0, 0);
      }
      ctx.restore();

      // Top & bottom subtle readability gradients
      const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.28);
      topGrad.addColorStop(0, 'rgba(20, 8, 12, 0.72)');
      topGrad.addColorStop(1, 'rgba(20, 8, 12, 0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, w, h * 0.28);

      const botGrad = ctx.createLinearGradient(0, h * 0.62, 0, h);
      botGrad.addColorStop(0, 'rgba(20, 8, 12, 0)');
      botGrad.addColorStop(1, 'rgba(20, 8, 12, 0.88)');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);

      // Brand Header
      if (vsState.showBrandHeader) {
        const pad = 28 * scale;
        const barH = 62 * scale;
        drawRoundedRect(ctx, pad, pad, w - pad * 2, barH, 14 * scale);
        ctx.fillStyle = 'rgba(182, 0, 33, 0.92)';
        ctx.fill();

        let textX = pad + 18 * scale;
        if (avatarImg) {
          const avSize = 44 * scale;
          const avY = pad + (barH - avSize) / 2;
          ctx.save();
          ctx.beginPath();
          ctx.arc(pad + 14 * scale + avSize / 2, avY + avSize / 2, avSize / 2, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(avatarImg, pad + 14 * scale, avY, avSize, avSize);
          ctx.restore();
          textX = pad + 26 * scale + avSize;
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(21 * scale)}px system-ui, "Segoe UI", sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(vsState.brandTagline || 'TUẤN PHAN · NHÀ Ở BIÊN HÒA', textX, pad + barH / 2);

        // Price pill below brand bar
        if (vsState.priceBadge) {
          ctx.font = `800 ${Math.round(22 * scale)}px system-ui, "Segoe UI", sans-serif`;
          const pw = ctx.measureText(vsState.priceBadge).width + 32 * scale;
          const py = pad + barH + 14 * scale;
          drawRoundedRect(ctx, pad, py, pw, 44 * scale, 10 * scale);
          ctx.fillStyle = '#ffdb38';
          ctx.fill();
          ctx.fillStyle = '#381018';
          ctx.fillText(vsState.priceBadge, pad + 16 * scale, py + 22 * scale);
        }
      }

      // Bottom Caption Box
      if (vsState.showCaptions) {
        const pad = 28 * scale;
        const capText = loadedSlides[idx].caption || (idx === 0 ? vsState.headlineBadge : '');
        const contactLine = `☎️ ${window.psHelpers?.FIXED_CONTACT || '0911.616.171 – Tuấn Phan'}`;
        ctx.font = `700 ${Math.round(24 * scale)}px system-ui, "Segoe UI", sans-serif`;
        const lines = capText ? wrapCanvasText(ctx, capText, w - pad * 3).slice(0, 3) : [];
        const lineH = 33 * scale;
        const boxH = (lines.length ? lines.length * lineH + 54 * scale : 54 * scale);
        const boxY = h - pad - boxH;

        drawRoundedRect(ctx, pad, boxY, w - pad * 2, boxH, 16 * scale);
        ctx.fillStyle = 'rgba(20, 12, 16, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1.5 * scale;
        ctx.stroke();

        ctx.textBaseline = 'top';
        ctx.fillStyle = '#ffffff';
        lines.forEach((ln, i) => {
          ctx.fillText(ln, pad + 18 * scale, boxY + 14 * scale + i * lineH);
        });

        ctx.font = `700 ${Math.round(19 * scale)}px system-ui, "Segoe UI", sans-serif`;
        ctx.fillStyle = '#ffdb38';
        ctx.fillText(contactLine, pad + 18 * scale, boxY + boxH - 32 * scale);
      }
    } else {
      // Branded Outro Card
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, '#62212d');
      bgGrad.addColorStop(0.5, '#B60021');
      bgGrad.addColorStop(1, '#3b0d16');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      let cy = h * 0.28;

      if (avatarImg) {
        const avR = 72 * scale;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, avR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatarImg, cx - avR, cy - avR, avR * 2, avR * 2);
        ctx.restore();
        ctx.beginPath();
        ctx.arc(cx, cy, avR, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4 * scale;
        ctx.stroke();
        cy += avR + 36 * scale;
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffebee';
      ctx.font = `700 ${Math.round(22 * scale)}px system-ui, "Segoe UI", sans-serif`;
      ctx.fillText(vsState.brandTagline || 'TUẤN PHAN · NHÀ Ở BIÊN HÒA', cx, cy);
      cy += 42 * scale;

      if (vsState.headlineBadge) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.round(26 * scale)}px system-ui, "Segoe UI", sans-serif`;
        const hLines = wrapCanvasText(ctx, vsState.headlineBadge, w - 80 * scale).slice(0, 3);
        hLines.forEach(ln => {
          ctx.fillText(ln, cx, cy);
          cy += 36 * scale;
        });
        cy += 16 * scale;
      }

      if (vsState.priceBadge) {
        ctx.font = `800 ${Math.round(30 * scale)}px system-ui, "Segoe UI", sans-serif`;
        const pw = ctx.measureText(vsState.priceBadge).width + 48 * scale;
        drawRoundedRect(ctx, cx - pw / 2, cy, pw, 54 * scale, 12 * scale);
        ctx.fillStyle = '#ffdb38';
        ctx.fill();
        ctx.fillStyle = '#381018';
        ctx.fillText(vsState.priceBadge, cx, cy + 12 * scale);
        cy += 76 * scale;
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(28 * scale)}px system-ui, "Segoe UI", sans-serif`;
      ctx.fillText(`☎️ ${window.psHelpers?.FIXED_CONTACT || '0911.616.171 – Tuấn Phan'}`, cx, cy);
      ctx.font = `500 ${Math.round(19 * scale)}px system-ui, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffebee';
      ctx.fillText('Liên hệ xem nhà đất thực tế tại Biên Hòa', cx, cy + 44 * scale);
      ctx.textAlign = 'left';
    }
  }

  async function drawStaticPreview() {
    const canvas = $('vs-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const selected = vsState.slides.filter(s => s.selected);
    const avatarImg = await getAvatarImage();
    if (!selected.length) {
      drawVideoFrame(ctx, canvas.width, canvas.height, [], avatarImg, 99);
      return;
    }
    try {
      const firstImg = await loadImageElement(selected[0].src);
      drawVideoFrame(ctx, canvas.width, canvas.height, [{ ...selected[0], img: firstImg }], avatarImg, 0.5);
    } catch {
      drawVideoFrame(ctx, canvas.width, canvas.height, [], avatarImg, 99);
    }
  }

  function stopPreviewLoop() {
    if (previewRaf) cancelAnimationFrame(previewRaf);
    previewRaf = 0;
    vsState.previewPlaying = false;
  }

  window.videoStudioView = renderVideoStudioView;
  window.vsMountHooks = () => {
    if (tab === 'Tạo Video') {
      drawStaticPreview();
    } else {
      stopPreviewLoop();
    }
  };

  window.vsSelectProperty = async id => {
    stopPreviewLoop();
    vsState.propertyId = id || '';
    const p = db.properties.find(x => x.id === id);
    if (!p) {
      vsState.headlineBadge = '';
      vsState.priceBadge = '';
      vsState.scriptText = '';
      vsState.slides = vsState.slides.filter(s => s.source === 'local');
      return render();
    }

    const built = buildSceneCaptionsAndScript(p);
    vsState.headlineBadge = built.headline;
    vsState.priceBadge = built.price;
    vsState.scriptText = built.script;
    vsState.loadingPhotos = true;
    render();

    const cloudPhotos = await window.psHelpers.loadPropertyMarketingPhotos(p.id, true);
    const preferred = Array.isArray(p.selectedListingPhotos) && p.selectedListingPhotos.length
      ? p.selectedListingPhotos
      : cloudPhotos.slice(0, 5).map(x => x.name);

    // Order preferred photos first
    const ordered = [
      ...preferred.map(name => cloudPhotos.find(x => x.name === name)).filter(Boolean),
      ...cloudPhotos.filter(x => !preferred.includes(x.name)),
    ];

    vsState.slides = ordered.map((img, i) => ({
      id: 'cloud_' + i + '_' + img.name,
      name: img.name,
      src: img.signedUrl,
      caption: built.captions[i] || '',
      source: 'cloud',
      selected: preferred.includes(img.name) || (preferred.length === 0 && i < 5),
    }));
    vsState.loadingPhotos = false;
    vsState.statusText = cloudPhotos.length
      ? `Đã nạp ${cloudPhotos.length} ảnh thực tế từ mã ${propertyCodeText(p.propertyCode) || p.name}.`
      : 'Mã này chưa có ảnh trên kho. Bạn có thể bấm "+ Thêm ảnh thực tế từ máy".';
    render();
  };

  window.vsReloadCloudPhotos = () => {
    if (vsState.propertyId) window.vsSelectProperty(vsState.propertyId);
  };

  window.vsAddLocalPhotos = filesList => {
    const files = Array.from(filesList || []).filter(f => /^image\//.test(f.type));
    if (!files.length) return;
    const p = db.properties.find(x => x.id === vsState.propertyId);
    const built = p ? buildSceneCaptionsAndScript(p) : { captions: [] };
    files.forEach(file => {
      const url = URL.createObjectURL(file);
      const nextIdx = vsState.slides.length;
      vsState.slides.push({
        id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        name: file.name,
        src: url,
        caption: built.captions[nextIdx] || '',
        source: 'local',
        selected: vsState.slides.filter(s => s.selected).length < 5,
      });
    });
    render();
  };

  window.vsToggleSlide = (id, checked) => {
    const s = vsState.slides.find(x => x.id === id);
    if (s) s.selected = checked;
    render();
  };
  window.vsUpdateCaption = (id, text) => {
    const s = vsState.slides.find(x => x.id === id);
    if (s) s.caption = text;
    drawStaticPreview();
  };
  window.vsMoveSlide = (idx, dir) => {
    const next = idx + dir;
    if (next < 0 || next >= vsState.slides.length) return;
    [vsState.slides[idx], vsState.slides[next]] = [vsState.slides[next], vsState.slides[idx]];
    render();
  };
  window.vsRemoveSlide = id => {
    vsState.slides = vsState.slides.filter(x => x.id !== id);
    render();
  };
  window.vsSetOpt = (key, val, shouldRender = true) => {
    vsState[key] = val;
    if (shouldRender) render();
    else drawStaticPreview();
  };
  window.vsSetMusic = file => {
    if (!file) return;
    vsState.musicFile = file;
    vsState.musicName = file.name;
    render();
  };
  window.vsClearMusic = () => {
    vsState.musicFile = null;
    vsState.musicName = '';
    render();
  };
  window.vsCopyScript = async () => {
    const txt = $('vs-script')?.value?.trim() || vsState.scriptText;
    if (!txt) return alert('Chưa có kịch bản lời đọc.');
    try {
      await navigator.clipboard.writeText(txt);
      if ($('vs-status')) $('vs-status').textContent = 'Đã sao chép kịch bản lời đọc.';
    } catch { alert('Không truy cập được clipboard.'); }
  };

  window.vsTogglePreview = async () => {
    if (vsState.previewPlaying) {
      stopPreviewLoop();
      render();
      return;
    }
    const selected = vsState.slides.filter(s => s.selected);
    if (!selected.length) return alert('Chọn ít nhất 1 ảnh thực tế.');
    const canvas = $('vs-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const avatarImg = await getAvatarImage();
    let loaded;
    try {
      loaded = await Promise.all(selected.map(async s => ({ ...s, img: await loadImageElement(s.src) })));
    } catch (err) {
      return alert(err.message);
    }

    vsState.previewPlaying = true;
    const totalDur = loaded.length * vsState.secPerSlide + (vsState.includeOutro ? 2.5 : 0);
    const startMs = performance.now();

    const step = now => {
      if (!vsState.previewPlaying || !$('vs-canvas')) return;
      const elapsed = (now - startMs) / 1000;
      if (elapsed >= totalDur) {
        stopPreviewLoop();
        drawVideoFrame(ctx, canvas.width, canvas.height, loaded, avatarImg, totalDur - 0.05);
        render();
        return;
      }
      drawVideoFrame(ctx, canvas.width, canvas.height, loaded, avatarImg, elapsed);
      previewRaf = requestAnimationFrame(step);
    };
    render();
    previewRaf = requestAnimationFrame(step);
  };

  function pickRecorderMime() {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' },
    ];
    for (const c of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return { mime: '', ext: 'webm' };
  }

  window.vsRenderAndExport = async () => {
    stopPreviewLoop();
    const selected = vsState.slides.filter(s => s.selected);
    if (!selected.length) return alert('Hãy chọn 3–5 ảnh thực tế trước khi xuất video.');
    if (typeof MediaRecorder === 'undefined') {
      return alert('Trình duyệt hiện tại chưa hỗ trợ xuất video trực tiếp. Hãy dùng Chrome hoặc Edge bản mới.');
    }

    vsState.rendering = true;
    vsState.progressPct = 2;
    vsState.statusText = 'Đang nạp ảnh thực tế độ phân giải cao…';
    render();

    const preset = RATIOS[vsState.ratio] || RATIOS['9:16'];
    const offscreen = document.createElement('canvas');
    offscreen.width = preset.hdW;
    offscreen.height = preset.hdH;
    const ctx = offscreen.getContext('2d');

    let audioCtx = null;
    let musicSource = null;

    try {
      const avatarImg = await getAvatarImage();
      const loaded = await Promise.all(selected.map(async s => ({ ...s, img: await loadImageElement(s.src) })));
      const totalDur = loaded.length * vsState.secPerSlide + (vsState.includeOutro ? 2.5 : 0);

      const stream = offscreen.captureStream(30);

      // Optional background music mixing via Web Audio API
      if (vsState.musicFile) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const arr = await vsState.musicFile.arrayBuffer();
        const audioBuf = await audioCtx.decodeAudioData(arr);
        const dest = audioCtx.createMediaStreamDestination();
        const gain = audioCtx.createGain();
        gain.gain.value = vsState.musicVolume;
        musicSource = audioCtx.createBufferSource();
        musicSource.buffer = audioBuf;
        musicSource.loop = true;
        musicSource.connect(gain);
        gain.connect(dest);
        dest.stream.getAudioTracks().forEach(track => stream.addTrack(track));
      }

      const chosen = pickRecorderMime();
      const recorder = new MediaRecorder(stream, {
        ...(chosen.mime ? { mimeType: chosen.mime } : {}),
        videoBitsPerSecond: 5_000_000,
      });
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

      const donePromise = new Promise(resolve => { recorder.onstop = resolve; });
      recorder.start(250);
      if (musicSource) musicSource.start(0);

      const startMs = performance.now();
      const previewCanvas = $('vs-canvas');
      const previewCtx = previewCanvas?.getContext('2d');

      await new Promise(resolve => {
        const tick = now => {
          const elapsed = (now - startMs) / 1000;
          const pct = Math.min(99, Math.round((elapsed / totalDur) * 100));
          vsState.progressPct = pct;
          const statusEl = $('vs-status');
          if (statusEl) statusEl.textContent = `Đang xuất video HD (${preset.hdW}×${preset.hdH}) · ${pct}%…`;

          if (elapsed >= totalDur) {
            drawVideoFrame(ctx, offscreen.width, offscreen.height, loaded, avatarImg, totalDur - 0.02);
            resolve();
            return;
          }
          drawVideoFrame(ctx, offscreen.width, offscreen.height, loaded, avatarImg, elapsed);
          if (previewCanvas && previewCtx) {
            previewCtx.drawImage(offscreen, 0, 0, previewCanvas.width, previewCanvas.height);
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      if (musicSource) { try { musicSource.stop(); } catch {} }
      recorder.stop();
      await donePromise;
      if (audioCtx) { try { await audioCtx.close(); } catch {} }

      const blob = new Blob(chunks, { type: chosen.mime || 'video/webm' });
      if (vsState.lastVideoUrl) URL.revokeObjectURL(vsState.lastVideoUrl);
      const p = db.properties.find(x => x.id === vsState.propertyId);
      const code = p ? (propertyCodeText(p.propertyCode) || 'BDS').replace(/[^a-zA-Z0-9_-]/g, '_') : 'BienHoa';
      vsState.lastVideoBlob = blob;
      vsState.lastVideoUrl = URL.createObjectURL(blob);
      vsState.lastVideoExt = chosen.ext;
      vsState.lastVideoName = `VIDEO_${code}_${vsState.ratio.replace(':', 'x')}_${today()}.${chosen.ext}`;
      vsState.progressPct = 100;
      vsState.statusText = `Đã xuất xong ${vsState.lastVideoName} (${(blob.size / (1024 * 1024)).toFixed(1)} MB).`;
    } catch (err) {
      if (audioCtx) { try { await audioCtx.close(); } catch {} }
      vsState.statusText = 'Lỗi xuất video: ' + err.message;
      alert(vsState.statusText);
    } finally {
      vsState.rendering = false;
      render();
    }
  };

  window.vsDownloadLastVideo = () => {
    if (!vsState.lastVideoBlob) return;
    downloadFile([vsState.lastVideoBlob], vsState.lastVideoBlob.type || 'video/webm', vsState.lastVideoName);
  };

  window.vsSaveVideoToCloud = async () => {
    if (!vsState.lastVideoBlob || !vsState.propertyId || !user || !client) return;
    const statusEl = $('vs-status');
    if (statusEl) statusEl.textContent = 'Đang lưu video vào thư mục Ảnh/Video trên Kho hàng…';
    try {
      const storage = client.storage.from(mediaBucket);
      const path = `${user.id}/${vsState.propertyId}/marketing/${vsState.lastVideoName}`;
      const { error } = await storage.upload(path, vsState.lastVideoBlob, {
        contentType: vsState.lastVideoBlob.type || 'video/webm',
        upsert: true,
      });
      if (error) throw error;
      if (statusEl) statusEl.textContent = `Đã lưu ${vsState.lastVideoName} vào thư mục Ảnh/Video của mã BĐS trên Supabase.`;
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Chưa lưu được lên kho: ' + err.message;
      alert('Chưa lưu được lên kho: ' + err.message);
    }
  };
})();
