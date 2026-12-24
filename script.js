// ===== Supabase Client =====
const SUPABASE_URL = 'https://pgjvfdggpswxdsziravl.supabase.co';
const SUPABASE_KEY = 'sb_publishable_hGpbYP-iK_f7VgQBC2gVjw_0lKIUbtN';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== State =====
let currentUser = null;
let currentCategory = 'all';

// ===== Utils =====
const $ = (sel) => document.querySelector(sel);
const app = $('#app');

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function fmtDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
}

function fmtTime(dateStr) {
  return new Date(dateStr).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function showToast(msg, type = '') {
  const toast = $('#toast');
  toast.textContent = msg;
  toast.className = `toast show ${type}`;
  setTimeout(() => { toast.className = 'toast'; }, 2500);
}

function loading(msg = '로딩 중...') {
  app.innerHTML = `<div class="loading">${msg}</div>`;
}

const statusLabels = { scheduled: '예정', ongoing: '진행중', completed: '종료', cancelled: '취소' };
const boothTypeLabels = { food: '푸드', merchandise: '굿즈', experience: '체험', info: '안내', rest_area: '휴식' };
const facilityTypeLabels = { restroom: '화장실', parking: '주차장', first_aid: '구급실', info_center: '안내센터', food_court: '푸드코트', atm: 'ATM', accessibility: '접근성' };

// ===== Auth =====
async function initAuth() {
  const { data: { user } } = await db.auth.getUser();
  currentUser = user;
  updateNav();

  db.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user ?? null;
    updateNav();
  });
}

function updateNav() {
  const navMy = $('#nav-my');
  const navLogin = $('#nav-login');
  const navLogout = $('#nav-logout');
  if (currentUser) {
    navMy.style.display = '';
    navLogin.style.display = 'none';
    navLogout.style.display = '';
  } else {
    navMy.style.display = 'none';
    navLogin.style.display = '';
    navLogout.style.display = 'none';
  }
}

$('#nav-logout').addEventListener('click', async () => {
  await db.auth.signOut();
  currentUser = null;
  updateNav();
  showToast('로그아웃되었습니다', 'success');
  location.hash = '#/';
});

// ===== Router =====
async function router() {
  const hash = location.hash.slice(1) || '/';
  const parts = hash.split('/').filter(Boolean);

  if (parts.length === 0) return renderHome();
  if (parts[0] === 'festivals' && parts[1]) return renderFestivalDetail(parts[1]);
  if (parts[0] === 'login') return renderLogin();
  if (parts[0] === 'signup') return renderSignup();
  if (parts[0] === 'my') return renderMyPage();

  app.innerHTML = '<div class="empty-state"><h2>404</h2><p>페이지를 찾을 수 없습니다.</p></div>';
}

window.addEventListener('hashchange', router);

// ===== Home Page =====
async function renderHome() {
  loading();
  const [festivalsRes, categoriesRes, clicksRes] = await Promise.all([
    db.from('festivals').select('*, categories(*), venues(*), organizers(*)').order('start_date', { ascending: false }),
    db.from('categories').select('*').order('name'),
    db.from('click_counts').select('*').eq('target_type', 'festival'),
  ]);

  if (festivalsRes.error) return app.innerHTML = `<div class="empty-state">데이터 로드 실패: ${escapeHtml(festivalsRes.error.message)}</div>`;

  const clickMap = {};
  (clicksRes.data || []).forEach(c => { clickMap[c.target_id] = c.click_count; });

  let festivals = festivalsRes.data || [];
  if (currentCategory !== 'all') {
    const cat = (categoriesRes.data || []).find(c => c.slug === currentCategory);
    if (cat) festivals = festivals.filter(f => f.category_id === cat.id);
  }

  festivals.sort((a, b) => (clickMap[b.id] || 0) - (clickMap[a.id] || 0));

  const categories = categoriesRes.data || [];

  app.innerHTML = `
    <section class="hero">
      <div class="container">
        <p class="hero-eyebrow">Festival Hub</p>
        <h1 class="hero-title">음악·문화·미술·먹거리가<br>어우러진 축제를 만나보세요</h1>
        <p class="hero-sub">진행 중인 축제부터 곧 시작되는 축제까지, 가장 인기 있는 축제 정보를 한곳에서 확인하세요.</p>
      </div>
    </section>
    <div class="container">
      <div class="filter-bar" id="filter-bar">
        <button class="filter-btn ${currentCategory === 'all' ? 'active' : ''}" data-cat="all">전체</button>
        ${categories.map(c => `<button class="filter-btn ${currentCategory === c.slug ? 'active' : ''}" data-cat="${c.slug}">${escapeHtml(c.name)}</button>`).join('')}
      </div>
      ${festivals.length === 0
        ? '<div class="empty-state"><p>해당 카테고리의 축제가 없습니다.</p></div>'
        : `<div class="card-grid">${festivals.map(f => renderFestivalCardHTML(f, clickMap[f.id] || 0)).join('')}</div>`
      }
    </div>
  `;

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentCategory = btn.dataset.cat;
      renderHome();
    });
  });

  document.querySelectorAll('.festival-card').forEach(card => {
    card.addEventListener('click', (e) => {
      e.preventDefault();
      const id = card.dataset.id;
      const slug = card.dataset.slug;
      trackClick('festival', id);
      setTimeout(() => { location.hash = `#/festivals/${slug}`; }, 100);
    });
  });
}

function renderFestivalCardHTML(f, clicks) {
  const status = f.status || 'scheduled';
  return `
    <a class="festival-card fade-in" data-id="${f.id}" data-slug="${f.slug}">
      <div class="card-tags">
        <div>
          ${f.categories ? `<span class="tag tag-category">${escapeHtml(f.categories.name)}</span>` : ''}
          <span class="tag tag-status-${status}">${statusLabels[status]}</span>
        </div>
        <span class="card-clicks">클릭 ${clicks}</span>
      </div>
      <h3 class="card-title">${escapeHtml(f.title)}</h3>
      ${f.description ? `<p class="card-desc">${escapeHtml(f.description)}</p>` : ''}
      <div class="card-footer">
        <div>
          <div class="card-date">${f.start_date} ~ ${f.end_date}</div>
          ${f.venues ? `<div class="card-venue">${escapeHtml(f.venues.name)}${f.venues.city ? ' · ' + escapeHtml(f.venues.city) : ''}</div>` : ''}
        </div>
        <span class="card-more">자세히 →</span>
      </div>
    </a>
  `;
}

// ===== Click Tracking =====
async function trackClick(targetType, targetId) {
  try {
    await db.from('click_events').insert({
      target_type: targetType,
      target_id: targetId,
      user_id: currentUser?.id || null,
    });
  } catch (e) { /* silent */ }
}

// ===== Festival Detail =====
async function renderFestivalDetail(slug) {
  loading('축제 정보를 불러오는 중...');

  const { data: festival, error } = await db.from('festivals')
    .select('*, categories(*), venues(*), organizers(*)')
    .eq('slug', slug)
    .single();

  if (error || !festival) {
    app.innerHTML = '<div class="empty-state"><h2>404</h2><p>축제를 찾을 수 없습니다.</p><a href="#/">← 목록으로</a></div>';
    return;
  }

  const [programsRes, boothsRes, facilitiesRes, reviewsRes] = await Promise.all([
    db.from('programs').select('*, stages(*), program_artists(*, artists(*))').eq('festival_id', festival.id).order('start_time'),
    db.from('booths').select('*').eq('festival_id', festival.id).order('name'),
    db.from('facilities').select('*').eq('festival_id', festival.id).order('name'),
    db.from('reviews').select('*, profiles(display_name)').eq('festival_id', festival.id).order('created_at', { ascending: false }),
  ]);

  const programs = programsRes.data || [];
  const booths = boothsRes.data || [];
  const facilities = facilitiesRes.data || [];
  const reviews = reviewsRes.data || [];

  const avgRating = reviews.length > 0
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  const userHasReview = currentUser ? reviews.some(r => r.user_id === currentUser.id) : false;
  let isBookmarked = false;
  if (currentUser) {
    const { data: bm } = await db.from('bookmarks').select('id').eq('user_id', currentUser.id).eq('festival_id', festival.id).single();
    isBookmarked = !!bm;
  }

  const status = festival.status || 'scheduled';

  app.innerHTML = `
    <div class="container">
      <a class="detail-back" href="#/">← 축제 목록</a>
      <div class="detail-header">
        <div class="detail-tags">
          ${festival.categories ? `<span class="tag tag-category">${escapeHtml(festival.categories.name)}</span>` : ''}
          <span class="tag tag-status-${status}">${statusLabels[status]}</span>
          <span class="tag tag-category">${festival.start_date} ~ ${festival.end_date}</span>
          ${avgRating ? `<span class="tag tag-category">★ ${avgRating}</span>` : ''}
        </div>
        <h1 class="detail-title">${escapeHtml(festival.title)}</h1>
        ${festival.description ? `<p class="detail-desc">${escapeHtml(festival.description)}</p>` : ''}
        <div class="detail-actions">
          <button class="btn ${isBookmarked ? 'btn-bookmarked' : 'btn-ghost'}" id="bookmark-btn">
            ${isBookmarked ? '♥ 북마크됨' : '♡ 북마크'}
          </button>
          ${festival.website ? `<a class="btn btn-ghost" href="${escapeHtml(festival.website)}" target="_blank" rel="noopener">공식 웹사이트 ↗</a>` : ''}
        </div>
        <div class="detail-info">
          ${festival.venues ? `
            <div class="detail-info-item">
              <label>장소</label>
              <div class="info-val">${escapeHtml(festival.venues.name)}${festival.venues.city ? ' · ' + escapeHtml(festival.venues.city) : ''}</div>
              ${festival.venues.address ? `<div class="info-val" style="font-size:0.8rem;color:var(--text-muted)">${escapeHtml(festival.venues.address)}</div>` : ''}
            </div>` : ''}
          ${festival.organizers ? `
            <div class="detail-info-item">
              <label>주최</label>
              <div class="info-val">${escapeHtml(festival.organizers.name)}</div>
            </div>` : ''}
          ${festival.venues?.capacity ? `
            <div class="detail-info-item">
              <label>수용 인원</label>
              <div class="info-val">${festival.venues.capacity.toLocaleString()}명</div>
            </div>` : ''}
        </div>
      </div>

      <div class="tab-bar">
        <button class="tab-btn active" data-tab="programs">프로그램 <span class="tab-count">${programs.length}</span></button>
        <button class="tab-btn" data-tab="booths">부스 <span class="tab-count">${booths.length}</span></button>
        <button class="tab-btn" data-tab="facilities">편의시설 <span class="tab-count">${facilities.length}</span></button>
        <button class="tab-btn" data-tab="reviews">리뷰 <span class="tab-count">${reviews.length}</span></button>
      </div>

      <div class="tab-panel active" id="tab-programs">
        ${programs.length === 0 ? '<div class="empty-state"><p>등록된 프로그램이 없습니다.</p></div>' :
          programs.map(p => {
            const start = new Date(p.start_time);
            const end = new Date(p.end_time);
            return `
              <div class="program-item">
                <div>
                  <span class="program-title">${escapeHtml(p.title)}</span>
                  ${p.stages ? `<span class="program-stage">${escapeHtml(p.stages.name)}</span>` : ''}
                  ${p.description ? `<div class="program-desc">${escapeHtml(p.description)}</div>` : ''}
                  ${p.program_artists?.length ? `<div class="program-artists">${p.program_artists.map(pa => `<span class="program-artist">${escapeHtml(pa.artists?.name || '')}${pa.role ? ' (' + escapeHtml(pa.role) + ')' : ''}</span>`).join('')}</div>` : ''}
                </div>
                <div class="program-time">
                  <div class="date">${fmtDate(p.start_time)}</div>
                  <div class="time">${fmtTime(start)} - ${fmtTime(end)}</div>
                </div>
              </div>`;
          }).join('')
        }
      </div>

      <div class="tab-panel" id="tab-booths">
        ${booths.length === 0 ? '<div class="empty-state"><p>등록된 부스가 없습니다.</p></div>' :
          `<div class="booth-grid">${booths.map(b => `
            <div class="booth-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <span class="booth-name">${escapeHtml(b.name)}</span>
                <span class="booth-type">${boothTypeLabels[b.type] || b.type}</span>
              </div>
              ${b.description ? `<div class="booth-desc">${escapeHtml(b.description)}</div>` : ''}
              ${b.operator ? `<div class="booth-meta">운영: ${escapeHtml(b.operator)}</div>` : ''}
              ${b.location_detail ? `<div class="booth-meta">📍 ${escapeHtml(b.location_detail)}</div>` : ''}
            </div>`).join('')}</div>`
        }
      </div>

      <div class="tab-panel" id="tab-facilities">
        ${facilities.length === 0 ? '<div class="empty-state"><p>등록된 편의시설이 없습니다.</p></div>' :
          `<div class="facility-grid">${facilities.map(f => `
            <div class="facility-card">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="facility-name">${escapeHtml(f.name)}</span>
                ${f.is_accessible ? '<span class="facility-access">♿ 접근가능</span>' : ''}
              </div>
              <div class="facility-type">${facilityTypeLabels[f.type] || f.type}</div>
              ${f.location_detail ? `<div class="booth-meta">📍 ${escapeHtml(f.location_detail)}</div>` : ''}
            </div>`).join('')}</div>`
        }
      </div>

      <div class="tab-panel" id="tab-reviews">
        ${avgRating ? `
          <div class="review-summary">
            <span class="review-score">${avgRating}</span>
            <div>
              <div class="review-stars">${'★'.repeat(Math.round(Number(avgRating)))}${'☆'.repeat(5 - Math.round(Number(avgRating)))}</div>
              <div class="review-count">${reviews.length}개 리뷰</div>
            </div>
          </div>` : ''}

        ${currentUser ? `
          <div class="review-form-wrap">
            <div class="review-form-title">리뷰 작성</div>
            ${userHasReview ? '<p style="color:var(--text-muted);font-size:0.85rem">이미 리뷰를 작성하셨습니다.</p>' : `
              <div class="rating-input" id="rating-input">
                ${[1,2,3,4,5].map(n => `<button type="button" class="rating-star ${n <= 5 ? 'active' : ''}" data-val="${n}">★</button>`).join('')}
              </div>
              <textarea class="review-textarea" id="review-content" placeholder="축제에 대한 리뷰를 남겨주세요..." maxlength="500"></textarea>
              <button class="btn btn-primary" id="review-submit">리뷰 등록</button>`}
          </div>` : `
          <div class="review-form-wrap" style="text-align:center">
            <p style="color:var(--text-muted);font-size:0.85rem">리뷰를 작성하려면 <a href="#/login" style="color:var(--accent)">로그인</a>이 필요합니다.</p>
          </div>`}

        ${reviews.length === 0 ? '<div class="empty-state"><p>아직 리뷰가 없습니다.</p></div>' :
          reviews.map(r => `
            <div class="review-item">
              <div class="review-head">
                <div>
                  <span class="review-author">${escapeHtml(r.profiles?.display_name || '익명')}</span>
                  <span class="review-rating">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                </div>
                <span class="review-date">${new Date(r.created_at).toLocaleDateString('ko-KR')}</span>
              </div>
              ${r.content ? `<div class="review-content">${escapeHtml(r.content)}</div>` : ''}
            </div>`).join('')
        }
      </div>
    </div>
  `;

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      $(`#tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  // Bookmark
  const bmBtn = $('#bookmark-btn');
  if (bmBtn) {
    bmBtn.addEventListener('click', async () => {
      if (!currentUser) { location.hash = '#/login'; return; }
      if (bmBtn.classList.contains('btn-bookmarked')) {
        await db.from('bookmarks').delete().eq('user_id', currentUser.id).eq('festival_id', festival.id);
        bmBtn.className = 'btn btn-ghost';
        bmBtn.textContent = '♡ 북마크';
        showToast('북마크를 해제했습니다', 'success');
      } else {
        await db.from('bookmarks').insert({ user_id: currentUser.id, festival_id: festival.id });
        bmBtn.className = 'btn btn-bookmarked';
        bmBtn.textContent = '♥ 북마크됨';
        showToast('북마크했습니다', 'success');
      }
    });
  }

  // Review form
  let selectedRating = 5;
  document.querySelectorAll('.rating-star').forEach(star => {
    star.addEventListener('click', () => {
      selectedRating = parseInt(star.dataset.val);
      document.querySelectorAll('.rating-star').forEach(s => {
        s.classList.toggle('active', parseInt(s.dataset.val) <= selectedRating);
      });
    });
  });

  const submitBtn = $('#review-submit');
  if (submitBtn) {
    submitBtn.addEventListener('click', async () => {
      const content = $('#review-content').value.trim();
      const { error } = await db.from('reviews').insert({
        user_id: currentUser.id,
        festival_id: festival.id,
        rating: selectedRating,
        content: content || null,
      });
      if (error) {
        showToast(error.message, 'error');
      } else {
        showToast('리뷰가 등록되었습니다', 'success');
        renderFestivalDetail(slug);
      }
    });
  }
}

// ===== Login =====
function renderLogin() {
  app.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <h1 class="auth-title">로그인</h1>
        <p class="auth-sub">축제를 북마크하고 리뷰를 남겨보세요.</p>
        <form id="login-form">
          <div class="form-field">
            <label class="form-label">이메일</label>
            <input class="form-input" type="email" id="login-email" required placeholder="you@example.com" />
          </div>
          <div class="form-field">
            <label class="form-label">비밀번호</label>
            <input class="form-input" type="password" id="login-password" required placeholder="••••••••" />
          </div>
          <div id="login-error"></div>
          <button type="submit" class="btn btn-primary btn-full">로그인</button>
        </form>
        <p class="auth-link">계정이 없으신가요? <a href="#/signup">회원가입</a></p>
      </div>
    </div>
  `;

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#login-email').value;
    const password = $('#login-password').value;
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
      $('#login-error').innerHTML = `<div class="form-error">${escapeHtml(error.message)}</div>`;
    } else {
      showToast('로그인되었습니다', 'success');
      location.hash = '#/';
    }
  });
}

// ===== Signup =====
function renderSignup() {
  app.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <h1 class="auth-title">회원가입</h1>
        <p class="auth-sub">축제를 북마크하고 리뷰를 남겨보세요.</p>
        <form id="signup-form">
          <div class="form-field">
            <label class="form-label">닉네임</label>
            <input class="form-input" type="text" id="signup-name" required placeholder="홍길동" />
          </div>
          <div class="form-field">
            <label class="form-label">이메일</label>
            <input class="form-input" type="email" id="signup-email" required placeholder="you@example.com" />
          </div>
          <div class="form-field">
            <label class="form-label">비밀번호</label>
            <input class="form-input" type="password" id="signup-password" required minlength="6" placeholder="최소 6자 이상" />
          </div>
          <div id="signup-error"></div>
          <button type="submit" class="btn btn-primary btn-full">회원가입</button>
        </form>
        <p class="auth-link">이미 계정이 있으신가요? <a href="#/login">로그인</a></p>
      </div>
    </div>
  `;

  $('#signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#signup-email').value;
    const password = $('#signup-password').value;
    const displayName = $('#signup-name').value;
    const { error } = await db.auth.signUp({
      email, password,
      options: { data: { display_name: displayName } }
    });
    if (error) {
      $('#signup-error').innerHTML = `<div class="form-error">${escapeHtml(error.message)}</div>`;
    } else {
      showToast('회원가입 완료! 로그인해주세요.', 'success');
      location.hash = '#/login';
    }
  });
}

// ===== My Page =====
async function renderMyPage() {
  if (!currentUser) { location.hash = '#/login'; return; }
  loading('마이페이지를 불러오는 중...');

  const [bmRes, rvRes, profileRes] = await Promise.all([
    db.from('bookmarks').select('*, festivals(id, title, slug, start_date, end_date, status, categories(name))').eq('user_id', currentUser.id).order('created_at', { ascending: false }),
    db.from('reviews').select('*, festivals(id, title, slug)').eq('user_id', currentUser.id).order('created_at', { ascending: false }),
    db.from('profiles').select('display_name').eq('id', currentUser.id).single(),
  ]);

  const bookmarks = bmRes.data || [];
  const reviews = rvRes.data || [];
  const displayName = profileRes.data?.display_name || currentUser.email;

  app.innerHTML = `
    <div class="container" style="padding-top:32px">
      <h1 style="font-size:1.8rem;font-weight:800;margin-bottom:4px">마이페이지</h1>
      <p style="color:var(--text-muted);margin-bottom:32px">${escapeHtml(displayName)}</p>

      <div class="my-section">
        <h2 class="my-section-title">북마크한 축제 <span>(${bookmarks.length})</span></h2>
        ${bookmarks.length === 0 ? `
          <div class="empty-state">
            <p>아직 북마크한 축제가 없습니다.</p>
            <a href="#/">축제 둘러보기 →</a>
          </div>` :
          bookmarks.map(bm => `
            <a class="my-item" href="#/festivals/${bm.festivals.slug}">
              <div>
                <div style="font-weight:700">${escapeHtml(bm.festivals.title)}</div>
                <div style="color:var(--text-muted);font-size:0.8rem">${bm.festivals.start_date} ~ ${bm.festivals.end_date}${bm.festivals.categories ? ' · ' + escapeHtml(bm.festivals.categories.name) : ''}</div>
              </div>
              <span style="color:var(--accent)">→</span>
            </a>`).join('')
        }
      </div>

      <div class="my-section">
        <h2 class="my-section-title">내 리뷰 <span>(${reviews.length})</span></h2>
        ${reviews.length === 0 ? `
          <div class="empty-state"><p>아직 작성한 리뷰가 없습니다.</p></div>` :
          reviews.map(rv => `
            <a class="my-item" href="#/festivals/${rv.festivals.slug}">
              <div>
                <div style="font-weight:700">${escapeHtml(rv.festivals.title)}</div>
                <div style="color:var(--accent);font-size:0.85rem;margin-top:2px">${'★'.repeat(rv.rating)}${'☆'.repeat(5 - rv.rating)}</div>
                ${rv.content ? `<div style="color:var(--text-muted);font-size:0.85rem;margin-top:2px">${escapeHtml(rv.content)}</div>` : ''}
              </div>
              <span style="color:var(--text-muted);font-size:0.75rem">${new Date(rv.created_at).toLocaleDateString('ko-KR')}</span>
            </a>`).join('')
        }
      </div>
    </div>
  `;
}

// ===== Init =====
initAuth().then(() => router());
