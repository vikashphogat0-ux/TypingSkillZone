(() => {
  'use strict';

  const $ = (selector, parent = document) => parent.querySelector(selector);
  const token = (() => {
    try { return localStorage.getItem('tsz_auth_token'); } catch { return null; }
  })();

  if (!token) {
    location.replace('/login?redirect=' + encodeURIComponent(location.pathname + location.search));
    return;
  }

  let notice = $('#dashboard-data-notice');
  const showNotice = (message, kind = 'info') => {
    if (!notice) return;
    notice.hidden = false;
    notice.dataset.kind = kind;
    notice.textContent = message;
  };

  const apiGet = async (url) => {
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { const error = new Error(result.error || 'Unable to load ' + url); error.status = response.status; throw error; }
    return result;
  };

  const clearSession = () => {
    ['tsz_authenticated', 'tsz_auth_token', 'tsz_user_name', 'tsz_user_email'].forEach(key => {
      try { localStorage.removeItem(key); } catch {}
    });
  };

  const setText = (selector, value) => {
    const element = $(selector);
    if (element) element.textContent = value == null ? '' : String(value);
  };

  const escape = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const dateLabel = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const relativeTime = value => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return days + ' days ago';
  };
  const formatTime = seconds => {
    const minutes = Math.max(0, Math.round(number(seconds) / 60));
    const hours = Math.floor(minutes / 60);
    return hours ? hours + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
  };

  async function apiGetAllResults(){
  const results=[];
  let cursor=null;
  for(let page=0;page<1000;page++){
    const url=new URL('/api/results',location.origin);
    url.searchParams.set('limit','250');
    if(cursor)url.searchParams.set('cursor',cursor);
    const data=await apiGet(url.pathname+url.search);
    results.push(...(data.results||[]));
    if(!data.hasMore)return results;
    if(!data.nextCursor||data.nextCursor===cursor)throw new Error('Result history pagination returned an invalid cursor.');
    cursor=data.nextCursor;
  }
  throw new Error('Result history is too large to load safely.');
}

  async function loadDashboard() {
    try {
      showNotice('Loading your account and practice history…');
      const profileResponse = await apiGet('/api/user/profile');
      const user = profileResponse.user || {};
      const privilegedRoles = new Set([
        'ADMIN', 'SUPER_ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER',
        'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER'
      ]);
      if (privilegedRoles.has(String(user.role || '').toUpperCase())) {
        location.replace('/admin');
        return;
      }

      // Verify the account role before requesting student-only data.
      // Student data remains useful when the public examination catalogue is unavailable.
      const [profileState, resultState, examState] = await Promise.allSettled([
        apiGet('/api/student/profiles'),
        apiGetAllResults(),
        apiGet('/api/exams')
      ]);
      const profilesAvailable = profileState.status === 'fulfilled';
      const resultsAvailable = resultState.status === 'fulfilled';
      const profiles = profilesAvailable ? profileState.value.profiles || [] : [];
      const results = resultsAvailable
        ? [...resultState.value].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        : [];
      const exams = examState.status === 'fulfilled' ? examState.value.exams || [] : [];
      const examById = new Map(exams.map(exam => [number(exam.id), exam]));
      const examByCode = new Map(exams.map(exam => [String(exam.code).toUpperCase(), exam]));
      const verifiedResults = results.filter(result => result.historical_integrity === 'verified');
      const metric = value => value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null);
      const speeds = verifiedResults.map(result => metric(result.net_wpm)).filter(value => value !== null);
      const accuracies = verifiedResults.map(result => metric(result.accuracy)).filter(value => value !== null);
      const seconds = verifiedResults.reduce((total, result) => total + number(result.time_taken), 0);
      const avg = values => values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;
      updateAccount(user);
      renderStats({
        totalTests: verifiedResults.length,
        time: formatTime(seconds),
        averageSpeed: avg(speeds),
        bestSpeed: speeds.length ? Math.max(...speeds) : 0,
        averageAccuracy: accuracies.length ? (accuracies.reduce((a, b) => a + b, 0) / accuracies.length).toFixed(1) : '—',
        profileCount: profiles.length
      });
      renderProfiles(profiles, results, examById, !profilesAvailable);
      renderActivity(results, examByCode);
      drawLine('speed-chart', verifiedResults.slice(0, 30).reverse().map(result => metric(result.net_wpm) ?? 0), 'WPM');
      drawLine('accuracy-chart', verifiedResults.slice(0, 30).reverse().map(result => metric(result.accuracy) ?? 0), '%');
      renderErrorsUnavailable();
      const recent = results.filter(result => {
        const date = new Date(result.created_at);
        return !Number.isNaN(date.getTime()) && Date.now() - date.getTime() <= 7 * 86400000;
      });
      const week = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(); date.setHours(0,0,0,0); date.setDate(date.getDate() - (6 - index));
        const count = recent.filter(result => {
          const resultDate = new Date(result.created_at); resultDate.setHours(0,0,0,0);
          return resultDate.getTime() === date.getTime();
        }).length;
        return count;
      });
      renderWeekly(week);
      const unavailable = [];
      if (!profilesAvailable) unavailable.push('examination profiles');
      if (!resultsAvailable) unavailable.push('saved results');
      if (examState.status === 'rejected') unavailable.push('the examination catalogue');
      if (unavailable.length) {
        showNotice('Some dashboard data could not be loaded: ' + unavailable.join(', ') + '. Available account and practice data are still shown.', 'warning');
      } else if (!profiles.length && !results.length) {
        showNotice('Your account is ready. Choose an examination to begin organising practice.', 'info');
      } else {
        notice && (notice.hidden = true);
      }
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        clearSession();
        location.replace('/login?redirect=' + encodeURIComponent('/dashboard'));
        return;
      }
      showNotice(error.message || 'Dashboard data is temporarily unavailable.', 'error');
      console.error('Dashboard data load failed:', error);
    }
  }

  function updateAccount(user) {
    const name = user.name || 'Student';
    const initial = name.charAt(0).toUpperCase();
    setText('#welcome-name', name.split(' ')[0]);
    setText('#sidebar-name', name);
    setText('#sidebar-plan', String(user.plan || 'free').replace(/^./, letter => letter.toUpperCase()));
    setText('#topbar-name', name);
    document.querySelectorAll('#sidebar-avatar, #topbar-avatar').forEach(node => { node.textContent = initial; });
    const completion = Math.max(0, Math.min(100, number(user.profileCompletion)));
    setText('#completion-percentage', completion + '%');
    const fill = $('#progress-fill');
    if (fill) fill.style.width = completion + '%';
    const completionMessage = $('#completion-message');
    if (completionMessage) {
      completionMessage.textContent = completion >= 100
        ? 'Your account details are up to date.'
        : 'Optional account details can be updated at any time; they are not required to start timed practice.';
    }
  }


  function renderStats(stats) {
    const grid = $('#stats-grid');
    if (!grid) return;
    const entries = [
      ['Total tests', stats.totalTests, 'clipboard'],
      ['Practice time', stats.time, 'clock'],
      ['Average net speed', stats.averageSpeed + ' WPM', 'speed'],
      ['Best net speed', stats.bestSpeed + ' WPM', 'trophy'],
      ['Average accuracy', stats.averageAccuracy + '%', 'target'],
      ['Exam profiles', stats.profileCount, 'profile']
    ];
    grid.replaceChildren(...entries.map(([label, value, icon]) => {
      const card = document.createElement('article');
      card.className = 'stat-card';
      const info = document.createElement('div'); info.className = 'stat-info';
      const val = document.createElement('div'); val.className = 'stat-value'; val.textContent = String(value);
      const lab = document.createElement('div'); lab.className = 'stat-label'; lab.textContent = label;
      info.append(val, lab);
      const iconEl = document.createElement('div'); iconEl.className = 'stat-icon stat-icon-' + icon;
      iconEl.setAttribute('aria-hidden', 'true');
      card.append(iconEl, info);
      return card;
    }));
  }

  function renderProfiles(profiles, results, examById, unavailable = false) {
    const grid = $('#profiles-grid');
    if (!grid) return;
    grid.replaceChildren();
    if (!profiles.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = unavailable
        ? '<h3>Profiles temporarily unavailable</h3><p>Your saved results are shown separately. Try loading your examination profiles again later.</p><a class="btn btn-primary" href="/exams">Browse examinations</a>'
        : '<h3>Choose an examination to begin</h3><p>Browse the available examinations and open their published passages to practise.</p><a class="btn btn-primary" href="/exams">Browse examinations</a>';
      grid.appendChild(empty);
      return;
    }
    for (const profile of profiles) {
      const exam = examById.get(number(profile.exam_id));
      const latest = results.find(result => number(result.examination_profile_id) === number(profile.id));
      const card = document.createElement('article'); card.className = 'card profile-card';
      const title = document.createElement('h3'); title.className = 'profile-exam'; title.textContent = exam?.name || profile.exam_name || profile.exam_code || 'Examination profile';
      const language = document.createElement('span'); language.className = 'profile-language'; language.textContent = profile.language || exam?.language || '—';
      const head = document.createElement('div'); head.className = 'profile-header';
      const info = document.createElement('div'); info.className = 'profile-info'; info.append(title, language);
      const progress = document.createElement('div'); progress.className = 'profile-progress-circle';
      progress.style.setProperty('--progress', Math.max(0, Math.min(100, number(profile.progress))) + '%');
      const progressText = document.createElement('span'); progressText.className = 'progress-text'; progressText.textContent = number(profile.progress) + '%';
      progress.appendChild(progressText); head.append(info, progress);
      const meta = document.createElement('div'); meta.className = 'profile-meta';
      const facts = [
        ['Stored progress', number(profile.progress) + '%'],
        ['Latest net speed', latest ? number(latest.net_wpm) + ' WPM' : '—'],
        ['Latest accuracy', latest ? number(latest.accuracy) + '%' : '—']
      ];
      for (const [labelText, valueText] of facts) {
        const item = document.createElement('div'); item.className = 'meta-item';
        const value = document.createElement('span'); value.className = 'meta-value'; value.textContent = valueText;
        const label = document.createElement('span'); label.className = 'meta-label'; label.textContent = labelText;
        item.append(value, label); meta.appendChild(item);
      }
      const actions = document.createElement('div'); actions.className = 'profile-actions';
      const practice = document.createElement('a'); practice.className = 'btn btn-primary btn-sm';
      const examCode = exam?.code || profile.exam_code;
      practice.href = examCode ? '/passages?examCode=' + encodeURIComponent(examCode) : '/exams'; practice.textContent = 'Open passage library';
      const history = document.createElement('a'); history.className = 'btn btn-outline btn-sm';
      history.href = '/results?profileId=' + encodeURIComponent(profile.id); history.textContent = 'View results';
      actions.append(practice, history);
      card.append(head, meta, actions); grid.appendChild(card);
    }
  }

  function renderActivity(results, examByCode) {
    const list = $('#activity-list');
    if (!list) return;
    list.replaceChildren();
    if (!results.length) {
      const empty = document.createElement('p'); empty.textContent = 'Completed practice sessions will appear here.';
      list.appendChild(empty); return;
    }
    for (const result of results.slice(0, 6)) {
      const row = document.createElement('article'); row.className = 'activity-item';
      const content = document.createElement('div'); content.className = 'activity-content';
      const main = document.createElement('div'); main.className = 'activity-main';
      const exam = document.createElement('span'); exam.className = 'activity-exam';
      const code = String(result.examination_code || '').toUpperCase();
      exam.textContent = result.exam_name || examByCode.get(code)?.name || code || 'Practice';
      const passage = document.createElement('span'); passage.className = 'activity-passage';
      passage.textContent = 'Passage ' + String(result.passage_number || '—');
      main.append(exam, passage);
      const meta = document.createElement('div'); meta.className = 'activity-meta';
      const speed = document.createElement('span'); speed.className = 'activity-speed'; speed.textContent = number(result.net_wpm) + ' WPM';
      const accuracy = document.createElement('span'); accuracy.className = 'activity-accuracy'; accuracy.textContent = number(result.accuracy) + '% accuracy';
      meta.append(speed, accuracy); content.append(main, meta);
      const time = document.createElement('time'); time.className = 'activity-time'; time.dateTime = result.created_at || ''; time.textContent = new Date(result.created_at).toLocaleDateString('en-IN');
      row.append(content, time); list.appendChild(row);
    }
  }

  function getChartCanvas(containerId) {
    const container = $('#' + containerId);
    if (!container) return null;
    if (container.tagName === 'CANVAS') return container;
    let canvas = container.querySelector('canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', containerId.replace(/-/g, ' ') + ' chart');
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.replaceChildren(canvas);
    }
    return canvas;
  }

  function getChartContext(containerId) {
    const canvas = getChartCanvas(containerId);
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    try { return canvas.getContext('2d'); } catch { return null; }
  }

  function drawLine(canvasId, values, unit) {
    const canvas = getChartCanvas(canvasId); if (!canvas) return;
    const ctx = getChartContext(canvasId);
    if (!ctx) return;
    const width = Math.max(260, canvas.clientWidth || 260);
    const height = Math.max(170, canvas.clientHeight || 170);
    canvas.width = width; canvas.height = height; ctx.clearRect(0,0,width,height);
    if (values.length < 2) {
      ctx.fillStyle = '#64748b'; ctx.font = '13px IBM Plex Sans'; ctx.textAlign = 'center';
      ctx.fillText('More completed tests needed', width/2, height/2); return;
    }
    const min = Math.min(...values), max = Math.max(...values), range = Math.max(1,max-min), pad=28;
    ctx.strokeStyle='#e7edf5'; for(let i=0;i<=4;i++){const y=pad+(height-pad*2)*i/4;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(width-pad,y);ctx.stroke();}
    ctx.strokeStyle='#2563eb';ctx.lineWidth=2.5;ctx.beginPath();
    values.forEach((v,i)=>{const x=pad+(width-pad*2)*i/(values.length-1),y=height-pad-(v-min)/range*(height-pad*2);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
    ctx.stroke();
    ctx.fillStyle='#64748b';ctx.font='10px IBM Plex Sans';ctx.textAlign='center';ctx.fillText('Recorded values · '+unit,width/2,height-7);
  }

  function renderErrorsUnavailable() {
    const legend=$('#error-legend');
    if(legend) legend.textContent='Detailed error categories are not stored with the current result records.';
    const canvas = getChartCanvas('error-chart');
    const ctx = getChartContext('error-chart');
    if (canvas && ctx) {
      canvas.width = Math.max(200, canvas.clientWidth || 200);
      canvas.height = Math.max(160, canvas.clientHeight || 160);
      ctx.fillStyle = '#64748b'; ctx.font = '12px IBM Plex Sans'; ctx.textAlign = 'center';
      ctx.fillText('Breakdown unavailable', canvas.width / 2, canvas.height / 2);
    }
  }

  function renderWeekly(values) {
    const canvas = getChartCanvas('weekly-chart'); if (!canvas) return;
    const ctx = getChartContext('weekly-chart'); if (!ctx) return;
    const width = Math.max(260, canvas.clientWidth || 260); const height = Math.max(160, canvas.clientHeight || 160);
    canvas.width=width;canvas.height=height;ctx.clearRect(0,0,width,height);
    if(!values.length||values.every(v=>v===0)){ctx.fillStyle='#64748b';ctx.font='12px IBM Plex Sans';ctx.textAlign='center';ctx.fillText('No tests recorded this week',width/2,height/2);return;}
    const max=Math.max(1,...values),pad=22,gap=10,barWidth=(width-pad*2-gap*6)/7;
    values.forEach((value,index)=>{const barHeight=value/max*(height-pad*2),x=pad+index*(barWidth+gap),y=height-pad-barHeight;ctx.fillStyle='#2563eb';ctx.fillRect(x,y,barWidth,barHeight);ctx.fillStyle='#64748b';ctx.font='10px IBM Plex Sans';ctx.textAlign='center';ctx.fillText(['M','T','W','T','F','S','S'][index],x+barWidth/2,height-6);});
  }

  const dashboardSidebar=$('#sidebar'),dashboardOverlay=$('#sidebar-overlay'),mobileMenu=$('#mobile-menu-btn');
  const dashboardFocusable='a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const isDashboardSidebarOpen=()=>Boolean(dashboardSidebar?.classList.contains('open'));
  const syncDashboardSidebarAccessibility=()=>{
    if(!dashboardSidebar)return;
    if(window.matchMedia?.('(max-width:1024px)').matches){
      const hidden=!isDashboardSidebarOpen();dashboardSidebar.inert=hidden;dashboardSidebar.setAttribute('aria-hidden',String(hidden));
    }else{dashboardSidebar.inert=false;dashboardSidebar.setAttribute('aria-hidden','false');}
  };
  const closeSidebar=(restoreFocus=true)=>{
    const wasOpen=isDashboardSidebarOpen();
    dashboardSidebar?.classList.remove('open');
    dashboardOverlay?.classList.remove('open');
    mobileMenu?.setAttribute('aria-expanded','false');
    mobileMenu?.setAttribute('aria-label','Open menu');
    document.body.style.overflow='';
    syncDashboardSidebarAccessibility();
    if(wasOpen&&restoreFocus)mobileMenu?.focus();
  };
  const openSidebar=()=>{
    if(!dashboardSidebar)return;
    dashboardSidebar.classList.add('open');
    dashboardOverlay?.classList.add('open');
    syncDashboardSidebarAccessibility();
    mobileMenu?.setAttribute('aria-expanded','true');
    mobileMenu?.setAttribute('aria-label','Close menu');
    document.body.style.overflow='hidden';
    dashboardSidebar.querySelector(dashboardFocusable)?.focus();
  };
  mobileMenu?.setAttribute('aria-controls','sidebar');
  syncDashboardSidebarAccessibility();
  const handleDashboardSidebarResize=()=>{
    if(!window.matchMedia?.('(max-width:1024px)').matches&&isDashboardSidebarOpen())closeSidebar(false);
    else syncDashboardSidebarAccessibility();
  };
  window.addEventListener('resize',handleDashboardSidebarResize,{passive:true});
  mobileMenu?.addEventListener('click',()=>isDashboardSidebarOpen()?closeSidebar():openSidebar());
  dashboardOverlay?.addEventListener('click',()=>closeSidebar());
  dashboardSidebar?.querySelectorAll('.sidebar-nav a').forEach(link=>link.addEventListener('click',()=>closeSidebar(false)));
  $('#sidebar-toggle')?.addEventListener('click',()=>{
    const collapsed=$('#sidebar')?.classList.toggle('collapsed');
    $('#sidebar-toggle')?.setAttribute('aria-expanded',String(!collapsed));
    $('.dashboard-main')?.classList.toggle('sidebar-collapsed',Boolean(collapsed));
  });

  let dropdownOpen=false;
  const trigger=$('.user-trigger');
  const dropdown=$('.user-dropdown-topbar .dropdown-menu');
  trigger?.addEventListener('click',event=>{
    event.stopPropagation();dropdownOpen=!dropdownOpen;
    if(dropdown)dropdown.style.display=dropdownOpen?'block':'none';
    trigger.setAttribute('aria-expanded',String(dropdownOpen));
  });
  document.addEventListener('click',event=>{
    if(dropdownOpen&&!trigger?.contains(event.target)&&!dropdown?.contains(event.target)){
      dropdownOpen=false;if(dropdown)dropdown.style.display='none';trigger?.setAttribute('aria-expanded','false');
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
      if(dropdownOpen){dropdownOpen=false;if(dropdown)dropdown.style.display='none';trigger?.setAttribute('aria-expanded','false');trigger?.focus();}
      if(isDashboardSidebarOpen()){event.preventDefault();closeSidebar();}
      return;
    }
    if(event.key!=='Tab'||!isDashboardSidebarOpen()||!dashboardSidebar)return;
    const focusable=[...dashboardSidebar.querySelectorAll(dashboardFocusable)].filter(node=>node.getClientRects().length);
    if(!focusable.length){event.preventDefault();return;}
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  });
  document.querySelectorAll('.btn-logout, #sidebar-logout').forEach(button=>button.addEventListener('click',()=>{
    clearSession();location.assign('/login');
  }));

  if(!notice && $('.dashboard-content')){
    const node=document.createElement('div');node.id='dashboard-data-notice';node.className='dashboard-data-notice';node.hidden=true;
    $('.dashboard-content').prepend(node);
    notice = node;
  }
  loadDashboard();
})();
