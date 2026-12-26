import { apiRequest, escapeHtml } from './api.js';
import { applyFieldErrors, clearFieldErrors, hideAlert, initLayout, showAlert } from './components.js';

initLayout('register-business');

const form = document.getElementById('business-form');
const alertBox = document.getElementById('form-alert');
const submitBtn = document.getElementById('submit-btn');

if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    hideAlert(alertBox);

    const payload = {
      name: form.name.value.trim(),
      category: form.category.value.trim(),
      contact_number: form.contact_number.value.trim(),
      whatsapp: form.whatsapp ? form.whatsapp.value.trim() : '',
      locality: form.locality ? form.locality.value.trim() : '',
      location: form.location.value.trim(),
      address: form.address.value.trim(),
      email: form.email.value.trim(),
      opening_hours: form.opening_hours.value.trim(),
      services_offered: form.services_offered.value.trim(),
      description: form.description.value.trim()
    };

    const fieldErrors = {};
    if (payload.name.length < 2) fieldErrors.name = 'Business name must be at least 2 characters.';
    if (!payload.category) fieldErrors.category = 'Please choose a business category.';
    if (payload.contact_number.length < 7) {
      fieldErrors.contact_number = 'Please enter a valid contact number.';
    }
    if (payload.address.length < 5) fieldErrors.address = 'Please enter your complete street address.';
    if (payload.description.length < 15) {
      fieldErrors.description = 'Please write a short description (at least 15 characters).';
    }

    if (Object.keys(fieldErrors).length > 0) {
      applyFieldErrors(form, fieldErrors);
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting listing...';
    }

    try {
      const data = await apiRequest('/api/businesses', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const created = data.business;
      if (alertBox) {
        alertBox.className = 'alert alert--success is-visible';
        alertBox.innerHTML = `
          <strong>${escapeHtml(created.name)}</strong> is now live on LocalBiz.
          <a href="/business-details?id=${encodeURIComponent(created.id)}" style="text-decoration: underline; font-weight: 600; margin-left: 6px;">
            View Listing
          </a>
        `;
      }
      form.reset();
    } catch (err) {
      applyFieldErrors(form, err.fieldErrors);
      showAlert(alertBox, err.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Business Listing';
      }
    }
  });
}
