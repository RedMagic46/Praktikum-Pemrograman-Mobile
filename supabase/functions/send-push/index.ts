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

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Token otorisasi tidak ditemukan.' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: callerError } = await userClient.auth.getUser();
    if (callerError || !caller) {
      return jsonResponse({ error: 'Sesi tidak valid.' }, 401);
    }

    const payload = await req.json();
    const title = String(payload?.title ?? 'Notifikasi KasirKu').trim();
    const body = String(payload?.body ?? '').trim();
    const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
    const targetRole = payload?.targetRole === 'admin' || payload?.targetRole === 'kasir'
      ? payload.targetRole
      : 'admin';
    const targetBranchId =
      typeof payload?.branchId === 'number' ? payload.branchId : null;

    if (!body) {
      return jsonResponse({ error: 'Isi pesan notifikasi wajib diisi.' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let query = adminClient
      .from('push_tokens')
      .select('expo_push_token')
      .eq('role', targetRole);

    if (targetBranchId !== null) {
      query = query.or(`branch_id.eq.${targetBranchId},branch_id.is.null`);
    }

    const { data: tokens, error: tokensError } = await query;
    if (tokensError) {
      return jsonResponse({ error: tokensError.message }, 400);
    }

    const validTokens = (tokens ?? [])
      .map((t) => String(t.expo_push_token ?? '').trim())
      .filter((t) => /^Expo(nent)?PushToken\[[^\s\]]+\]$/.test(t));

    if (validTokens.length === 0) {
      return jsonResponse({ ok: true, sent: 0, message: 'Tidak ada push token tujuan terdaftar.' });
    }

    const messages = validTokens.map((to) => ({
      to,
      sound: 'default',
      title,
      body,
      data,
    }));

    const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    const expoJson = await expoRes.json();
    return jsonResponse({
      ok: expoRes.ok,
      sent: validTokens.length,
      result: expoJson,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan server.' },
      500
    );
  }
});
