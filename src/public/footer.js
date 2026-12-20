function renderFooter() {
  const host = document.querySelector('#site-footer');
  if (!host) return;

  host.innerHTML = `
    <footer>
      <div class="footer-brand">
        <span>Baseball-lab DATA</span>
        <span>GAME · PLATE APPEARANCE · PITCH</span>
      </div>
      <p class="open-data-notice">本網站使用開放資料：
        <a href="https://github.com/rebas-tw/rebas.tw-open-data/" target="_blank" rel="noopener noreferrer">https://github.com/rebas-tw/rebas.tw-open-data/</a>
      </p>
    </footer>`;
}

renderFooter();
