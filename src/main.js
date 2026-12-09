import './style.css';
import { supabase } from './supabaseClient.js';

const $ = (id) => document.getElementById(id);

let rows = [];
let courses = [];
let departments = [];
let sessionVersion = 0;
let currentUserId = null;
let syncInFlight = false;
let pendingSyncEvent = null;

const say = (text) => {
  if ($('message')) $('message').textContent = text;
};

function clearForm() {
  if ($('student-form')) $('student-form').reset();
  if ($('student-id')) $('student-id').value = '';
}

function render() {
  const term = ($('search')?.value ?? '').trim().toLowerCase();
  const listEl = $('list');
  if (!listEl) return;

  listEl.replaceChildren();

  const visible = rows.filter((s) =>
    `${s.student_no ?? ''} ${s.first_name ?? ''} ${s.last_name ?? ''}`
      .toLowerCase()
      .includes(term)
  );

  if (!visible.length) {
    const li = document.createElement('li');
    li.textContent = 'No matching records.';
    listEl.append(li);
    return;
  }

  for (const s of visible) {
    const c = courses.find((x) => String(x.course_id) === String(s.course_id));
    const d = departments.find(
      (x) => String(x.department_id) === String(c?.department_id)
    );

    const li = document.createElement('li');

    const text = document.createElement('span');
    text.textContent =
      `${s.student_no} | ${s.first_name} ${s.last_name}` +
      ` | Year ${s.year_level} | ${s.email}` +
      ` | ${c?.course_code ?? 'No course'}` +
      ` | ${d?.department_name ?? 'No department'}` +
      ` | Updated: ${s.updated_at ?? ''}`;

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.onclick = () => {
      if ($('student-id')) $('student-id').value = s.student_id;
      if ($('student-no')) $('student-no').value = s.student_no;
      if ($('first-name')) $('first-name').value = s.first_name;
      if ($('last-name')) $('last-name').value = s.last_name;
      if ($('year')) $('year').value = s.year_level;
      if ($('student-email')) $('student-email').value = s.email;
      if ($('course')) $('course').value = s.course_id ?? '';
      say('Editing record. Change a value, then Save student.');
      $('student-no')?.focus();
    };

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.onclick = async () => {
      if (!confirm(`Delete student ${s.student_no}?`)) return;
      const result = await supabase
        .from('students')
        .delete()
        .eq('student_id', s.student_id)
        .select('student_id');

      if (result.error) return say(result.error.message);
      if (!result.data?.length) return say('Nothing deleted. Check access.');
      await load();
      say('Student deleted.');
    };

    li.append(text, edit, remove);
    listEl.append(li);
  }
}

async function load(version = sessionVersion) {
  // Kung 'departments' ang pangalan ng table mo sa Supabase, palitan ang 'department' ng 'departments'
  const results = await Promise.all([
    supabase.from('students').select('*').order('last_name'),
    supabase.from('courses').select('*').order('course_code'),
    supabase.from('department').select('*').order('department_name'),
  ]);

  if (version !== sessionVersion) return;

  const error = results.find((r) => r.error)?.error;
  if (error) {
    say(error.message);
    return;
  }

  rows = results[0].data ?? [];
  courses = results[1].data ?? [];
  departments = results[2].data ?? [];

  const courseSelect = $('course');
  if (courseSelect) {
    const selected = courseSelect.value;
    courseSelect.replaceChildren(new Option('Choose a course', ''));
    for (const c of courses) {
      courseSelect.add(
        new Option(`${c.course_code} - ${c.course_name}`, c.course_id)
      );
    }
    courseSelect.value = selected;
  }

  render();
  say(`${rows.length} student record(s) loaded.`);
}

async function syncSession(fromAuthEvent = null) {
  if (syncInFlight) {
    pendingSyncEvent = fromAuthEvent;
    return;
  }

  syncInFlight = true;
  const version = ++sessionVersion;

  try {
    const { data, error } = await supabase.auth.getSession();
    if (version !== sessionVersion) return;

    const session = error ? null : data.session;
    const isSignedIn = !!session;

    if ($('app')) $('app').hidden = !isSignedIn;
    if ($('login')) $('login').hidden = isSignedIn;
    if ($('auth-message')) {
      $('auth-message').textContent =
        error?.message ??
        (isSignedIn
          ? `Signed in as ${session.user.email}`
          : 'Sign in to continue.');
    }

    if (!isSignedIn) {
      currentUserId = null;
      rows = [];
      courses = [];
      departments = [];
      $('list')?.replaceChildren();
      $('course')?.replaceChildren();
      if ($('report')) $('report').textContent = '';
      clearForm();
      return;
    }

    const nextUserId = session.user.id;
    const isSameUser = currentUserId === nextUserId;
    currentUserId = nextUserId;

    // Huwag i-reset at i-reload ang listahan kung token refresh lang sa parehong user
    if (isSameUser && fromAuthEvent === 'TOKEN_REFRESHED' && rows.length > 0) {
      return;
    }

    if (!isSameUser) {
      rows = [];
      courses = [];
      departments = [];
      $('list')?.replaceChildren();
      $('course')?.replaceChildren();
      if ($('report')) $('report').textContent = '';
      clearForm();
    }

    await load(version);
  } finally {
    syncInFlight = false;
    if (pendingSyncEvent) {
      const nextEvent = pendingSyncEvent;
      pendingSyncEvent = null;
      await syncSession(nextEvent);
    }
  }
}

if ($('login')) {
  $('login').onsubmit = async (event) => {
    event.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({
      email: $('email').value.trim(),
      password: $('password').value,
    });
    if (error) {
      if ($('auth-message')) $('auth-message').textContent = error.message;
    } else {
      $('password').value = '';
      await syncSession('SIGNED_IN');
    }
  };
}

if ($('register')) {
  $('register').onclick = async () => {
    if (!$('login').reportValidity()) return;
    const password = $('password').value;
    if (password.length < 8) {
      if ($('auth-message')) {
        $('auth-message').textContent = 'Use at least 8 characters.';
      }
      return;
    }
    const { data, error } = await supabase.auth.signUp({
      email: $('email').value.trim(),
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if ($('auth-message')) {
      $('auth-message').textContent = error
        ? error.message
        : data.session
        ? 'Account created. Sign in is active.'
        : 'Check your email for confirmation, then sign in. Ask the instructor for record access.';
    }
    if (!error) $('password').value = '';
  };
}

if ($('logout')) {
  $('logout').onclick = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      if ($('auth-message')) $('auth-message').textContent = error.message;
      return;
    }
    await syncSession('SIGNED_OUT');
  };
}

if ($('search')) {
  $('search').addEventListener('input', render);
}

supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') {
    syncSession(event);
  } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
    setTimeout(() => syncSession(event), 50);
  }
});

syncSession('INITIAL');
