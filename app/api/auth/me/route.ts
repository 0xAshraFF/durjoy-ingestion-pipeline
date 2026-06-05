import { requireAuth } from '@/lib/auth/get-user'
import { NextResponse } from 'next/server'

export async function GET() {
  const { user, response } = await requireAuth()
  if (response) return response
  return NextResponse.json({ user: { id: user!.id, email: user!.email } })
}
