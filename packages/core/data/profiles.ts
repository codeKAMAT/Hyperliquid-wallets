export interface Profile {
  readonly id: string;
  readonly name: string;
}

/** Two local demo users. No credentials: choosing one is the whole "sign-in". */
export const PROFILES: readonly Profile[] = [
  { id: 'demo-a', name: 'Avery (demo)' },
  { id: 'demo-b', name: 'Blake (demo)' },
];

export function findProfile(id: unknown): Profile | undefined {
  return PROFILES.find((p) => p.id === id);
}
