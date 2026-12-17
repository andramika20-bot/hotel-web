export function normalizeRegistrationValues(values) {
  return {
    nama: String(values.nama || "").normalize("NFKC").trim().replace(/\s+/g, " "),
    username: String(values.username || "").normalize("NFKC").trim().toLowerCase(),
    email: String(values.email || "").normalize("NFKC").trim().toLowerCase(),
    password: String(values.password || ""),
    konfirmasiPassword: String(values.konfirmasiPassword || ""),
  };
}

export function validateRegistration(values) {
  const errors = {};
  const nama = String(values.nama || "").trim();
  const username = String(values.username || "").trim().toLowerCase();
  const email = String(values.email || "").trim();
  const password = String(values.password || "");
  const confirmation = String(values.konfirmasiPassword || "");

  if (nama.length < 3 || nama.length > 100) {
    errors.nama = "Nama lengkap wajib diisi minimal 3 karakter.";
  }
  if (!/^[a-z0-9._]{4,20}$/.test(username)) {
    errors.username = "Username harus 4–20 karakter: huruf kecil, angka, titik, atau underscore.";
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    errors.email = "Masukkan alamat email yang valid.";
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = "Password minimal 8 karakter dan harus mengandung huruf serta angka.";
  } else if (new TextEncoder().encode(password).length > 72) {
    errors.password = "Password maksimal 72 byte.";
  }
  if (!confirmation || confirmation !== password) {
    errors.konfirmasiPassword = "Konfirmasi password harus sama.";
  }

  return errors;
}
