import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * Mantém o projeto do Supabase ativo (o plano gratuito pausa após ~7 dias sem uso).
 * Chamado 1x por dia pelo Vercel Cron (ver vercel.json). Faz só uma contagem, não devolve dados.
 */
export async function GET() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  )
  const { error } = await supabase.from('secretarias').select('id', { count: 'exact', head: true })
  if (error) {
    console.error('[api/keepalive] erro:', error.message)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
  return NextResponse.json({ ok: true, em: new Date().toISOString() })
}
