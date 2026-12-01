const forgotForm = document.querySelector('#forgot-form');
const forgotEmail = document.querySelector('#email');
const forgotMessage = document.querySelector('#form-message');
const forgotError = document.querySelector('#email-error');

forgotEmail.addEventListener('input', () => {
  forgotEmail.classList.remove('invalid');
  forgotError.textContent = '';
});

forgotForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const error = forgotEmail.validity.valueMissing ? 'Email address is required.' : forgotEmail.validity.typeMismatch ? 'Enter a valid email address.' : '';
  forgotEmail.classList.toggle('invalid', Boolean(error));
  forgotError.textContent = error;
  forgotMessage.classList.remove('show');
  if (error) return;

  // Replace this placeholder with a POST request to the Spring Boot password-reset endpoint.
  forgotMessage.textContent = 'If an account matches this email address, a password-reset link will be sent shortly.';
  forgotMessage.classList.add('show');
});