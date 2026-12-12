function renderHeader() {
  const host = document.querySelector('#site-header');
  if (!host) return;

  const mode = document.body.dataset.header || 'home';
  let actions = '';

  if (mode === 'login') {
    actions = '<a class="admin-link" href="/">返回首頁 <span aria-hidden="true">↗</span></a>';
  } else if (mode === 'import') {
    actions = '<div class="header-actions"><span class="admin-status">管理者已登入</span><button id="logout" class="text-button">登出</button></div>';
  } else if (mode === 'game') {
    actions = '<a class="back-link" href="/">← 回到比賽總覽</a>';
  } else {
    actions = `
      <div class="header-actions">
        <a id="admin-link" class="admin-link" href="/login">使用者登入 <span aria-hidden="true">↗</span></a>
        <button id="logout" class="text-button" hidden>登出</button>
      </div>`;
  }

  host.innerHTML = `
    <header class="topbar">
      <a class="brand" href="/">Baseball-lab <small>BASEBALL DATA</small></a>
      ${actions}
    </header>`;
}

renderHeader();
