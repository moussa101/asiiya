/** Default worldwide trip. x and y are box centers for the parser. */

export const SPACE = { id: 'trip', width: 640, height: 220 }

export type Card = {
  id: string
  x: number
  y: number
  width: number
  height: number
  color: string
  label: string
  step: string
}

export const DEFAULT_CARDS: Card[] = [
  { id: 'home', x: 80, y: 110, width: 48, height: 36, color: '#F4EFEC', label: 'Home', step: '01' },
  { id: 'outbound', x: 160, y: 110, width: 48, height: 36, color: '#BBAB9C', label: 'Outbound', step: '02' },
  { id: 'stay', x: 240, y: 110, width: 48, height: 36, color: '#635852', label: 'Stay', step: '03' },
  { id: 'return', x: 320, y: 110, width: 48, height: 36, color: '#520002', label: 'Return', step: '04' },
]

export const PALETTE = [
  { name: 'Garnet', hex: '#520002' },
  { name: 'Maroon', hex: '#72080C' },
  { name: 'Doe', hex: '#635852' },
  { name: 'Ink', hex: '#121212' },
  { name: 'Sand', hex: '#F4EFEC' },
  { name: 'Taupe', hex: '#BBAB9C' },
  { name: 'Wine', hex: '#3A050F' },
]

export const BANDS = [500, 1000, 2000, 4000, 8000]
