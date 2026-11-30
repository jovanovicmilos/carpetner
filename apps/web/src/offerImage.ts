// "Slika za ponudu" (docs/3D.md): the picture made on /3d goes on the first page of the PDF quote.
// One PNG data URL per project, in memory; signed in, on the server as a file (remote.ts, "offerImage:<project id>" = file:<id>).
import { create } from 'zustand';

export const useOfferImage = create<{ byProject: Record<string, string>; put: (id: string, png: string) => void }>()(
  set => ({ byProject: {}, put: (id, png) => set(s => ({ byProject: { ...s.byProject, [id]: png } })) }),
);
