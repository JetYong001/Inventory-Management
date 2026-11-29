const form = document.querySelector('#login-form');
const email = document.querySelector('#email');
const password = document.querySelector('#password');
const message = document.querySelector('#form-message');
const toggle = document.querySelector('.password-toggle');

function setError(input, text) {
  input.classList.toggle('invalid', Boolean(text));
  document.querySelector(`#${input.id}-error`).textContent = text;
}

toggle.addEventListener('click', () => {
  const showing = password.type === 'text';
  password.type = showing ? 'password' : 'text';
  toggle.textContent = showing ? 'Show' : 'Hide';
  toggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
  toggle.setAttribute('aria-pressed', String(!showing));
});

[email, password].forEach((input) => input.addEventListener('input', () => setError(input, '')));

form.addEventListener('submit', (event) => {
  event.preventDefault();
  message.classList.remove('show');
  const emailError = email.validity.valueMissing ? 'Email address is required.' : email.validity.typeMismatch ? 'Enter a valid email address.' : '';
  const passwordError = password.validity.valueMissing ? 'Password is required.' : password.value.length < 8 ? 'Password must contain at least 8 characters.' : '';
  setError(email, emailError);
  setError(password, passwordError);

  if (emailError || passwordError) {
    message.textContent = 'Please correct the highlighted fields and try again.';
    message.classList.add('show');
    return;
  }

  // Replace this placeholder with a POST request to the Spring Boot authentication API.
  message.textContent = 'The login interface is ready. Authentication API integration comes next.';
  message.classList.add('show');
});