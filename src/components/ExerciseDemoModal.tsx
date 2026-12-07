import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Play,
  Target,
  Timer,
  X,
} from 'lucide-react';
import { MUSCLE_LABELS_PT } from '../data/exerciseGuides';
import type { AnimationPattern, ExerciseGuide, MuscleGroupId } from '../types';

interface ExerciseDemoModalProps {
  guide: ExerciseGuide | null;
  onClose: () => void;
}

function getMuscleFill(
  muscle: MuscleGroupId,
  primary: MuscleGroupId[],
  secondary: MuscleGroupId[],
): string {
  if (primary.includes(muscle)) return '#10B981';
  if (secondary.includes(muscle)) return '#F59E0B';
  return '#1F2937';
}

function getMuscleStroke(
  muscle: MuscleGroupId,
  primary: MuscleGroupId[],
  secondary: MuscleGroupId[],
): string {
  if (primary.includes(muscle)) return '#34D399';
  if (secondary.includes(muscle)) return '#FBBF24';
  return '#374151';
}

function MovementAnimationSvg({ pattern }: { pattern: AnimationPattern }) {
  return (
    <svg
      viewBox="0 0 280 170"
      className="h-44 w-full rounded-xl border border-slate-800 bg-[#0B1120]"
      role="img"
      aria-label="Demonstração animada da trajetória do movimento"
    >
      <defs>
        <marker
          id="arrow-emerald"
          viewBox="0 0 10 10"
          refX="6"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
        </marker>
      </defs>

      {/* Grade sutil de fundo */}
      <line x1="20" y1="148" x2="260" y2="148" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />

      {pattern === 'vertical_pull' && (
        <g>
          {/* Barra fixa */}
          <line x1="65" y1="22" x2="215" y2="22" stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />
          <line x1="75" y1="12" x2="75" y2="22" stroke="#475569" strokeWidth="3" />
          <line x1="205" y1="12" x2="205" y2="22" stroke="#475569" strokeWidth="3" />
          {/* Seta trajetória */}
          <line
            x1="230"
            y1="108"
            x2="230"
            y2="46"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          <text x="236" y="80" fill="#10B981" fontSize="9" fontWeight="600">
            Subir
          </text>
          {/* Braços presos à barra */}
          <path stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" fill="none">
            <animate
              attributeName="d"
              dur="2.8s"
              repeatCount="indefinite"
              values="M110,22 L120,58 L140,70 L160,58 L170,22; M110,22 L106,46 L140,36 L174,46 L170,22; M110,22 L120,58 L140,70 L160,58 L170,22"
            />
          </path>
          {/* Corpo subindo e descendo */}
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="2.8s"
              repeatCount="indefinite"
              values="0 34; 0 0; 0 34"
            />
            <circle cx="140" cy="24" r="10" fill="#E2E8F0" />
            <rect x="128" y="36" width="24" height="36" rx="8" fill="#10B981" />
            <line x1="133" y1="72" x2="130" y2="106" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
            <line x1="147" y1="72" x2="150" y2="106" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          </g>
        </g>
      )}

      {pattern === 'horizontal_press' && (
        <g>
          {/* Colchonete */}
          <rect x="42" y="138" width="196" height="8" rx="4" fill="#1E293B" />
          {/* Atleta deitado */}
          <circle cx="76" cy="126" r="10" fill="#E2E8F0" />
          <rect x="90" y="122" width="58" height="16" rx="7" fill="#334155" />
          <path d="M146,130 L178,108 L202,138" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Seta */}
          <line
            x1="158"
            y1="106"
            x2="158"
            y2="56"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          {/* Braço + Halter em movimento */}
          <line x1="112" y1="124" x2="112" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round">
            <animate attributeName="y2" dur="2.6s" repeatCount="indefinite" values="108; 64; 108" />
          </line>
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="2.6s"
              repeatCount="indefinite"
              values="0 44; 0 0; 0 44"
            />
            <rect x="96" y="54" width="32" height="12" rx="4" fill="#10B981" />
            <rect x="92" y="50" width="6" height="20" rx="2" fill="#34D399" />
            <rect x="126" y="50" width="6" height="20" rx="2" fill="#34D399" />
          </g>
        </g>
      )}

      {pattern === 'horizontal_row' && (
        <g>
          {/* Pernas e tronco a 45° */}
          <path d="M108,146 L118,104 L134,82" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <line x1="122" y1="98" x2="174" y2="62" stroke="#334155" strokeWidth="14" strokeLinecap="round" />
          <circle cx="186" cy="52" r="10" fill="#E2E8F0" />
          {/* Seta trajetória */}
          <line
            x1="210"
            y1="126"
            x2="196"
            y2="82"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          {/* Braço e barra puxando para o umbigo */}
          <line x1="168" y1="68" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round">
            <animate attributeName="x2" dur="2.6s" repeatCount="indefinite" values="176; 150; 176" />
            <animate attributeName="y2" dur="2.6s" repeatCount="indefinite" values="124; 88; 124" />
          </line>
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="2.6s"
              repeatCount="indefinite"
              values="0 0; -26 -36; 0 0"
            />
            <circle cx="176" cy="126" r="12" fill="#10B981" stroke="#34D399" strokeWidth="3" />
            <circle cx="176" cy="126" r="4" fill="#0B1120" />
          </g>
        </g>
      )}

      {(pattern === 'lateral_raise' || pattern === 'rear_delt_fly') && (
        <g>
          {/* Tronco frontal */}
          <circle cx="140" cy="40" r="10" fill="#E2E8F0" />
          <rect x="126" y="54" width="28" height="44" rx="9" fill="#334155" />
          <line x1="133" y1="98" x2="130" y2="144" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          <line x1="147" y1="98" x2="150" y2="144" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          {/* Arcos trajetória */}
          <path
            d="M110,104 Q82,92 78,60"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerEnd="url(#arrow-emerald)"
          />
          <path
            d="M170,104 Q198,92 202,60"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerEnd="url(#arrow-emerald)"
          />
          {/* Braço esquerdo */}
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="2.6s"
              repeatCount="indefinite"
              values="0 126 60; 76 126 60; 0 126 60"
            />
            <line x1="126" y1="60" x2="112" y2="104" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" />
            <rect x="104" y="102" width="16" height="8" rx="3" fill="#10B981" />
          </g>
          {/* Braço direito */}
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="2.6s"
              repeatCount="indefinite"
              values="0 154 60; -76 154 60; 0 154 60"
            />
            <line x1="154" y1="60" x2="168" y2="104" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" />
            <rect x="160" y="102" width="16" height="8" rx="3" fill="#10B981" />
          </g>
        </g>
      )}

      {pattern === 'biceps_curl' && (
        <g>
          <circle cx="132" cy="36" r="10" fill="#E2E8F0" />
          <rect x="122" y="50" width="20" height="46" rx="8" fill="#334155" />
          <line x1="132" y1="96" x2="132" y2="144" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
          {/* Braço superior fixo */}
          <line x1="132" y1="58" x2="136" y2="94" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" />
          {/* Arco */}
          <path
            d="M168,120 Q186,90 164,62"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerEnd="url(#arrow-emerald)"
          />
          {/* Antebraço rotacionando no cotovelo (136, 94) */}
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="2.4s"
              repeatCount="indefinite"
              values="0 136 94; -122 136 94; 0 136 94"
            />
            <line x1="136" y1="94" x2="152" y2="128" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" />
            <circle cx="154" cy="130" r="8" fill="#10B981" stroke="#34D399" strokeWidth="2" />
          </g>
        </g>
      )}

      {pattern === 'triceps_extension' && (
        <g>
          <circle cx="132" cy="40" r="10" fill="#E2E8F0" />
          <rect x="122" y="54" width="20" height="44" rx="8" fill="#334155" />
          <line x1="132" y1="98" x2="132" y2="144" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
          {/* Braço elevado fixo */}
          <line x1="132" y1="60" x2="132" y2="26" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" />
          {/* Arco */}
          <path
            d="M104,50 Q94,20 124,14"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerEnd="url(#arrow-emerald)"
          />
          {/* Antebraço estendendo atrás da cabeça */}
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="2.6s"
              repeatCount="indefinite"
              values="-125 132 26; 0 132 26; -125 132 26"
            />
            <line x1="132" y1="26" x2="158" y2="18" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" />
            <circle cx="162" cy="17" r="8" fill="#10B981" stroke="#34D399" strokeWidth="2" />
          </g>
        </g>
      )}

      {(pattern === 'squat' || pattern === 'split_squat') && (
        <g>
          {pattern === 'split_squat' && (
            <rect x="64" y="116" width="34" height="30" rx="4" fill="#1E293B" stroke="#334155" />
          )}
          <line
            x1="215"
            y1="52"
            x2="215"
            y2="108"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          {/* Pernas articuladas */}
          <path stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <animate
              attributeName="d"
              dur="2.8s"
              repeatCount="indefinite"
              values={
                pattern === 'split_squat'
                  ? 'M146,84 L164,114 L164,146 M146,84 L112,112 L84,116; M146,112 L176,116 L164,146 M146,112 L114,136 L84,116; M146,84 L164,114 L164,146 M146,84 L112,112 L84,116'
                  : 'M140,84 L144,114 L140,146; M124,114 L156,114 L140,146; M140,84 L144,114 L140,146'
              }
            />
          </path>
          {/* Tronco + carga descendo e subindo */}
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="2.8s"
              repeatCount="indefinite"
              values="0 0; 0 28; 0 0"
            />
            <circle cx="144" cy="30" r="10" fill="#E2E8F0" />
            <rect x="134" y="44" width="20" height="40" rx="8" fill="#334155" />
            <circle cx="154" cy="54" r="9" fill="#10B981" stroke="#34D399" strokeWidth="2.5" />
          </g>
        </g>
      )}

      {pattern === 'hinge' && (
        <g>
          {/* Pernas quase estendidas */}
          <path d="M126,146 L132,108 L122,86" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Seta quadril para trás */}
          <line
            x1="82"
            y1="84"
            x2="108"
            y2="84"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="3 3"
            markerStart="url(#arrow-emerald)"
          />
          {/* Tronco em dobradiça girando no quadril (122, 86) */}
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="3s"
              repeatCount="indefinite"
              values="0 122 86; 68 122 86; 0 122 86"
            />
            <rect x="114" y="42" width="18" height="44" rx="8" fill="#334155" />
            <circle cx="123" cy="30" r="10" fill="#E2E8F0" />
          </g>
          {/* Barra/halter descendo rente à perna */}
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="3s"
              repeatCount="indefinite"
              values="0 0; 14 36; 0 0"
            />
            <circle cx="142" cy="88" r="10" fill="#10B981" stroke="#34D399" strokeWidth="2.5" />
          </g>
        </g>
      )}

      {pattern === 'calf_raise' && (
        <g>
          {/* Degrau */}
          <rect x="92" y="132" width="60" height="16" rx="3" fill="#1E293B" stroke="#334155" />
          <line
            x1="192"
            y1="130"
            x2="192"
            y2="92"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="2.4s"
              repeatCount="indefinite"
              values="0 10; 0 -14; 0 10"
            />
            <circle cx="140" cy="32" r="10" fill="#E2E8F0" />
            <rect x="130" y="46" width="20" height="40" rx="8" fill="#334155" />
            <line x1="140" y1="86" x2="140" y2="128" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
            <line x1="140" y1="128" x2="152" y2="132" stroke="#10B981" strokeWidth="6" strokeLinecap="round" />
            <rect x="150" y="84" width="14" height="10" rx="3" fill="#10B981" />
          </g>
        </g>
      )}

      {pattern === 'leg_raise' && (
        <g>
          <line x1="80" y1="20" x2="200" y2="20" stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />
          <line x1="126" y1="20" x2="126" y2="54" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
          <circle cx="126" cy="48" r="9" fill="#E2E8F0" />
          <rect x="118" y="58" width="16" height="36" rx="7" fill="#334155" />
          <path
            d="M150,136 Q184,122 184,84"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerEnd="url(#arrow-emerald)"
          />
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="2.6s"
              repeatCount="indefinite"
              values="0 126 92; -95 126 92; 0 126 92"
            />
            <line x1="126" y1="92" x2="132" y2="142" stroke="#10B981" strokeWidth="7" strokeLinecap="round" />
          </g>
        </g>
      )}

      {pattern === 'pushup' && (
        <g>
          {/* Banco para pés elevados */}
          <rect x="44" y="108" width="40" height="40" rx="4" fill="#1E293B" stroke="#334155" />
          <line
            x1="224"
            y1="136"
            x2="224"
            y2="92"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="2.6s"
              repeatCount="indefinite"
              values="0 76 108; 16 76 108; 0 76 108"
            />
            <line x1="76" y1="108" x2="188" y2="102" stroke="#334155" strokeWidth="14" strokeLinecap="round" />
            <rect x="128" y="88" width="26" height="12" rx="4" fill="#10B981" />
            <circle cx="202" cy="96" r="9" fill="#E2E8F0" />
          </g>
          <path stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" fill="none">
            <animate
              attributeName="d"
              dur="2.6s"
              repeatCount="indefinite"
              values="M184,104 L184,146; M180,132 L184,146; M184,104 L184,146"
            />
          </path>
        </g>
      )}

      {pattern === 'overhead_press' && (
        <g>
          <circle cx="140" cy="54" r="10" fill="#E2E8F0" />
          <rect x="128" y="68" width="24" height="40" rx="8" fill="#334155" />
          <line x1="134" y1="108" x2="132" y2="146" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          <line x1="146" y1="108" x2="148" y2="146" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          <line
            x1="214"
            y1="68"
            x2="214"
            y2="24"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="2.6s"
              repeatCount="indefinite"
              values="0 38; 0 0; 0 38"
            />
            <line x1="94" y1="24" x2="186" y2="24" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
            <rect x="88" y="14" width="8" height="20" rx="2" fill="#10B981" />
            <rect x="184" y="14" width="8" height="20" rx="2" fill="#10B981" />
          </g>
        </g>
      )}

      {pattern === 'shrug' && (
        <g>
          <circle cx="140" cy="40" r="10" fill="#E2E8F0" />
          <rect x="124" y="58" width="32" height="44" rx="9" fill="#334155" />
          <line x1="132" y1="102" x2="130" y2="146" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          <line x1="148" y1="102" x2="150" y2="146" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              dur="2.2s"
              repeatCount="indefinite"
              values="0 6; 0 -10; 0 6"
            />
            <line x1="112" y1="62" x2="168" y2="62" stroke="#10B981" strokeWidth="8" strokeLinecap="round" />
            <line x1="114" y1="64" x2="114" y2="112" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
            <line x1="166" y1="64" x2="166" y2="112" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
            <line x1="92" y1="112" x2="188" y2="112" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
            <rect x="86" y="102" width="8" height="20" rx="2" fill="#10B981" />
            <rect x="186" y="102" width="8" height="20" rx="2" fill="#10B981" />
          </g>
        </g>
      )}

      {pattern === 'hip_thrust' && (
        <g>
          <rect x="44" y="96" width="44" height="52" rx="4" fill="#1E293B" stroke="#334155" />
          <line
            x1="146"
            y1="134"
            x2="146"
            y2="86"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerStart="url(#arrow-emerald)"
            markerEnd="url(#arrow-emerald)"
          />
          <path stroke="#334155" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <animate
              attributeName="d"
              dur="2.6s"
              repeatCount="indefinite"
              values="M88,100 L144,132 L192,108; M88,100 L144,96 L192,102; M88,100 L144,132 L192,108"
            />
          </path>
          <line x1="192" y1="106" x2="194" y2="146" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
          <circle cx="76" cy="86" r="9" fill="#E2E8F0" />
          <circle cx="144" r="10" fill="#10B981" stroke="#34D399" strokeWidth="2.5">
            <animate attributeName="cy" dur="2.6s" repeatCount="indefinite" values="126; 90; 126" />
          </circle>
        </g>
      )}

      {pattern === 'crunch' && (
        <g>
          <rect x="44" y="138" width="192" height="8" rx="4" fill="#1E293B" />
          <path d="M138,134 L176,104 L206,138" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path
            d="M84,116 Q96,86 128,84"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="4 3"
            markerEnd="url(#arrow-emerald)"
          />
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              dur="2.4s"
              repeatCount="indefinite"
              values="0 136 134; 34 136 134; 0 136 134"
            />
            <line x1="136" y1="134" x2="84" y2="128" stroke="#334155" strokeWidth="14" strokeLinecap="round" />
            <circle cx="72" cy="124" r="9" fill="#E2E8F0" />
            <circle cx="106" cy="116" r="9" fill="#10B981" stroke="#34D399" strokeWidth="2" />
          </g>
        </g>
      )}
    </svg>
  );
}

function MuscleMapSvg({
  primary,
  secondary,
}: {
  primary: MuscleGroupId[];
  secondary: MuscleGroupId[];
}) {
  const fill = (m: MuscleGroupId) => getMuscleFill(m, primary, secondary);
  const stroke = (m: MuscleGroupId) => getMuscleStroke(m, primary, secondary);

  return (
    <div className="grid grid-cols-2 gap-3">
      {/* Frente */}
      <div className="flex flex-col items-center rounded-xl border border-slate-800 bg-[#0B1120] p-3">
        <span className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Frente
        </span>
        <svg viewBox="0 0 120 220" className="h-44 w-auto" role="img" aria-label="Mapa muscular frontal">
          {/* Cabeça */}
          <circle cx="60" cy="20" r="11" fill="#1E293B" stroke="#334155" strokeWidth="1.5" />
          {/* Trapézio frontal */}
          <path d="M46,35 L60,31 L74,35 L70,44 L50,44 Z" fill={fill('traps')} stroke={stroke('traps')} strokeWidth="1" />
          {/* Peitoral */}
          <rect x="40" y="45" width="19" height="18" rx="5" fill={fill('chest')} stroke={stroke('chest')} strokeWidth="1" />
          <rect x="61" y="45" width="19" height="18" rx="5" fill={fill('chest')} stroke={stroke('chest')} strokeWidth="1" />
          {/* Deltóide anterior / lateral */}
          <ellipse cx="33" cy="52" rx="7" ry="10" fill={fill('front_delts')} stroke={stroke('front_delts')} strokeWidth="1" />
          <ellipse cx="87" cy="52" rx="7" ry="10" fill={fill('front_delts')} stroke={stroke('front_delts')} strokeWidth="1" />
          <ellipse cx="29" cy="54" rx="3.5" ry="7" fill={fill('side_delts')} stroke={stroke('side_delts')} strokeWidth="0.8" />
          <ellipse cx="91" cy="54" rx="3.5" ry="7" fill={fill('side_delts')} stroke={stroke('side_delts')} strokeWidth="0.8" />
          {/* Bíceps */}
          <rect x="26" y="64" width="10" height="24" rx="5" fill={fill('biceps')} stroke={stroke('biceps')} strokeWidth="1" />
          <rect x="84" y="64" width="10" height="24" rx="5" fill={fill('biceps')} stroke={stroke('biceps')} strokeWidth="1" />
          {/* Antebraços */}
          <rect x="23" y="90" width="9" height="24" rx="4" fill={fill('forearms')} stroke={stroke('forearms')} strokeWidth="1" />
          <rect x="88" y="90" width="9" height="24" rx="4" fill={fill('forearms')} stroke={stroke('forearms')} strokeWidth="1" />
          {/* Abdômen & Oblíquos */}
          <rect x="49" y="66" width="22" height="36" rx="5" fill={fill('abs')} stroke={stroke('abs')} strokeWidth="1" />
          <rect x="41" y="68" width="7" height="32" rx="3" fill={fill('obliques')} stroke={stroke('obliques')} strokeWidth="1" />
          <rect x="72" y="68" width="7" height="32" rx="3" fill={fill('obliques')} stroke={stroke('obliques')} strokeWidth="1" />
          {/* Quadríceps */}
          <rect x="40" y="108" width="17" height="48" rx="7" fill={fill('quads')} stroke={stroke('quads')} strokeWidth="1" />
          <rect x="63" y="108" width="17" height="48" rx="7" fill={fill('quads')} stroke={stroke('quads')} strokeWidth="1" />
          {/* Panturrilhas (visão frontal interna) */}
          <rect x="43" y="162" width="12" height="38" rx="5" fill={fill('calves')} stroke={stroke('calves')} strokeWidth="1" />
          <rect x="65" y="162" width="12" height="38" rx="5" fill={fill('calves')} stroke={stroke('calves')} strokeWidth="1" />
        </svg>
      </div>

      {/* Costas */}
      <div className="flex flex-col items-center rounded-xl border border-slate-800 bg-[#0B1120] p-3">
        <span className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Costas
        </span>
        <svg viewBox="0 0 120 220" className="h-44 w-auto" role="img" aria-label="Mapa muscular posterior">
          {/* Cabeça */}
          <circle cx="60" cy="20" r="11" fill="#1E293B" stroke="#334155" strokeWidth="1.5" />
          {/* Trapézio */}
          <path d="M44,34 L60,30 L76,34 L68,54 L52,54 Z" fill={fill('traps')} stroke={stroke('traps')} strokeWidth="1" />
          {/* Costas alta / Romboides */}
          <rect x="46" y="54" width="28" height="16" rx="4" fill={fill('upper_back')} stroke={stroke('upper_back')} strokeWidth="1" />
          {/* Deltóide posterior */}
          <ellipse cx="34" cy="52" rx="7" ry="9" fill={fill('rear_delts')} stroke={stroke('rear_delts')} strokeWidth="1" />
          <ellipse cx="86" cy="52" rx="7" ry="9" fill={fill('rear_delts')} stroke={stroke('rear_delts')} strokeWidth="1" />
          {/* Dorsais (Lats) */}
          <path d="M38,62 L48,66 L48,94 L40,86 Z" fill={fill('lats')} stroke={stroke('lats')} strokeWidth="1" />
          <path d="M82,62 L72,66 L72,94 L80,86 Z" fill={fill('lats')} stroke={stroke('lats')} strokeWidth="1" />
          {/* Lombar */}
          <rect x="50" y="74" width="20" height="24" rx="4" fill={fill('lower_back')} stroke={stroke('lower_back')} strokeWidth="1" />
          {/* Tríceps */}
          <rect x="26" y="64" width="10" height="25" rx="5" fill={fill('triceps')} stroke={stroke('triceps')} strokeWidth="1" />
          <rect x="84" y="64" width="10" height="25" rx="5" fill={fill('triceps')} stroke={stroke('triceps')} strokeWidth="1" />
          {/* Antebraços */}
          <rect x="23" y="91" width="9" height="23" rx="4" fill={fill('forearms')} stroke={stroke('forearms')} strokeWidth="1" />
          <rect x="88" y="91" width="9" height="23" rx="4" fill={fill('forearms')} stroke={stroke('forearms')} strokeWidth="1" />
          {/* Glúteos */}
          <rect x="40" y="102" width="19" height="24" rx="8" fill={fill('glutes')} stroke={stroke('glutes')} strokeWidth="1" />
          <rect x="61" y="102" width="19" height="24" rx="8" fill={fill('glutes')} stroke={stroke('glutes')} strokeWidth="1" />
          {/* Isquiotibiais */}
          <rect x="41" y="128" width="16" height="32" rx="6" fill={fill('hamstrings')} stroke={stroke('hamstrings')} strokeWidth="1" />
          <rect x="63" y="128" width="16" height="32" rx="6" fill={fill('hamstrings')} stroke={stroke('hamstrings')} strokeWidth="1" />
          {/* Panturrilhas */}
          <rect x="42" y="164" width="14" height="36" rx="6" fill={fill('calves')} stroke={stroke('calves')} strokeWidth="1" />
          <rect x="64" y="164" width="14" height="36" rx="6" fill={fill('calves')} stroke={stroke('calves')} strokeWidth="1" />
        </svg>
      </div>
    </div>
  );
}

export function ExerciseDemoModal({ guide, onClose }: ExerciseDemoModalProps) {
  if (!guide) return null;

  const youtubeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(guide.videoSearchQuery)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-800 bg-[#111827] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Play className="h-3 w-3" />
              Execução Offline
            </span>
            <h2 id="demo-modal-title" className="mt-1 text-lg font-bold text-white">
              {guide.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar guia de execução"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#0B1120] text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* 1. Diagrama SVG Animado */}
          <div>
            <MovementAnimationSvg pattern={guide.animationPattern} />
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B1120] px-3 py-2 text-xs text-slate-300">
              <Timer className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong className="text-white">Tempo:</strong> {guide.tempo}
              </span>
            </div>
          </div>

          {/* 2. Mapa Muscular SVG */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Mapa Muscular (Frente e Costas)
            </h3>
            <MuscleMapSvg primary={guide.primaryMuscles} secondary={guide.secondaryMuscles} />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {guide.primaryMuscles.map((m) => (
                <span
                  key={m}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {MUSCLE_LABELS_PT[m]}
                </span>
              ))}
              {guide.secondaryMuscles.map((m) => (
                <span
                  key={m}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  {MUSCLE_LABELS_PT[m]}
                </span>
              ))}
            </div>
          </div>

          {/* 3. Checklist de 3 Pontos Técnicos */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Checklist Técnico (3 Pontos)
            </h3>

            <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                <Target className="h-3.5 w-3.5" />
                1. Setup (Postura Inicial)
              </div>
              <p className="text-xs leading-relaxed text-slate-300">{guide.checklist.setup}</p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-sky-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                2. Execução
              </div>
              <p className="text-xs leading-relaxed text-slate-300">{guide.checklist.execution}</p>
            </div>

            <div className="rounded-xl border border-red-500/25 bg-red-500/10 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-red-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                3. Erro Comum a Evitar
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{guide.checklist.commonMistake}</p>
            </div>
          </div>

          {/* Botão opcional para busca externa de vídeo */}
          <a
            href={youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-white"
          >
            <ExternalLink className="h-4 w-4 text-emerald-400" />
            Buscar vídeo externo no YouTube (opcional)
          </a>
        </div>
      </div>
    </div>
  );
}
