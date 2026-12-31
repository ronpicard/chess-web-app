const PATHS = {
  undo: 'M8 5 3 10l5 5M3.5 10H14a6 6 0 0 1 0 12h-3',
  hint: 'M9 18h6M10 21.5h4M8.5 15.5C6.700 14.300 5.500 12.300 5.500 10a6.500 6.500 0 0 1 13 0c0 2.300-1.200 4.300-3 5.500',
  flip: 'M7 4v16M7 20l-3.500-3.500M7 20l3.500-3.500M17 20V4M17 4l-3.500 3.500M17 4l3.500 3.500',
  flag: 'M5 22V3M5 4h13l-3 4.500 3 4.500H5',
  first: 'M18 5l-7 7 7 7M7 5v14',
  previous: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  last: 'M6 5l7 7-7 7M17 5v14',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.200a2.800 2.800 0 1 1 0 5.600 2.800 2.800 0 0 1 0-5.600M8 14.200a2.800 2.800 0 1 1 0 5.600 2.800 2.800 0 0 1 0-5.600',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
}

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
