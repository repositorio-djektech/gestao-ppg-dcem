import type { Role } from '@/types/database'

/**
 * Campo "Supervisor (docente)" do formulário de pesquisador (D-55). Mesmo formato do orientador de
 * Discentes (D-11): seletor de docentes que grava `docente_supervisor_id` e preenche o texto
 * `supervisor`; o docente só pode se escolher ("Você"); a RLS reforça no banco.
 */
type DocenteBasico = { id: number; nome: string }

export function opcoesDeSupervisor(
  role: Role | null | undefined,
  docenteIdLogado: number | null | undefined,
  docentes: DocenteBasico[],
): { value: string; label: string }[] {
  if (role === 'docente' && docenteIdLogado) {
    return docentes
      .filter((d) => d.id === docenteIdLogado)
      .map((d) => ({ value: String(d.id), label: `${d.nome} (Você)` }))
  }
  return docentes.map((d) => ({ value: String(d.id), label: d.nome }))
}

export function aplicarSupervisorSelecionado<F extends Record<string, any>>(params: {
  role: Role | null | undefined
  docenteIdLogado: number | null | undefined
  valorSelecionado: string
  docentes: DocenteBasico[]
  formAtual: F
}): F {
  const { role, docenteIdLogado, valorSelecionado, docentes, formAtual } = params
  const valorFinal =
    role === 'docente' && docenteIdLogado ? String(docenteIdLogado) : valorSelecionado
  const id = valorFinal ? Number(valorFinal) : null
  const docente = id ? docentes.find((d) => d.id === id) : null
  return {
    ...formAtual,
    docente_supervisor_id: valorFinal,
    supervisor: docente ? docente.nome : formAtual.supervisor || '',
  }
}

/**
 * Visão restrita do docente (D-25, como em Discentes): vê os pesquisadores que supervisiona e os
 * sem supervisor (para poder assumir). Sem cadastro vinculado, não vê nada. Restrição de interface.
 */
export function pesquisadoresVisiveisAoDocente<T extends { docente_supervisor_id?: number | null }>(
  pesquisadores: T[],
  docenteId: number | null | undefined,
): T[] {
  if (!docenteId) return []
  return pesquisadores.filter((p) => {
    const sup = Number(p.docente_supervisor_id)
    return !Number.isFinite(sup) || sup <= 0 || sup === Number(docenteId)
  })
}
