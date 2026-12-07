# Catatan Belajar: Autentikasi Supabase KasirKu

Catatan ini merangkum penyimpanan token, alur autentikasi, state global, dan perlindungan route pada aplikasi. Implementasi sumber:

- [Klien Supabase dan SecureStore](./src/lib/supabase.ts)
- [AuthContext](./src/context/AuthContext.tsx)
- [Root layout dan route guard](./src/app/_layout.tsx)
- [Layar login](<./src/app/(auth)/login.tsx>)
- [Layar pendaftaran](<./src/app/(auth)/register.tsx>)

## 1. Secure Token Storage

Supabase membutuhkan storage adapter dengan tiga operasi asinkron. Adapter aplikasi meneruskan operasi tersebut ke `expo-secure-store`:

```ts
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

Klien Supabase menggunakan adapter tersebut:

```ts
auth: {
  storage: ExpoSecureStoreAdapter,
  autoRefreshToken: true,
  persistSession: true,
  detectSessionInUrl: false,
}
```

Supabase mengelola sesi—termasuk access token dan refresh token—lalu menyimpan representasi sesi melalui `setItem`. Saat sesi dibutuhkan, Supabase memanggil `getItem`; saat logout, Supabase menghapusnya dengan `removeItem`. Aplikasi tidak perlu menyimpan token sendiri di `AsyncStorage` atau `localStorage`.

Di iOS, SecureStore menggunakan Keychain; di Android, nilainya dienkripsi menggunakan Android Keystore. SecureStore ditujukan untuk platform native dan bukan storage web.

URL dan anon key diambil dari `EXPO_PUBLIC_SUPABASE_URL` serta `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Nilai berawalan `EXPO_PUBLIC_` tersedia di bundle aplikasi, jadi jangan pernah menaruh service-role key di sana. Keamanan akses data tetap harus ditegakkan dengan kebijakan Supabase Row Level Security (RLS).

## 2. Alur Sign Up

Layar pendaftaran melakukan validasi dasar sebelum memanggil `signUp` dari `useAuth()`:

- Nama dan email harus diisi.
- Kata sandi minimal enam karakter.
- Konfirmasi kata sandi harus cocok.

Di `AuthContext`, `signUp` memanggil `supabase.auth.signUp()` dengan email yang sudah di-trim, kata sandi, dan metadata nama kasir. Jika Supabase tidak langsung memberikan sesi, `needsEmailConfirmation` bernilai `true`; layar pendaftaran meminta kasir mengonfirmasi email. Status `isSubmitting` dikembalikan ke `false` di blok `finally`, termasuk saat terjadi error.

## 3. Alur Sign In

1. Layar login memeriksa email dan kata sandi tidak kosong.
2. `signIn` memastikan konfigurasi Supabase tersedia, lalu mengatur `isSubmitting` menjadi `true`.
3. Supabase memvalidasi kredensial melalui `signInWithPassword()`.
4. Jika berhasil, `session` dan `user` diperbarui, lalu mode demo dibersihkan.
5. Listener autentikasi juga menerima perubahan sesi. Root layout melihat status autentikasi dan mengarahkan kasir ke halaman utama.
6. Jika gagal, pesan error ditampilkan dan `isSubmitting` dikembalikan ke `false`.

## 4. Alur Sign Out

`signOut` menghapus state mode demo, `session`, dan `user` dari context, lalu memanggil `supabase.auth.signOut()` jika Supabase terkonfigurasi. Supabase menghapus sesi persisten melalui adapter SecureStore. Setelah status tidak terautentikasi, route guard mengarahkan kasir kembali ke halaman login.

**Catatan implementasi saat ini:** jika pemanggilan `supabase.auth.signOut()` melempar error, kode mencatat peringatan, tetapi tetap mengembalikan hasil sukses. Artinya, UI dapat terlihat sudah logout meskipun penghapusan sesi persisten gagal; perilaku error ini perlu diperhatikan jika logout yang terjamin menjadi kebutuhan.

## 5. Global AuthContext dan Real-time Session

`AuthProvider` berada di tingkat root aplikasi, sehingga halaman di dalamnya dapat memakai `useAuth()` untuk membaca state dan memanggil operasi autentikasi. Context menyimpan `session`, `user`, `isLoading`, dan `isSubmitting`, serta menyediakan informasi kasir dan fungsi autentikasi.

Saat provider pertama kali dipasang:

1. `isLoading` mulai bernilai `true`.
2. `supabase.auth.getSession()` meminta Supabase memulihkan sesi yang tersimpan melalui SecureStore. Hasilnya mengisi `session` dan `user`.
3. `supabase.auth.onAuthStateChange()` mendengarkan perubahan seperti sign in, sign out, dan token refresh. Setiap perubahan memperbarui `session` dan `user`, lalu mengakhiri loading.
4. Saat provider dilepas, `subscription.unsubscribe()` menghentikan listener. Penanda `isMounted` mencegah state diperbarui setelah unmount.

`useAuth()` mengembalikan nilai context. Jika dipanggil di luar `<AuthProvider>`, hook melempar error agar kesalahan pemasangan provider terlihat jelas.

## 6. Loading States

Ada dua state loading dengan kegunaan berbeda:

- `isLoading`: menandakan aplikasi masih memulihkan sesi awal. Root layout menampilkan indikator “Memeriksa sesi kasir...” dan belum menjalankan redirect sampai pemeriksaan selesai.
- `isSubmitting`: menandakan operasi form seperti daftar atau login sedang berlangsung. Tombol form dinonaktifkan dan menampilkan indikator proses.

Pemisahan ini mencegah spinner form dipakai untuk menunggu pemulihan sesi saat aplikasi baru dibuka.

## 7. Route Protection Guards

`RootNavigationLayout` membaca `session`, `user`, `cashierEmail`, dan `isLoading` dari context, lalu membaca grup route aktif dengan `useSegments()` dari Expo Router.

- Ketika `isLoading` masih `true`, guard menunggu dan menampilkan loading.
- Jika belum terautentikasi dan bukan berada di grup `/(auth)`, guard menjalankan `router.replace('/(auth)/login')`.
- Jika sudah terautentikasi tetapi masih di grup `/(auth)`, guard menjalankan `router.replace('/')`.

`AuthProvider` membungkus layout navigasi di `src/app/_layout.tsx`, sehingga state autentikasi sudah tersedia saat guard dan layar membaca `useAuth()`. `router.replace()` mengganti route saat ini, bukan menambahkan halaman baru ke riwayat navigasi.

## Ringkasan Alur untuk Demo

> Saat aplikasi dibuka, AuthProvider meminta Supabase memulihkan sesi dari SecureStore. Selama pemeriksaan berlangsung, route guard menampilkan loading. Setelah itu, listener Supabase menjaga state user dan session tetap sinkron setiap kali login, logout, atau token diperbarui. Guard kemudian mengarahkan kasir ke halaman login atau halaman utama sesuai status autentikasinya. Token dikelola Supabase dan disimpan melalui SecureStore, bukan melalui AsyncStorage.

## 8. Peta Detail Kode: File, Baris, dan Maksud

Nomor di bawah menunjuk ke baris awal kode yang dibahas. Nomor baris dapat berubah jika file sumber diedit.

### A. Klien Supabase dan SecureStore

| Lokasi | Maksud kode |
|---|---|
| [Import SecureStore dan Supabase](./src/lib/supabase.ts:1) | Mengimpor API native untuk penyimpanan aman dan fungsi `createClient` untuk membuat klien Supabase. |
| [Membaca URL dan anon key](./src/lib/supabase.ts:4) | Mengambil konfigurasi dari environment. Nilai fallback adalah placeholder agar aplikasi tetap bisa dibuka saat Supabase belum dikonfigurasi; bukan kredensial proyek. |
| [ExpoSecureStoreAdapter](./src/lib/supabase.ts:7) | Membuat objek yang memenuhi antarmuka storage asinkron yang diperlukan Supabase Auth. |
| [getItem](./src/lib/supabase.ts:8) | Membaca nilai sesi yang tersimpan dengan `SecureStore.getItemAsync`. Hasilnya berupa teks atau `null` jika belum ada. |
| [setItem](./src/lib/supabase.ts:11) | Menulis nilai sesi melalui `SecureStore.setItemAsync`; inilah jalur persistensi sesi setelah autentikasi. |
| [removeItem](./src/lib/supabase.ts:14) | Menghapus nilai sesi melalui `SecureStore.deleteItemAsync`, umumnya saat logout. |
| [isSupabaseConfigured](./src/lib/supabase.ts:19) | Memastikan environment memiliki URL dan anon key serta URL bukan placeholder, sebelum operasi autentikasi dilakukan. |
| [createClient dan opsi auth](./src/lib/supabase.ts:26) | Menghubungkan adapter ke klien. `persistSession` menyimpan sesi, `autoRefreshToken` mengaktifkan refresh token, dan `detectSessionInUrl: false` menonaktifkan deteksi callback URL web. |

### B. Tipe dan Context global

| Lokasi | Maksud kode |
|---|---|
| [AuthResponse](./src/context/AuthContext.tsx:12) | Menetapkan bentuk hasil fungsi auth: pesan error dan, bila perlu, status konfirmasi email. |
| [AuthContextType](./src/context/AuthContext.tsx:17) | Menentukan tipe state dan fungsi yang boleh digunakan oleh halaman, termasuk `session`, `user`, status loading, serta sign in/up/out. |
| [Pembuatan AuthContext](./src/context/AuthContext.tsx:31) | Nilai awal `undefined` dipakai agar `useAuth()` bisa mendeteksi pemakaian di luar provider. |
| [AuthProvider dan state awal](./src/context/AuthContext.tsx:33) | Menyimpan state bersama. `session` dan `user` dimulai kosong; `isLoading` dimulai `true` agar route tidak diputuskan sebelum rehidrasi selesai. |
| [useEffect inisialisasi](./src/context/AuthContext.tsx:41) | Menjalankan pemulihan sesi dan memasang listener sekali saat provider dipasang. `isMounted` mencegah update state setelah unmount. |
| [Pemeriksaan konfigurasi](./src/context/AuthContext.tsx:46) | Jika Supabase belum dikonfigurasi, startup melewati pemanggilan auth dan mematikan `isLoading`. |
| [getSession](./src/context/AuthContext.tsx:51) | Meminta Supabase membaca sesi persisten melalui adapter SecureStore. Hasilnya mengisi `session` dan `user`. |
| [onAuthStateChange](./src/context/AuthContext.tsx:73) | Mendaftarkan listener untuk perubahan autentikasi dari Supabase, termasuk login, logout, dan refresh token. |
| [Update dari listener](./src/context/AuthContext.tsx:75) | Menyalin sesi terbaru ke state React, memperbarui user, membersihkan user demo jika ada sesi Supabase, lalu mengakhiri loading. |
| [Cleanup saat unmount](./src/context/AuthContext.tsx:84) | Mengubah penanda mounted dan memanggil `subscription.unsubscribe()` agar listener tidak tertinggal. |
| [Nilai context](./src/context/AuthContext.tsx:229) | Menggabungkan state, data tampilan kasir, dan fungsi auth ke satu objek yang dibagikan ke seluruh halaman. |
| [Provider membungkus children](./src/context/AuthContext.tsx:243) | Membuat nilai context tersedia bagi komponen turunan melalui React Context. |
| [Hook useAuth](./src/context/AuthContext.tsx:246) | Memberi cara singkat bagi layar untuk membaca context tanpa memanggil `useContext` sendiri. |
| [Validasi pemakaian hook](./src/context/AuthContext.tsx:248) | Melempar error yang jelas jika layar memakai `useAuth()` tanpa berada di dalam `AuthProvider`. |

### C. Sign Up, Sign In, Sign Out, dan loading form

| Lokasi | Maksud kode |
|---|---|
| [Handler Sign In di layar login](<./src/app/(auth)/login.tsx:27>) | Memeriksa input, memanggil `signIn`, dan menampilkan pesan error jika fungsi mengembalikan error. |
| [Pemeriksaan input login](<./src/app/(auth)/login.tsx:30>) | Mencegah request dikirim jika email atau kata sandi kosong. |
| [Pemanggilan signIn dari layar](<./src/app/(auth)/login.tsx:35>) | Mengirim kredensial ke fungsi di AuthContext, bukan mengimplementasikan autentikasi langsung di layar. |
| [Fungsi signIn di AuthContext](./src/context/AuthContext.tsx:118) | Menjadi satu pintu untuk validasi konfigurasi, mengatur status submit, memanggil Supabase, memperbarui state, dan menerjemahkan error. |
| [Request signInWithPassword](./src/context/AuthContext.tsx:128) | Meminta Supabase mengautentikasi email dan kata sandi. |
| [Update state setelah login](./src/context/AuthContext.tsx:137) | Menyimpan sesi/user di state React dan mematikan mode demo; listener Supabase juga menyinkronkan perubahan tersebut. |
| [Validasi pendaftaran](<./src/app/(auth)/register.tsx:29>) | Memeriksa nama, email, panjang kata sandi, dan kecocokan konfirmasi sebelum membuat request. |
| [Pemanggilan signUp dari layar](<./src/app/(auth)/register.tsx:52>) | Mengirim data pendaftaran melalui fungsi AuthContext dan menerima status konfirmasi email. |
| [Fungsi signUp di AuthContext](./src/context/AuthContext.tsx:150) | Memanggil layanan pendaftaran Supabase, menambahkan metadata nama kasir, menerjemahkan error, dan mengembalikan status konfirmasi. |
| [Request supabase.auth.signUp](./src/context/AuthContext.tsx:165) | Mengirim email, kata sandi, dan metadata seperti `full_name`/`cashier_name` ke Supabase. |
| [Pemeriksaan konfirmasi email](./src/context/AuthContext.tsx:181) | Menganggap konfirmasi diperlukan bila Supabase berhasil membuat user tetapi belum memberikan session. |
| [Fungsi signOut di AuthContext](./src/context/AuthContext.tsx:196) | Mengosongkan state lokal lalu meminta Supabase logout agar sesi persisten dihapus. |
| [Request Supabase signOut](./src/context/AuthContext.tsx:205) | Meminta Supabase menghapus sesi melalui storage adapter. Penanganan error saat ini dijelaskan pada bagian Sign Out di atas. |
| [Mode demo](./src/context/AuthContext.tsx:222) | Mengisi identitas kasir demo tanpa membuat sesi Supabase; email demo juga dipakai root layout untuk status akses demo. |
| [Tombol login dan indikator submit](<./src/app/(auth)/login.tsx:159>) | Menonaktifkan tombol selama request berjalan dan menampilkan spinner berdasarkan `isSubmitting`. |
| [Tombol daftar dan indikator submit](<./src/app/(auth)/register.tsx:236>) | Menerapkan pola loading yang sama pada proses pendaftaran. |

### D. Rehidrasi, global loading, dan route guard

| Lokasi | Maksud kode |
|---|---|
| [RootNavigationLayout](./src/app/_layout.tsx:10) | Komponen yang mengawasi status autentikasi dan memilih tujuan navigasi. |
| [Membaca AuthContext dan route aktif](./src/app/_layout.tsx:11) | Mengambil state dari `useAuth()` dan grup route dari `useSegments()`. |
| [Menunggu rehidrasi](./src/app/_layout.tsx:16) | Tidak menjalankan redirect sebelum `isLoading` selesai; ini mencegah redirect salah saat sesi belum dibaca. |
| [Menentukan route auth dan status login](./src/app/_layout.tsx:18) | Mengidentifikasi grup `/(auth)` dan menghitung status autentikasi dari session, user, atau email kasir (termasuk demo). |
| [Redirect ke login](./src/app/_layout.tsx:21) | Mengirim pengguna yang belum login ke halaman login jika mencoba membuka route aplikasi. |
| [Redirect ke halaman utama](./src/app/_layout.tsx:24) | Mencegah pengguna yang sudah login kembali ke layar login/daftar. |
| [Indikator startup](./src/app/_layout.tsx:38) | Menampilkan spinner dan pesan “Memeriksa sesi kasir...” selama rehidrasi awal. |
| [Pemasangan provider di root](./src/app/_layout.tsx:145) | Membungkus navigasi dengan `AuthProvider`; karena itu semua screen dan route guard dapat memakai `useAuth()`. |

## Cara Menelusuri Alur di Editor

1. Buka [adapter SecureStore](./src/lib/supabase.ts:7), lalu ikuti konfigurasi klien di [createClient](./src/lib/supabase.ts:26).
2. Mulai dari [AuthProvider](./src/context/AuthContext.tsx:33): perhatikan `getSession`, kemudian listener `onAuthStateChange`.
3. Telusuri [signIn](./src/context/AuthContext.tsx:118), [signUp](./src/context/AuthContext.tsx:150), dan [signOut](./src/context/AuthContext.tsx:196) untuk melihat request Supabase dan perubahan state.
4. Lihat [RootNavigationLayout](./src/app/_layout.tsx:10) untuk memahami bagaimana perubahan state memicu route guard.
5. Terakhir, lihat handler di [layar login](<./src/app/(auth)/login.tsx:27>) dan [layar pendaftaran](<./src/app/(auth)/register.tsx:29>) untuk mengetahui bagaimana form memakai fungsi dari context.
