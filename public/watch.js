'use strict';

(() => {
  const $ = selector => document.querySelector(selector);
  const video = $('video');
  const original = $('#original');
  const retry = $('#retry');
  const toggle = $('#captions');
  const next = $('#next');
  const id = location.hash.slice(1);
  const endpoint = './session/' + id + '.json';
  let session, track, failed = false, playingOriginal = false;

  function status(message, hint = '') {
    $('#status').textContent = message;
    $('#hint').textContent = hint;
  }

  function controls() {
    $('footer').hidden = [original, retry, toggle, next].every(el => el.hidden);
  }

  function fail(message, hint) {
    failed = true;
    $('.loading').hidden = true;
    video.hidden = true;
    toggle.hidden = true;
    retry.hidden = false;
    original.hidden = !session || playingOriginal;
    status(message, hint || (original.hidden
      ? 'Quay lại Stremio và chọn lại nguồn nếu liên kết đã hết hạn.'
      : 'Bạn có thể thử lại hoặc chọn bản gốc. Bản gốc có thể có quảng cáo.'));
    controls();
  }

  function localURL(raw) {
    const url = new URL(raw, location.href);
    if (url.origin !== location.origin || url.username || url.password ||
        !url.pathname.startsWith(new URL('./', location.href).pathname)) throw Error('URL');
    return url.href;
  }

  async function request(path, options, format = 'json') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(path, {
        ...options, cache: 'no-store', credentials: 'omit', redirect: 'error',
        referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (!response.ok) throw Error('HTTP');
      return await response[format]();
    } finally {
      clearTimeout(timer);
    }
  }

  // Native VTTCue works inline and in the iOS video controls. Keep plain text only.
  async function subtitles(raw) {
    if (!raw || !window.VTTCue) return;
    const srt = await request(localURL(raw), {}, 'text');
    if (srt.length > 1900000) return;
    const timing = /^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s+-->\s+(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/;
    const seconds = (h, m, s, ms) => 3600 * h + 60 * m + Number(s) + ms / 1000;
    const cues = [];
    for (const block of srt.replace(/\r/g, '').split(/\n[ \t]*\n/)) {
      const lines = block.trim().split('\n');
      const at = lines.findIndex(line => timing.test(line));
      if (at < 0) continue;
      const times = lines[at].match(timing);
      const start = seconds(...times.slice(1, 5));
      const end = seconds(...times.slice(5));
      const text = lines.slice(at + 1).join('\n').replace(/<[^>]*>/g, '').trim();
      if (text && end > start) cues.push(new VTTCue(start, end, text));
      if (cues.length >= 12000) break;
    }
    if (!cues.length) return;
    track = video.addTextTrack('subtitles', 'Tiếng Việt', 'vi');
    track.mode = 'hidden';
    for (const cue of cues) track.addCue(cue);
    track.mode = 'disabled';
    if (!failed) {
      toggle.hidden = false;
      controls();
    }
  }

  function ready(url, message) {
    failed = false;
    $('.loading').hidden = true;
    retry.hidden = original.hidden = true;
    toggle.hidden = !track;
    video.hidden = false;
    video.src = url;
    status(message, 'Chạm nút phát trên video để xem. Dùng nút toàn màn hình để xem ngang.');
    controls();
  }

  retry.onclick = () => location.reload();
  original.onclick = () => {
    if (!session) return;
    playingOriginal = true;
    ready(session.url, 'Bản gốc · Chưa lọc quảng cáo');
    // Keep the user gesture for iOS. Native controls remain available if play is denied.
    video.play().catch(() => {});
  };
  toggle.onclick = () => {
    if (!track) return;
    track.mode = track.mode === 'showing' ? 'disabled' : 'showing';
    toggle.setAttribute('aria-pressed', String(track.mode === 'showing'));
  };
  video.textTracks?.addEventListener('change', () => {
    if (track) toggle.setAttribute('aria-pressed', String(track.mode === 'showing'));
  });
  video.addEventListener('error', () => {
    if (!video.hasAttribute('src')) return;
    fail('Safari chưa phát được nguồn này.');
  });
  video.addEventListener('playing', () => { $('#hint').textContent = ''; });
  window.addEventListener('hashchange', () => location.reload());

  async function open() {
    if (!/^[a-f0-9-]{36}$/.test(id)) {
      fail('Liên kết xem phim không hợp lệ.', 'Hãy mở lại Goose Film từ Stremio.');
      return;
    }
    const info = await request(endpoint);
    const source = new URL(info.url);
    if (source.protocol !== 'https:' || source.username || source.password ||
        !source.pathname.endsWith('.m3u8')) throw Error('Source');
    session = info;
    $('#name').textContent = info.name || 'Goose Film';
    $('#title').textContent = info.title || '';
    if (info.next) {
      try {
        next.href = localURL(info.next);
        next.hidden = false;
        controls();
      } catch { /* Ignore invalid optional navigation. */ }
    }
    subtitles(info.subtitle).catch(() => {});
    status('Đang kiểm tra quảng cáo…', 'Thiết bị đang đọc danh sách phát của bộ phim.');
    const result = await window.GooseFilter.prepare(source.href);
    if (!result?.text || !(result.removed || result.restored)) {
      fail('Không tìm thấy đoạn chèn có thể lọc an toàn.');
      return;
    }
    status('Đang chuẩn bị bản đã lọc…');
    const output = await request(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goose-Player': '1' },
      body: JSON.stringify({ text: result.text })
    });
    const playlist = localURL(output.url);
    if (!new URL(playlist).pathname.endsWith('.m3u8')) throw Error('Playlist');
    const stats = [];
    if (result.removed) stats.push('Đã bỏ ' + result.removed + ' cụm quảng cáo');
    if (result.restored) stats.push('Đã khôi phục ' + result.restored + ' đoạn phim');
    ready(playlist, stats.join(' · '));
  }

  open().catch(() => fail(session ? 'Không thể chuẩn bị bản đã lọc.' : 'Không mở được phiên xem phim.'));
})();
