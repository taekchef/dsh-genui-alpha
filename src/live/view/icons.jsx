const icons={
  check:"m5 12 5 5L20 6",close:"M6 6l12 12M6 18 18 6",info:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5",
  warning:"M12 3 2 20h20L12 3Zm0 6v4m0 3v.5",plus:"M4 12h16M12 4v16",minus:"M4 12h16",
  "arrow-left":"M20 12H4m7-7-7 7 7 7","arrow-right":"M4 12h16m-7-7 7 7-7 7",
  reset:"M4 4v6h6M4 10a8 8 0 1 1 1.3 7",play:"M6 4v16l14-8Z",pause:"M7 4v16M17 4v16","chevron-down":"m6 9 6 6 6-6"
}
export const Icon=({name,size='1em',label})=><svg width={size} height={size} viewBox="0 0 24 24" role={label?'img':undefined} aria-hidden={!label} aria-label={label} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={Object.hasOwn(icons,name)?icons[name]:icons.info}/></svg>
