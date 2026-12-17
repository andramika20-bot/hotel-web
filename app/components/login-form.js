"use client";

import { Eye, EyeOff, KeyRound, LoaderCircle, UserRound } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

const fieldMessages = {
  username: "Username wajib diisi.",
  password: "Password wajib diisi.",
};

export default function LoginForm({ action }) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  const [visible, setVisible] = useState(false);
  const [capsLockActive, setCapsLockActive] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorDismissed, setErrorDismissed] = useState(false);
  const usernameRef = useRef(null);

  useEffect(() => {
    usernameRef.current?.focus();
  }, []);

  function handleSubmit(event) {
    if (pending) {
      event.preventDefault();
      return;
    }

    const formData = new FormData(event.currentTarget);
    const errors = {};
    for (const field of ["username", "password"]) {
      const value = String(formData.get(field) || "");
      if (field === "username" ? !value.trim() : !value) {
        errors[field] = fieldMessages[field];
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      event.preventDefault();
      const firstInvalidField = errors.username ? usernameRef.current : document.getElementById("password");
      firstInvalidField?.focus();
      return;
    }

    setErrorDismissed(false);
  }

  function clearFieldError(field) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setErrorDismissed(true);
  }

  const loginError =
    errorDismissed || pending
      ? null
      : state?.error === "server"
      ? "Kami tidak dapat memproses login saat ini. Silakan coba kembali."
      : state?.error === "pending"
        ? "Akun Anda belum disetujui administrator."
        : state?.error === "rejected"
          ? "Pendaftaran Anda ditolak."
          : state?.error === "inactive"
            ? "Akun dinonaktifkan."
      : state?.error
        ? "Username atau password salah. Periksa kembali lalu coba lagi."
        : null;

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate>
      <div className={`field login-field${fieldErrors.username ? " has-error" : ""}`}>
        <label htmlFor="username">Username</label>
        <div className="input-with-icon">
          <UserRound size={19} aria-hidden="true" />
          <input
            ref={usernameRef}
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck="false"
            maxLength={50}
            required
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={fieldErrors.username ? "username-error" : undefined}
            onChange={() => clearFieldError("username")}
          />
        </div>
        {fieldErrors.username && <p className="field-error" id="username-error">{fieldErrors.username}</p>}
      </div>

      <div className={`field login-field${fieldErrors.password ? " has-error" : ""}`}>
        <label htmlFor="password">Password</label>
        <div className="input-with-icon password-input">
          <KeyRound size={19} aria-hidden="true" />
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            maxLength={255}
            required
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={[
              fieldErrors.password ? "password-error" : null,
              capsLockActive ? "caps-lock-warning" : null,
            ].filter(Boolean).join(" ") || undefined}
            onChange={() => clearFieldError("password")}
            onKeyDown={(event) => setCapsLockActive(event.getModifierState("CapsLock"))}
            onKeyUp={(event) => setCapsLockActive(event.getModifierState("CapsLock"))}
            onBlur={() => setCapsLockActive(false)}
          />
          <button
            className="password-toggle"
            type="button"
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
            aria-pressed={visible}
          >
            {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        </div>
        {fieldErrors.password && <p className="field-error" id="password-error">{fieldErrors.password}</p>}
        {capsLockActive && <p className="caps-lock-warning" id="caps-lock-warning" role="status">Caps Lock sedang aktif.</p>}
      </div>

      <div className="login-options">
        <label className="remember-control" htmlFor="remember-me">
          <input id="remember-me" name="rememberMe" type="checkbox" />
          <span>Ingat saya</span>
        </label>
        <p className="forgot-text">Lupa password? Hubungi administrator</p>
      </div>

      {loginError && <p className="login-error" role="alert">{loginError}</p>}

      <button className="login-submit" type="submit" disabled={pending}>
        {pending ? <><LoaderCircle className="login-spinner" size={18} aria-hidden="true" />Memeriksa akun...</> : "Masuk"}
      </button>
    </form>
  );
}
