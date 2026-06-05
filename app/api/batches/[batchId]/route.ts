import { NextResponse } from 'next/server'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { batchId } = await params
  return NextResponse.json({ batch: null, batchId })
}

export async function PATCH(
  _request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { batchId } = await params
  return NextResponse.json({ message: 'Not yet implemented', batchId }, { status: 501 })
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { batchId } = await params
  return NextResponse.json({ message: 'Not yet implemented', batchId }, { status: 501 })
}
