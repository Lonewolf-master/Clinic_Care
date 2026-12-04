// WHAT: Uploads one selected JPEG photo using the protected same-origin endpoint.
document.addEventListener('change', async (event) => {
  const input = event.target.closest('input[type="file"][data-upload-url]');
  if (!input || !input.files?.length) return;
  const file = input.files[0];
  const message = document.querySelector(input.dataset.errorTarget);
  if (file.type !== 'image/jpeg' || file.size > 2 * 1024 * 1024) {
    if (message) message.textContent = input.dataset.invalidMessage;
    return;
  }
  const response = await fetch(input.dataset.uploadUrl, { method: input.dataset.method || 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: file });
  if (response.ok) location.reload();
  else if (message) message.textContent = input.dataset.failureMessage;
});
