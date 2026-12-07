# Halaman Presentasi: Secure Authentication pada Aplikasi Kasir

Dokumen ini menjelaskan empat fitur autentikasi yang diterapkan pada aplikasi KasirKu.

## Ringkasan

| Fitur | File utama | Garis besar |
|---|---|---|
| Secure Token Storage | `src/lib/supabase.ts` | Sesi Supabase disimpan melalui `expo-secure-store`. |
| Supabase Auth Flow | `src/context/AuthContext.tsx`, layar login, dan layar pendaftaran | Membuat akun, masuk, keluar, serta mengelola loading. |
| Global AuthContext | `src/context/AuthContext.tsx` | Membagikan state autentikasi ke seluruh aplikasi. |
| Route Protection Guards | `src/app/_layout.tsx` | Melindungi route dari akses tanpa autentikasi. |

---

# 1. Secure Token Storage

## Lokasi kode

- **File:** `src/lib/supabase.ts`
- **Adapter:** baris 7-16
- **Konfigurasi Supabase:** baris 26-32
- **Pengecekan konfigurasi:** baris 19-24

## Kode implementasi

```tsx
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  'https://placeholder.supabase.co';

const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'placeholder-anon-key';
```

URL dan anon key dibaca secara dinamis dari environment. Nilai fallback hanya placeholder. Kredensial tidak ditulis langsung di source code.

```tsx
export const ExpoSecureStoreAdapter = {
  async getItem(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(key, value);
  },

  async removeItem(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(key);
  },
};
```

### Maksud setiap metode

| Metode | Maksud |
|---|---|
| `getItem(key)` | Membaca sesi yang tersimpan untuk proses rehidrasi saat aplikasi dibuka kembali. |
| `setItem(key, value)` | Menyimpan atau memperbarui representasi sesi setelah login atau refresh token. |
| `removeItem(key)` | Menghapus data sesi saat logout. |

Adapter mengimplementasikan kontrak asinkron yang diperlukan oleh Supabase. Supabase yang menentukan kapan metode tersebut dipanggil.

```tsx
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
```

### Maksud setiap opsi

- `storage`: memakai SecureStore sebagai penyimpan sesi.
- `autoRefreshToken: true`: Supabase otomatis mencoba memperbarui access token sebelum kedaluwarsa.
- `persistSession: true`: sesi tetap tersimpan setelah aplikasi ditutup dan dibuka kembali.
- `detectSessionInUrl: false`: tidak memproses callback URL autentikasi pada aplikasi mobile native.

Di iOS, SecureStore menggunakan Keychain. Di Android, penyimpanan dienkripsi menggunakan Android Keystore. Implementasi ini tidak memakai `AsyncStorage` maupun `localStorage`.

## Pengecekan konfigurasi

```tsx
export const isSupabaseConfigured = Boolean(
  process.env.EXPO_PUBLIC_SUPABASE_URL &&
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY &&
    !process.env.EXPO_PUBLIC_SUPABASE_URL.includes('your-project') &&
    !process.env.EXPO_PUBLIC_SUPABASE_URL.includes('placeholder')
);
```

Variabel ini digunakan oleh AuthContext untuk menentukan apakah Supabase siap dipakai. Jika belum dikonfigurasi, aplikasi menampilkan pesan atau dapat menggunakan mode demo.

---

# 2. Supabase Auth Flow

## A. Sign Up

### Lokasi kode

- Validasi form: `src/app/(auth)/register.tsx`, baris 29-52
- Fungsi Supabase: `src/context/AuthContext.tsx`, baris 150-192
- Tampilan tombol/loading: `src/app/(auth)/register.tsx`, baris 234-244

### Alur kode

Layar pendaftaran memvalidasi:

```tsx
if (!name.trim()) {
  setErrorMessage('Nama kasir wajib diisi.');
  return;
}

if (!email.trim() || !password) {
  setErrorMessage('Email dan kata sandi wajib diisi.');
  return;
}

if (password.length < 6) {
  setErrorMessage('Kata sandi minimal 6 karakter.');
  return;
}

if (password !== confirmPassword) {
  setErrorMessage('Konfirmasi kata sandi tidak cocok.');
  return;
}
```

Validasi ini berjalan di client sebagai bantuan pengguna, tetapi tidak menggantikan validasi Supabase dan aturan keamanan server.

Setelah validasi, layar memanggil fungsi context:

```tsx
const { error, needsEmailConfirmation } =
  await signUp(email, password, name);
```

Di AuthContext, proses utamanya adalah:

```tsx
const signUp = async (
  email: string,
  password: string,
  name: string
): Promise<AuthResponse> => {
  setIsSubmitting(true);

  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          cashier_name: name.trim(),
        },
      },
    });

    if (error) {
      return { error: mapAuthErrorMessage(error) };
    }

    const needsEmailConfirmation = !data.session;

    return {
      error: null,
      needsEmailConfirmation,
    };
  } finally {
    setIsSubmitting(false);
  }
};
```

### Penjelasan

- `setIsSubmitting(true)` menandai proses sedang berjalan.
- `signUp()` mengirim kredensial dan metadata nama kasir ke Supabase.
- `user_metadata` menyimpan nama kasir pada profil user.
- `needsEmailConfirmation` bernilai `true` jika Supabase meminta konfirmasi email dan belum mengembalikan session.
- `finally` memastikan loading selalu dihentikan, baik berhasil maupun gagal.

## B. Sign In

### Lokasi kode

- Handler login: `src/app/(auth)/login.tsx`, baris 27-39
- Fungsi Supabase: `src/context/AuthContext.tsx`, baris 118-147
- Tombol/loading: `src/app/(auth)/login.tsx`, baris 157-169

Layar login melakukan pemeriksaan awal:

```tsx
if (!email.trim() || !password) {
  setErrorMessage('Silakan isi email dan kata sandi.');
  return;
}

const { error } = await signIn(email, password);
```

Fungsi di AuthContext memanggil Supabase:

```tsx
setIsSubmitting(true);

try {
  const { data, error } =
    await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

  if (error) {
    return { error: mapAuthErrorMessage(error) };
  }

  setSession(data.session);
  setUser(data.user);
  setDemoUser(null);

  return { error: null };
} finally {
  setIsSubmitting(false);
}
```

### Alur yang terjadi

1. Tombol login menonaktifkan diri dan menampilkan spinner.
2. Supabase memvalidasi email dan kata sandi.
3. Jika sukses, sesi disimpan melalui SecureStore oleh Supabase.
4. AuthContext memperbarui `session` dan `user`.
5. Listener autentikasi juga menerima perubahan.
6. Route guard mengalihkan kasir ke halaman utama.
7. Jika gagal, pesan error ditampilkan.
8. `isSubmitting` dikembalikan ke `false`.

## C. Sign Out

### Lokasi kode

- Fungsi logout: `src/context/AuthContext.tsx`, baris 196-218

```tsx
setIsSubmitting(true);

try {
  setDemoUser(null);
  setSession(null);
  setUser(null);

  if (isSupabaseConfigured) {
    try {
      await supabase.auth.signOut();
    } catch (supabaseErr) {
      console.warn(
        'Peringatan saat supabase signOut:',
        supabaseErr
      );
    }
  }

  return { error: null };
} finally {
  setIsSubmitting(false);
}
```

Urutan yang terjadi:

1. `session` dan `user` di state context dikosongkan.
2. Supabase dipanggil untuk mengakhiri session server.
3. Storage adapter menghapus sesi persisten melalui SecureStore.
4. Listener `onAuthStateChange` menerima event logout.
5. Route guard mengarahkan kasir ke halaman login.

Pada implementasi saat ini, error yang muncul dari `supabase.auth.signOut()` ditangkap secara terpisah lalu dicatat sebagai peringatan. State UI tetap dikosongkan dan fungsi mengembalikan hasil sukses. Hal ini perlu dipertimbangkan jika aplikasi membutuhkan logout yang dapat dijamin berhasil pada semua kondisi jaringan.

## D. Loading States

### Lokasi kode

- `isLoading`: `src/context/AuthContext.tsx`, baris 36
- `isSubmitting`: `src/context/AuthContext.tsx`, baris 37

Ada dua loading yang memiliki tujuan berbeda:

| State | Maksud | Contoh tampilan |
|---|---|---|
| `isLoading` | Menunggu pemeriksaan atau rehidrasi sesi startup. | Spinner “Memeriksa sesi kasir...” |
| `isSubmitting` | Menunggu operasi login atau pendaftaran. | Spinner di tombol dan tombol dinonaktifkan |

Contoh penggunaan `isSubmitting` pada tombol:

```tsx
<TouchableOpacity
  disabled={isSubmitting}
  onPress={handleLogin}
  style={[
    authStyles.primaryButton,
    isSubmitting && authStyles.primaryButtonDisabled,
  ]}
>
  {isSubmitting ? (
    <ActivityIndicator size="small" />
  ) : (
    <Text>Masuk ke KasirKu</Text>
  )}
</TouchableOpacity>
```

Blok `finally` sangat penting karena menghentikan loading meskipun request mengalami error atau jaringan gagal.

---

# 3. Global AuthContext dan Real-time Session Subscription

## Lokasi kode

- Tipe context: `src/context/AuthContext.tsx`, baris 17-29
- Pembuatan context: baris 31
- Provider dan state: baris 33-37
- Rehidrasi: baris 41-69
- Listener: baris 71-86
- Nilai context: baris 229-243
- Hook `useAuth`: baris 246-252

## AuthContextType

```tsx
interface AuthContextType {
  session: Session | null;
  user: User | null;
  cashierName: string;
  cashierEmail: string;
  isLoading: boolean;
  isSubmitting: boolean;
  isConfigured: boolean;
  signIn: (...) => Promise<AuthResponse>;
  signUp: (...) => Promise<AuthResponse>;
  signOut: () => Promise<AuthResponse>;
  demoLogin: (name?: string) => void;
}
```

Interface ini menjadi kontrak tipe bagi semua komponen yang memakai autentikasi.

## State awal

```tsx
const [session, setSession] = useState<Session | null>(null);
const [user, setUser] = useState<User | null>(null);
const [isLoading, setIsLoading] = useState<boolean>(true);
const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
```

- `session` menyimpan objek sesi Supabase.
- `user` menyimpan data user.
- `isLoading` menandai proses startup.
- `isSubmitting` menandai proses form.

## Rehidrasi sesi saat startup

```tsx
useEffect(() => {
  let isMounted = true;

  async function initializeAuth() {
    const { data, error } =
      await supabase.auth.getSession();

    if (isMounted) {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setIsLoading(false);
    }
  }

  void initializeAuth();
}, []);
```

`getSession()` membaca status sesi yang dipersist oleh Supabase melalui SecureStore. Hasil rehidrasi kemudian disimpan ke state React.

Urutan startup:

1. Provider dipasang.
2. `isLoading` bernilai `true`.
3. `getSession()` membaca sesi tersimpan.
4. `session` dan `user` diperbarui.
5. `isLoading` menjadi `false`.
6. Route guard dapat menjalankan redirect.

## Real-time listener

```tsx
const {
  data: { subscription },
} = supabase.auth.onAuthStateChange(
  (_event, currentSession) => {
    if (isMounted) {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      setIsLoading(false);
    }
  }
);
```

Listener dipanggil saat:

- user berhasil login;
- user logout;
- access token berhasil diperbarui;
- sesi diubah atau dibatalkan.

## Cleanup subscription

```tsx
return () => {
  isMounted = false;
  subscription.unsubscribe();
};
```

Cleanup menjaga aplikasi agar tidak mendaftarkan listener berulang atau memperbarui provider yang sudah dilepas.

## Penyediaan context

```tsx
const value: AuthContextType = {
  session,
  user,
  cashierName: getCashierName(),
  cashierEmail: getCashierEmail(),
  isLoading,
  isSubmitting,
  isConfigured: isSupabaseConfigured,
  signIn,
  signUp,
  signOut,
  demoLogin,
};

return (
  <AuthContext.Provider value={value}>
    {children}
  </AuthContext.Provider>
);
```

Setiap komponen turunan mendapat state dan fungsi terbaru tanpa menyimpan copy autentikasi sendiri.

## custom hook

```tsx
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth harus digunakan di dalam AuthProvider'
    );
  }

  return context;
}
```

Hook mempermudah penggunaan context:

```tsx
const { user, session, signOut, isLoading } = useAuth();
```

---

# 4. Route Protection Guards

## Lokasi kode

- Komponen guard: `src/app/_layout.tsx`, baris 10-29
- Loading startup: baris 38-58
- Pemasangan provider: baris 145-147

## Membaca autentikasi

```tsx
function RootNavigationLayout() {
  const { session, user, cashierEmail, isLoading } =
    useAuth();

  const segments = useSegments();
}
```

- `useAuth()` mengambil status autentikasi.
- `useSegments()` memberi tahu route Expo Router yang sedang aktif.

## Menentukan autentikasi

```tsx
const inAuthGroup = segments[0] === '(auth)';

const isAuthenticated =
  Boolean(session || user || cashierEmail);

if (isLoading) return;
```

Pemeriksaan loading dilakukan sebelum redirect. Karena itu aplikasi menunggu pemulihan sesi dari SecureStore agar tidak menganggap user logout hanya karena startup belum selesai.

## Redirect

```tsx
if (!isAuthenticated && !inAuthGroup) {
  router.replace('/(auth)/login');
} else if (isAuthenticated && inAuthGroup) {
  router.replace('/');
}
```

### Dua aturan guard

| Kondisi | Tujuan |
|---|---|
| Belum login dan sedang tidak di `(auth)` | Pergi ke halaman login |
| Sudah login dan sedang di `(auth)` | Pergi ke halaman utama |
| Sedang memulihkan session | Jangan redirect dulu |

`router.replace()` digunakan agar halaman login atau halaman sebelumnya tidak tetap ada dalam riwayat route.

## Loading saat startup

```tsx
if (isLoading) {
  return (
    <View>
      <ActivityIndicator />
      <Text>Memeriksa sesi kasir...</Text>
    </View>
  );
}
```

Layer ini mencegah halaman kasir atau halaman login berkedip sebelum Supabase selesai membaca sesi.

## Pemasangan provider

```tsx
export default function RootLayout() {
  return (
    <AuthProvider>
      <CashierProvider>
        <RootNavigationLayout />
      </CashierProvider>
    </AuthProvider>
  );
}
```

Pemasangan ini memastikan semua child screen dapat memakai context, dan route guard memperoleh state autentikasi yang sama.

---

# Alur Lengkap untuk Presentasi

1. Aplikasi dibuka dan `AuthProvider` dipasang.
2. State `isLoading` bernilai `true`.
3. `getSession()` memeriksa sesi yang tersimpan melalui SecureStore.
4. Session dan user diperbarui di context.
5. Route guard menunggu loading selesai, lalu menentukan halaman tujuan.
6. Saat login, layar memanggil `signIn`.
7. Supabase menyimpan session melalui adapter SecureStore.
8. Listener memperbarui `session` dan `user` secara real-time.
9. Route guard mengarahkan dari halaman login ke katalog.
10. Saat app dibuka kembali, `getSession()` memulihkan sesi tanpa login ulang.
11. Saat logout, state dikosongkan dan Supabase menghapus sesi persisten.
12. Listener dan route guard mengarahkan kasir kembali ke login.

## Pertanyaan yang mungkin ditanyakan asisten lab

**Mengapa memakai SecureStore?**  
Karena access token dan refresh token tidak boleh disimpan di storage biasa. SecureStore memakai mekanisme terenkripsi platform, yaitu Keychain pada iOS dan Android Keystore pada Android.

**Apakah anon key rahasia?**  
Tidak. `EXPO_PUBLIC_SUPABASE_ANON_KEY` aman untuk dibawa ke client sebagai identitas proyek. Pengamanan data tetap bergantung pada Supabase RLS dan kebijakan database.

**Apa bedanya `isLoading` dan `isSubmitting`?**  
`isLoading` adalah proses pemulihan sesi saat startup; `isSubmitting` adalah proses request dari form login atau pendaftaran.

**Apa maksud `getSession()`?**  
Mengambil sesi Supabase yang dipulihkan dari penyimpanan persisten saat aplikasi dijalankan kembali.

**Apa maksud `onAuthStateChange()`?**  
Listener yang memperbarui state secara real-time setiap kali status autentikasi atau session berubah.

**Apa yang dilindungi route guard?**  
Pola navigasi aplikasi: kasir yang belum login diarahkan ke login, sedangkan kasir yang sudah login tidak boleh kembali ke halaman autentikasi.

export default function HalamanBaru() {
  return <Text>Halaman Baru</Text>;
}