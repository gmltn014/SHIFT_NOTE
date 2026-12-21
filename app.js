/* ==========================================================================
   SHIFT Worship Portal v3.0.0 Core Script
   ========================================================================== */

// ⚙️ 설정 영역 (기존 값으로 교체하세요)
const SUPABASE_URL = 'https://kglqxpusinxqttunkyld.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtnbHF4cHVzaW54cXR0dW5reWxkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NDkzOTEsImV4cCI6MjEwNjMyNTM5MX0.BfGG15jXhFzOJGW0NonWDFgc2LBrK-zMCQYUuulrXSQ';
const MEMBER_PASSCODE = 'SHIFT2027'; // 하드 버전(멤버) 진입용 패스코드
const GAS_UPLOAD_URL = 'https://script.google.com/macros/s/AKfycbwGcd0ZCNVTPjS-9ugT7m7rd2zQOJa3tSu5ffbwWhHgUSIEG6FiIlwl5JgaHMgTmKzc/exec'; // 구글 드라이브 저장용 Apps Script 웹 앱 URL

const supabaseClient = (window.supabase && SUPABASE_URL.startsWith('http'))
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// 전역 상태
let isMemberMode = localStorage.getItem('shift_member_mode') === 'true';
let allSchedules = [];
let currentYearFilter = 'all';
let currentScheduleData = null;

// 초기화
document.addEventListener('DOMContentLoaded', () => {
  applyModeUI();
  loadPortalData();
});

/* --------------------------------------------------------------------------
   1. 이지 / 하드 모드 전환 및 테마
   -------------------------------------------------------------------------- */
function applyModeUI() {
  document.body.classList.toggle('mode-hard', isMemberMode);
  document.body.classList.toggle('mode-easy', !isMemberMode);

  const badge = document.getElementById('modeIndicator');
  const authBtn = document.getElementById('btnMemberAuth');
  if (badge) badge.innerText = isMemberMode ? 'HARD' : 'EASY';
  if (authBtn) authBtn.innerText = isMemberMode ? '🛡️ 로그아웃' : '🔑 멤버 로그인';
}

function openAuthModal() {
  if (isMemberMode) {
    if (confirm('멤버 모드(하드 버전)를 로그아웃할까요?')) {
      isMemberMode = false;
      localStorage.setItem('shift_member_mode', 'false');
      applyModeUI();
      switchTab('conti');
    }
    return;
  }
  document.getElementById('memberPinInput').value = '';
  document.getElementById('authModal').style.display = 'flex';
}

function closeAuthModal() {
  document.getElementById('authModal').style.display = 'none';
}

function handleMemberLogin(e) {
  e.preventDefault();
  const pin = document.getElementById('memberPinInput').value.trim();
  if (pin === MEMBER_PASSCODE) {
    isMemberMode = true;
    localStorage.setItem('shift_member_mode', 'true');
    closeAuthModal();
    applyModeUI();
    alert('SHIFT 멤버 모드로 전환되었습니다.');
  } else {
    alert('패스코드가 올바르지 않습니다.');
  }
}

function toggleTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
}

/* --------------------------------------------------------------------------
   2. 탭 전환
   -------------------------------------------------------------------------- */
function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-content').forEach(sec => {
    sec.classList.toggle('active', sec.id === `tab-${tabName}`);
  });
}

function switchNoticeSubTab(type) {
  const isMain = type === 'main';
  document.getElementById('noticeMainList').style.display = isMain ? 'flex' : 'none';
  document.getElementById('noticeUpdateList').style.display = isMain ? 'none' : 'flex';
  document.getElementById('btnSubNoticeMain').className = `btn btn-sm ${isMain ? 'btn-primary' : 'btn-secondary'}`;
  document.getElementById('btnSubNoticeUpdate').className = `btn btn-sm member-only ${!isMain ? 'btn-primary' : 'btn-secondary'}`;
}

/* --------------------------------------------------------------------------
   3. Supabase 데이터 로드 (schedules)
   -------------------------------------------------------------------------- */
async function loadPortalData() {
  if (!supabaseClient) {
    document.getElementById('viewWorshipTitle').innerText = 'Supabase 설정이 필요합니다.';
    document.getElementById('archiveList').innerHTML = '<div class="empty-state">app.js 상단에 SUPABASE_URL과 KEY를 입력해 주세요.</div>';
    return;
  }

  try {
    const { data, error } = await supabaseClient
      .from('schedules')
      .select('*')
      .order('date', { ascending: false });

    if (error) throw error;
    allSchedules = data || [];

    if (allSchedules.length > 0) {
      renderCurrentConti(allSchedules[0]);
    }
    buildFilterOptions();
    renderArchive();
    buildMembersRoleGrid();
  } catch (err) {
    console.error('데이터 로드 오류:', err);
  }
}

/* --------------------------------------------------------------------------
   4. 이번 주 콘티 통합 카드 렌더링
   -------------------------------------------------------------------------- */
function renderCurrentConti(item) {
  currentScheduleData = item;
  document.getElementById('viewWorshipDate').innerText = item.date || '-';
  document.getElementById('viewWorshipTitle').innerText = item.worship_title || `${item.date} 주일예배`;

  const songListEl = document.getElementById('viewSongList');
  if (!item.song_list) {
    songListEl.innerText = '등록된 곡이 없습니다.';
  } else {
    songListEl.innerHTML = item.song_list
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .map(line => `<div>${line}</div>`)
      .join('');
  }

  document.getElementById('viewClosingSong').innerText = item.closing_song || '해당 없음';

  setLinkBtn('btnYoutube', normalizeYoutubeUrl(item.youtube_url));
  setLinkBtn('btnSheet', item.sheet_url);
  setLinkBtn('btnMonitoring', item.monitoring_url);

  // 라인업 컴팩트 칩
  const roles = [
    ['인도', item.leader],
    ['보컬', item.vocal],
    ['건반1', item.keyboard1],
    ['건반2', item.keyboard2],
    ['드럼', item.drum],
    ['기타', item.guitar],
    ['베이스', item.bass],
    ['음향', item.sound],
    ['방송', item.broadcast],
    ['자막', item.prompter || item.Prompter],
    ['영상', item.video || item.Video]
  ];

  const chipsHtml = roles
    .filter(([, name]) => name && !['X', 'x', '-'].includes(name.trim()))
    .map(([role, name]) => `<span class="lineup-chip"><strong>${role}</strong>${name.trim()}</span>`)
    .join('');

  document.getElementById('viewLineupCompact').innerHTML = chipsHtml || '<span class="muted">라인업 미정</span>';
}

function setLinkBtn(id, url) {
  const el = document.getElementById(id);
  if (!el) return;
  if (url && url.trim()) {
    el.href = url.trim();
    el.classList.remove('disabled');
  } else {
    el.href = '#';
    el.classList.add('disabled');
  }
}

/* --------------------------------------------------------------------------
   5. 스마트 유튜브 링크 변환 (재생목록은 유지, 개별 링크는 자동 병합)
   -------------------------------------------------------------------------- */
function normalizeYoutubeUrl(rawText) {
  if (!rawText) return '';
  const text = rawText.trim();
  if (/playlist\?list=|&list=/.test(text) && !text.includes('\n')) {
    return text;
  }
  const ytRegex = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/))([\w-]{11})/gi;
  const ids = [];
  let match;
  while ((match = ytRegex.exec(text)) !== null) {
    if (!ids.includes(match[1])) ids.push(match[1]);
  }
  if (ids.length === 1) return `https://youtu.be/${ids[0]}`;
  if (ids.length > 1) return `https://www.youtube.com/watch_videos?video_ids=${ids.join(',')}`;
  return text;
}

/* --------------------------------------------------------------------------
   6. 아카이브 필터 & 검색
   -------------------------------------------------------------------------- */
function buildFilterOptions() {
  const years = [...new Set(allSchedules.map(i => (i.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const yearContainer = document.getElementById('yearChipContainer');
  yearContainer.innerHTML =
    `<button type="button" class="chip active" onclick="setYearFilter('all', this)">전체</button>` +
    years.map(y => `<button type="button" class="chip" onclick="setYearFilter('${y}', this)">${y}</button>`).join('');

  const leaders = [...new Set(allSchedules.map(i => (i.leader || '').trim()).filter(v => v && v !== '-'))].sort();
  const leaderSelect = document.getElementById('leaderFilterSelect');
  leaderSelect.innerHTML =
    `<option value="all">전체 인도자</option>` +
    leaders.map(l => `<option value="${l}">${l}</option>`).join('');
}

function setYearFilter(year, btn) {
  currentYearFilter = year;
  document.querySelectorAll('#yearChipContainer .chip').forEach(c => c.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderArchive();
}

function renderArchive() {
  const container = document.getElementById('archiveList');
  const keyword = (document.getElementById('archiveSearchInput')?.value || '').trim().toLowerCase();
  const leaderFilter = document.getElementById('leaderFilterSelect')?.value || 'all';

  const filtered = allSchedules.filter(item => {
    const matchYear = currentYearFilter === 'all' || (item.date || '').startsWith(currentYearFilter);
    const matchLeader = leaderFilter === 'all' || (item.leader || '').trim() === leaderFilter;
    const blob = [item.date, item.worship_title, item.song_list, item.closing_song, item.leader, item.vocal, item.drum, item.keyboard1, item.guitar, item.bass]
      .join(' ')
      .toLowerCase();
    const matchKeyword = !keyword || blob.includes(keyword);
    return matchYear && matchLeader && matchKeyword;
  });

  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty-state">조건에 맞는 예배 기록이 없습니다.</div>';
    return;
  }

  container.innerHTML = filtered.map((item, idx) => `
    <div class="archive-item">
      <div class="archive-item-head" onclick="toggleArchiveItem(${idx})">
        <div>
          <span class="date-badge">${item.date || ''}</span>
          <strong style="margin-left: 6px; font-size: 0.95rem;">${item.worship_title || '주일예배'}</strong>
          <div class="muted" style="font-size: 0.78rem;">인도: ${item.leader || '-'}</div>
        </div>
        <span>▼</span>
      </div>
      <div class="archive-item-body" id="archive-body-${idx}">
        <div style="white-space: pre-wrap; margin-bottom: 8px;">${item.song_list || '등록된 곡이 없습니다.'}</div>
        ${item.closing_song ? `<div style="margin-bottom: 8px;"><strong>결단찬양:</strong> ${item.closing_song}</div>` : ''}
        <div class="link-bar" style="margin-bottom: 0;">
          ${item.youtube_url ? `<a href="${normalizeYoutubeUrl(item.youtube_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary">🎧 음원</a>` : ''}
          ${item.sheet_url ? `<a href="${item.sheet_url}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-secondary member-only">📑 합본 PDF</a>` : ''}
        </div>
      </div>
    </div>
  `).join('');
}

function toggleArchiveItem(idx) {
  const el = document.getElementById(`archive-body-${idx}`);
  if (el) el.style.display = el.style.display === 'block' ? 'none' : 'block';
}

/* --------------------------------------------------------------------------
   7. SHIFT 명단 (역할별 자동 집계, 프로필/롤링페이퍼 없음)
   -------------------------------------------------------------------------- */
function buildMembersRoleGrid() {
  const roleMap = {
    인도자: new Set(),
    보컬: new Set(),
    건반: new Set(),
    드럼: new Set(),
    기타: new Set(),
    베이스: new Set(),
    엔지니어·방송: new Set()
  };

  allSchedules.forEach(item => {
    const add = (role, val) => {
      if (!val) return;
      val.split(/[,\s/]+/).map(v => v.trim()).filter(v => v && !['X', 'x', '-'].includes(v)).forEach(name => roleMap[role].add(name));
    };
    add('인도자', item.leader);
    add('보컬', item.vocal);
    add('건반', item.keyboard1);
    add('건반', item.keyboard2);
    add('드럼', item.drum);
    add('기타', item.guitar);
    add('베이스', item.bass);
    add('엔지니어·방송', item.sound);
    add('엔지니어·방송', item.broadcast);
  });

  document.getElementById('membersRoleGrid').innerHTML = Object.entries(roleMap)
    .map(([role, set]) => `
      <div class="role-card">
        <h4>${role}</h4>
        <div>${set.size > 0 ? [...set].sort().join(', ') : '-'}</div>
      </div>
    `)
    .join('');
}

/* --------------------------------------------------------------------------
   8. 라인업 카톡 복사 & 익명의견함
   -------------------------------------------------------------------------- */
function copyLineupText() {
  if (!currentScheduleData) return;
  const d = currentScheduleData;
  const text = `${d.date} 라인업입니다.\n\n인도: ${d.leader || '-'}\n보컬: ${d.vocal || '-'}\n건반: ${d.keyboard1 || '-'} / ${d.keyboard2 || '-'}\n드럼: ${d.drum || '-'}\n기타: ${d.guitar || '-'}\n베이스: ${d.bass || '-'}\n음향: ${d.sound || '-'} / 방송: ${d.broadcast || '-'}`;
  navigator.clipboard?.writeText(text).then(() => alert('라인업이 복사되었습니다.'));
}

function submitFeedback(e) {
  e.preventDefault();
  alert('익명의견이 접수되었습니다. (Supabase 테이블 연결 전 기본 동작)');
  document.getElementById('feedbackInput').value = '';
}

/* --------------------------------------------------------------------------
   9. 콘티 PDF + 결단찬양 이미지 병합 & 구글 드라이브 업로드 준비
   -------------------------------------------------------------------------- */
function openUploadModal() {
  document.getElementById('uploadDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('uploadModal').style.display = 'flex';
}

function closeUploadModal() {
  document.getElementById('uploadModal').style.display = 'none';
}

async function handleContiMergeUpload(e) {
  e.preventDefault();
  const date = document.getElementById('uploadDate').value;
  const pdfFile = document.getElementById('uploadContiPdf').files[0];
  const imgFile = document.getElementById('uploadClosingImg').files[0];
  const btn = document.getElementById('btnUploadSubmit');

  if (!pdfFile && !imgFile) {
    alert('콘티 PDF 또는 결단찬양 이미지를 하나 이상 선택해 주세요.');
    return;
  }

  btn.disabled = true;
  btn.innerText = 'PDF 병합 중...';

  try {
    const mergedPdf = await PDFLib.PDFDocument.create();

    if (pdfFile) {
      const pdfBytes = await pdfFile.arrayBuffer();
      const srcPdf = await PDFLib.PDFDocument.load(pdfBytes);
      const copiedPages = await mergedPdf.copyPages(srcPdf, srcPdf.getPageIndices());
      copiedPages.forEach(page => mergedPdf.addPage(page));
    }

    if (imgFile) {
      const imgBytes = await imgFile.arrayBuffer();
      const embeddedImg = imgFile.type === 'image/png'
        ? await mergedPdf.embedPng(imgBytes)
        : await mergedPdf.embedJpg(imgBytes);
      const page = mergedPdf.addPage([embeddedImg.width, embeddedImg.height]);
      page.drawImage(embeddedImg, { x: 0, y: 0, width: embeddedImg.width, height: embeddedImg.height });
    }

    const mergedBytes = await mergedPdf.save();
    const fileName = `${date}_SHIFT_콘티합본.pdf`;

    if (!GAS_UPLOAD_URL) {
      // GAS 연결 전에는 병합된 PDF를 로컬 다운로드로 즉시 테스트 가능
      const blob = new Blob([mergedBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      alert(`${fileName} 병합 테스트 완료! (구글 드라이브 자동 저장은 GAS_UPLOAD_URL 연결 후 동작)`);
    } else {
      // 다음 단계에서 작성할 Google Apps Script로 전송
      const base64 = btoa(String.fromCharCode(...new Uint8Array(mergedBytes)));
      const res = await fetch(GAS_UPLOAD_URL, {
        method: 'POST',
        body: JSON.stringify({ fileName, mimeType: 'application/pdf', base64 })
      });
      const result = await res.json();
      alert(`구글 드라이브 저장 완료: ${result.url || ''}`);
    }

    closeUploadModal();
  } catch (err) {
    console.error('PDF 병합 오류:', err);
    alert('파일 병합 중 오류가 발생했습니다: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.innerText = '병합 및 저장';
  }
}
