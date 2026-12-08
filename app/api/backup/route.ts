import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const maxDuration = 60

const PAGINA = 1000

/**
 * Exporta o banco inteiro em JSON (todas as tabelas do schema public, usuários do Auth
 * e lista dos arquivos do Storage com links temporários de download).
 * Protegido por BACKUP_SECRET; sem a variável configurada, a rota fica desligada.
 * Chamado pelo GitHub Actions do repositório privado de backups.
 */
export async function GET(request: Request) {
  const segredo = process.env.BACKUP_SECRET
  if (!segredo || request.headers.get('authorization') !== `Bearer ${segredo}`) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY!
  const supabase = createClient(url, chave, { auth: { persistSession: false } })

  try {
    // Descobre as tabelas pela especificação OpenAPI do PostgREST
    const spec = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: chave, Authorization: `Bearer ${chave}` },
      cache: 'no-store',
    }).then(r => r.json())
    const tabelas = Object.keys(spec.definitions ?? {}).sort()

    const dados: Record<string, unknown[]> = {}
    const erros: Record<string, string> = {}
    const avisos: Record<string, string> = {}
    for (const tabela of tabelas) {
      const linhas: unknown[] = []
      for (let de = 0; ; de += PAGINA) {
        const { data, error } = await supabase.from(tabela).select('*').range(de, de + PAGINA - 1)
        if (error) { erros[tabela] = error.message; break }
        linhas.push(...(data ?? []))
        if (!data || data.length < PAGINA) break
      }
      dados[tabela] = linhas
    }

    // Usuários do Auth (sem senhas — o Supabase não expõe hashes por esta API)
    const usuariosAuth: unknown[] = []
    for (let page = 1; ; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: PAGINA })
      if (error) { avisos['auth.users'] = error.message; break } // não bloqueia: public.usuarios já tem os dados
      usuariosAuth.push(...data.users)
      if (data.users.length < PAGINA) break
    }

    // Arquivos do Storage: metadados + link de download válido por 1 hora
    const arquivos: { bucket: string; caminho: string; tamanho: number | null; url: string | null }[] = []
    const { data: buckets, error: errBuckets } = await supabase.storage.listBuckets()
    if (errBuckets) erros['storage'] = errBuckets.message
    for (const b of buckets ?? []) {
      const pastas = ['']
      while (pastas.length) {
        const pasta = pastas.shift()!
        for (let offset = 0; ; offset += PAGINA) {
          const { data, error } = await supabase.storage.from(b.name).list(pasta, { limit: PAGINA, offset })
          if (error) { erros[`storage:${b.name}/${pasta}`] = error.message; break }
          for (const item of data ?? []) {
            const caminho = pasta ? `${pasta}/${item.name}` : item.name
            if (item.id === null) { pastas.push(caminho); continue } // é pasta
            const { data: assinada } = await supabase.storage.from(b.name).createSignedUrl(caminho, 3600)
            arquivos.push({
              bucket: b.name,
              caminho,
              tamanho: (item.metadata as { size?: number } | null)?.size ?? null,
              url: assinada?.signedUrl ?? null,
            })
          }
          if (!data || data.length < PAGINA) break
        }
      }
    }

    return NextResponse.json({
      ok: Object.keys(erros).length === 0,
      gerado_em: new Date().toISOString(),
      tabelas: dados,
      auth_usuarios: usuariosAuth,
      storage: arquivos,
      erros,
      avisos,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro desconhecido'
    console.error('[api/backup] exceção:', msg)
    return NextResponse.json({ ok: false, erro: msg }, { status: 500 })
  }
}
