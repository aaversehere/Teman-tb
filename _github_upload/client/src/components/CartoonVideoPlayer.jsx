import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';

function formatTime(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function CharacterHead({ cx = 140, cy = 92, mask = false, expression = 'happy', tilt = 0 }) {
  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${tilt})`}>
      <path d="M-26,-6 C-28,-32 28,-32 26,-6 C24,-18 -24,-18 -26,-6 Z" fill="#1e293b" />
      <circle cx="-14" cy="-22" r="10" fill="#1e293b" />
      <circle cx="8" cy="-24" r="11" fill="#1e293b" />
      <circle cx="0" cy="0" r="24" fill="#fde68a" stroke="#d97706" strokeWidth="2" />
      <circle cx="-24" cy="2" r="5" fill="#fcd34d" stroke="#d97706" strokeWidth="1.5" />
      <circle cx="24" cy="2" r="5" fill="#fcd34d" stroke="#d97706" strokeWidth="1.5" />
      <g className="cartoon-blink">
        <circle cx="-8" cy="-3" r="3.2" fill="#0f172a" />
        <circle cx="8" cy="-3" r="3.2" fill="#0f172a" />
        <circle cx="-7" cy="-4" r="1.1" fill="#ffffff" />
        <circle cx="9" cy="-4" r="1.1" fill="#ffffff" />
      </g>
      <circle cx="-14" cy="5" r="4" fill="#fda4af" opacity="0.55" />
      <circle cx="14" cy="5" r="4" fill="#fda4af" opacity="0.55" />
      {mask ? (
        <g>
          <path d="M-16,2 Q0,6 16,2 L14,18 Q0,24 -14,18 Z" fill="#DDF3ED" stroke="#167D78" strokeWidth="2" />
          <line x1="-22" y1="2" x2="-15" y2="5" stroke="#167D78" strokeWidth="1.6" />
          <line x1="22" y1="2" x2="15" y2="5" stroke="#167D78" strokeWidth="1.6" />
          <line x1="-22" y1="12" x2="-14" y2="15" stroke="#167D78" strokeWidth="1.6" />
          <line x1="22" y1="12" x2="14" y2="15" stroke="#167D78" strokeWidth="1.6" />
        </g>
      ) : expression === 'exhale' ? (
        <circle cx="0" cy="10" r="4" fill="#ea580c" />
      ) : expression === 'hold' ? (
        <line x1="-6" y1="10" x2="6" y2="10" stroke="#92400e" strokeWidth="2.5" strokeLinecap="round" />
      ) : expression === 'cough' ? (
        <ellipse cx="0" cy="11" rx="6" ry="5" fill="#9f1239" />
      ) : (
        <path d="M-8,8 Q0,16 8,8" fill="none" stroke="#92400e" strokeWidth="2.5" strokeLinecap="round" />
      )}
    </g>
  );
}

function CuteGerm({ x = 0, y = 0, scale = 1, angry = false, asleep = false, color = '#ef4444' }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} className="cartoon-float">
      <circle cx="0" cy="0" r="16" fill={color} opacity="0.92" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <line
          key={deg}
          x1="0"
          y1="0"
          x2="0"
          y2="-22"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          transform={`rotate(${deg})`}
        />
      ))}
      <circle cx="0" cy="0" r="15" fill={color} />
      {asleep ? (
        <>
          <path d="M-7,-2 Q-4,1 -1,-2" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
          <path d="M1,-2 Q4,1 7,-2" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
          <text x="12" y="-12" fontSize="10" fontWeight="bold" fill="#475569">zZ</text>
        </>
      ) : angry ? (
        <>
          <line x1="-8" y1="-6" x2="-2" y2="-3" stroke="#ffffff" strokeWidth="2.2" />
          <line x1="8" y1="-6" x2="2" y2="-3" stroke="#ffffff" strokeWidth="2.2" />
          <circle cx="-5" cy="-1" r="2.2" fill="#ffffff" />
          <circle cx="5" cy="-1" r="2.2" fill="#ffffff" />
          <path d="M-6,7 Q0,3 6,7" fill="none" stroke="#ffffff" strokeWidth="2" />
        </>
      ) : (
        <>
          <circle cx="-5" cy="-2" r="2.4" fill="#ffffff" />
          <circle cx="5" cy="-2" r="2.4" fill="#ffffff" />
          <circle cx="-5" cy="-2" r="1" fill="#0f172a" />
          <circle cx="5" cy="-2" r="1" fill="#0f172a" />
          <path d="M-5,5 Q0,8 5,5" fill="none" stroke="#ffffff" strokeWidth="1.8" />
        </>
      )}
    </g>
  );
}

function CuteLungs({ x = 260, y = 105, scale = 1, healthy = true, breathing = false }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <g className={breathing ? 'cartoon-breathe' : 'cartoon-float'}>
        <rect x="-6" y="-52" width="12" height="32" rx="5" fill="#94a3b8" />
        <line x1="-6" y1="-42" x2="6" y2="-42" stroke="#cbd5e1" strokeWidth="2" />
        <line x1="-6" y1="-32" x2="6" y2="-32" stroke="#cbd5e1" strokeWidth="2" />
        <path
          d="M-6,-22 C-38,-22 -48,10 -44,34 C-40,50 -10,50 -6,34 Z"
          fill={healthy ? '#fb7185' : '#fda4af'}
          stroke="#e11d48"
          strokeWidth="2.5"
        />
        <path
          d="M6,-22 C38,-22 48,10 44,34 C40,50 10,50 6,34 Z"
          fill={healthy ? '#fb7185' : '#fda4af'}
          stroke="#e11d48"
          strokeWidth="2.5"
        />
        <circle cx="-24" cy="10" r="3" fill="#881337" />
        <circle cx="24" cy="10" r="3" fill="#881337" />
        <path
          d={healthy ? 'M-29,18 Q-24,23 -19,18' : 'M-29,21 Q-24,17 -19,21'}
          fill="none"
          stroke="#881337"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d={healthy ? 'M19,18 Q24,23 29,18' : 'M19,21 Q24,17 29,21'}
          fill="none"
          stroke="#881337"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function CartoonSceneSvg({ visualType }) {
  const skyGradId = `sky-${visualType}`;
  const isWarning = visualType === 'warning' || visualType === 'droplet';
  const isSun = visualType === 'sunlight' || visualType === 'nutrition' || visualType === 'cure';

  return (
    <svg viewBox="0 0 400 220" className="cartoon-svg" role="img" aria-label={`Ilustrasi kartun ${visualType}`}>
      <defs>
        <linearGradient id={skyGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isWarning ? '#fff1f2' : isSun ? '#fef9c3' : '#DDF3ED'} />
          <stop offset="100%" stopColor={isWarning ? '#ffe4e6' : '#ffffff'} />
        </linearGradient>
      </defs>

      <rect width="400" height="220" fill={`url(#${skyGradId})`} />
      <rect x="0" y="176" width="400" height="44" fill={isWarning ? '#fecdd3' : '#DDF3ED'} opacity="0.85" />
      <circle cx="52" cy="40" r="24" fill="#ffffff" opacity="0.55" />
      <circle cx="348" cy="36" r="30" fill="#ffffff" opacity="0.45" />

      {visualType === 'prepare' && (
        <g>
          <rect x="268" y="28" width="94" height="82" rx="10" fill="#DDF3ED" stroke="#167D78" strokeWidth="3" />
          <line x1="315" y1="28" x2="315" y2="110" stroke="#167D78" strokeWidth="2.5" />
          <line x1="268" y1="69" x2="362" y2="69" stroke="#167D78" strokeWidth="2.5" />
          <circle cx="338" cy="48" r="11" fill="#fde047" className="cartoon-pulse" />
          <rect x="74" y="132" width="12" height="52" rx="4" fill="#92400e" />
          <rect x="74" y="142" width="66" height="12" rx="5" fill="#b45309" />
          <rect x="128" y="146" width="10" height="38" rx="4" fill="#92400e" />
          <rect x="92" y="106" width="42" height="42" rx="14" fill="#167D78" />
          <CharacterHead cx={113} cy={78} expression="happy" />
          <rect x="176" y="144" width="84" height="10" rx="5" fill="#d97706" />
          <rect x="190" y="154" width="8" height="30" fill="#b45309" />
          <rect x="238" y="154" width="8" height="30" fill="#b45309" />
          <g className="cartoon-float">
            <rect x="184" y="122" width="32" height="22" rx="5" fill="#ffffff" stroke="#42B8A5" strokeWidth="2" />
            <path d="M196,122 Q200,108 208,122 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
            <rect x="228" y="120" width="22" height="24" rx="4" fill="#DDF3ED" stroke="#167D78" strokeWidth="2" />
            <rect x="225" y="115" width="28" height="6" rx="3" fill="#167D78" />
          </g>
        </g>
      )}

      {visualType === 'inhale' && (
        <g>
          <rect x="92" y="114" width="52" height="68" rx="18" fill="#167D78" />
          <CharacterHead cx={118} cy={84} expression="happy" />
          <g className="cartoon-swirl">
            <path d="M150,82 Q180,70 198,84" fill="none" stroke="#167D78" strokeWidth="3.5" strokeLinecap="round" />
            <polygon points="150,82 158,76 158,88" fill="#167D78" />
            <path d="M154,98 Q186,92 204,104" fill="none" stroke="#42B8A5" strokeWidth="3.5" strokeLinecap="round" />
            <polygon points="154,98 162,92 162,104" fill="#42B8A5" />
          </g>
          <CuteLungs x={286} y={114} scale={1.08} healthy breathing />
          <text x="242" y="196" fontSize="13" fontWeight="800" fill="#167D78">Tarik Napas 3–4 Detik</text>
        </g>
      )}

      {visualType === 'hold' && (
        <g>
          <rect x="104" y="114" width="52" height="68" rx="18" fill="#167D78" />
          <CharacterHead cx={130} cy={84} expression="hold" />
          <CuteLungs x={274} y={114} scale={1.05} healthy />
          <g className="cartoon-pulse">
            <circle cx="204" cy="64" r="28" fill="#fef08a" stroke="#eab308" strokeWidth="3" />
            <text x="204" y="61" textAnchor="middle" fontSize="13" fontWeight="800" fill="#854d0e">TAHAN</text>
            <text x="204" y="77" textAnchor="middle" fontSize="14" fontWeight="900" fill="#a16207">2–3 dtk</text>
          </g>
        </g>
      )}

      {visualType === 'exhale' && (
        <g>
          <rect x="78" y="114" width="52" height="68" rx="18" fill="#167D78" />
          <CharacterHead cx={104} cy={84} expression="exhale" />
          <g className="cartoon-swirl">
            <path d="M134,94 Q175,86 212,96" fill="none" stroke="#42B8A5" strokeWidth="4" strokeLinecap="round" />
            <path d="M136,106 Q172,114 206,105" fill="none" stroke="#167D78" strokeWidth="3" strokeLinecap="round" />
          </g>
          <rect x="268" y="114" width="24" height="68" rx="6" fill="#fda4af" stroke="#e11d48" strokeWidth="2" />
          <line x1="280" y1="104" x2="280" y2="114" stroke="#334155" strokeWidth="2.5" />
          <path d="M280,76 C290,90 290,104 280,104 C270,104 270,90 280,76 Z" fill="#f97316" className="cartoon-float" />
          <path d="M280,86 C285,94 285,102 280,102 C275,102 275,94 280,86 Z" fill="#fde047" />
          <text x="234" y="202" fontSize="12" fontWeight="800" fill="#167D78">Hembuskan Perlahan (2–3x)</text>
        </g>
      )}

      {visualType === 'cough' && (
        <g>
          <rect x="108" y="116" width="56" height="68" rx="18" fill="#167D78" transform="rotate(8 136 150)" />
          <CharacterHead cx={142} cy={84} expression="cough" tilt={10} />
          <g className="cartoon-float">
            <path d="M148,88 L184,78 L194,114 L152,114 Z" fill="#ffffff" stroke="#42B8A5" strokeWidth="2.5" />
            <circle cx="242" cy="94" r="24" fill="#DDF3ED" stroke="#167D78" strokeWidth="2.5" />
            <path d="M231,94 L239,102 L254,85" fill="none" stroke="#167D78" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <text x="195" y="198" textAnchor="middle" fontSize="13" fontWeight="800" fill="#167D78">
            Tutup Rapat dengan Tisu / Siku
          </text>
        </g>
      )}

      {visualType === 'hygiene' && (
        <g>
          <rect x="76" y="96" width="66" height="84" rx="10" fill="#64748b" />
          <rect x="68" y="84" width="82" height="14" rx="6" fill="#475569" />
          <rect x="98" y="76" width="22" height="8" rx="4" fill="#334155" />
          <line x1="94" y1="112" x2="94" y2="164" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          <line x1="109" y1="112" x2="109" y2="164" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          <line x1="124" y1="112" x2="124" y2="164" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          <g className="cartoon-float">
            <rect x="218" y="114" width="68" height="42" rx="18" fill="#42B8A5" stroke="#167D78" strokeWidth="2.5" />
            <text x="252" y="140" textAnchor="middle" fontSize="13" fontWeight="800" fill="#ffffff">SABUN</text>
            <circle cx="212" cy="86" r="12" fill="#DDF3ED" stroke="#42B8A5" strokeWidth="2" />
            <circle cx="242" cy="68" r="16" fill="#DDF3ED" stroke="#42B8A5" strokeWidth="2" />
            <circle cx="278" cy="82" r="10" fill="#DDF3ED" stroke="#42B8A5" strokeWidth="2" />
            <circle cx="304" cy="108" r="14" fill="#DDF3ED" stroke="#42B8A5" strokeWidth="2" />
          </g>
        </g>
      )}

      {visualType === 'lungs' && (
        <g>
          <CuteLungs x={156} y={114} scale={1.15} healthy />
          <g className="cartoon-float">
            <circle cx="294" cy="96" r="42" fill="#ffffff" stroke="#167D78" strokeWidth="5" />
            <line x1="324" y1="126" x2="352" y2="154" stroke="#0f172a" strokeWidth="9" strokeLinecap="round" />
            <CuteGerm x={294} y={96} scale={0.9} color="#ef4444" />
          </g>
          <text x="200" y="198" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#167D78">
            Kuman TB Bisa Dibasmi & Sembuh Total
          </text>
        </g>
      )}

      {visualType === 'symptoms' && (
        <g>
          <rect x="78" y="116" width="52" height="66" rx="18" fill="#167D78" />
          <CharacterHead cx={104} cy={86} expression="happy" />
          <g className="cartoon-float">
            <rect x="202" y="42" width="128" height="140" rx="14" fill="#ffffff" stroke="#167D78" strokeWidth="3" />
            <rect x="242" y="32" width="48" height="18" rx="6" fill="#167D78" />
            <circle cx="226" cy="78" r="8" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
            <rect x="242" y="73" width="68" height="10" rx="5" fill="#cbd5e1" />
            <circle cx="226" cy="110" r="8" fill="#fee2e2" stroke="#ef4444" strokeWidth="2" />
            <rect x="242" y="105" width="60" height="10" rx="5" fill="#cbd5e1" />
            <circle cx="226" cy="142" r="8" fill="#DDF3ED" stroke="#167D78" strokeWidth="2" />
            <rect x="242" y="137" width="66" height="10" rx="5" fill="#cbd5e1" />
          </g>
        </g>
      )}

      {visualType === 'droplet' && (
        <g>
          <rect x="24" y="36" width="164" height="144" rx="16" fill="#fff1f2" stroke="#f43f5e" strokeWidth="2.5" />
          <CharacterHead cx={74} cy={90} expression="cough" />
          <g className="cartoon-swirl">
            <CuteGerm x={132} y={84} scale={0.65} angry color="#e11d48" />
            <CuteGerm x={156} y={108} scale={0.52} angry color="#f43f5e" />
          </g>
          <text x="106" y="162" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#be123c">
            Menular lewat Udara
          </text>
          <rect x="212" y="36" width="164" height="144" rx="16" fill="#DDF3ED" stroke="#42B8A5" strokeWidth="2.5" />
          <circle cx="294" cy="96" r="30" fill="#ffffff" stroke="#42B8A5" strokeWidth="3" />
          <circle cx="294" cy="96" r="18" fill="#DDF3ED" />
          <circle cx="326" cy="68" r="14" fill="#167D78" />
          <path d="M319,68 L324,73 L334,62" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <text x="294" y="162" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#167D78">
            Alat Makan Bersih Aman
          </text>
        </g>
      )}

      {visualType === 'cure' && (
        <g>
          <g className="cartoon-pulse">
            <circle cx="64" cy="52" r="6" fill="#f59e0b" />
            <circle cx="338" cy="58" r="7" fill="#42B8A5" />
            <circle cx="94" cy="36" r="5" fill="#ec4899" />
            <circle cx="304" cy="40" r="5" fill="#167D78" />
          </g>
          <rect x="114" y="114" width="54" height="68" rx="18" fill="#167D78" />
          <CharacterHead cx={141} cy={82} expression="happy" />
          <CuteLungs x={274} y={114} scale={1.08} healthy />
          <rect x="122" y="182" width="156" height="26" rx="13" fill="#167D78" />
          <text x="200" y="199" textAnchor="middle" fontSize="13" fontWeight="800" fill="#ffffff">
            PATUH = SEMBUH TOTAL!
          </text>
        </g>
      )}

      {visualType === 'pills' && (
        <g>
          <g className="cartoon-float" transform="translate(128, 108) rotate(-18)">
            <rect x="-24" y="-44" width="48" height="88" rx="24" fill="#ffffff" stroke="#167D78" strokeWidth="3" />
            <path d="M-24,0 L24,0 L24,20 A24,24 0 0 1 -24,20 Z" fill="#42B8A5" />
            <circle cx="-8" cy="-16" r="3" fill="#0f172a" />
            <circle cx="8" cy="-16" r="3" fill="#0f172a" />
            <path d="M-7,-6 Q0,1 7,-6" fill="none" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <g className="cartoon-pulse">
            <circle cx="282" cy="104" r="40" fill="#ffffff" stroke="#167D78" strokeWidth="4" />
            <line x1="282" y1="104" x2="282" y2="78" stroke="#167D78" strokeWidth="4" strokeLinecap="round" />
            <line x1="282" y1="104" x2="302" y2="104" stroke="#42B8A5" strokeWidth="4" strokeLinecap="round" />
            <text x="282" y="164" textAnchor="middle" fontSize="13" fontWeight="800" fill="#167D78">
              Minum Tiap Hari!
            </text>
          </g>
        </g>
      )}

      {visualType === 'calendar' && (
        <g>
          <g className="cartoon-float">
            <rect x="82" y="42" width="136" height="134" rx="14" fill="#ffffff" stroke="#167D78" strokeWidth="3" />
            <rect x="82" y="42" width="136" height="32" rx="12" fill="#167D78" />
            <text x="150" y="63" textAnchor="middle" fontSize="13" fontWeight="800" fill="#ffffff">
              6 BULAN TUNTAS
            </text>
            {[0, 1, 2].map((col) =>
              [0, 1].map((row) => (
                <g key={`${col}-${row}`} transform={`translate(${104 + col * 38}, ${94 + row * 36})`}>
                  <rect x="-12" y="-12" width="24" height="24" rx="6" fill="#DDF3ED" />
                  <path d="M-6,0 L-1,5 L7,-5" fill="none" stroke="#167D78" strokeWidth="2.8" strokeLinecap="round" />
                </g>
              ))
            )}
          </g>
          <CuteGerm x={300} y={114} scale={1.1} asleep color="#94a3b8" />
          <text x="300" y="168" textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">
            Sisa Kuman Tuntas
          </text>
        </g>
      )}

      {visualType === 'warning' && (
        <g>
          <CuteGerm x={286} y={108} scale={1.45} angry color="#e11d48" />
          <g className="cartoon-pulse">
            <polygon points="118,46 176,154 60,154" fill="#fde047" stroke="#b91c1c" strokeWidth="4" strokeLinejoin="round" />
            <rect x="113" y="82" width="10" height="38" rx="5" fill="#b91c1c" />
            <circle cx="118" cy="134" r="6" fill="#b91c1c" />
          </g>
          <text x="200" y="196" textAnchor="middle" fontSize="13" fontWeight="800" fill="#be123c">
            Jangan Putus Obat — Bahaya TB-RO!
          </text>
        </g>
      )}

      {visualType === 'mask' && (
        <g>
          <rect x="86" y="114" width="52" height="68" rx="18" fill="#167D78" />
          <CharacterHead cx={112} cy={84} mask />
          <circle cx="278" cy="108" r="54" fill="#DDF3ED" stroke="#42B8A5" strokeWidth="3" strokeDasharray="6 4" />
          <CharacterHead cx={260} cy={104} expression="happy" tilt={-4} />
          <circle cx="304" cy="118" r="16" fill="#fde68a" stroke="#d97706" strokeWidth="2" />
          <circle cx="299" cy="116" r="2" fill="#0f172a" />
          <circle cx="309" cy="116" r="2" fill="#0f172a" />
          <path d="M299,123 Q304,127 309,123" fill="none" stroke="#92400e" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {visualType === 'sunlight' && (
        <g>
          <g transform="translate(88, 72)" className="cartoon-spin-slow">
            <circle cx="0" cy="0" r="28" fill="#fde047" stroke="#eab308" strokeWidth="3" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="0"
                y1="-36"
                x2="0"
                y2="-46"
                stroke="#eab308"
                strokeWidth="4"
                strokeLinecap="round"
                transform={`rotate(${deg})`}
              />
            ))}
          </g>
          <rect x="200" y="44" width="136" height="114" rx="12" fill="#DDF3ED" stroke="#167D78" strokeWidth="4" />
          <polygon points="116,78 264,54 264,154" fill="#fef08a" opacity="0.45" />
          <line x1="268" y1="44" x2="268" y2="158" stroke="#167D78" strokeWidth="3" />
          <text x="268" y="188" textAnchor="middle" fontSize="13" fontWeight="800" fill="#167D78">
            Buka Jendela Setiap Pagi
          </text>
        </g>
      )}

      {visualType === 'consult' && (
        <g>
          <rect x="148" y="30" width="104" height="164" rx="18" fill="#0f172a" />
          <rect x="156" y="42" width="88" height="138" rx="12" fill="#DDF3ED" />
          <rect x="180" y="20" width="40" height="16" rx="4" fill="#ffffff" stroke="#167D78" strokeWidth="2" />
          <line x1="200" y1="24" x2="200" y2="32" stroke="#e11d48" strokeWidth="2.5" />
          <line x1="196" y1="28" x2="204" y2="28" stroke="#e11d48" strokeWidth="2.5" />
          <CharacterHead cx={200} cy={88} expression="happy" />
          <rect x="172" y="128" width="56" height="24" rx="12" fill="#167D78" />
          <text x="200" y="144" textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff">
            WhatsApp
          </text>
        </g>
      )}

      {visualType === 'nutrition' && (
        <g>
          <g className="cartoon-float">
            <circle cx="154" cy="112" r="64" fill="#ffffff" stroke="#167D78" strokeWidth="4" />
            <circle cx="154" cy="112" r="50" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="2" />
            <ellipse cx="132" cy="96" rx="18" ry="14" fill="#fef9c3" stroke="#cbd5e1" strokeWidth="1.5" />
            <circle cx="134" cy="96" r="7" fill="#f59e0b" />
            <circle cx="172" cy="96" r="12" fill="#22c55e" />
            <circle cx="182" cy="104" r="10" fill="#16a34a" />
            <ellipse cx="154" cy="132" rx="24" ry="11" fill="#fb923c" />
          </g>
          <g className="cartoon-float">
            <polygon points="268,78 318,78 310,162 276,162" fill="#DDF3ED" stroke="#167D78" strokeWidth="3" />
            <polygon points="272,106 314,106 309,159 277,159" fill="#42B8A5" />
            <circle cx="286" cy="128" r="2.5" fill="#0f172a" />
            <circle cx="300" cy="128" r="2.5" fill="#0f172a" />
            <path d="M287,136 Q293,142 299,136" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
          </g>
        </g>
      )}
    </svg>
  );
}

export default function CartoonVideoPlayer({ article }) {
  const hasRealVideo = Boolean(article?.video_url);
  const [playerMode, setPlayerMode] = useState(hasRealVideo ? 'video' : 'cartoon');
  const [videoError, setVideoError] = useState(false);

  const scenes = useMemo(() => {
    if (Array.isArray(article?.video_scenes) && article.video_scenes.length > 0) {
      return article.video_scenes;
    }
    return [
      {
        id: 'default-1',
        durationSec: 15,
        visualType: 'lungs',
        title: article?.title || 'Edukasi TB Paru',
        subtitle: article?.summary || 'Pelajari langkah menjaga kesehatan paru-paru dan kepatuhan minum obat.',
        tip: 'Minum obat secara teratur setiap hari untuk kesembuhan total.',
      },
    ];
  }, [article]);

  const [sceneIndex, setSceneIndex] = useState(0);
  const [sceneElapsed, setSceneElapsed] = useState(0);
  const [isPlaying, setIsPlaying] = useState(!hasRealVideo);
  const [speed, setSpeed] = useState(1);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [finished, setFinished] = useState(false);
  const lastSpokenSceneRef = useRef(-1);

  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    const useVideoFirst = Boolean(article?.video_url);
    setPlayerMode(useVideoFirst ? 'video' : 'cartoon');
    setVideoError(false);
    setSceneIndex(0);
    setSceneElapsed(0);
    setIsPlaying(!useVideoFirst);
    setFinished(false);
    lastSpokenSceneRef.current = -1;
    return () => {
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [article?.id, article?.video_url, speechSupported]);

  const currentScene = scenes[sceneIndex] || scenes[0];
  const currentDuration = currentScene?.durationSec || 12;

  const totalDuration = useMemo(
    () => scenes.reduce((sum, s) => sum + (s.durationSec || 12), 0),
    [scenes]
  );

  const elapsedBeforeCurrent = useMemo(
    () => scenes.slice(0, sceneIndex).reduce((sum, s) => sum + (s.durationSec || 12), 0),
    [scenes, sceneIndex]
  );

  const totalElapsed = Math.min(totalDuration, elapsedBeforeCurrent + sceneElapsed);

  useEffect(() => {
    if (playerMode !== 'cartoon' || !isPlaying || finished) return undefined;

    const timer = setInterval(() => {
      setSceneElapsed((prev) => {
        const next = prev + 0.25 * speed;
        if (next >= currentDuration) {
          if (sceneIndex + 1 < scenes.length) {
            setSceneIndex((idx) => idx + 1);
            return 0;
          }
          setIsPlaying(false);
          setFinished(true);
          return currentDuration;
        }
        return next;
      });
    }, 250);

    return () => clearInterval(timer);
  }, [playerMode, isPlaying, finished, speed, currentDuration, sceneIndex, scenes.length]);

  useEffect(() => {
    if (!speechSupported) return undefined;

    if (playerMode !== 'cartoon' || !voiceEnabled || !isPlaying || finished) {
      window.speechSynthesis.cancel();
      return undefined;
    }

    if (lastSpokenSceneRef.current !== sceneIndex && currentScene) {
      lastSpokenSceneRef.current = sceneIndex;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(`${currentScene.title}. ${currentScene.subtitle}`);
      utterance.lang = 'id-ID';
      utterance.rate = speed;
      window.speechSynthesis.speak(utterance);
    }

    return () => {
      window.speechSynthesis.cancel();
    };
  }, [playerMode, voiceEnabled, isPlaying, finished, sceneIndex, currentScene, speed, speechSupported]);

  function goToScene(index) {
    const clamped = Math.max(0, Math.min(scenes.length - 1, index));
    lastSpokenSceneRef.current = -1;
    setSceneIndex(clamped);
    setSceneElapsed(0);
    setFinished(false);
  }

  function handlePlayPause() {
    if (finished) {
      lastSpokenSceneRef.current = -1;
      setSceneIndex(0);
      setSceneElapsed(0);
      setFinished(false);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((p) => !p);
  }

  function handleReplay() {
    lastSpokenSceneRef.current = -1;
    setSceneIndex(0);
    setSceneElapsed(0);
    setFinished(false);
    setIsPlaying(true);
  }

  function cycleSpeed() {
    setSpeed((prev) => (prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1));
  }

  return (
    <div className="cartoon-player">
      {hasRealVideo && (
        <div className="segmented" style={{ marginBottom: 4 }}>
          <button
            type="button"
            className={playerMode === 'video' ? 'active' : ''}
            onClick={() => {
              setPlayerMode('video');
              setIsPlaying(false);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Film size={15} /> Video Edukasi
          </button>
          <button
            type="button"
            className={playerMode === 'cartoon' ? 'active' : ''}
            onClick={() => {
              setPlayerMode('cartoon');
              setIsPlaying(true);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Sparkles size={15} /> Versi Kartun
          </button>
        </div>
      )}

      {hasRealVideo && playerMode === 'video' ? (
        <div className="cartoon-stage" style={{ background: '#0f172a' }}>
          <div className="cartoon-stage-top">
            <span className="cartoon-live-pill">
              <Film size={12} /> VIDEO EDUKASI
            </span>
            <span className="cartoon-counter">{article.category}</span>
          </div>

          {!videoError ? (
            <video
              key={article.video_url}
              controls
              playsInline
              preload="metadata"
              onError={() => setVideoError(true)}
              style={{
                display: 'block',
                width: '100%',
                maxHeight: 420,
                background: '#0f172a',
              }}
            >
              <source src={article.video_url} type="video/mp4" />
              <source src={article.video_url} type="video/quicktime" />
              Browser Anda tidak mendukung pemutaran video langsung.
            </video>
          ) : (
            <div style={{ padding: 20, textAlign: 'center', color: '#ffffff' }}>
              <p style={{ margin: '0 0 12px', fontSize: '0.86rem', color: '#e2e8f0' }}>
                Browser ini tidak mendukung format codec video <code>.mov</code> secara langsung. Anda tetap bisa mengunduh video atau menonton versi kartun interaktif.
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="cartoon-ctrl-btn cartoon-ctrl-primary"
                  onClick={() => {
                    setPlayerMode('cartoon');
                    setIsPlaying(true);
                  }}
                >
                  <Sparkles size={15} /> Putar Versi Kartun
                </button>
                <a
                  href={article.video_url}
                  download={`edukasi-${String(article.title || 'video').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mov`}
                  className="cartoon-ctrl-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={15} /> Unduh Video
                </a>
              </div>
            </div>
          )}

          <div className="cartoon-caption-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ fontSize: '0.78rem', color: '#e2e8f0' }}>
              Tekan tombol putar pada video di atas untuk menonton panduan resmi.
            </div>
            <a
              href={article.video_url}
              download={`edukasi-${String(article.title || 'video').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mov`}
              className="cartoon-ctrl-btn"
              style={{ textDecoration: 'none', flexShrink: 0 }}
            >
              <Download size={14} /> Unduh
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="cartoon-stage">
            <div className="cartoon-stage-top">
              <span className="cartoon-live-pill">
                <Sparkles size={12} /> VIDEO KARTUN
              </span>
              <span className="cartoon-counter">
                Adegan {sceneIndex + 1}/{scenes.length} • {formatTime(totalElapsed)} / {formatTime(totalDuration)}
              </span>
            </div>

            <CartoonSceneSvg visualType={currentScene.visualType} />

            {!isPlaying && (
              <button
                type="button"
                className="cartoon-center-play"
                onClick={handlePlayPause}
                aria-label={finished ? 'Putar ulang video kartun' : 'Putar video kartun'}
              >
                {finished ? <RotateCcw size={26} /> : <Play size={26} fill="#ffffff" />}
              </button>
            )}

            <div className="cartoon-caption-box">
              <div className="cartoon-caption-title">{currentScene.title}</div>
              <div className="cartoon-caption-sub">{currentScene.subtitle}</div>
              {currentScene.tip && (
                <div className="cartoon-caption-tip">
                  <Lightbulb size={13} /> <span>{currentScene.tip}</span>
                </div>
              )}
            </div>
          </div>

          <div className="cartoon-timeline" role="group" aria-label="Progres video kartun">
            {scenes.map((scene, idx) => {
              const dur = scene.durationSec || 12;
              const fillPct =
                idx < sceneIndex ? 100 : idx === sceneIndex ? Math.min(100, (sceneElapsed / dur) * 100) : 0;
              return (
                <button
                  key={scene.id || idx}
                  type="button"
                  className="cartoon-seg"
                  style={{ flex: dur }}
                  onClick={() => goToScene(idx)}
                  title={scene.title}
                  aria-label={`Lompat ke adegan ${idx + 1}: ${scene.title}`}
                >
                  <span className="cartoon-seg-fill" style={{ width: `${fillPct}%` }} />
                </button>
              );
            })}
          </div>

          <div className="cartoon-controls">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="cartoon-ctrl-btn"
                onClick={() => goToScene(sceneIndex - 1)}
                disabled={sceneIndex === 0}
                aria-label="Adegan sebelumnya"
              >
                <SkipBack size={16} />
              </button>

              <button
                type="button"
                className="cartoon-ctrl-btn cartoon-ctrl-primary"
                onClick={handlePlayPause}
                aria-label={isPlaying ? 'Jeda video' : 'Putar video'}
              >
                {finished ? <RotateCcw size={16} /> : isPlaying ? <Pause size={16} /> : <Play size={16} />}
                <span>{finished ? 'Ulangi' : isPlaying ? 'Jeda' : 'Putar'}</span>
              </button>

              <button
                type="button"
                className="cartoon-ctrl-btn"
                onClick={() => goToScene(sceneIndex + 1)}
                disabled={sceneIndex >= scenes.length - 1}
                aria-label="Adegan berikutnya"
              >
                <SkipForward size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="cartoon-ctrl-btn"
                onClick={cycleSpeed}
                title="Kecepatan putar"
              >
                {speed}x
              </button>

              {speechSupported && (
                <button
                  type="button"
                  className={`cartoon-ctrl-btn ${voiceEnabled ? 'active' : ''}`}
                  onClick={() => {
                    lastSpokenSceneRef.current = -1;
                    setVoiceEnabled((v) => !v);
                  }}
                  aria-label={voiceEnabled ? 'Matikan suara narasi' : 'Nyalakan suara narasi'}
                >
                  {voiceEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  <span>{voiceEnabled ? 'Suara' : 'Bisu'}</span>
                </button>
              )}

              <button type="button" className="cartoon-ctrl-btn" onClick={handleReplay} aria-label="Putar dari awal">
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          <div className="cartoon-chapters">
            {scenes.map((scene, idx) => (
              <button
                key={scene.id || idx}
                type="button"
                onClick={() => {
                  goToScene(idx);
                  setIsPlaying(true);
                }}
                className={`cartoon-chapter-chip ${idx === sceneIndex ? 'active' : ''}`}
              >
                {idx + 1}. {scene.title}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
