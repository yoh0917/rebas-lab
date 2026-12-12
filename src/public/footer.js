function renderFooter() {
  const host = document.querySelector('#site-footer');
  if (!host) return;

  host.innerHTML = `
    <footer>
      <span>Baseball-lab DATA</span>
      <span>GAME · PLATE APPEARANCE · PITCH</span>
    </footer>`;
}

renderFooter();
