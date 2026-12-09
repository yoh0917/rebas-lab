const loginForm = document.querySelector('#login-form');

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
    window.location.assign('/import');
  } catch (error) {
    message.textContent = error.message;
  }
});
