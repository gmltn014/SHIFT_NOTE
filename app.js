/* ==========================================================================
   SHIFT Worship Portal v3.0.0 Core Script
   ========================================================================== */

// ⚙️ 설정 영역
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
let allMembers = [];
let currentArchiveSubTab = 'conti'; // 'conti' | 'lineup'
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
   2. 탭 / 서브탭 전환
   -------------------------------------------------------------------------- */
function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-content').forEach(sec => {
    sec.classList.toggle('active', sec.id === `tab-${tabName}`);
  });
}

function switchArchiveSubTab(type) {
  currentArchiveSubTab = type;
  const isConti = type === 'conti';
  document.getElementById('btnSubArchiveConti').className = `btn btn-sm ${isConti ? 'btn-primary' : 'btn-secondary'}`;
  document.getElementById('btnSubArchiveLineup').className = `btn btn-sm ${!isConti ? 'btn-primary' : 'btn-secondary'}`;
  renderArchive();
}

function switchNoticeSubTab(type) {
  const isMain = type === 'main';
  document.getElementById('noticeMainList').style.display = isMain ? 'flex' : 'none';
  document.getElementById('noticeUpdateList').style.display = isMain ? 'none' : 'flex';
  document.getElementById('btnSubNoticeMain').className = `btn btn-sm ${isMain ? 'btn-primary' : 'btn-secondary'}`;
  document.getElementById('btnSubNoticeUpdate').className = `btn btn-sm member-only ${!isMain ? 'btn-primary' : 'btn-secondary'}`;
}

/* --------------------------------------------------------------------------
   3. Supabase 데이터 로드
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
    await loadMembers();
  } catch (err) {
    console.error('데이터 로드 오류:', err);
  }
}

/* --------------------------------------------------------------------------
   4. 이번 주 콘티 + 표 형식 라인업 (3개 그룹, 메인/세션 건반)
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

  const val = v => (v && !['X', 'x'].includes(v.trim())) ? v.trim() : '-';

  const groups = [
    {
      label: '인도 · 보컬',
      rows: [
        ['인도', val(item.leader)],
        ['보컬', val(item.vocal)]
      ]
    },
    {
      label: '세션',
      rows: [
        ['메인 건반', val(item.keyboard1)],
        ['세션 건반', val(item.keyboard2)],
        ['드럼', val(item.drum)],
        ['기타', val(item.guitar)],
        ['베이스', val(item.bass)]
      ]
    },
    {
      label: '방송 · 미디어',
      rows: [
        ['자막', val(item.prompter || item.Prompter)],
        ['음향', val(item.sound)],
        ['송출', val(item.broadcast)],
        ['편집', val(item.video || item.Video || item.edit)]
      ]
    }
  ];

  const tbodyHtml = groups.map(group =>
    group.rows.map(([part, name], idx) => `
      <tr>
        ${idx === 0 ? `<td class="group-cell" rowspan="${group.rows.length}">${group.label}</td>` : ''}
        <td class="part-cell">${part}</td>
        <td class="name-cell">${name}</td>
      </tr>
    `).join('')
  ).join('');

  document.getElementById('viewLineupTableBody').innerHTML = tbodyHtml;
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
   5. 스마트 유튜브 링크 변환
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
   6. 아카이브 (월별 그룹핑, 찬양 검색/섬김이 내역, 특별찬양 날짜순 통합)
   -------------------------------------------------------------------------- */
function buildFilterOptions() {
  // 월별 드롭다운 생성 (최신순)
  const months = [...new Set(allSchedules.map(i => (i.date || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
  const monthSelect = document.getElementById('monthFilterSelect');
  monthSelect.innerHTML =
    `<option value="all">전체 월 보기</option>` +
    months.map(m => {
      const [y, mm] = m.split('-');
      return `<option value="${m}">${y}년 ${Number(mm)}월</option>`;
    }).join('');

  // 인도자 드롭다운
  const leaders = [...new Set(allSchedules.map(i => (i.leader || '').trim()).filter(v => v && v !== '-'))].sort();
  const leaderSelect = document.getElementById('leaderFilterSelect');
  leaderSelect.innerHTML =
    `<option value="all">전체 인도자</option>` +
    leaders.map(l => `<option value="${l}">${l}</option>`).join('');
}

function isSpecialService(item) {
  const title = (item.worship_title || '').toLowerCase();
  return /수련회|심야|특새|특별|부흥회|집회|성탄|부활|송구/.test(title) || item.is_special === true;
}

function renderArchive() {
  const container = document.getElementById('archiveList');
  const keyword = (document.getElementById('archiveSearchInput')?.value || '').trim().toLowerCase();
  const monthFilter = document.getElementById('monthFilterSelect')?.value || 'all';
  const leaderFilter = document.getElementById('leaderFilterSelect')?.value || 'all';

  const filtered = allSchedules
    .filter(item => {
      const ym = (item.date || '').slice(0, 7);
      const matchMonth = monthFilter === 'all' || ym === monthFilter;
      const matchLeader = leaderFilter === 'all' || (item.leader || '').trim() === leaderFilter;
      const blob = [
        item.date, item.worship_title, item.song_list, item.closing_song,
        item.leader, item.vocal, item.keyboard1, item.keyboard2,
        item.drum, item.guitar, item.bass, item.prompter, item.Prompter,
        item.sound, item.broadcast, item.video, item.Video, item.edit
      ].join(' ').toLowerCase();
      const matchKeyword = !keyword || blob.includes(keyword);
      return matchMonth && matchLeader && matchKeyword;
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || '')); // 날짜 내림차순 (특별찬양 포함 통합)

  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty-state">조건에 맞는 예배 기록이 없습니다.</div>';
    return;
  }

  // 월별 그룹핑
  const grouped = {};
  filtered.forEach(item => {
    const ym = (item.date || '').slice(0, 7) || '기타';
    if (!grouped[ym]) grouped[ym] = [];
    grouped[ym].push(item);
  });

  let idxCounter = 0;
  const html = Object.entries(grouped).map(([ym, items]) => {
    const headerLabel = /^\d{4}-\d{2}$/.test(ym)
      ? `${ym.split('-')[0]}년 ${Number(ym.split('-')[1])}월`
      : ym;

    const itemsHtml = items.map(item => {
      const idx = idxCounter++;
      const specialBadge = isSpecialService(item) ? `<span class="badge-special">특별</span>` : '';

      if (currentArchiveSubTab === 'conti') {
        return `
          <div class="archive-item">
            <div class="archive-item-head" onclick="toggleArchiveItem(${idx})">
              <div>
                <span class="date-badge">${item.date || ''}</span>
                <strong style="margin-left: 6px; font-size: 0.94rem;">${item.worship_title || '주일예배'}</strong>
                ${specialBadge}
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
        `;
      } else {
        // 섬김이 내역 (라인업) 보기
        const v = val => (val && !['X', 'x'].includes(val.trim())) ? val.trim() : '-';
        return `
          <div class="archive-item">
            <div class="archive-item-head" onclick="toggleArchiveItem(${idx})">
              <div>
                <span class="date-badge">${item.date || ''}</span>
                <strong style="margin-left: 6px; font-size: 0.94rem;">${item.worship_title || '주일예배'}</strong>
                ${specialBadge}
                <div class="muted" style="font-size: 0.78rem;">인도: ${v(item.leader)} · 메인건반: ${v(item.keyboard1)} · 드럼: ${v(item.drum)}</div>
              </div>
              <span>▼</span>
            </div>
            <div class="archive-item-body" id="archive-body-${idx}">
              <table class="lineup-table">
                <tbody>
                  <tr>
                    <td class="group-cell" rowspan="2">인도·보컬</td>
                    <td class="part-cell">인도</td>
                    <td class="name-cell">${v(item.leader)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">보컬</td>
                    <td class="name-cell">${v(item.vocal)}</td>
                  </tr>
                  <tr>
                    <td class="group-cell" rowspan="5">세션</td>
                    <td class="part-cell">메인 건반</td>
                    <td class="name-cell">${v(item.keyboard1)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">세션 건반</td>
                    <td class="name-cell">${v(item.keyboard2)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">드럼</td>
                    <td class="name-cell">${v(item.drum)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">기타</td>
                    <td class="name-cell">${v(item.guitar)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">베이스</td>
                    <td class="name-cell">${v(item.bass)}</td>
                  </tr>
                  <tr>
                    <td class="group-cell" rowspan="4">방송·미디어</td>
                    <td class="part-cell">자막</td>
                    <td class="name-cell">${v(item.prompter || item.Prompter)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">음향</td>
                    <td class="name-cell">${v(item.sound)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">송출</td>
                    <td class="name-cell">${v(item.broadcast)}</td>
                  </tr>
                  <tr>
                    <td class="part-cell">편집</td>
                    <td class="name-cell">${v(item.video || item.Video || item.edit)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    }).join('');

    return `
      <div class="archive-month-group">
        <div class="archive-month-header">${headerLabel}</div>
        ${itemsHtml}
      </div>
    `;
  }).join('');

  container.innerHTML = html;
}

function toggleArchiveItem(idx) {
  const el = document.getElementById(`archive-body-${idx}`);
  if (el) el.style.display = el.style.display === 'block' ? 'none' : 'block';
}

/* --------------------------------------------------------------------------
   7. SHIFT 명단 (한 명씩 카드 + 좌측 팀 컬러 바: 객원 노랑, 관리자 검정)
   -------------------------------------------------------------------------- */
function getTeamClass(partText = '', roleText = '') {
  const combined = `${partText} ${roleText}`.toLowerCase();
  if (/관리자|admin|총무|회장|임원/.test(combined)) return 'team-admin';
  if (/객원|guest|지원/.test(combined)) return 'team-guest';
  if (/인도|보컬|싱어|vocal|leader/.test(combined)) return 'team-worship';
  if (/건반|드럼|기타|베이스|세션|session|piano|drum|guitar|bass/.test(combined)) return 'team-session';
  if (/자막|음향|송출|편집|방송|미디어|sound|video|media|prompter/.test(combined)) return 'team-media';
  return 'team-session';
}

async function loadMembers() {
  const grid = document.getElementById('membersCardGrid');
  if (!grid) return;

  // 1순위: Supabase 'members' 테이블 조회
  try {
    const { data, error } = await supabaseClient.from('members').select('*').order('name', { ascending: true });
    if (!error && data && data.length > 0) {
      allMembers = data;
      grid.innerHTML = allMembers.map(m => {
        const part = m.part || m.position || m.role || '멤버';
        const teamClass = getTeamClass(part, m.team || m.group || m.role || '');
        return `
          <div class="member-item-card ${teamClass}">
            <div class="member-name">${m.name || '-'}</div>
            <div class="member-part">${part}</div>
          </div>
        `;
      }).join('');
      return;
    }
  } catch (e) {
    // members 테이블이 없는 경우 schedules 기반 자동 생성으로 넘어감
  }

  // 2순위(대체): schedules 라인업에서 한 명씩 개별 카드 자동 추출
  const memberMap = new Map();
  const collect = (raw, partLabel) => {
    if (!raw) return;
    raw.split(/[,\s/]+/).map(v => v.trim()).filter(v => v && !['X', 'x', '-'].includes(v)).forEach(name => {
      if (!memberMap.has(name)) {
        memberMap.set(name, new Set());
      }
      memberMap.get(name).add(partLabel);
    });
  };

  allSchedules.forEach(item => {
    collect(item.leader, '인도');
    collect(item.vocal, '보컬');
    collect(item.keyboard1, '메인 건반');
    collect(item.keyboard2, '세션 건반');
    collect(item.drum, '드럼');
    collect(item.guitar, '기타');
    collect(item.bass, '베이스');
    collect(item.prompter || item.Prompter, '자막');
    collect(item.sound, '음향');
    collect(item.broadcast, '송출');
    collect(item.video || item.Video || item.edit, '편집');
  });

  if (memberMap.size === 0) {
    grid.innerHTML = '<div class="empty-state">등록된 명단이 없습니다.</div>';
    return;
  }

  grid.innerHTML = [...memberMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'ko'))
    .map(([name, partSet]) => {
      const parts = [...partSet].join(', ');
      const teamClass = getTeamClass(parts, name);
      return `
        <div class="member-item-card ${teamClass}">
          <div class="member-name">${name}</div>
          <div class="member-part">${parts}</div>
        </div>
      `;
    }).join('');
}

/* --------------------------------------------------------------------------
   8. 라인업 카톡 복사 & 익명의견함
   -------------------------------------------------------------------------- */
function copyLineupText() {
  if (!currentScheduleData) return;
  const d = currentScheduleData;
  const v = val => (val && !['X', 'x'].includes(val.trim())) ? val.trim() : '-';
  const text =
`${d.date} 라인업입니다.

[인도·보컬]
인도: ${v(d.leader)}
보컬: ${v(d.vocal)}

[세션]
메인 건반: ${v(d.keyboard1)}
세션 건반: ${v(d.keyboard2)}
드럼: ${v(d.drum)}
기타: ${v(d.guitar)}
베이스: ${v(d.bass)}

[방송·미디어]
자막: ${v(d.prompter || d.Prompter)}
음향: ${v(d.sound)}
송출: ${v(d.broadcast)}
편집: ${v(d.video || d.Video || d.edit)}`;

  navigator.clipboard?.writeText(text).then(() => alert('라인업이 복사되었습니다.'));
}

function submitFeedback(e) {
  e.preventDefault();
  alert('익명의견이 접수되었습니다. (Supabase 테이블 연결 전 기본 동작)');
  document.getElementById('feedbackInput').value = '';
}

/* --------------------------------------------------------------------------
   9. 콘티 PDF + 결단찬양 이미지 병합 & 구글 드라이브 업로드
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
      const blob = new Blob([mergedBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      alert(`${fileName} 병합 테스트 완료! (GAS_UPLOAD_URL 연결 후 드라이브에 자동 저장됩니다)`);
    } else {
      const base64 = btoa(String.fromCharCode(...new Uint8Array(mergedBytes)));
      const res = await fetch(GAS_UPLOAD_URL, {
        method: 'POST',
        body: JSON.stringify({ uploadType: 'conti_merged', fileName, mimeType: 'application/pdf', base64 })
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
