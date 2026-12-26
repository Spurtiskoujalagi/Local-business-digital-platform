import { apiRequest } from './api.js';
import { applyFieldErrors, clearFieldErrors, hideAlert, initLayout, showAlert } from './components.js';

initLayout('contact');

const form = document.getElementById('contact-form');
const alertBox = document.getElementById('form-alert');
const submitBtn = document.getElementById('submit-btn');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    hideAlert(alertBox);

    const payload = {
      name: form.name.value.trim(),
      email: form.email.value.trim(),
      subject: form.subject.value.trim(),
      message: form.message.value.trim()
    };

    const fieldErrors = {};
    if (payload.name.length < 2) fieldErrors.name = 'Please enter your name.';
    if (!EMAIL_REGEX.test(payload.email)) fieldErrors.email = 'Please enter a valid email address.';
    if (payload.subject.length < 3) fieldErrors.subject = 'Please enter a subject.';
    if (payload.message.length < 10) fieldErrors.message = 'Please write at least 10 characters.';

    if (Object.keys(fieldErrors).length > 0) {
      applyFieldErrors(form, fieldErrors);
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending...';
    }

    try {
      const data = await apiRequest('/api/contact', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      showAlert(alertBox, data.message || 'Your message has been sent.', 'success');
      form.reset();
    } catch (err) {
      applyFieldErrors(form, err.fieldErrors);
      showAlert(alertBox, err.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send Message';
      }
    }
  });
}
