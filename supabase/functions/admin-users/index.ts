import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Konfigurasi server Supabase belum lengkap.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Token otorisasi tidak ditemukan.' }, 401);
    }

    // Verifikasi caller menggunakan JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: callerError,
    } = await userClient.auth.getUser();

    if (callerError || !caller) {
      return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
    }

    if (caller.user_metadata?.role !== 'admin') {
      return jsonResponse({ error: 'Akses ditolak. Hanya admin yang diizinkan.' }, 403);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const payload = await req.json();
    const action = payload?.action as string | undefined;

    if (action === 'list') {
      const { data, error } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 200,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400);
      }

      const users = (data.users ?? []).map((u) => ({
        id: u.id,
        email: u.email ?? '',
        name:
          (typeof u.user_metadata?.full_name === 'string' && u.user_metadata.full_name) ||
          (typeof u.user_metadata?.cashier_name === 'string' && u.user_metadata.cashier_name) ||
          u.email?.split('@')[0] ||
          'Pengguna',
        role: u.user_metadata?.role === 'admin' ? 'admin' : 'kasir',
        branchId:
          typeof u.user_metadata?.branch_id === 'number'
            ? u.user_metadata.branch_id
            : null,
        createdAt: u.created_at,
      }));

      return jsonResponse({ users });
    }

    if (action === 'create') {
      const email = String(payload?.email ?? '').trim();
      const password = String(payload?.password ?? '');
      const name = String(payload?.name ?? '').trim();
      const role = payload?.role === 'admin' ? 'admin' : 'kasir';
      const branchId =
        typeof payload?.branchId === 'number' && Number.isFinite(payload.branchId)
          ? payload.branchId
          : null;

      if (!email || password.length < 6 || !name) {
        return jsonResponse(
          { error: 'Nama, email valid, dan password minimal 6 karakter wajib diisi.' },
          400
        );
      }

      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: name,
          cashier_name: name,
          role,
          branch_id: branchId,
        },
      });

      if (error) {
        return jsonResponse({ error: error.message }, 400);
      }

      return jsonResponse({ user: data.user }, 201);
    }

    if (action === 'update') {
      const userId = String(payload?.id ?? '').trim();
      if (!userId) {
        return jsonResponse({ error: 'ID user wajib disertakan.' }, 400);
      }

      const email = payload?.email ? String(payload.email).trim() : undefined;
      const password = payload?.password ? String(payload.password) : undefined;
      const name = String(payload?.name ?? '').trim();
      const role = payload?.role === 'admin' ? 'admin' : 'kasir';
      const branchId =
        typeof payload?.branchId === 'number' && Number.isFinite(payload.branchId)
          ? payload.branchId
          : null;

      if (password && password.length < 6) {
        return jsonResponse({ error: 'Password baru minimal 6 karakter.' }, 400);
      }

      const updateAttrs: Record<string, unknown> = {
        user_metadata: {
          full_name: name,
          cashier_name: name,
          role,
          branch_id: branchId,
        },
      };
      if (email) updateAttrs.email = email;
      if (password) updateAttrs.password = password;

      const { data, error } = await adminClient.auth.admin.updateUserById(
        userId,
        updateAttrs
      );

      if (error) {
        return jsonResponse({ error: error.message }, 400);
      }

      return jsonResponse({ user: data.user });
    }

    if (action === 'delete') {
      const userId = String(payload?.id ?? '').trim();
      if (!userId) {
        return jsonResponse({ error: 'ID user wajib disertakan.' }, 400);
      }
      if (userId === caller.id) {
        return jsonResponse(
          { error: 'Anda tidak dapat menghapus akun admin yang sedang digunakan.' },
          400
        );
      }

      const { error } = await adminClient.auth.admin.deleteUser(userId);
      if (error) {
        return jsonResponse({ error: error.message }, 400);
      }

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'Aksi tidak dikenali.' }, 400);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan server.' },
      500
    );
  }
});
