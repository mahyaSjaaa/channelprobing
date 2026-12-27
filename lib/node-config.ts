export const NODES = ['alice', 'bob', 'eve'] as const;

// Tambah pilihan baru cukup di sini; form, validasi, dan daftar ikut menyesuaikan.
export const FIELDS = {
  computer: { label: 'Jenis Raspi', options: ['Raspi 3', 'Raspi 4', 'Raspi 5', 'Laptop'] },
  lora: { label: 'Jenis LoRa', options: ['Cosmic v1', 'Heltec V3'] },
  antenna: { label: 'Jenis antena', options: ['2 dBi', '3 dBi', '5 dBi'] },
} as const;

export type Field = keyof typeof FIELDS;
export type NodeConfig = Partial<Record<(typeof NODES)[number], Partial<Record<Field, string>>>>;

export function describeNode(config: NodeConfig | null | undefined, node: (typeof NODES)[number]) {
  return (Object.keys(FIELDS) as Field[]).map((f) => config?.[node]?.[f]).filter(Boolean).join(', ');
}

// Buang apa pun yang bukan pilihan resmi.
export function cleanConfig(input: unknown): NodeConfig {
  const config: NodeConfig = {};
  for (const node of NODES) {
    for (const field of Object.keys(FIELDS) as Field[]) {
      const value = (input as any)?.[node]?.[field];
      if ((FIELDS[field].options as readonly string[]).includes(value)) (config[node] ??= {})[field] = value;
    }
  }
  return config;
}
