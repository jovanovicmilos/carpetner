// "Slika za ponudu" (docs/3D.md): the picture made on /3d goes on the first page of the PDF quote.
// One PNG data URL per project; on the server while signed in (cloud.tsx, "offerImage:<project id>"); localStorage is the cache (may be refused when full).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useOfferImage = create<{ byProject: Record<string, string>; put: (id: string, png: string) => void }>()(persist(
  set => ({ byProject: {}, put: (id, png) => set(s => ({ byProject: { ...s.byProject, [id]: png } })) }),
  { name: 'kroj-offer-image' },
));
