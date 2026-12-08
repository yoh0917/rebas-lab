const loginForm = document.querySelector('#login-form');
const fileInput = document.querySelector('#json-file');
const importButton = document.querySelector('#import-button');

if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = document.querySelector('#login-message');
    message.textContent = '';
    const fields = new FormData(loginForm);
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: fields.get('username'), password: fields.get('password') })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '登入失敗');
      window.location.assign('/admin');
    } catch (error) {
      message.textContent = error.message;
    }
  });
}

if (document.querySelector('#logout')) {
  document.querySelector('#logout').addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    window.location.assign('/login');
  });
}

if (fileInput) {
  const drop = document.querySelector('#file-drop');
  const fileLabel = document.querySelector('#file-label');
  const message = document.querySelector('#import-message');
  const setFile = (file) => {
    if (!file) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    fileLabel.textContent = file.name;
    importButton.disabled = false;
    message.textContent = '';
    message.className = 'import-message';
  };
  fileInput.addEventListener('change', () => setFile(fileInput.files[0]));
  drop.addEventListener('dragover', (event) => { event.preventDefault(); drop.classList.add('dragging'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('dragging');
    setFile(event.dataTransfer.files[0]);
  });
  importButton.addEventListener('click', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    importButton.disabled = true;
    importButton.textContent = '正在檢查並匯入…';
    message.textContent = '';
    try {
      const data = JSON.parse(await file.text());
      const response = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const result = await response.json();
      if (!response.ok && response.status !== 207) throw new Error(JSON.stringify(result, null, 2));
      const summary = result.results.map((item) => item.success
        ? `第 ${item.index + 1} 場：成功（打席 ${item.counts.pa}、事件 ${item.counts.Event}、跑壘 ${item.counts.Runner}）`
        : `第 ${item.index + 1} 場：失敗 — ${item.errors.join('；')}`).join('\n');
      message.textContent = `完成：成功 ${result.imported} 場，失敗 ${result.failed} 場。\n${summary}`;
      message.className = `import-message ${result.failed ? 'has-error' : 'has-success'}`;
    } catch (error) {
      message.textContent = `匯入失敗：${error.message}`;
      message.className = 'import-message has-error';
    } finally {
      importButton.disabled = false;
      importButton.innerHTML = '檢查並匯入 <span>→</span>';
    }
  });
}

if (document.querySelector('.admin-shell')) {
  fetch('/api/auth').then((response) => response.json()).then((auth) => {
    if (!auth.authenticated) window.location.replace('/login');
  }).catch(() => window.location.replace('/login'));
}
