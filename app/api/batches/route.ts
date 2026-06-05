import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({ batches: [] })
}

export async function POST() {
  return NextResponse.json({ message: 'Not yet implemented' }, { status: 501 })
}
