'use strict';

const element = id => document.getElementById(id);
const root = location.origin + location.pathname.replace(/\/configure\/?$/, '');
const chosen = new Set((new URLSearchParams(location.search).get('selected') || 'movie,series').split(','));
const copy = element('copy');
const openApp = element('open');
const statusLine = element('status');
const selectAll = element('all');
const fallback = element('manual');
let link = '';
let extended = false;

function option(target, value, text) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.value = value;
  input.checked = chosen.has(value);
  const label = document.createElement('label');
  label.append(input, text);
  element(target).append(label);
}

function update() {
  const checked = Array.from(document.querySelectorAll('#catalogs :checked'), item => item.value);
  link = checked.length ? root + '/config/' + checked.join(',') + '/manifest.json' : '';
  const total = checked.length + Number(extended && checked.includes('series'));
  element('summary').textContent = total ? 'Đã chọn ' + total + ' hàng phim.' : 'Chọn ít nhất một danh mục để tiếp tục.';
  selectAll.textContent = document.querySelector('#genres input:not(:checked)') ? 'Chọn tất cả' : 'Bỏ chọn tất cả';
  copy.disabled = !link;
  openApp.setAttribute('aria-disabled', String(!link));
  if (link) openApp.href = link.replace(/^https?:/, 'stremio:');
  else openApp.removeAttribute('href');
  statusLine.textContent = '';
  fallback.hidden = true;
  fallback.value = '';
}

selectAll.onclick = () => {
  const add = !!document.querySelector('#genres input:not(:checked)');
  for (const input of document.querySelectorAll('#genres input')) input.checked = add;
  update();
};
element('catalogs').addEventListener('change', update);
copy.onclick = async () => {
  if (!link) return;
  const value = link;
  try {
    await navigator.clipboard.writeText(value);
    if (link === value) {
      statusLine.textContent = 'Đã sao chép liên kết.';
      fallback.hidden = true;
    }
  } catch {
    if (link !== value) return;
    statusLine.textContent = 'Chọn và sao chép liên kết bên dưới.';
    fallback.value = link;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
  }
};

async function load() {
  const response = await fetch(root + '/options.json', {cache:'no-store'});
  if (!response.ok) throw Error('options');
  const options = await response.json();
  const genres = Object.entries(options.genres);
  extended = !!options.extended;
  element('mode').textContent = ({vps:'VPS',mac:'Mac',local:'Cục bộ'})[options.mode] || '';
  element('iphone').hidden = options.mode !== 'vps';
  element('local').hidden = options.mode === 'vps';
  element('extra').hidden = !extended;
  option('main', 'movie', 'Phim lẻ');
  option('main', 'series', 'Phim bộ');
  for (const [key, label] of genres) {
    if (/^[a-z0-9-]+$/.test(key) && typeof label === 'string') option('genres', key, label);
  }
  selectAll.disabled = !element('genres').childElementCount;
  update();
}
load().catch(() => {
  element('error').textContent = 'Không tải được danh mục. Hãy kiểm tra kết nối rồi tải lại trang.';
  element('summary').textContent = 'Chưa có danh mục.';
});
