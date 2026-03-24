const ALLOWED_ORIGINS = [
  'https://www.your-domain.com',
  'https://your-domain.com',
  'https://your-github-username.github.io',
  'https://your-dashboard.pages.dev',
  'http://localhost:3000',
];

function corsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function json(data, status = 200, origin = '') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(origin),
    },
  });
}

function verifyToken(request, env) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const token = authHeader.slice(7);
  try {
    const bytes = Uint8Array.from(atob(token), c => c.charCodeAt(0));
    const decoded = new TextDecoder().decode(bytes);
    const lastColon = decoded.lastIndexOf(':');
    const password = decoded.slice(0, lastColon);
    const timestamp = decoded.slice(lastColon + 1);
    if (password !== env.ADMIN_PASSWORD) {
      return false;
    }
    const tokenTime = parseInt(timestamp, 10);
    const now = Date.now();
    const twentyFourHours = 24 * 60 * 60 * 1000;
    if (now - tokenTime > twentyFourHours) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function sendEmailNotification(env, lead) {
  if (!env.RESEND_API_KEY) return;

  const trackingRows = [
    ['UTM Source', lead.utm_source],
    ['UTM Medium', lead.utm_medium],
    ['UTM Campaign', lead.utm_campaign],
    ['UTM Term', lead.utm_term],
    ['UTM Content', lead.utm_content],
    ['Referrer', lead.referrer],
    ['Landing Page', lead.landing_page],
    ['Form Page', lead.form_page],
    ['Visit Timestamp', lead.visit_timestamp],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold">${k}</td><td style="padding:6px 12px;border:1px solid #ddd">${v}</td></tr>`)
    .join('');

  const html = `
    <h2>새 리드 문의가 접수되었습니다</h2>
    <table style="border-collapse:collapse;width:100%;max-width:600px">
      <tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold">회사</td><td style="padding:6px 12px;border:1px solid #ddd">${lead.company}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold">이름</td><td style="padding:6px 12px;border:1px solid #ddd">${lead.name}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold">이메일</td><td style="padding:6px 12px;border:1px solid #ddd">${lead.email}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold">전화</td><td style="padding:6px 12px;border:1px solid #ddd">${lead.phone || '-'}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold">플랜</td><td style="padding:6px 12px;border:1px solid #ddd">${lead.plan || '-'}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold">메시지</td><td style="padding:6px 12px;border:1px solid #ddd">${lead.message || '-'}</td></tr>
    </table>
    ${trackingRows ? `<h3>트래킹 정보</h3><table style="border-collapse:collapse;width:100%;max-width:600px">${trackingRows}</table>` : ''}
  `;

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || 'Lead Tracker <noreply@your-domain.com>',
        to: [env.EMAIL_TO || 'sales@your-domain.com'],
        subject: `[리드] ${lead.company} - ${lead.name}`,
        html,
      }),
    });
  } catch (err) {
    console.error('Email notification failed:', err);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const path = url.pathname;

    // POST /api/leads — Create lead
    if (path === '/api/leads' && request.method === 'POST') {
      try {
        const body = await request.json();
        const { company, name, email } = body;

        if (!company || !name || !email) {
          return json({ error: 'company, name, email are required' }, 400, origin);
        }

        const lead = {
          company,
          name,
          email,
          phone: body.phone || '',
          plan: body.plan || '',
          message: body.message || '',
          utm_source: body.utm_source || '',
          utm_medium: body.utm_medium || '',
          utm_campaign: body.utm_campaign || '',
          utm_term: body.utm_term || '',
          utm_content: body.utm_content || '',
          referrer: body.referrer || '',
          landing_page: body.landing_page || '',
          form_page: body.form_page || '',
          visit_timestamp: body.visit_timestamp || '',
        };

        const result = await env.DB.prepare(
          `INSERT INTO leads (company, name, email, phone, plan, message, utm_source, utm_medium, utm_campaign, utm_term, utm_content, referrer, landing_page, form_page, visit_timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            lead.company, lead.name, lead.email, lead.phone, lead.plan, lead.message,
            lead.utm_source, lead.utm_medium, lead.utm_campaign, lead.utm_term, lead.utm_content,
            lead.referrer, lead.landing_page, lead.form_page, lead.visit_timestamp
          )
          .run();

        // Send email notification in background
        if (env.RESEND_API_KEY && env.NOTIFY_EMAIL) {
          ctx.waitUntil(sendEmailNotification(env, lead));
        }

        return json({ success: true, id: result.meta.last_row_id }, 201, origin);
      } catch (err) {
        console.error('POST /api/leads error:', err);
        return json({ error: 'Internal server error' }, 500, origin);
      }
    }

    // POST /api/auth — Login
    if (path === '/api/auth' && request.method === 'POST') {
      try {
        const body = await request.json();
        const { password } = body;

        if (!password || password !== env.ADMIN_PASSWORD) {
          return json({ error: 'Invalid password' }, 401, origin);
        }

        const tokenData = new TextEncoder().encode(`${password}:${Date.now()}`);
        const token = btoa(String.fromCharCode(...tokenData));
        return json({ token }, 200, origin);
      } catch (err) {
        return json({ error: 'Invalid request' }, 400, origin);
      }
    }

    // GET /api/leads — List leads (auth required)
    if (path === '/api/leads' && request.method === 'GET') {
      if (!verifyToken(request, env)) {
        return json({ error: 'Unauthorized' }, 401, origin);
      }

      const from = url.searchParams.get('from') || '';
      const to = url.searchParams.get('to') || '';
      const limit = parseInt(url.searchParams.get('limit') || '50', 10);
      const offset = parseInt(url.searchParams.get('offset') || '0', 10);

      let query = 'SELECT * FROM leads WHERE 1=1';
      const params = [];

      if (from) {
        query += ' AND created_at >= ?';
        params.push(from);
      }
      if (to) {
        query += ' AND created_at <= ?';
        params.push(to);
      }

      query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
      params.push(limit, offset);

      try {
        const results = await env.DB.prepare(query).bind(...params).all();

        // Get total count for pagination
        let countQuery = 'SELECT COUNT(*) as total FROM leads WHERE 1=1';
        const countParams = [];
        if (from) {
          countQuery += ' AND created_at >= ?';
          countParams.push(from);
        }
        if (to) {
          countQuery += ' AND created_at <= ?';
          countParams.push(to);
        }
        const countResult = await env.DB.prepare(countQuery).bind(...countParams).first();

        return json({
          leads: results.results,
          total: countResult.total,
          limit,
          offset,
        }, 200, origin);
      } catch (err) {
        console.error('GET /api/leads error:', err);
        return json({ error: 'Internal server error' }, 500, origin);
      }
    }

    // GET /api/stats — Dashboard stats (auth required)
    if (path === '/api/stats' && request.method === 'GET') {
      if (!verifyToken(request, env)) {
        return json({ error: 'Unauthorized' }, 401, origin);
      }

      try {
        const now = new Date();
        const thisMonthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const lastMonthStart = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}-01`;
        const lastMonthEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

        const [bySource, byCampaign, thisMonthCount, lastMonthCount] = await Promise.all([
          env.DB.prepare(
            `SELECT utm_source as source, COUNT(*) as count FROM leads
             WHERE utm_source != '' GROUP BY utm_source ORDER BY count DESC`
          ).all(),
          env.DB.prepare(
            `SELECT utm_campaign as campaign, COUNT(*) as count FROM leads
             WHERE utm_campaign != '' GROUP BY utm_campaign ORDER BY count DESC`
          ).all(),
          env.DB.prepare(
            `SELECT COUNT(*) as count FROM leads WHERE created_at >= ?`
          ).bind(thisMonthStart).first(),
          env.DB.prepare(
            `SELECT COUNT(*) as count FROM leads WHERE created_at >= ? AND created_at < ?`
          ).bind(lastMonthStart, lastMonthEnd).first(),
        ]);

        return json({
          bySource: bySource.results,
          byCampaign: byCampaign.results,
          thisMonth: thisMonthCount.count,
          lastMonth: lastMonthCount.count,
        }, 200, origin);
      } catch (err) {
        console.error('GET /api/stats error:', err);
        return json({ error: 'Internal server error' }, 500, origin);
      }
    }

    return json({ error: 'Not found' }, 404, origin);
  },
};
