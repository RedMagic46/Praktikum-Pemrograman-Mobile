# KasirKu

Aplikasi Point of Sales (POS) multi-cabang berbasis React Native (Expo SDK 58), Expo Router, dan Supabase. Memisahkan peran **Kasir** untuk transaksi harian di perangkat mobile dan **Admin** untuk mengelola cabang, stok, voucher, pengguna, serta laporan penjualan.

- **Download APK (Android):** https://expo.dev/artifacts/eas/TdbTp-tnysUZbaGga1OdKMGavTlpn-68frmKbzs3ZTQ.apk *(berlaku s.d. 10 Januari 2027)*
- **Dokumentasi alur logika (PDF):** [Dokumentasi_Alur_Logika_KasirKu.pdf](./Dokumentasi_Alur_Logika_KasirKu.pdf)
- **Materi presentasi:** [presentasi/](./presentasi/)

---

## Fitur

### Kasir
- **Katalog & pencarian:** filter kategori dan pencarian produk berdasarkan nama, deskripsi, atau barcode.
- **Auto-scan barcode:** pemindaian kontinu Code 128 / EAN-13 / EAN-8 / UPC-A lewat kamera; produk langsung masuk keranjang tanpa alert dengan jeda 1,5 detik.
- **Keranjang & pembayaran:** catatan per item, nama pelanggan, nomor meja, kode voucher/promo (termasuk diskon 100%), PPN 11%, serta metode Tunai, QRIS, dan Debit.
- **Struk digital & cetak:** pratinjau, cetak, dan bagikan struk dalam format PDF.
- **Bottom navbar:** navigasi cepat ke Katalog, Scan, Riwayat, dan Peta Cabang.

### Admin (Sidebar Responsif)
- **Dashboard:** KPI omzet hari ini, jumlah cabang dan menu, peringatan stok menipis (`<= 10`), grafik omzet 7 hari terakhir, perbandingan omzet antar cabang, Top 5 menu terlaris, serta export laporan **PDF** dan **CSV**.
- **Inventory & Barcode:** CRUD produk, upload foto ke Supabase Storage (dengan hapus otomatis gambar lama), stok per cabang, auto-generate barcode Code 128, serta cetak label satuan maupun massal.
- **Kategori & Promo:** CRUD kategori produk (dengan pilihan ikon) dan voucher promo (`PERCENT` atau `FIXED`, batas minimal belanja, status aktif).
- **Mutasi & Transfer Stok:** log otomatis setiap penjualan, restok, penyesuaian, refund, dan transfer stok atomik antar cabang.
- **Cabang & Peta:** peta interaktif OpenStreetMap (Leaflet WebView) menampilkan seluruh cabang serta posisi GPS perangkat, lengkap dengan CRUD cabang dengan memilih titik langsung di peta.
- **Kelola User:** tambah, edit (nama, email, password opsional, role, cabang), dan hapus akun melalui Supabase Edge Function `admin-users`.
- **Void / Refund:** membatalkan transaksi tertentu dan mengembalikan stok cabang secara otomatis.

### Notifikasi Operasional
- **Transaksi berhasil** — tampil di bilah status HP (ketuk → struk).
- **Peringatan stok menipis (`<= 10`)** — notifikasi lokal dan remote push ke admin lewat Edge Function `send-push`.
- **Pengingat tutup kasir** — terjadwal harian pukul `21:00` waktu lokal (ketuk → riwayat transaksi).
- Di browser web, notifikasi ditampilkan sebagai banner di dalam aplikasi.

---

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| Frontend | React Native 0.88, Expo SDK 58, Expo Router, TypeScript |
| Auth & Database | Supabase Auth (`user_metadata`), PostgreSQL, RLS, RPC atomik |
| Serverless | Supabase Edge Functions (`admin-users`, `send-push`) |
| Storage | Supabase Storage (`product-images`), `expo-secure-store` |
| Peta & Barcode | OpenStreetMap (Leaflet via `react-native-webview`), Code 128 murni TS |
| Perangkat Expo | `expo-camera`, `expo-location`, `expo-image-picker`, `expo-print`, `expo-sharing`, `expo-file-system`, `expo-notifications` |

---

## Struktur Proyek

```text
src/
├── app/
│   ├── _layout.tsx            # Root Stack & routing guard berbasis role
│   ├── index.tsx              # Katalog kasir
│   ├── cart.tsx               # Keranjang, voucher, catatan item & bayar
│   ├── scanner.tsx            # Auto-scan barcode kontinu
│   ├── receipt.tsx            # Pratinjau, cetak & bagikan PDF struk
│   ├── transactions.tsx       # Riwayat transaksi & void (admin)
│   ├── location.tsx           # Peta cabang OpenStreetMap
│   ├── inventory.tsx          # Inventory, stok cabang & cetak barcode
│   ├── users.tsx              # Kelola user admin
│   ├── (auth)/                # login.tsx, register.tsx
│   └── admin/                 # Sidebar layout & 8 halaman manajemen
├── components/                # BranchMapView, CashierBottomNav, NotificationBanner
├── context/                   # AuthContext, CashierContext, NotificationReceiverContext
├── lib/supabase.ts            # Client Supabase & ExpoSecureStoreAdapter
├── services/                  # supabaseDataService, paymentService, notificationService
├── types/cashier.ts           # Interface TypeScript
└── utils/                     # cashierUtils, barcodeUtils, reportUtils, notificationRouting

supabase/
├── schema.sql                 # 9 tabel, 3 RPC atomik, RLS, Storage & seed
└── functions/
    ├── admin-users/index.ts   # Manajemen akun Auth khusus admin
    └── send-push/index.ts     # Pengiriman remote push ke Expo Push API
```

---

## Menjalankan Secara Lokal

### 1. Instalasi dependensi

```bash
npm install
```

### 2. Konfigurasi environment

Salin `.env.example` menjadi `.env` lalu isi kredensial Supabase:

```env
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

### 3. Setup Supabase

1. Jalankan seluruh isi [supabase/schema.sql](./supabase/schema.sql) di **Supabase Dashboard → SQL Editor**.
2. Jadikan satu akun sebagai admin lewat SQL Editor:

   ```sql
   update auth.users
   set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
   where email = 'email-admin@domain.com';
   ```

3. Deploy Edge Functions (via Supabase CLI atau Editor di Dashboard):

   ```bash
   npx supabase functions deploy admin-users
   npx supabase functions deploy send-push
   ```

### 4. Jalankan aplikasi

```bash
npx expo start
```

Untuk verifikasi tipe dan lint:

```bash
npx tsc --noEmit
npx expo lint
```

---

## Build APK dengan EAS

1. Pastikan `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY` sudah terdaftar di EAS:

   ```bash
   npx eas-cli@latest env:push --environment preview --path .env
   ```

2. Jalankan build APK:

   ```bash
   npx eas-cli@latest build -p android --profile preview
   ```

> Remote push notification di Android memerlukan Development Build atau APK hasil EAS Build. Notifikasi lokal tetap berjalan langsung di Expo Go.

---

## Pemetaan Modul Praktikum

| Modul | Implementasi |
| :--- | :--- |
| Modul 1 — Basic Syntax & UI | Custom function, loop (`for`, `.map()`), interface & array of object (`src/types/cashier.ts`), inline & external styles |
| Modul 2 — State, Hooks & Navigation | `useState`, `useEffect`, `router.push()`, `back()`, `replace()`, `setParams()`, `useLocalSearchParams()`, `_layout.tsx` & `<Stack.Screen>` |
| Modul 3 — Async & API Call | Supabase REST/RPC/Edge Function ke interface TS, async function custom & pre-built, `.then()`, `.catch()`, `resolve()`, `reject()` (`paymentService.ts`) |
| Modul 4 — Cloud / Local Storage | Supabase PostgreSQL (9 tabel), Storage (`product-images`), dan `expo-secure-store` untuk sesi persisten |
| Modul 5 — Device Access | `expo-camera`, `expo-location`, `expo-image-picker`, `expo-print`, `expo-sharing`, `expo-file-system`, `expo-secure-store` + dokumentasi PDF 7 halaman |
| Modul 6 — Push Notifications | Notifikasi lokal operasional (transaksi, stok menipis, tutup kasir 21:00) dan remote push via Edge Function `send-push` |
