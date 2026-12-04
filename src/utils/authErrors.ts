/**
 * A message for the person signing in, from a Firebase Auth error. Unknown
 * errors get a general message; null means "say nothing" (they closed the popup).
 */
export const authErrorMessage = (error: unknown): string | null => {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return null;
    case 'auth/popup-blocked':
      return 'Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.';
    // With email enumeration protection on, a wrong password and an unknown
    // email both arrive as invalid-credential.
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau password salah.';
    case 'auth/invalid-email':
      return 'Format email tidak valid.';
    case 'auth/missing-password':
      return 'Masukkan password.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Masuk dengan password, atau dengan Google bila akun dibuat lewat Google.';
    case 'auth/account-exists-with-different-credential':
      return 'Email ini sudah terdaftar dengan cara masuk lain. Masuk dengan email dan password.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Password terlalu lemah. Gunakan minimal 8 karakter.';
    case 'auth/user-disabled':
      return 'Akun ini dinonaktifkan. Hubungi kami untuk bantuan.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
    case 'auth/network-request-failed':
      return 'Tidak ada koneksi internet. Periksa jaringan lalu coba lagi.';
    case 'auth/operation-not-allowed':
      return 'Cara masuk ini belum diaktifkan. Hubungi kami untuk bantuan.';
    default:
      return 'Terjadi kesalahan. Silakan coba lagi.';
  }
};
