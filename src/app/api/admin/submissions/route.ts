import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getAdminSecrets, verifyAdminSessionToken } from '@/lib/auth';
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase';

async function checkAuth(req: Request): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const cookieToken = cookieStore.get('admin_token')?.value;

    const authHeader = req.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    const token = cookieToken || bearerToken;
    if (!token) return false;

    const { sessionSecret } = getAdminSecrets();
    return verifyAdminSessionToken(token, sessionSecret);
  } catch (err) {
    console.error('[Admin Submissions] Auth error:', err);
    return false;
  }
}

export async function GET(req: Request) {
  const authed = await checkAuth(req);
  if (!authed) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({
        submissions: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
        hasMore: false,
        nextCursor: null,
      });
    }

    const { searchParams } = new URL(req.url);

    // Limit bounded between 1 and 100, default 20
    const rawLimit = parseInt(searchParams.get('limit') || '20', 10);
    const limit = isNaN(rawLimit) ? 20 : Math.max(1, Math.min(100, rawLimit));

    const cursor = searchParams.get('cursor');
    const rawPage = parseInt(searchParams.get('page') || '', 10);
    const isPageMode = !cursor && !isNaN(rawPage) && rawPage > 0;
    const page = isPageMode ? rawPage : 1;

    let query = supabaseAdmin
      .from('interview_submissions')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (cursor) {
      query = query.lt('created_at', cursor).limit(limit + 1);
    } else {
      const from = (page - 1) * limit;
      const to = from + limit - 1;
      query = query.range(from, to);
    }

    const { data: rawData, count: totalCount, error } = await query;

    if (error) {
      console.error('[Admin Submissions Error]:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let items = (rawData || []) as Array<Record<string, unknown>>;
    let hasMore = false;
    let nextCursor: string | null = null;

    if (cursor) {
      if (items.length > limit) {
        hasMore = true;
        items = items.slice(0, limit);
      }
      nextCursor = items.length > 0 ? (items[items.length - 1].created_at as string) : null;
    } else {
      const total = totalCount || 0;
      hasMore = page * limit < total;
    }

    const total = totalCount ?? items.length;
    const totalPages = Math.ceil(total / limit);

    return NextResponse.json({
      submissions: items,
      pagination: {
        total,
        page,
        pageSize: limit,
        totalPages,
        hasMore,
        nextCursor,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('[Admin Submissions Unhandled Exception]:', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authed = await checkAuth(req);
  if (!authed) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: 'Database service is not configured' },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id');

    if (!id) {
      try {
        const body = await req.json();
        if (body && typeof body.id === 'string') {
          id = body.id;
        }
      } catch {
        // Body parsing may fail if empty, id remains null
      }
    }

    if (!id || typeof id !== 'string' || id.trim().length === 0) {
      return NextResponse.json(
        { error: 'Submission ID is required.' },
        { status: 400 }
      );
    }

    const cleanId = id.trim();

    // 1. Fetch submission to discover file_path for storage cleanup
    const { data: submission, error: fetchErr } = await supabaseAdmin
      .from('interview_submissions')
      .select('id, file_path')
      .eq('id', cleanId)
      .maybeSingle();

    if (fetchErr) {
      console.error('Error fetching submission for deletion:', fetchErr);
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    if (!submission) {
      return NextResponse.json(
        { error: 'Submission not found.' },
        { status: 404 }
      );
    }

    // 2. Remove file from Supabase storage if file_path is present
    if (submission.file_path) {
      try {
        const { error: storageErr } = await supabaseAdmin.storage
          .from('resumes')
          .remove([submission.file_path]);

        if (storageErr) {
          console.error(
            `Failed to remove file from storage (${submission.file_path}):`,
            storageErr
          );
        }
      } catch (storageException) {
        console.error('Storage deletion exception:', storageException);
      }
    }

    // 3. Delete record from interview_submissions table
    const { error: deleteErr } = await supabaseAdmin
      .from('interview_submissions')
      .delete()
      .eq('id', cleanId);

    if (deleteErr) {
      console.error('Error deleting submission record:', deleteErr);
      return NextResponse.json({ error: deleteErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Submission and associated resume file deleted successfully.',
      id: cleanId,
    });
  } catch (err) {
    console.error('Delete submission error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
