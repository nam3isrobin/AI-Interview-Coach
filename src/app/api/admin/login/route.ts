import { NextResponse } from 'next/server';
import { getAdminSecrets, verifyPassword, createAdminSessionToken } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { password } = body as { password?: string };

    if (!password || typeof password !== 'string') {
      return NextResponse.json({ error: 'Password is required' }, { status: 400 });
    }

    const { password: expectedPassword, sessionSecret } = getAdminSecrets();

    if (!verifyPassword(password, expectedPassword)) {
      // Intentionally use generic message to prevent enumeration
      return NextResponse.json({ error: 'Invalid administrator credentials' }, { status: 401 });
    }

    const token = createAdminSessionToken(sessionSecret);

    const response = NextResponse.json({ success: true, message: 'Authentication successful' });

    response.cookies.set('admin_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60, // 24 hours
      path: '/',
    });

    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    console.error('[Admin Login Error]:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
