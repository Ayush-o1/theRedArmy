import { post } from '../api.js';
import { formValues, h, mount } from '../dom.js';
import { asyncForm, field, setTitle, setTitleContext } from '../components.js';
import { brand } from '../layout.js';
import { navigate } from '../router.js';
import { setSession, user } from '../session.js';

function intro() {
  return h(
    'div',
    { class: 'auth-intro' },
    brand('#/login'),
    h('h2', { class: 'auth-headline' }, 'Know which test cases broke before your prompt change ships.'),
    h(
      'p',
      null,
      'theRedArmy runs every version of a prompt against the same test suite in background workers, then shows you exactly which cases regressed.',
    ),
    h(
      'ol',
      null,
      h('li', null, 'Write test cases: input variables plus checks on the output.'),
      h('li', null, 'Run a prompt version against them, with retries and rate limiting handled for you.'),
      h('li', null, 'Compare runs side by side, or let CI fail the build on regressions.'),
    ),
    h(
      'p',
      { class: 'small' },
      'No API key needed to try it: new projects can use the built-in simulator. ',
      h(
        'a',
        { href: 'https://theredarmy.onrender.com/', target: '_blank', rel: 'noopener' },
        'About theRedArmy',
      ),
      ' · ',
      h(
        'a',
        { href: 'https://github.com/Ayush-o1/theRedArmy', target: '_blank', rel: 'noopener' },
        'Source code',
      ),
    ),
  );
}

function authPage(title, form, footer) {
  if (user()) return navigate('/');
  setTitleContext(null);
  setTitle(title);
  mount(
    document.getElementById('app'),
    h(
      'main',
      { class: 'auth', id: 'main' },
      intro(),
      h('div', { class: 'auth-form' }, h('h1', null, title), form, h('p', { class: 'muted' }, footer)),
    ),
  );
  form.querySelector('input')?.focus();
}

export function loginView() {
  const form = asyncForm({
    submitLabel: 'Log in',
    children: [
      field('Email', h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true })),
      field(
        'Password',
        h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true }),
      ),
    ],
    onSubmit: async (f) => {
      setSession(await post('/auth/login', formValues(f)));
      navigate('/');
    },
  });
  authPage('Log in', form, ['No account yet? ', h('a', { href: '#/signup' }, 'Create one')]);
}

export function signupView() {
  const form = asyncForm({
    submitLabel: 'Create account',
    children: [
      field('Name', h('input', { name: 'name', autocomplete: 'name', required: true })),
      field('Email', h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true })),
      field(
        'Password',
        h('input', {
          name: 'password',
          type: 'password',
          autocomplete: 'new-password',
          minlength: 10,
          required: true,
        }),
        'At least 10 characters.',
      ),
    ],
    onSubmit: async (f) => {
      setSession(await post('/auth/signup', formValues(f)));
      navigate('/');
    },
  });
  authPage('Create your account', form, ['Already have an account? ', h('a', { href: '#/login' }, 'Log in')]);
}
