import { apiRequest, getDashboardPath, getQueryParam, setAuth } from './api.js';
import { applyFieldErrors, clearFieldErrors, closeModal, hideAlert, initLayout, openModal, showAlert } from './components.js';

initLayout('login');

const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const alertBox = document.getElementById('form-alert');
const submitBtn = document.getElementById('submit-btn');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(loginForm);
    hideAlert(alertBox);

    const email = loginForm.email.value.trim();
    const password = loginForm.password.value;

    const fieldErrors = {};
    if (!EMAIL_REGEX.test(email)) fieldErrors.email = 'Please enter a valid email address.';
    if (!password) fieldErrors.password = 'Please enter your password.';

    if (Object.keys(fieldErrors).length > 0) {
      applyFieldErrors(loginForm, fieldErrors);
      return;
    }

    setSubmitting(true, 'Signing in...');
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setAuth(data);
      showAlert(alertBox, 'Signed in successfully. Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = getDashboardPath(data.user.role);
      }, 500);
    } catch (err) {
      applyFieldErrors(loginForm, err.fieldErrors);
      showAlert(alertBox, err.message, 'error');
      setSubmitting(false, 'Sign In');
    }
  });
}

if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(registerForm);
    hideAlert(alertBox);

    const full_name = registerForm.full_name.value.trim();
    const email = registerForm.email.value.trim();
    const role = registerForm.role.value;
    const password = registerForm.password.value;
    const confirm_password = registerForm.confirm_password.value;

    const fieldErrors = {};
    if (full_name.length < 2) fieldErrors.full_name = 'Please enter your full name.';
    if (!EMAIL_REGEX.test(email)) fieldErrors.email = 'Please enter a valid email address.';
    if (password.length < 6) fieldErrors.password = 'Password must be at least 6 characters.';
    if (password !== confirm_password) fieldErrors.confirm_password = 'Passwords do not match.';

    if (Object.keys(fieldErrors).length > 0) {
      applyFieldErrors(registerForm, fieldErrors);
      return;
    }

    setSubmitting(true, 'Creating account...');
    try {
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ full_name, email, role, password })
      });
      setAuth(data);
      showAlert(alertBox, 'Account created successfully. Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = getDashboardPath(data.user.role);
      }, 550);
    } catch (err) {
      applyFieldErrors(registerForm, err.fieldErrors);
      showAlert(alertBox, err.message, 'error');
      setSubmitting(false, 'Create Account');
    }
  });
}

function setSubmitting(disabled, label) {
  if (!submitBtn) return;
  submitBtn.disabled = disabled;
  submitBtn.textContent = label;
}

const forgotLink = document.getElementById('forgot-password-link');
if (forgotLink) {
  forgotLink.addEventListener('click', (e) => {
    e.preventDefault();
    openForgotPasswordModal();
  });
}

function openForgotPasswordModal(prefillToken = '') {
  openModal(
    prefillToken ? 'Reset Your Password' : 'Forgot Password',
    `
    <div class="alert" id="reset-modal-alert"></div>
    ${
      !prefillToken
        ? `<form id="forgot-req-form" style="margin-bottom: 18px;">
            <div class="form-group">
              <label class="form-label">Registered Email Address *</label>
              <input type="email" name="email" class="form-control" placeholder="you@example.com" required />
            </div>
            <button type="submit" class="btn btn--primary btn--full">Request Reset Token</button>
          </form>
          <div style="border-top: 1px solid var(--border); padding-top: 16px;">`
        : '<div>'
    }
      <form id="reset-confirm-form">
        <div class="form-group">
          <label class="form-label">Reset Token *</label>
          <input type="text" name="token" class="form-control" value="${prefillToken}" placeholder="Paste token from email" required />
        </div>
        <div class="form-group">
          <label class="form-label">New Password (min 6 chars) *</label>
          <input type="password" name="new_password" class="form-control" minlength="6" required />
        </div>
        <button type="submit" class="btn btn--secondary btn--full">Reset Password</button>
      </form>
    </div>
  `
  );

  const modalAlert = document.getElementById('reset-modal-alert');
  const forgotForm = document.getElementById('forgot-req-form');
  if (forgotForm) {
    forgotForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const res = await apiRequest('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: forgotForm.email.value.trim() })
        });
        showAlert(modalAlert, res.message, res.email_sent ? 'success' : 'error');
      } catch (err) {
        showAlert(modalAlert, err.message, 'error');
      }
    });
  }

  const resetForm = document.getElementById('reset-confirm-form');
  if (resetForm) {
    resetForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const res = await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            token: resetForm.token.value.trim(),
            new_password: resetForm.new_password.value
          })
        });
        closeModal();
        showAlert(alertBox, res.message, 'success');
      } catch (err) {
        showAlert(modalAlert, err.message, 'error');
      }
    });
  }
}

const urlResetToken = getQueryParam('resetToken');
if (urlResetToken && loginForm) {
  openForgotPasswordModal(urlResetToken);
}
