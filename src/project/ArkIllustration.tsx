import { memo } from 'react';

// The three families of trajectories share a coordinate system with the paper folds.
// Control points interpolate between the two boundary curves of each wave.
type Curve = number[];
function path(points: Curve) {
  return 'M' + points.slice(0, 2).join(' ') + ' C' + points.slice(2).join(' ');
}

function Swell({ from, to, lines, opacity }: { from: Curve; to: Curve; lines: number; opacity: number }) {
  return (
    <g fill="none" stroke="currentColor" strokeWidth=".85" opacity={opacity}>
      {Array.from({ length: lines }, (_, i) => {
        const t = i / (lines - 1);
        return <path key={i} d={path(from.map((p, j) => +(p + t * (to[j] - p)).toFixed(2)))} />;
      })}
    </g>
  );
}

function Commit({ x, y, size = 5, orange = false, solid = false }: {
  x: number; y: number; size?: number; orange?: boolean; solid?: boolean;
}) {
  const color = orange ? 'var(--signal)' : 'currentColor';
  return (
    <circle cx={x} cy={y} r={size} fill={solid ? color : 'var(--sky)'}
      stroke={solid ? 'var(--sky)' : color} strokeWidth={solid ? 2 : 2.8} />
  );
}

const ArkIllustration = memo(function ArkIllustration() {
  return (
    <svg viewBox="0 0 790 508" className="ark-illustration" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="ark-grid" patternUnits="userSpaceOnUse" width="18" height="18">
          <circle cx="1" cy="1" r=".92" fill="currentColor" opacity=".25" />
        </pattern>
        <radialGradient id="ark-sky">
          <stop offset=".35" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="ark-fade"><ellipse cx="420" cy="239" rx="396" ry="250" fill="url(#ark-sky)" /></mask>
        <linearGradient id="ark-sail" x1="0" y1=".2" x2=".73" y2=".93">
          <stop stopColor="#f9fdff" /><stop offset=".68" stopColor="#d4e5ff" /><stop offset="1" stopColor="#8bb4ff" />
        </linearGradient>
        <linearGradient id="ark-side" x1="0" y1="0" x2="1" y2=".55">
          <stop stopColor="#6297ff" /><stop offset="1" stopColor="#123cbb" />
        </linearGradient>
        <linearGradient id="ark-hull" x1=".32" y1=".8" x2=".77" y2=".07">
          <stop stopColor="#1543ce" /><stop offset="1" stopColor="#407bff" />
        </linearGradient>
        <linearGradient id="ark-fold" x1="0" y1=".8" x2="1" y2=".2">
          <stop stopColor="#112f96" /><stop offset="1" stopColor="#092275" />
        </linearGradient>
        <pattern id="ark-hatch" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(36)">
          <path d="M0 0V4" fill="none" stroke="#1642b7" strokeWidth="1.1" />
        </pattern>
        <pattern id="ark-print" patternUnits="userSpaceOnUse" width="2.65" height="2.65" patternTransform="rotate(30)">
          <circle r=".7" cx="1" cy="1" fill="#f1f7ff" />
        </pattern>
      </defs>

      <path fill="url(#ark-grid)" mask="url(#ark-fade)" d="M0 0H790V508H0z" />
      <g fill="none" stroke="currentColor" strokeWidth="1" opacity=".48">
        <path d="M102 283Q247 -63 530 148T826 174" strokeDasharray="4 6" />
        <path d="M316 333Q461 -29 716 150" strokeDasharray="3 6" />
        <path d="M160 127h12m-6-6v12m393-73h12m-6-6v12M673 370h12m-6-6v12M243 436h12m-6-6v12M48 206h12m-6-6v12" />
      </g>
      <Commit x={209} y={116} size={4.5} />
      <Commit x={603} y={98} size={5} solid orange />
      <Commit x={331} y={68} size={4} solid />
      <Swell lines={17} opacity={.32}
        from={[-55, 230, 153, 176, 278, 449, 484, 264, 629, 134, 675, 189, 858, 201]}
        to={[-55, 316, 167, 195, 258, 425, 480, 340, 708, 254, 718, 60, 858, 100]} />
      <g fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M-30 252C116 207 202 335 309 317S524 180 654 196S752 211 807 181" />
        <path d="M86 266C159 293 174 216 275 232M507 287C595 287 654 145 741 143H828" />
        <path d="M587 201C638 182 637 133 683 115" strokeDasharray="5 6" strokeWidth="1.3" />
      </g>
      <Commit x={85} y={265} size={6.2} /><Commit x={184} y={249} orange solid size={7} />
      <Commit x={654} y={196} size={7} /><Commit x={681} y={116} size={6} solid />
      <Commit x={741} y={143} size={5.5} /><Commit x={141} y={270} size={4} solid />

      {/* A single folded sheet, with a darker reverse at the keel. */}
      <g transform="rotate(-8 404 263)" strokeLinejoin="round">
        <path d="M186 188L382 231 625 187 420 300Z" fill="url(#ark-fold)" />
        <path d="M186 188L350 217 311 244Z" fill="#4576ee" />
        <path d="M417 234L625 187 459 251Z" fill="#1637a7" />
        <path d="M253 254L399 72 533 255 411 303Z" fill="url(#ark-sail)" stroke="#81aaf7" strokeWidth=".85" />
        <path d="M399 72L427 285 533 255Z" fill="url(#ark-side)" />
        <path d="M399 72L427 285 533 255Z" fill="url(#ark-hatch)" opacity=".5" />
        <path d="M396 76L420 270 427 285 399 72Z" fill="#f5fbff" />
        <path d="M398 74L253 254 280 263Z" fill="#fff" opacity=".9" />
        <path d="M282 250L396 81 344 242Z" fill="url(#ark-hatch)" opacity=".2" />
        <path d="M186 188L419 271 511 324 361 337 286 319Z" fill="url(#ark-side)" />
        <path d="M186 188L374 273 286 319Z" fill="url(#ark-print)" opacity=".5" />
        <path d="M186 188L406 266 373 279Z" fill="#84afff" />
        <path d="M186 188L402 267" fill="none" stroke="#f1f6ff" strokeWidth="2.5" />
        <path d="M286 319L625 187 515 322 399 352Z" fill="url(#ark-hull)" />
        <path d="M286 319L625 187 431 302Z" fill="#659dff" />
        <path d="M286 319L625 187" fill="none" stroke="#edf6ff" strokeWidth="2" />
        <path d="M286 319L431 302 399 352Z" fill="#214dca" />
        <path d="M399 352L625 187 515 322Z" fill="url(#ark-fold)" />
        <path d="M399 352L625 187 515 322Z" fill="url(#ark-print)" opacity=".24" />
        <path d="M515 322L625 187 523 302 399 352Z" fill="#0a237e" />
        <path d="M405 345L625 187" fill="none" stroke="#d8e6ff" strokeWidth=".9" />
      </g>
      <path d="M70 342C223 434 350 341 503 317C662 292 721 263 840 304V511H70Z" fill="var(--sky)" />
      <Swell lines={23} opacity={.55}
        from={[-50, 268, 124, 285, 172, 412, 379, 348, 582, 285, 687, 253, 847, 307]}
        to={[-50, 319, 150, 400, 260, 303, 433, 382, 612, 464, 735, 221, 847, 400]} />
      <Swell lines={10} opacity={.34}
        from={[-62, 347, 111, 278, 263, 489, 465, 403, 617, 338, 719, 331, 851, 431]}
        to={[-62, 426, 102, 349, 280, 447, 465, 395, 601, 357, 724, 366, 851, 422]} />
      <g strokeWidth="2.45" fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M-50 268C124 285 172 412 379 348C582 285 687 253 847 307" />
        <path d="M-14 362C119 301 250 425 385 380S600 269 809 347" />
        <path d="M163 364C227 385 246 443 358 428S495 344 574 346S682 409 794 379" />
        <path d="M358 428C459 420 505 475 618 427" strokeDasharray="4 7" strokeWidth="1.45" />
      </g>
      <Commit x={163} y={364} size={6.2} /><Commit x={249} y={365} size={5.2} solid />
      <Commit x={379} y={348} size={8} orange solid /><Commit x={358} y={428} size={6} />
      <Commit x={574} y={346} size={6.6} /><Commit x={598} y={287} size={5.8} solid />
      <Commit x={692} y={316} size={7} orange solid /><Commit x={618} y={427} size={5} solid />
    </svg>
  );
});

export default ArkIllustration;
