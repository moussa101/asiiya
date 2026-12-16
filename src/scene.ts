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
  { id: 'home', x: 80, y: 110, width: 48, height: 36, color: '#3DD6C6', label: 'Home', step: '01' },
  { id: 'outbound', x: 160, y: 110, width: 48, height: 36, color: '#3DD6C6', label: 'Outbound', step: '02' },
  { id: 'stay', x: 240, y: 110, width: 48, height: 36, color: '#E9DCC3', label: 'Stay', step: '03' },
  { id: 'return', x: 320, y: 110, width: 48, height: 36, color: '#FF6F4D', label: 'Return', step: '04' },
]

export const PALETTE = [
  { name: 'Sky Turquoise', hex: '#3DD6C6' },
  { name: 'Midnight Black', hex: '#0A0F10' },
  { name: 'Cloud White', hex: '#FFFFFF' },
  { name: 'Soft Gray', hex: '#E6E9EF' },
  { name: 'Sand Beige', hex: '#E9DCC3' },
  { name: 'Sunrise Coral', hex: '#FF6F4D' },
]

export const BANDS = [500, 1000, 2000, 4000, 8000]
