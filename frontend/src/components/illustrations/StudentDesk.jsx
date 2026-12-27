// Illustration de l'accueil : un étudiant travaille le soir, sans réseau.
// Le devoir (avion de papier) attend le retour de la connexion pour partir vers Moodle.
// SVG dessiné à la main : léger, net à toutes les tailles, aucune image à charger.
export default function StudentDesk({ className = "" }) {
  const skin = "#8A5A35";
  const skinShade = "#734828";
  const hair = "#1C1511";
  const sweater = "#1F5E6E";
  const pants = "#2E2B3F";
  const wood = "#5B3A26";
  const woodDark = "#472D1E";

  return (
    <svg viewBox="0 0 520 440" className={className} role="img" aria-labelledby="illu-title">
      <title id="illu-title">Un étudiant travaille sur son ordinateur, le soir, sans réseau</title>

      {/* fond : disque clair */}
      <circle cx="290" cy="215" r="200" fill="#FFFFFF" fillOpacity="0.14" />

      {/* fenêtre : la nuit, un nuage barré (pas de réseau) */}
      <g>
        <rect x="318" y="34" width="168" height="128" rx="14" fill="#2B2340" fillOpacity="0.55" />
        <rect x="318" y="34" width="168" height="128" rx="14" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="4" />
        <line x1="402" y1="36" x2="402" y2="160" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="3" />
        <circle cx="452" cy="66" r="13" fill="#FFE3BF" />
        <circle cx="458" cy="61" r="11" fill="#3A2F52" />
        <circle cx="342" cy="58" r="1.8" fill="#FFFFFF" />
        <circle cx="380" cy="72" r="1.4" fill="#FFFFFF" />
        <circle cx="428" cy="120" r="1.6" fill="#FFFFFF" />
        <g transform="translate(330 98)">
          <path d="M14 40 h40 a14 14 0 0 0 0 -28 a20 20 0 0 0 -38 -4 a12 12 0 0 0 -2 32 z" fill="#FFFFFF" fillOpacity="0.9" />
          <line x1="8" y1="4" x2="60" y2="46" stroke="#F57C1F" strokeWidth="5" strokeLinecap="round" />
        </g>
      </g>

      {/* ombre au sol */}
      <ellipse cx="262" cy="428" rx="220" ry="9" fill="#000000" fillOpacity="0.12" />

      {/* chaise */}
      <rect x="62" y="228" width="16" height="118" rx="8" fill="#2A2320" />
      <rect x="62" y="318" width="104" height="14" rx="7" fill="#2A2320" />
      <rect x="104" y="332" width="10" height="90" rx="5" fill="#2A2320" />

      {/* jambes */}
      <rect x="100" y="314" width="112" height="24" rx="12" fill={pants} />
      <rect x="190" y="322" width="22" height="88" rx="11" fill={pants} />
      <ellipse cx="208" cy="414" rx="22" ry="8" fill={hair} />

      {/* buste */}
      <path d="M96 330 L100 262 Q104 238 132 234 L152 234 Q176 238 180 262 L186 330 Z" fill={sweater} />
      <path d="M128 234 L140 252 L152 234 Z" fill="#174A57" />

      {/* tête */}
      <rect x="131" y="214" width="18" height="24" rx="6" fill={skinShade} />
      <circle cx="142" cy="192" r="31" fill={skin} />
      <path d="M111 190 Q108 158 140 156 Q170 154 174 182 Q160 170 140 174 Q122 176 120 196 Z" fill={hair} />
      <circle cx="124" cy="198" r="7" fill={skinShade} />
      <circle cx="160" cy="192" r="2.6" fill={hair} />
      <path d="M156 207 Q162 210 167 206" stroke={hair} strokeWidth="2.2" fill="none" strokeLinecap="round" />

      {/* bureau */}
      <rect x="36" y="330" width="452" height="18" rx="7" fill={wood} />
      <rect x="64" y="348" width="14" height="76" rx="4" fill={woodDark} />
      <rect x="446" y="348" width="14" height="76" rx="4" fill={woodDark} />

      {/* ordinateur */}
      <rect x="214" y="196" width="196" height="132" rx="11" fill="#1E1A17" />
      <rect x="224" y="206" width="176" height="110" rx="5" fill="#FFFFFF" />
      <path d="M224 211 a5 5 0 0 1 5 -5 h166 a5 5 0 0 1 5 5 v23 h-176 z" fill="#F57C1F" />
      <rect x="234" y="216" width="58" height="7" rx="3.5" fill="#1A1206" fillOpacity="0.75" />
      <rect x="234" y="244" width="48" height="36" rx="5" fill="#DCEBFA" />
      <rect x="288" y="244" width="48" height="36" rx="5" fill="#DDF3E6" />
      <rect x="342" y="244" width="48" height="36" rx="5" fill="#ECE3FA" />
      <rect x="240" y="268" width="26" height="5" rx="2.5" fill="#2F6E9E" />
      <rect x="294" y="268" width="26" height="5" rx="2.5" fill="#2E7D52" />
      <rect x="348" y="268" width="26" height="5" rx="2.5" fill="#6B46A8" />
      <rect x="234" y="290" width="104" height="5" rx="2.5" fill="#D9DDE3" />
      <rect x="234" y="301" width="70" height="5" rx="2.5" fill="#E7EAEE" />
      <rect className="anim-caret" x="308" y="298" width="2.5" height="11" rx="1" fill="#F57C1F" />
      <path d="M194 328 L430 328 L442 340 L182 340 Z" fill="#CFC9C2" />
      <rect x="290" y="328" width="44" height="4" rx="2" fill="#B5AEA6" />

      {/* bras et main sur le clavier */}
      <path d="M164 258 Q186 304 232 322" stroke={sweater} strokeWidth="20" fill="none" strokeLinecap="round" />
      <circle cx="240" cy="324" r="9" fill={skin} />

      {/* livres, tasse fumante */}
      <rect x="440" y="314" width="44" height="16" rx="3" fill="#F2C14E" />
      <rect x="444" y="300" width="38" height="14" rx="3" fill="#4CC38A" />
      <rect x="440" y="288" width="42" height="12" rx="3" fill="#E9604F" />
      <rect x="452" y="266" width="20" height="22" rx="4" fill="#FFFFFF" />
      <path d="M472 271 a6 6 0 0 1 0 12" stroke="#FFFFFF" strokeWidth="3.5" fill="none" />
      <path className="anim-steam" d="M458 258 q-4 -6 0 -12 q4 -6 0 -12" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path className="anim-steam anim-steam-late" d="M466 256 q-4 -6 0 -12" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="2.5" fill="none" strokeLinecap="round" />

      {/* le devoir en avion de papier, qui attend le réseau */}
      <path d="M404 200 Q444 176 420 150 Q404 132 380 140" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="2.5" strokeDasharray="3 7" fill="none" strokeLinecap="round" />
      <g transform="translate(352 128) rotate(-14)">
        <g className="anim-plane">
          <path d="M0 14 L34 0 L24 30 L16 20 Z" fill="#FFFFFF" />
          <path d="M16 20 L34 0 L12 17 Z" fill="#E4DED7" />
        </g>
      </g>
    </svg>
  );
}
