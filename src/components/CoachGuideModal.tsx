import {
  Activity,
  Award,
  Battery,
  Flame,
  Gauge,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';

interface CoachGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RIR_SCALE = [
  {
    rir: '0',
    title: 'Falha / Limite Absoluto',
    desc: 'Não sairia mais nenhuma repetição com boa técnica. Use apenas raramente; o Coach alerta fadiga e adiciona descanso.',
    color: 'border-red-500/40 bg-red-500/15 text-red-300',
  },
  {
    rir: '1',
    title: '1 Rep na Reserva (Alvo Progressão)',
    desc: 'Esforço alto e produtivo mantendo forma limpa. Ideal na fase de Progressão (Semana 3+).',
    color: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  {
    rir: '2',
    title: '2 Reps na Reserva (Zona Ouro)',
    desc: 'Excelente equilíbrio entre estímulo de hipertrofia e recuperação. Zona ideal nas duas fases.',
    color: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  {
    rir: '3+',
    title: '3 ou Mais na Reserva (Conservador / Leve)',
    desc: 'Seguro na Adaptação (Semanas 1–2). Na Progressão indica margem para subir carga ou repetições.',
    color: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
];

const BADGE_ITEMS = [
  {
    label: '🔥 Teto Batido',
    desc: 'Você atingiu ou passou o topo da faixa de repetições com RIR >= 1. Na Progressão, o Coach sobe automaticamente para a próxima carga real montável.',
    classes: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  {
    label: '✅ Na Meta',
    desc: 'Repetições e RIR exatamente no alvo da fase. Mantém a carga para construir consistência até bater o teto.',
    classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  },
  {
    label: '⬆️ Leve',
    desc: 'Sobrou reserva acima do alvo (RIR 3–4+). Na Progressão o Coach sugere subir carga encaixada nas suas anilhas.',
    classes: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  {
    label: '⚠️ Fadiga',
    desc: 'Repetições abaixo do mínimo ou RIR baixo demais para a fase. O Coach reduz a carga (se necessário) e soma +30s no descanso.',
    classes: 'border-red-500/40 bg-red-500/15 text-red-300',
  },
];

export function CoachGuideModal({ isOpen, onClose }: CoachGuideModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coach-guide-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-800 bg-[#111827] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 id="coach-guide-title" className="text-base font-bold text-white">
                Guia do Coach Inteligente
              </h2>
              <p className="text-xs text-slate-400">
                RIR, selos em tempo real e Dupla Progressão
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar guia do Coach"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#0B1120] text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Escala RIR */}
          <section>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Gauge className="h-3.5 w-3.5 text-emerald-400" />
              O que é RIR (Repetições na Reserva)?
            </div>
            <div className="space-y-2">
              {RIR_SCALE.map((item) => (
                <div
                  key={item.rir}
                  className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0B1120] p-3"
                >
                  <span
                    className={`flex h-8 w-10 shrink-0 items-center justify-center rounded-lg border font-mono text-sm font-bold ${item.color}`}
                  >
                    {item.rir}
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">{item.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Selos Automáticos */}
          <section>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Award className="h-3.5 w-3.5 text-amber-400" />
              Selos Automáticos Intra-Série
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BADGE_ITEMS.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-800 bg-[#0B1120] p-3"
                >
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${item.classes}`}
                  >
                    {item.label}
                  </span>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Fases & Prontidão */}
          <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-white">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                Fases do Ciclo
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-400">
                <li>
                  <strong className="text-slate-200">Adaptação (Sem. 1–2):</strong> alvo RIR 2–3,
                  bloqueia saltos agressivos e soma +30s se RIR ≤ 1.
                </li>
                <li>
                  <strong className="text-emerald-300">Progressão (Sem. 3+):</strong> alvo RIR 1–2
                  com Dupla Progressão encaixada no seu inventário real.
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-white">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                Prontidão Diária
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-400">
                <li className="flex items-center gap-1.5">
                  <Flame className="h-3 w-3 text-emerald-400" />
                  <span>
                    <strong className="text-slate-200">100%:</strong> libera progressão ativa.
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Zap className="h-3 w-3 text-sky-400" />
                  <span>
                    <strong className="text-slate-200">Normal:</strong> ritmo padrão equilibrado.
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Battery className="h-3 w-3 text-amber-400" />
                  <span>
                    <strong className="text-amber-300">Cansado:</strong> +30s automáticos e sem
                    forçar salto de carga.
                  </span>
                </li>
              </ul>
            </div>
          </section>

          {/* Dupla Progressão e Platô */}
          <section className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-emerald-300">
              <TrendingUp className="h-4 w-4" />
              Dupla Progressão & Alerta de Platô
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Primeiro suba as <strong>repetições</strong> até completar o teto da faixa em todas as
              séries com <strong className="text-white">RIR ≥ 1</strong>. Quando conseguir na fase
              de Progressão, o Coach desbloqueia automaticamente a{' '}
              <strong className="text-emerald-300">próxima carga real montável</strong> nas suas
              anilhas.
            </p>
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-[#0B1120]/80 p-2 text-[11px] text-amber-200">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Se um exercício ficar estagnado ou em queda por <strong>3 sessões seguidas</strong>,
                o Coach emite alerta de <strong>Platô / Deload Sugerido (-10%)</strong>.
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
