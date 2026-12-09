const fileInput = document.querySelector('#json-file');
const importButton = document.querySelector('#import-button');
const drop = document.querySelector('#file-drop');
const fileLabel = document.querySelector('#file-label');
const message = document.querySelector('#import-message');

function setFile(file) {
  if (!file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  fileInput.files = transfer.files;
  fileLabel.textContent = file.name;
  importButton.disabled = false;
  message.textContent = '';
  message.className = 'import-message';
}

fileInput.addEventListener('change', () => setFile(fileInput.files[0]));
drop.addEventListener('dragover', (event) => {
  event.preventDefault();
  drop.classList.add('dragging');
});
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
    if (Array.isArray(data.games)) throw new Error('此頁面僅支援單場比賽，請選擇單場 JSON 檔案。');
    const response = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(result, null, 2));
    message.textContent = `單場匯入成功（打席 ${result.counts.pa}、事件 ${result.counts.Event}、跑壘 ${result.counts.Runner}）。`;
    message.className = 'import-message has-success';
  } catch (error) {
    message.textContent = `匯入失敗：${error.message}`;
    message.className = 'import-message has-error';
  } finally {
    importButton.disabled = false;
    importButton.innerHTML = '檢查並匯入 <span>→</span>';
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  try {
    const response = await fetch('/api/logout', { method: 'POST' });
    if (!response.ok) throw new Error('登出失敗，請稍後再試。');
    window.location.assign('/login');
  } catch (error) {
    message.textContent = error.message;
    message.className = 'import-message has-error';
  }
});

fetch('/api/auth')
  .then((response) => {
    if (!response.ok) throw new Error('無法確認登入狀態');
    return response.json();
  })
  .then((auth) => {
    if (!auth.authenticated) window.location.replace('/login');
  })
  .catch(() => window.location.replace('/login'));
