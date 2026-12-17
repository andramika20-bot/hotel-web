"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { registerAccount } from "../actions/auth";
import { normalizeRegistrationValues, validateRegistration } from "../lib/registration-validation";

const initialValues = {
  nama: "",
  username: "",
  email: "",
  password: "",
  konfirmasiPassword: "",
};

function getPasswordStrength(password) {
  return [
    password.length >= 8,
    /[A-Za-z]/.test(password),
    /\d/.test(password),
    /[A-Z]/.test(password) && /[a-z]/.test(password) || /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

export default function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerAccount, {});
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverErrorDismissed, setServerErrorDismissed] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const [capsLockActive, setCapsLockActive] = useState(false);
  const [editedFields, setEditedFields] = useState({});
  const nameRef = useRef(null);
  const passwordStrength = getPasswordStrength(values.password);
  const serverErrors = Object.fromEntries(
    Object.entries(state?.errors || {}).filter(([field]) => !editedFields[field]),
  );

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!state?.success || state.requiresApproval) return undefined;
    const timer = window.setTimeout(() => router.replace("/login"), 1400);
    return () => window.clearTimeout(timer);
  }, [router, state?.requiresApproval, state?.success]);

  function updateValue(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setEditedFields((current) => ({ ...current, [field]: true }));
    setServerErrorDismissed(true);
  }

  function handleSubmit(event) {
    if (pending) {
      event.preventDefault();
      return;
    }

    const errors = validateRegistration(normalizeRegistrationValues(values));
    setFieldErrors(errors);
    setServerErrorDismissed(false);
    if (Object.keys(errors).length) {
      event.preventDefault();
      const firstInvalid = Object.keys(errors)[0];
      document.getElementById(firstInvalid)?.focus();
    }
  }

  function updateCapsLock(event) {
    setCapsLockActive(event.getModifierState("CapsLock"));
  }

  if (state?.success) {
    return (
      <div className="registration-success" role="status">
        <p>{state.message}</p>
        <a href="/login">{state.requiresApproval ? "Kembali ke halaman masuk" : "Masuk sekarang"}</a>
      </div>
    );
  }

  return (
    <form className="register-form" action={formAction} onSubmit={handleSubmit} noValidate>
      <div className="register-honeypot" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="field register-field">
        <label htmlFor="nama">Nama lengkap</label>
        <input
          ref={nameRef}
          className="register-input"
          id="nama"
          name="nama"
          type="text"
          autoComplete="name"
          maxLength={100}
          required
          value={values.nama}
          aria-invalid={Boolean(fieldErrors.nama || serverErrors.nama)}
          aria-describedby={fieldErrors.nama || serverErrors.nama ? "nama-error" : undefined}
          onChange={(event) => updateValue("nama", event.target.value)}
          disabled={pending}
        />
        {(fieldErrors.nama || serverErrors.nama) && <p className="field-error" id="nama-error">{fieldErrors.nama || serverErrors.nama}</p>}
      </div>

      <div className="field register-field">
        <label htmlFor="username">Username</label>
        <input
          className="register-input"
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck="false"
          minLength={4}
          maxLength={20}
          required
          value={values.username}
          aria-invalid={Boolean(fieldErrors.username || serverErrors.username)}
          aria-describedby={fieldErrors.username || serverErrors.username ? "username-error" : undefined}
          onChange={(event) => updateValue("username", event.target.value.toLowerCase())}
          disabled={pending}
        />
        {(fieldErrors.username || serverErrors.username) && <p className="field-error" id="username-error">{fieldErrors.username || serverErrors.username}</p>}
      </div>

      <div className="field register-field">
        <label htmlFor="email">Email</label>
        <input
          className="register-input"
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          value={values.email}
          aria-invalid={Boolean(fieldErrors.email || serverErrors.email)}
          aria-describedby={fieldErrors.email || serverErrors.email ? "email-error" : undefined}
          onChange={(event) => updateValue("email", event.target.value.toLowerCase())}
          disabled={pending}
        />
        {(fieldErrors.email || serverErrors.email) && <p className="field-error" id="email-error">{fieldErrors.email || serverErrors.email}</p>}
      </div>

      <div className="field register-field">
        <label htmlFor="password">Password</label>
        <div className="register-password-wrap">
          <input
            id="password"
            name="password"
            type={passwordVisible ? "text" : "password"}
            autoComplete="new-password"
            maxLength={72}
            required
            value={values.password}
            aria-invalid={Boolean(fieldErrors.password || serverErrors.password)}
            aria-describedby={[
              fieldErrors.password || serverErrors.password ? "password-error" : null,
              "password-strength",
              capsLockActive ? "register-caps-lock" : null,
            ].filter(Boolean).join(" ")}
            onChange={(event) => updateValue("password", event.target.value)}
            onKeyDown={updateCapsLock}
            onKeyUp={updateCapsLock}
            onBlur={() => setCapsLockActive(false)}
            disabled={pending}
          />
          <button
            type="button"
            className="register-password-toggle"
            aria-label={passwordVisible ? "Sembunyikan password" : "Tampilkan password"}
            aria-pressed={passwordVisible}
            onClick={() => setPasswordVisible((visible) => !visible)}
          >
            {passwordVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        <div className="password-strength" id="password-strength" aria-live="polite">
          <span className="password-strength-bars" aria-hidden="true">
            {[1, 2, 3, 4].map((level) => <span className={passwordStrength >= level ? "filled" : ""} key={level} />)}
          </span>
          <span>
            {values.password
              ? `Kekuatan password: ${passwordStrength < 3 ? "Lemah" : passwordStrength === 3 ? "Cukup" : "Kuat"}`
              : "Password minimal 8 karakter, huruf dan angka."}
          </span>
        </div>
        {(fieldErrors.password || serverErrors.password) && <p className="field-error" id="password-error">{fieldErrors.password || serverErrors.password}</p>}
      </div>

      <div className="field register-field">
        <label htmlFor="konfirmasiPassword">Konfirmasi password</label>
        <div className="register-password-wrap">
          <input
            id="konfirmasiPassword"
            name="konfirmasiPassword"
            type={confirmationVisible ? "text" : "password"}
            autoComplete="new-password"
            maxLength={72}
            required
            value={values.konfirmasiPassword}
            aria-invalid={Boolean(fieldErrors.konfirmasiPassword || serverErrors.konfirmasiPassword)}
            aria-describedby={[
              fieldErrors.konfirmasiPassword || serverErrors.konfirmasiPassword ? "confirmation-error" : null,
              capsLockActive ? "register-caps-lock" : null,
            ].filter(Boolean).join(" ") || undefined}
            onChange={(event) => updateValue("konfirmasiPassword", event.target.value)}
            onKeyDown={updateCapsLock}
            onKeyUp={updateCapsLock}
            onBlur={() => setCapsLockActive(false)}
            disabled={pending}
          />
          <button
            type="button"
            className="register-password-toggle"
            aria-label={confirmationVisible ? "Sembunyikan password" : "Tampilkan password"}
            aria-pressed={confirmationVisible}
            onClick={() => setConfirmationVisible((visible) => !visible)}
          >
            {confirmationVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        {(fieldErrors.konfirmasiPassword || serverErrors.konfirmasiPassword) && (
          <p className="field-error" id="confirmation-error">{fieldErrors.konfirmasiPassword || serverErrors.konfirmasiPassword}</p>
        )}
      </div>

      {capsLockActive && <p className="caps-lock-warning" id="register-caps-lock" role="status">Caps Lock sedang aktif.</p>}
      {state?.error && !serverErrorDismissed && <p className="login-error" role="alert">{state.error}</p>}

      <button className="login-submit" type="submit" disabled={pending}>
        {pending ? <><LoaderCircle className="login-spinner" size={18} aria-hidden="true" />Mendaftarkan akun...</> : "Daftar"}
      </button>
    </form>
  );
}
