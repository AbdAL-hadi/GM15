/* The brand's scent transition (reference video "transition.mp4"), played on the product photo.
   Being tested on two perfumes. */
/* Slots of the bouquet the notes form above the neck in the reference: one in the middle of the stream,
   flowers up and to the sides, pieces angled out at the shoulders. x, y in % of the image box
   (negative y = up), size in %, turn in degrees, and whether it floats in front of or behind the bottle. */
export interface SeqNote { note: string; x: number; y: number; size: number; r: number; depth: 'front' | 'back' }
export interface SeqConfig { capTop: number; capLine: number; notes: SeqNote[] }

const slots = (n: [string, string, string, string, string, string, string, string]): SeqNote[] => [
  { note: n[0], x: 0, y: -10, size: 16, r: -8, depth: 'front' },
  { note: n[1], x: -17, y: -20, size: 19, r: -14, depth: 'front' },
  { note: n[2], x: 18, y: -21, size: 19, r: 16, depth: 'front' },
  { note: n[3], x: -30, y: -9, size: 18, r: -34, depth: 'back' },
  { note: n[4], x: 30, y: -9, size: 18, r: 32, depth: 'back' },
  { note: n[5], x: -15, y: 6, size: 15, r: -10, depth: 'front' },
  { note: n[6], x: 16, y: 5, size: 15, r: 12, depth: 'front' },
  { note: n[7], x: -31, y: 10, size: 14, r: 20, depth: 'back' },
]

export const scentSequences: Record<string, SeqConfig> = {
  // capTop / capLine: where the cap starts and ends in the product photo (measured from the photo's pixels)
  dana: { capTop: .2, capLine: .43, notes: slots(['برتقال دموي', 'غاردينيا', 'ياسمين', 'زهر البرتقال', 'شمع العسل', 'عسل', 'كراميل', 'عرق سوس']) },
  cloud: { capTop: .192, capLine: .372, notes: slots(['مشمش', 'توبيروز', 'ياسمين', 'ورد', 'برقوق', 'لوز', 'مسك', 'فانيليا']) },
}

export const hasScentSequence = (slug: string) => slug in scentSequences
