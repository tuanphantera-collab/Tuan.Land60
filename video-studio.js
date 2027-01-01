/* Video Studio Embedded in Quản lý đăng tin – Bước 3 (v2.3.58)
 * Strictly sourced 100% from Kho Hàng BĐS (property facts + Supabase Storage property-media):
 * - NO external file upload; uses ONLY real photos & videos stored inside that property's Kho media folder
 * - Supports selecting an existing video already in the property's Kho folder OR rendering a new 9:16 HD video from 3–5 Kho photos
 * - Saves rendered video directly into the property's Kho Ảnh/Video folder on Supabase + binds to publishPack.video.cloudFile
 * - Never auto-posts to any social channel
 */
(() => {
  const RATIOS = {
    '9:16': { label: '9:16 Dọc (Reel · Thước Phim · Short · TikTok)', w: 720, h: 1280, hdW: 1080, hdH: 1920 },
    '1:1': { label: '1:1 Vuông (Facebook / Zalo)', w: 800, h: 800, hdW: 1080, hdH: 1080 },
    '16:9': { label: '16:9 Ngang (YouTube)', w: 1280, h: 720, hdW: 1920, hdH: 1080 },
  };

  const vsState = {
    propertyId: '',
    ratio: '9:16',
    secPerSlide: 3.2,
    selectedImageNames: [],
    selectedVideoNames: [],
    selectionInitialized: false,
    providerConsent: false,
    rendering: false,
    previewPlaying: false,
    progressPct: 0,
    statusText: '',
    lastBlob: null,
    lastUrl: '',
    lastName: '',
  };

  let previewRaf = 0;
  let avatarCache = null;

  function loadImg(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Không tải được ảnh kho.'));
      img.src = src;
    });
  }

  async function getAvatar() {
    if (avatarCache) return avatarCache;
    try { avatarCache = await loadImg('Avatar_Tuan_Phan_Anh_Goc.png'); return avatarCache; } catch { return null; }
  }

  function wrapCanvas(ctx, text, maxW) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      if (ctx.measureText(cur + ' ' + words[i]).width <= maxW) cur += ' ' + words[i];
      else { lines.push(cur); cur = words[i]; }
    }
    lines.push(cur);
    return lines;
  }

  function drawRounded(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCover(ctx, img, w, h, zoom = 1, panX = 0) {
    const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
    const cr = w / h;
    let dw, dh;
    if (ir > cr) { dh = h * zoom; dw = dh * ir; }
    else { dw = w * zoom; dh = dw / ir; }
    ctx.drawImage(img, (w - dw) / 2 + panX, (h - dh) / 2, dw, dh);
  }

  function drawVideoFrame(ctx, w, h, loadedImgs, avatar, prop, pack, tSec) {
    const secPer = vsState.secPerSlide;
    const fadeDur = 0.35;
    const slidesDur = loadedImgs.length * secPer;
    const inOutro = tSec >= slidesDur;
    const s = w / 720;
    const contact = window.qldtHelpers?.FIXED_CONTACT || '0911.616.171 – Tuấn Phan';
    const priceShort = window.qldtHelpers?.formatPriceShortFromKho(prop) || '';
    const priceBadge = priceShort ? `GIÁ ${priceShort.toUpperCase()}` : '';
    const title = pack.video.title || propertyCodeText(prop.propertyCode);
    const areaVal = propertyType(prop.type) === 'Chung cư' ? (prop.floorArea || prop.landArea) : prop.landArea;
    const specLine = [areaVal ? `DT ${areaVal}m²` : '', prop.width ? `Ngang ${prop.width}m` : '', prop.structure || prop.legal || ''].filter(Boolean).join(' · ');

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#1d1014';
    ctx.fillRect(0, 0, w, h);

    if (!inOutro && loadedImgs.length) {
      const idx = Math.min(loadedImgs.length - 1, Math.floor(tSec / secPer));
      const lt = tSec - idx * secPer;
      const frac = Math.min(1, Math.max(0, lt / secPer));
      const zoom = 1.03 + frac * 0.08;
      const panX = (idx % 2 === 0 ? 1 : -1) * (frac - 0.5) * 24 * s;
      ctx.save();
      drawCover(ctx, loadedImgs[idx], w, h, zoom, panX);
      if (idx + 1 < loadedImgs.length && lt > secPer - fadeDur) {
        ctx.globalAlpha = Math.min(1, (lt - (secPer - fadeDur)) / fadeDur);
        drawCover(ctx, loadedImgs[idx + 1], w, h, 1.03, 0);
      }
      ctx.restore();

      const pad = 28 * s;
      const barH = 60 * s;
      drawRounded(ctx, pad, pad, w - pad * 2, barH, 12 * s);
      ctx.fillStyle = 'rgba(182, 0, 33, 0.92)';
      ctx.fill();
      let tx = pad + 16 * s;
      if (avatar) {
        const av = 44 * s;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pad + 12 * s + av / 2, pad + barH / 2, av / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatar, pad + 12 * s, pad + (barH - av) / 2, av, av);
        ctx.restore();
        tx = pad + 24 * s + av;
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(21 * s)}px system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText('TUẤN PHAN  |  NHÀ Ở BIÊN HÒA', tx, pad + barH / 2);

      if (priceBadge) {
        ctx.font = `800 ${Math.round(22 * s)}px system-ui, sans-serif`;
        const pw = ctx.measureText(priceBadge).width + 32 * s;
        drawRounded(ctx, pad, pad + barH + 12 * s, pw, 44 * s, 10 * s);
        ctx.fillStyle = '#ffdb38';
        ctx.fill();
        ctx.fillStyle = '#381018';
        ctx.fillText(priceBadge, pad + 16 * s, pad + barH + 34 * s);
      }

      // Bottom card
      ctx.font = `700 ${Math.round(23 * s)}px system-ui, sans-serif`;
      const tLines = wrapCanvas(ctx, title, w - pad * 3).slice(0, 2);
      const boxH = (tLines.length * 32 + (specLine ? 32 : 0) + 52) * s;
      const boxY = h - pad - boxH;
      drawRounded(ctx, pad, boxY, w - pad * 2, boxH, 14 * s);
      ctx.fillStyle = 'rgba(20, 12, 16, 0.82)';
      ctx.fill();
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffffff';
      tLines.forEach((ln, i) => ctx.fillText(ln, pad + 16 * s, boxY + 14 * s + i * 32 * s));
      if (specLine) {
        ctx.font = `500 ${Math.round(18 * s)}px system-ui, sans-serif`;
        ctx.fillStyle = '#efece8';
        ctx.fillText(specLine, pad + 16 * s, boxY + (18 + tLines.length * 32) * s);
      }
      ctx.font = `700 ${Math.round(20 * s)}px system-ui, sans-serif`;
      ctx.fillStyle = '#ffdb38';
      ctx.fillText(`☎️ ${contact}`, pad + 16 * s, boxY + boxH - 34 * s);
    } else {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#62212d');
      g.addColorStop(0.5, '#B60021');
      g.addColorStop(1, '#3b0d16');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      let cy = h * 0.28;
      if (avatar) {
        const r = 70 * s;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatar, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
        cy += r + 36 * s;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffebee';
      ctx.font = `700 ${Math.round(22 * s)}px system-ui, sans-serif`;
      ctx.fillText('TUẤN PHAN  |  NHÀ Ở BIÊN HÒA', cx, cy);
      cy += 44 * s;
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(25 * s)}px system-ui, sans-serif`;
      wrapCanvas(ctx, title, w - 80 * s).slice(0, 2).forEach(ln => { ctx.fillText(ln, cx, cy); cy += 36 * s; });
      cy += 16 * s;
      if (priceBadge) {
        ctx.fillStyle = '#ffdb38';
        ctx.font = `800 ${Math.round(30 * s)}px system-ui, sans-serif`;
        ctx.fillText(priceBadge, cx, cy);
        cy += 48 * s;
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(27 * s)}px system-ui, sans-serif`;
      ctx.fillText(`☎️ ${contact}`, cx, cy);
      ctx.textAlign = 'left';
    }
  }

  function syncSelectionForProp(prop, media) {
    if (vsState.propertyId !== prop.id) {
      vsState.propertyId = prop.id;
      vsState.selectedImageNames = [];
      vsState.selectedVideoNames = [];
      vsState.selectionInitialized = false;
      vsState.providerConsent = false;
      vsState.lastBlob = null;
      if (vsState.lastUrl) { URL.revokeObjectURL(vsState.lastUrl); vsState.lastUrl = ''; }
      vsState.statusText = '';
    }
    if (!vsState.selectionInitialized && media.images.length) {
      const originals=media.images.filter(x => !/_bak_/i.test(x.name));
      vsState.selectedImageNames = (originals.length ? originals : media.images).slice(0, 5).map(x => x.name);
      vsState.selectionInitialized = true;
    }
  }

  let latestContext = null;

  // Keep supplemental form edits per property while the studio re-renders.
  const briefDrafts = new Map();
  const briefFields = [
    ['mapNote', 'Ghim Google Maps / tọa độ bổ sung'],
    ['dimensions', 'Chiều dài / kích thước bổ sung'],
    ['amenities', 'Trường học, chợ và tiện ích cần nhắc'],
    ['potential', 'Tiềm năng sử dụng'],
    ['notes', 'Yêu cầu riêng, hook hoặc cảnh cần giữ'],
  ];

  function formData(prop, media, pack) {
    const extra = briefDrafts.get(prop.id) || pack.video.homeTourBrief || {};
    const point = typeof mapCoordinates === 'function' && mapCoordinates(prop.mapLocation?.lat, prop.mapLocation?.lng);
    const features = [prop.structure, prop.condition,
      prop.bedrooms ? `${prop.bedrooms} phòng ngủ` : '',
      prop.bathrooms ? `${prop.bathrooms} WC` : '',
      ...(Array.isArray(prop.layoutOptions) ? prop.layoutOptions.map(k => ({hasCarYard:'Sân xe hơi',hasMotorbikeYard:'Sân xe máy',hasRoofTerrace:'Sân thượng',hasLivingRoom:'Phòng khách'})[k] || '').filter(Boolean) : [])].filter(Boolean).join(' · ');
    const location = typeof savedLocation === 'function' ? savedLocation(prop) : {};
    return {
      'Mã BĐS': propertyCodeText(prop.propertyCode) || prop.name || '',
      'Loại BĐS': propertyType(prop.type) || '',
      'Địa chỉ': [prop.neighborhood, prop.street, location.ward, location.province].filter(Boolean).join(', '),
      'Ghim Google Maps': point ? `${point.lat}, ${point.lng}` : (extra.mapNote || ''),
      'Giá bán': window.qldtHelpers?.formatPriceShortFromKho(prop) || '',
      'Diện tích (m²)': propertyType(prop.type) === 'Chung cư' ? (prop.floorArea || prop.landArea || '') : (prop.landArea || ''),
      'Ngang (m)': prop.width || '',
      'Kích thước bổ sung': extra.dimensions || '',
      'Pháp lý': prop.legal || '',
      'Hướng': prop.direction || '',
      'Đường trước nhà': [prop.roadWidth ? `${prop.roadWidth} m` : '', prop.roadAccess, prop.roadConnection].filter(Boolean).join(' · '),
      'Hiện trạng': features,
      'Vị trí và tiện ích': [prop.publicAmenities, extra.amenities].filter(Boolean).join('\n'),
      'Tiềm năng sử dụng': extra.potential || '',
      'Yêu cầu khác': extra.notes || '',
      'Liên hệ': window.qldtHelpers?.FIXED_CONTACT || '',
      'Ảnh trong kho': (media.images || []).map(x => x.name).join(', '),
      'Video trong kho': (media.videos || []).map(x => x.name).join(', '),
    };
  }

  function briefMissing(data) {
    const keys = ['Ghim Google Maps', 'Giá bán', 'Diện tích (m²)', 'Ngang (m)', 'Pháp lý', 'Hướng', 'Đường trước nhà', 'Hiện trạng', 'Vị trí và tiện ích', 'Tiềm năng sử dụng'];
    const missing = keys.filter(key => !String(data[key] ?? '').trim());
    if (!data['Ảnh trong kho'] && !data['Video trong kho']) missing.push('Ảnh hoặc video thực tế');
    return missing;
  }

  window.vsBriefChange = (key, value) => {
    if (!latestContext) return;
    const {prop, pack} = latestContext;
    const draft = briefDrafts.get(prop.id) || {...(pack.video.homeTourBrief || {})};
    draft[key] = value;
    briefDrafts.set(prop.id, draft);
    const el = $('vs-brief-missing');
    if (el) {
      const missing = briefMissing(formData(prop, latestContext.media, pack));
      el.textContent = missing.length ? `Cần bổ sung / xác nhận: ${missing.join(', ')}.` : 'Đã có các thông tin chính để chuẩn bị video.';
    }
  };

  window.vsSaveBrief = async () => {
    if (!latestContext || !user || busy) return;
    const {prop, pack} = latestContext;
    pack.video.homeTourBrief = {...(briefDrafts.get(prop.id) || pack.video.homeTourBrief || {})};
    const ok = await save();
    if (ok) { briefDrafts.delete(prop.id); vsState.statusText = 'Đã lưu thông tin bổ sung cho video.'; render(); }
  };

  window.vsCopyBrief = async () => {
    if (!latestContext) return;
    const data = formData(latestContext.prop, latestContext.media, latestContext.pack);
    const missing = briefMissing(data);
    const text = ['$video-bds-kho-hang Tạo video theo thông tin dưới đây.', '',
      ...Object.entries(data).map(([k,v]) => `${k}: ${v || '[Chưa có]'}`), '',
      `Thông tin cần bổ sung / xác nhận: ${missing.join(', ') || 'Không'}.`,
      'Ảnh/video được liệt kê theo tên trong Kho Hàng BĐS; cần cung cấp tệp cho dự án video nếu dự án chưa có quyền truy cập kho.'
    ].join('\n');
    try { await navigator.clipboard.writeText(text); vsState.statusText = 'Đã sao chép form để gửi cho trợ lý tạo video.'; render(); }
    catch { alert('Không thể sao chép tự động. Hãy chọn và sao chép nội dung form.'); }
  };

  window.vsToggleBridgeVideo = index => {
    const name = latestContext?.media.videos?.[index]?.name;
    if (!name) return;
    const idx = vsState.selectedVideoNames.indexOf(name);
    if (idx >= 0) vsState.selectedVideoNames.splice(idx, 1);
    else vsState.selectedVideoNames.push(name);
    render();
  };
  window.vsStateProviderConsent = value => { vsState.providerConsent = value === true; };

  window.vsStageForHomeTour = async () => {
    if (!latestContext || vsState.rendering) return;
    const {prop, pack} = latestContext;
    const accountId = user?.id;
    if (!accountId) return alert('Hãy đăng nhập kho hàng.');
    if (!vsState.providerConsent) return alert('Vui lòng xác nhận đồng ý gửi lời đọc tới Gemini và âm thanh tới Groq để tạo video.');
    if (!/^\s*-?\d{1,2}(?:\.\d+)?,\s*-?\d{1,3}(?:\.\d+)?\s*$/.test(formData(prop,latestContext.media,pack)['Ghim Google Maps'])) return alert('Cần ghim vị trí hoặc nhập tọa độ dạng vĩ độ, kinh độ.');
    const selectedImages = [...vsState.selectedImageNames];
    const selectedVideos = [...vsState.selectedVideoNames];
    if (!selectedImages.length && !selectedVideos.length) return alert('Hãy chọn ít nhất một ảnh hoặc video của căn này.');
    if (selectedImages.length + selectedVideos.length > 8) return alert('Chọn tối đa 8 ảnh và video để mỗi cảnh có đủ thời gian hiển thị.');
    try {
      vsState.rendering = true;
      vsState.statusText = 'Đang chuyển thông tin và tệp sang máy…';
      render();
      const media = await window.qldtHelpers.loadPropertyKhoMedia(prop.id, true);
      const files = [...selectedImages.map(name => media.images.find(x => x.name === name)),
        ...selectedVideos.map(name => media.videos.find(x => x.name === name))];
      if (files.some(x => !x?.signedUrl)) throw Error('Có tệp không còn trong kho; hãy tải lại và chọn lại.');
      if (files.length > 30) throw Error('Chọn tối đa 30 tệp.');
      const form = new FormData();
      form.append('brief', JSON.stringify(formData(prop, media, pack)));
      form.append('providerConsent', 'yes');
      let total = 0;
      for (const item of files) {
        const response = await fetch(item.signedUrl);
        if (!response.ok) throw Error(`Không tải được tệp ${item.name}.`);
        const blob = await response.blob();
        total += blob.size;
        if (total > 240 * 1024 * 1024) throw Error('Tổng tệp vượt quá 240 MB.');
        form.append('media', blob, item.name);
      }
      const response = await fetch('http://127.0.0.1:45810/stage', {method:'POST', headers:{'X-Kho-Video':'1'}, body:form});
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Cầu nối không nhận được dữ liệu.');
      vsState.statusText = result.message;
      let status;
      for (;;) {
        await new Promise(resolve=>setTimeout(resolve, 3000));
        const poll=await fetch(`http://127.0.0.1:45810/jobs/${result.id}`,{headers:{'X-Kho-Video':'1'}});
        status=await poll.json();
        if(!poll.ok) throw Error(status.error || 'Không đọc được tiến độ.');
        vsState.statusText=status.message || 'Đang dựng video…';
        const el=$('vs-bridge-status'); if(el) el.textContent=vsState.statusText;
        if(status.state==='failed') throw Error(status.message || 'Dựng video thất bại.');
        if(status.state==='ready') break;
      }
      if (!user || user.id !== accountId) throw Error('Phiên đăng nhập đã đổi; video vẫn còn trên máy, chưa lưu vào kho.');
      const videoResponse=await fetch(`http://127.0.0.1:45810/jobs/${result.id}/video`,{headers:{'X-Kho-Video':'1'}});
      if(!videoResponse.ok) throw Error('Không lấy được video đã dựng từ máy.');
      const blob=await videoResponse.blob();
      const code=(propertyCodeText(prop.propertyCode)||'BDS').replace(/[^a-zA-Z0-9_-]/g,'_');
      const fname=`VIDEO_BANDO_${code}_${Date.now()}.mp4`;
      const {error}=await client.storage.from(mediaBucket).upload(`${accountId}/${prop.id}/marketing/${fname}`,blob,{contentType:'video/mp4',upsert:false});
      if(error) throw Error('Không lưu được video vào kho: '+error.message);
      const current=db.properties.find(x=>x.id===prop.id);
      if(!current) throw Error('Không tìm thấy hồ sơ để liên kết video; tệp đã được tải lên thư mục của mã này.');
      const currentPack=window.qldtHelpers.getPropertyPack(current);
      currentPack.video.cloudFile=fname;
      if (status.narration) currentPack.video.homeTourNarration=status.narration;
      if (status.attribution) {
        currentPack.video.mapAttribution=status.attribution;
        if (!String(currentPack.video.caption || '').includes(status.attribution)) currentPack.video.caption=[currentPack.video.caption,status.attribution].filter(Boolean).join('\n\n');
      }
      if (briefDrafts.has(prop.id)) currentPack.video.homeTourBrief={...briefDrafts.get(prop.id)};
      await window.qldtHelpers.loadPropertyKhoMedia(prop.id,true);
      if(!await save()) throw Error('Tệp đã tải lên nhưng chưa liên kết được vào hồ sơ.');
      briefDrafts.delete(prop.id);
      vsState.statusText=`Đã tạo và lưu ${fname} vào kho của mã ${code}.`;
    } catch (error) {
      vsState.statusText = `Chưa hoàn tất video: ${error.message}`;
    } finally { vsState.rendering = false; vsState.providerConsent = false; render(); }
  };

  window.videoStudioEmbeddedView = (prop, media, pack) => {
    syncSelectionForProp(prop, media);
    latestContext = { prop, media, pack };
    const ratioObj = RATIOS[vsState.ratio] || RATIOS['9:16'];
    const cloudVideos = media.videos || [];
    const data = formData(prop, media, pack);
    const missing = briefMissing(data);
    const extra = briefDrafts.get(prop.id) || pack.video.homeTourBrief || {};

    return `
      <div class="vs-layout">
        <div class="vs-controls">
          <fieldset>
            <legend>Form video bản đồ &amp; cảnh nhà</legend>
            <p class="muted">Tự lấy thông tin và tên ảnh/video của mã đang chọn từ kho. Bổ sung các mục còn thiếu, sau đó sao chép form gửi cho trợ lý tạo video.</p>
            <p class="orange" id="vs-brief-missing" role="status">${esc(missing.length ? `Cần bổ sung / xác nhận: ${missing.join(', ')}.` : 'Đã có các thông tin chính để chuẩn bị video.')}</p>
            <div class="property-fields">${Object.entries(data).filter(([k]) => !['Kích thước bổ sung', 'Tiềm năng sử dụng', 'Yêu cầu khác'].includes(k)).map(([k,v]) => `<label>${esc(k)}<textarea rows="2" readonly>${esc(String(v || 'Chưa có'))}</textarea></label>`).join('')}</div>
            <div class="property-fields">${briefFields.map(([key,label]) => `<label>${esc(label)}<textarea rows="2" oninput="vsBriefChange('${key}',this.value)">${esc(extra[key] || '')}</textarea></label>`).join('')}</div>
            <div class="toolbar"><button type="button" onclick="vsSaveBrief()">Lưu thông tin bổ sung</button><button type="button" onclick="vsCopyBrief()">Sao chép form tạo video</button></div>
            <p class="muted">Bộ dựng chạy trên máy này. Hãy giữ trang mở đến khi video được lưu vào kho.</p>
            <div>${cloudVideos.map((v,i) => `<label><input type="checkbox" ${vsState.selectedVideoNames.includes(v.name) ? 'checked' : ''} onchange="vsToggleBridgeVideo(${i})"> ${esc(v.name)}</label>`).join('')}</div>
            <label><input type="checkbox" ${vsState.providerConsent?'checked':''} onchange="vsStateProviderConsent(this.checked)"> Tôi đồng ý gửi lời giới thiệu và thông tin liên hệ tới Google Gemini để tạo giọng đọc, và gửi âm thanh tới Groq để tạo phụ đề cho video này.</label>
            <button type="button" onclick="vsStageForHomeTour()" ${vsState.rendering ? 'disabled' : ''}>Tạo video bản đồ trên máy và lưu vào kho</button>
            <p id="vs-bridge-status" class="muted" role="status">${esc(vsState.statusText || '')}</p>
            ${pack.video.homeTourNarration ? `<label>Lời đọc video bản đồ<textarea rows="6" readonly>${esc(pack.video.homeTourNarration)}</textarea></label>` : ''}
          </fieldset>
          <fieldset>
            <legend>1. Video sẵn có trong Kho Hàng BĐS của mã này</legend>
            ${cloudVideos.length === 0
              ? '<p class="muted">Mã này chưa có file video trong kho. Bạn có thể dựng Video HD 9:16 ngay bên dưới từ 3–5 ảnh thực tế trong kho của mã này.</p>'
              : `<label>Chọn video trong kho để xuất cho 4 nền tảng (Reel · Thước Phim · Short · TikTok)
                  <select onchange="vsPickCloudVideo('${esc(prop.id)}',this.value)">
                    <option value="">-- Chưa chọn video kho --</option>
                    ${cloudVideos.map(v => `<option value="${esc(v.name)}" ${pack.video.cloudFile === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
                  </select>
                </label>`}
          </fieldset>

          <fieldset>
            <legend>2. Dựng Video HD mới từ ảnh thực tế TRONG KHO (chọn 3–5 ảnh)</legend>
            <div class="property-fields">
              <label>Khung hình
                <select onchange="vsSetOpt('ratio',this.value)">
                  ${Object.entries(RATIOS).map(([k, v]) => `<option value="${k}" ${vsState.ratio === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
                </select>
              </label>
              <label>Thời lượng mỗi ảnh
                <select onchange="vsSetOpt('secPerSlide',Number(this.value))">
                  ${[2.5, 3.2, 4, 5].map(n => `<option value="${n}" ${vsState.secPerSlide === n ? 'selected' : ''}>${n} giây / ảnh</option>`).join('')}
                </select>
              </label>
            </div>
            ${media.images.length === 0
              ? '<p class="orange">Mã này chưa có ảnh trong Kho Hàng BĐS. Hãy thêm ảnh vào hồ sơ BĐS trong Rổ hàng chung trước.</p>'
              : `<div class="ps-photo-grid">${media.images.map(img => {
                  const sel = vsState.selectedImageNames.includes(img.name);
                  return `<div class="ps-photo-card ${sel ? 'selected' : ''}">
                    <img src="${esc(img.signedUrl)}" alt="${esc(img.name)}" loading="lazy">
                    <div class="ps-photo-bar"><button type="button" class="${sel ? 'primary' : ''}" onclick="vsToggleKhoImg('${esc(img.name)}')">${sel ? '✓ Đưa vào Video' : 'Chọn ảnh'}</button></div>
                  </div>`;
                }).join('')}</div>`}
          </fieldset>

          <fieldset>
            <legend>3. Caption & Kịch bản lời đọc (Reel · Thước Phim · Short · TikTok)</legend>
            <label>Tiêu đề Video<input id="vs-vid-title" value="${esc(pack.video.title)}"></label>
            <label>Caption đăng 4 nền tảng<textarea id="vs-vid-caption" rows="4">${esc(pack.video.caption)}</textarea></label>
            <label>Kịch bản lời đọc 20s cho video ảnh<textarea id="vs-vid-script" rows="4">${esc(pack.video.script)}</textarea></label>
            <div class="toolbar">
              <button type="button" onclick="vsSaveVideoMeta('${esc(prop.id)}')">Lưu Caption & Kịch bản</button>
            </div>
          </fieldset>
        </div>

        <div class="vs-preview-col">
          <div class="vs-preview-card">
            <h3>Xem trước & Lưu Video vào Kho</h3>
            <div class="vs-canvas-wrap">
              <canvas id="vs-canvas" width="${ratioObj.w}" height="${ratioObj.h}"></canvas>
            </div>
            <div class="toolbar">
              <button type="button" onclick="vsTogglePreview()" ${vsState.selectedImageNames.length ? '' : 'disabled'}>${vsState.previewPlaying ? '■ Dừng' : '▶ Xem thử'}</button>
              <button type="button" class="primary" onclick="vsRenderAndSaveToKho()" ${vsState.rendering || !vsState.selectedImageNames.length ? 'disabled' : ''}>${vsState.rendering ? `Đang xuất ${vsState.progressPct}%…` : 'Xuất & Lưu Video vào Kho'}</button>
            </div>
            ${vsState.rendering ? `<div class="vs-progress"><div style="width:${vsState.progressPct}%"></div></div>` : ''}
            <p class="muted" role="status">${esc(vsState.statusText || 'Video dựng xong sẽ lưu thẳng vào Kho Ảnh/Video của mã BĐS này (không tự đăng).')}</p>
            ${vsState.lastUrl ? `<div class="vs-output-box"><video controls playsinline src="${esc(vsState.lastUrl)}"></video><button type="button" onclick="vsDownloadLast()">Tải Video về máy</button></div>` : ''}
          </div>
        </div>
      </div>
    `;
  };

  window.vsMountEmbedded = async () => {
    const canvas = $('vs-canvas');
    if (!canvas || !latestContext) return;
    const { prop, media, pack } = latestContext;
    const ctx = canvas.getContext('2d');
    const avatar = await getAvatar();
    const first = media.images.find(x => vsState.selectedImageNames.includes(x.name));
    if (!first) return drawVideoFrame(ctx, canvas.width, canvas.height, [], avatar, prop, pack, 99);
    try {
      const img = await loadImg(first.signedUrl);
      drawVideoFrame(ctx, canvas.width, canvas.height, [img], avatar, prop, pack, 0.5);
    } catch {
      drawVideoFrame(ctx, canvas.width, canvas.height, [], avatar, prop, pack, 99);
    }
  };

  window.vsSetOpt = (k, v) => { vsState[k] = v; render(); };

  window.vsToggleKhoImg = name => {
    const idx = vsState.selectedImageNames.indexOf(name);
    if (idx >= 0) vsState.selectedImageNames.splice(idx, 1);
    else {
      if (vsState.selectedImageNames.length >= 5) return alert('Chọn tối đa 5 ảnh cho mỗi video.');
      vsState.selectedImageNames.push(name);
    }
    render();
  };

  window.vsPickCloudVideo = async (pid, fname) => {
    if (!user || busy) return;
    const p = db.properties.find(x => x.id === pid);
    if (!p) return;
    window.qldtHelpers.getPropertyPack(p).video.cloudFile = fname || '';
    await save();
  };

  window.vsSaveVideoMeta = async pid => {
    if (!user || busy) return;
    const p = db.properties.find(x => x.id === pid);
    if (!p) return;
    const pk = window.qldtHelpers.getPropertyPack(p);
    pk.video.title = $('vs-vid-title')?.value?.trim() || '';
    pk.video.caption = $('vs-vid-caption')?.value?.trim() || '';
    pk.video.script = $('vs-vid-script')?.value?.trim() || '';
    vsState.statusText = 'Đã lưu tiêu đề, caption & kịch bản video vào hồ sơ kho.';
    await save();
  };

  window.vsTogglePreview = async () => {
    if (vsState.previewPlaying) {
      cancelAnimationFrame(previewRaf);
      vsState.previewPlaying = false;
      return render();
    }
    if (!latestContext) return;
    const { prop, media, pack } = latestContext;
    const imgsMeta = vsState.selectedImageNames.map(n => media.images.find(x => x.name === n)).filter(Boolean);
    if (!imgsMeta.length) return;
    const avatar = await getAvatar();
    const loaded = await Promise.all(imgsMeta.map(x => loadImg(x.signedUrl)));
    const total = loaded.length * vsState.secPerSlide + 2.5;
    const t0 = performance.now();
    vsState.previewPlaying = true;
    render();
    const step = now => {
      const canvas = $('vs-canvas');
      if (!vsState.previewPlaying || !canvas) return;
      const el = (now - t0) / 1000;
      if (el >= total) {
        vsState.previewPlaying = false;
        drawVideoFrame(canvas.getContext('2d'), canvas.width, canvas.height, loaded, avatar, prop, pack, total - 0.05);
        return render();
      }
      drawVideoFrame(canvas.getContext('2d'), canvas.width, canvas.height, loaded, avatar, prop, pack, el);
      previewRaf = requestAnimationFrame(step);
    };
    previewRaf = requestAnimationFrame(step);
  };

  window.vsRenderAndSaveToKho = async () => {
    if (!latestContext || !user || !client) return;
    const { prop, media, pack } = latestContext;
    const imgsMeta = vsState.selectedImageNames.map(n => media.images.find(x => x.name === n)).filter(Boolean);
    if (!imgsMeta.length) return alert('Chọn ít nhất 1 ảnh từ kho.');
    if (typeof MediaRecorder === 'undefined') return alert('Trình duyệt chưa hỗ trợ MediaRecorder.');

    vsState.rendering = true;
    vsState.progressPct = 3;
    vsState.statusText = 'Đang dựng Video HD từ ảnh Kho Hàng…';
    render();

    const preset = RATIOS[vsState.ratio] || RATIOS['9:16'];
    const off = document.createElement('canvas');
    off.width = preset.hdW;
    off.height = preset.hdH;
    const ctx = off.getContext('2d');

    try {
      const avatar = await getAvatar();
      const loaded = await Promise.all(imgsMeta.map(x => loadImg(x.signedUrl)));
      const total = loaded.length * vsState.secPerSlide + 2.5;
      const stream = off.captureStream(30);
      const candidates = [
        { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ];
      const chosen = candidates.find(c => MediaRecorder.isTypeSupported(c.mime)) || { mime: '', ext: 'webm' };
      const rec = new MediaRecorder(stream, { ...(chosen.mime ? { mimeType: chosen.mime } : {}), videoBitsPerSecond: 4_500_000 });
      const chunks = [];
      rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
      const done = new Promise(r => { rec.onstop = r; });
      rec.start(250);

      const t0 = performance.now();
      await new Promise(resolve => {
        const tick = now => {
          const el = (now - t0) / 1000;
          vsState.progressPct = Math.min(99, Math.round((el / total) * 100));
          if (el >= total) { drawVideoFrame(ctx, off.width, off.height, loaded, avatar, prop, pack, total - 0.02); return resolve(); }
          drawVideoFrame(ctx, off.width, off.height, loaded, avatar, prop, pack, el);
          const pc = $('vs-canvas');
          if (pc) pc.getContext('2d').drawImage(off, 0, 0, pc.width, pc.height);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      rec.stop();
      await done;
      const blob = new Blob(chunks, { type: chosen.mime || 'video/webm' });
      const code = (propertyCodeText(prop.propertyCode) || 'BDS').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fname = `VIDEO_${code}_${vsState.ratio.replace(':', 'x')}_${today()}.${chosen.ext}`;
      if (vsState.lastUrl) URL.revokeObjectURL(vsState.lastUrl);
      vsState.lastBlob = blob;
      vsState.lastUrl = URL.createObjectURL(blob);
      vsState.lastName = fname;

      // Upload directly into property's Kho Ảnh/Video folder on Supabase
      const storage = client.storage.from(mediaBucket);
      const { error } = await storage.upload(`${user.id}/${prop.id}/marketing/${fname}`, blob, {
        contentType: blob.type || 'video/webm',
        upsert: true,
      });
      if (error) throw error;
      pack.video.cloudFile = fname;
      await window.qldtHelpers.loadPropertyKhoMedia(prop.id, true);
      await save();
      vsState.progressPct = 100;
      vsState.statusText = `Đã dựng & lưu ${fname} trực tiếp vào Kho Ảnh/Video của mã ${code}.`;
    } catch (err) {
      vsState.statusText = 'Lỗi tạo/lưu video: ' + err.message;
      alert(vsState.statusText);
    } finally {
      vsState.rendering = false;
      render();
    }
  };

  window.vsDownloadLast = () => {
    if (vsState.lastBlob) downloadFile([vsState.lastBlob], vsState.lastBlob.type || 'video/webm', vsState.lastName);
  };
})();

