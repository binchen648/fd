import './pseudo-vp.css';

export const pseudoVpHint = '伪战果只在第 8、9、10 回合淘汰判定时加算，不计入实际战果和终局排名。';

export function PseudoVp({value}:{value?:number}) {
  if(!value || value<=0) return null;
  return <span className="v3-f05d-pseudo-vp" title={pseudoVpHint}
    aria-label={`伪战果加 ${value}，仅淘汰生效`}>（+{value}）</span>;
}

export function VpCrestSvg() {
  return (
    <svg viewBox="0 0 16 16" width={12} height={12} aria-hidden="true" className="v3-f05d-vp-svg">
      <path
        d="M4 2.5 H12 V5.5 C12 8.2 10.3 10.2 8 10.7 C5.7 10.2 4 8.2 4 5.5 Z M6.5 10.7 H9.5 V12.5 H11 V14 H5 V12.5 H6.5 Z"
        fill="currentColor"
      />
    </svg>
  );
}
